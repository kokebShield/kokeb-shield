/**
 * Minimal dependency-free PDF 1.4 generator for Safe Path payment receipts.
 * Never includes survivor case data — only organization, plan, ETB amount, method, reference, and date.
 */
export interface PaymentReceiptData {
  organizationName: string;
  planName: string;
  amountEtb: number;
  method: string;
  reference: string;
  paidAtIso: string;
}

function escapePdfText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

export function generatePaymentReceiptPdf(data: PaymentReceiptData): Buffer {
  const lines = [
    'SAFE PATH - PARTNER PORTAL PAYMENT RECEIPT',
    '--------------------------------------------------',
    `Organization : ${data.organizationName}`,
    `Plan         : ${data.planName}`,
    `Amount       : ${data.amountEtb.toLocaleString()} ETB`,
    `Method       : ${data.method}`,
    `Reference    : ${data.reference}`,
    `Date (UTC)   : ${data.paidAtIso}`,
    'Status       : PAID / LICENCE ACTIVE',
    '--------------------------------------------------',
    'Survivors never pay. Directory listing is always free.',
  ];

  const textOps = lines
    .map((line, i) => `1 0 0 1 54 ${740 - i * 22} Tm (${escapePdfText(line)}) Tj`)
    .join('\n');
  const streamContent = `BT\n/F1 11 Tf\n${textOps}\nET\n`;

  const objects: string[] = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${Buffer.byteLength(streamContent, 'utf8')} >> stream\n${streamContent}endstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
  ];

  let body = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, 'utf8'));
    body += `${obj}\n`;
  }
  const xrefPos = Buffer.byteLength(body, 'utf8');
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i += 1) {
    body += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(body, 'utf8');
}

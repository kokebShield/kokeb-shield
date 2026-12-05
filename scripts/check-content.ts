import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CareItemSchema,
  FrictionCardSchema,
  HelplineSchema,
  PlanStepSchema,
  RightsCardSchema,
  ScenarioSchema,
  ServiceSchema,
  TechAbuseItemSchema,
} from '../packages/shared/src/index.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'packages', 'content');

type SchemaLike = {
  safeParse: (
    input: unknown,
  ) => { success: true; data: unknown } | { success: false; error: unknown };
};

const contentFiles: Array<{ file: string; schema: SchemaLike }> = [
  { file: 'helplines.json', schema: HelplineSchema },
  { file: 'scenarios.json', schema: ScenarioSchema },
  { file: 'plan-steps.json', schema: PlanStepSchema },
  { file: 'care-sv.json', schema: CareItemSchema },
  { file: 'rights-cards.json', schema: RightsCardSchema },
  { file: 'friction-cards.json', schema: FrictionCardSchema },
  { file: 'tech-abuse.json', schema: TechAbuseItemSchema },
];

const PHONE_CANDIDATE_RE = /(?:\+?\d[\d\s\-().]{4,}\d)/g;
const ALLOWED_SYNTHETIC_PHONE = '0900000000';

function findDisallowedPhoneNumbers(text: string): string[] {
  const matches = text.match(PHONE_CANDIDATE_RE) ?? [];
  const disallowed: string[] = [];
  for (const raw of matches) {
    const digits = raw.replace(/\D/g, '');
    if (digits.length >= 6 && digits !== ALLOWED_SYNTHETIC_PHONE) {
      disallowed.push(raw.trim());
    }
  }
  return disallowed;
}

function readJsonArray(filePath: string): unknown[] {
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  const raw = readFileSync(filePath, 'utf8');
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error(`${filePath}: expected a JSON array`);
  }
  return parsed;
}

const errors: string[] = [];

for (const { file, schema } of contentFiles) {
  const filePath = join(root, file);
  const items = readJsonArray(filePath);

  items.forEach((rawItem, idx) => {
    const label = `${file}[${idx}]`;
    const record = rawItem as Record<string, unknown>;

    if (typeof record['status'] !== 'string' || record['status'].length === 0) {
      errors.push(`${label}: missing status`);
    }

    const parsed = schema.safeParse(rawItem);
    if (!parsed.success) {
      errors.push(`${label}: schema validation failed`);
      return;
    }

    const item = parsed.data as {
      id: string;
      status: 'draft' | 'reviewed';
      safety_critical: boolean;
      reviewed_by?: string | null;
      reviewed_at?: string | null;
      title: string;
      body: string;
      steps?: string[];
      phone?: string;
    };

    if (
      item.safety_critical &&
      item.status === 'reviewed' &&
      (!item.reviewed_by || !item.reviewed_at)
    ) {
      errors.push(`${label} (${item.id}): safety_critical reviewed item lacks reviewer data`);
    }

    const textFields = [item.title, item.body, ...(item.steps ?? []), item.phone ?? ''];
    for (const field of textFields) {
      const badPhones = findDisallowedPhoneNumbers(field);
      if (badPhones.length > 0) {
        errors.push(
          `${label} (${item.id}): disallowed phone-like digit sequence(s): ${badPhones.join(', ')}`,
        );
      }
    }
  });
}

const directoryPath = join(root, 'services-synthetic.json');
const services = readJsonArray(directoryPath);
services.forEach((rawSvc, idx) => {
  const label = `services-synthetic.json[${idx}]`;
  const parsed = ServiceSchema.safeParse(rawSvc);
  if (!parsed.success) {
    errors.push(`${label}: ServiceSchema validation failed`);
    return;
  }
  const svc = parsed.data as {
    id: string;
    synthetic: boolean;
    verified_by: string | null;
    phone_public: string;
  };
  if (!svc.synthetic && svc.verified_by === null) {
    errors.push(`${label} (${svc.id}): synthetic is false while verified_by is null`);
  }
  const badPhones = findDisallowedPhoneNumbers(svc.phone_public);
  if (badPhones.length > 0) {
    errors.push(
      `${label} (${svc.id}): disallowed phone_public sequence(s): ${badPhones.join(', ')}`,
    );
  }
});

if (errors.length > 0) {
  console.error('Content check failed:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(
  `check:content passed (${contentFiles.length} content files, ${services.length} synthetic directory entries).`,
);

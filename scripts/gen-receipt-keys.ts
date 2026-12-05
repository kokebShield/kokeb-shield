// OWNER: Jemmy | TASK: A3 / A9 | STATUS: implemented (local dev keypair generator)
import { generateKeyPairSync } from 'node:crypto';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const pkcs8Base64 = (privateKey.export({ type: 'pkcs8', format: 'der' }) as Buffer).toString(
  'base64',
);
const spkiPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();

console.log('# Add this line to your local .env (never commit private keys):');
console.log(`RECEIPT_PRIVATE_KEY=${pkcs8Base64}`);
console.log('\n# Corresponding public key (SPKI PEM):');
console.log(spkiPem);

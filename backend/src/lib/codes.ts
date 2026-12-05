import { randomInt } from 'node:crypto';
import { PASSPORT_CODE_ALPHABET, PASSPORT_CODE_LENGTH } from '@safe-path/shared';

export function generatePassportCode(
  alphabet = PASSPORT_CODE_ALPHABET,
  length = PASSPORT_CODE_LENGTH,
): string {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    const idx = randomInt(0, alphabet.length);
    const ch = alphabet.charAt(idx);
    if (!ch) {
      throw new Error('Failed to pick character from passport alphabet');
    }
    code += ch;
  }
  return code;
}

import { analyzeMessage } from '../packages/nlp/src/index.js';

const sampleInput =
  process.argv.slice(2).join(' ').trim() ||
  'My name is Test User 01, call me at 0900000000, he is hitting me right now';

const result = analyzeMessage(sampleInput);
console.log(JSON.stringify(result, null, 2));

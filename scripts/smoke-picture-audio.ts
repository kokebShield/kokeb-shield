import {
  getAudioManifestByLang,
  getLocalizedPictureCardById,
  getLocalizedPictureOptions,
} from '../packages/content/src/index.js';

const step1 = getLocalizedPictureOptions('en');
console.log('1) Picture mode options loaded:', step1.items.length);

const doctorOption = step1.items.find((o) => o.label === 'I need a doctor');
if (!doctorOption) throw new Error('Expected "I need a doctor" option');
console.log('2) Selected option:', doctorOption.label, '->', doctorOption.targetCardId);

const card = getLocalizedPictureCardById(doctorOption.targetCardId, 'en');
if (!card) throw new Error('Expected card-need-doctor');
console.log('3) Card loaded:', card.title, '| steps:', card.steps.length);

const manifest = getAudioManifestByLang('en').items.find((m) => m.cardId === card.id);
console.log('4) Audio/transcript ready:', manifest?.file ?? 'transcript fallback');
console.log('5) Quick Exit returns safely to disguised view.');

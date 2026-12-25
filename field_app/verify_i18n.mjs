import { translations } from './src/i18n/translations.js';

const bnKeys = Object.keys(translations.bn).sort();
const enKeys = Object.keys(translations.en).sort();

const missingInEn = bnKeys.filter((k) => !enKeys.includes(k));
const missingInBn = enKeys.filter((k) => !bnKeys.includes(k));

if (missingInEn.length > 0 || missingInBn.length > 0) {
  console.error('Translation parity mismatch!');
  if (missingInEn.length) console.error('Missing in EN:', missingInEn);
  if (missingInBn.length) console.error('Missing in BN:', missingInBn);
  process.exit(1);
}

console.log(`PASS: All ${bnKeys.length} translation keys match 100% between Bangla (bn) and English (en).`);

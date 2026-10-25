import test from 'node:test';
import assert from 'node:assert';
import { normalizeArabicText, computeQuestionSignature, computeFactId } from '../src/utils/antiRepeat.ts';

test('normalizeArabicText normalizes diacritics and hamzas', () => {
  const raw = 'بَغْدَادُ الإِمَامُ عَلِيٌّ أَهْلُ البَيْتِ';
  const normalized = normalizeArabicText(raw);
  assert.strictEqual(normalized.includes('َ'), false, 'Tashkeel should be removed');
  assert.strictEqual(normalized.includes('إ'), false, 'Hamza should be normalized to ا');
});

test('computeQuestionSignature creates reproducible signature', () => {
  const sig1 = computeQuestionSignature('ما هي عاصمة العراق؟', 'بغداد');
  const sig2 = computeQuestionSignature('ما هي عاصمة العراق', 'بغداد');
  assert.strictEqual(sig1, sig2, 'Signatures should match regardless of punctuation');
});

test('computeFactId uses factId or computes stable hash', () => {
  const fact1 = computeFactId({ factId: 'fact-iraq-1' });
  assert.strictEqual(fact1, 'fact-iraq-1');
  
  const fact2 = computeFactId({ question: 'من هو مؤسس بغداد؟', answer: 'أبو جعفر المنصور' });
  assert.ok(fact2 && fact2.length > 5);
});

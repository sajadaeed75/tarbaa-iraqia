import assert from 'assert';
import {
  normalizeArabicText,
  computeQuestionSignature,
  computeFactId,
  markQuestionAsUsedPermanently,
  isQuestionUsedPermanently,
  getUnusedQuestionsForCategory,
  getPermanentlyUsedFactIds,
  getPermanentlyUsedQuestionRecords,
  manualResetUsedQuestionsRegistry,
  syncLegacyUsedDataToFacts,
} from '../src/utils/antiRepeat.ts';

// Mock localStorage for Node.js environment
const mockStorage = {};
globalThis.localStorage = {
  getItem: key => (key in mockStorage ? mockStorage[key] : null),
  setItem: (key, val) => { mockStorage[key] = String(val); },
  removeItem: key => { delete mockStorage[key]; },
  clear: () => { Object.keys(mockStorage).forEach(k => delete mockStorage[k]); },
};
globalThis.window = {};

console.log('--- Testing Anti-Repeat & Semantic Fact Deduplication Suite ---');

// 1. Reset storage
manualResetUsedQuestionsRegistry(true);
assert.strictEqual(getPermanentlyUsedFactIds().size, 0);

// 2. Test semantic fact deduplication across different question IDs
const hammurabiQ1 = {
  id: 'history-200-2',
  categoryId: 'history',
  points: 200,
  difficulty: 'easy',
  question: 'من هو الملك البابلي الشهير صاحب أقدم وأشمل مسلة قانونية منحوتة على حجر الديوريت الأسود؟',
  answer: 'حمورابي',
  factId: 'fact-hammurabi-code-stele',
};

const hammurabiQ2 = {
  id: 'special-800-005',
  categoryId: 'special',
  points: 800,
  difficulty: 'hard',
  question: '⚡ [تحدي الآثار العراقية المنهوبة]: ما هو النصب الحجري البابلي الشهير المحفوظ في متحف اللوفر بباريس ويحمل 282 مادة قانونية؟',
  answer: 'مسلة حمورابي من حجر الديوريت الأسود',
  factId: 'fact-hammurabi-code-stele',
};

// Initially neither is used
assert.strictEqual(isQuestionUsedPermanently(hammurabiQ1), false);
assert.strictEqual(isQuestionUsedPermanently(hammurabiQ2), false);

// Mark Q1 as used
markQuestionAsUsedPermanently(hammurabiQ1, 'match-101');

// Both Q1 and Q2 must now be considered used because they test the same fact!
assert.strictEqual(isQuestionUsedPermanently(hammurabiQ1), true, 'Q1 should be marked used by ID and Fact');
assert.strictEqual(isQuestionUsedPermanently(hammurabiQ2), true, 'Q2 must be blocked because its underlying fact is already tested!');

// Test pool filtering
const pool = [hammurabiQ2, {
  id: 'special-800-999',
  categoryId: 'special',
  points: 800,
  difficulty: 'hard',
  question: 'سؤال آخر غير مكرر في الفئة الخاصة؟',
  answer: 'إجابة مختلفة تماماً',
  factId: 'fact-special-800-999',
}];

const unusedSpecial = getUnusedQuestionsForCategory('special', pool);
assert.strictEqual(unusedSpecial.length, 1, 'Only the non-duplicate question should remain');
assert.strictEqual(unusedSpecial[0].id, 'special-800-999');

// 3. Test persistence across reloads (storage retains used facts)
const factsInStorage = getPermanentlyUsedFactIds();
assert(factsInStorage.has('fact-hammurabi-code-stele'), 'Used facts must persist in storage');

// 4. Test non-conflation of different facts that happen to share numeric answers
const volleyQ = {
  id: 'sports-200-004',
  categoryId: 'sports',
  points: 200,
  difficulty: 'easy',
  question: 'كم عدد اللاعبين في كل فريق داخل أرض الملعب في مباراة كرة الطائرة؟',
  answer: '6 لاعبين',
  factId: 'fact-sports-200-004',
};

const hockeyQ = {
  id: 'sports-800-023',
  categoryId: 'sports',
  points: 800,
  difficulty: 'hard',
  question: 'في لعبة الهوكي على الجليد، كم عدد اللاعبين لكل فريق المتواجدين على الجليد في الوقت العادي؟',
  answer: '6 لاعبين (5 متزلجين وحارس مرمى)',
  factId: 'fact-sports-800-023',
};

assert.notStrictEqual(volleyQ.factId, hockeyQ.factId, 'Different sports with 6 players must NOT share factId');
markQuestionAsUsedPermanently(volleyQ);
assert.strictEqual(isQuestionUsedPermanently(volleyQ), true);
assert.strictEqual(isQuestionUsedPermanently(hockeyQ), false, 'Hockey should NOT be blocked just because Volleyball was played');

// 5. Test legacy backward compatibility migration
// Simulate legacy record without factId
mockStorage['tarabba_permanent_used_questions_registry_v2'] = JSON.stringify({
  'history-200-2': {
    id: 'history-200-2',
    categoryId: 'history',
    signature: 'legacy-sig',
    usedAt: 1700000000000,
  }
});
delete mockStorage['tarabba_permanent_used_facts_registry_v1'];

syncLegacyUsedDataToFacts([hammurabiQ1, hammurabiQ2]);
const migratedFacts = getPermanentlyUsedFactIds();
assert(migratedFacts.has('fact-hammurabi-code-stele'), 'Legacy stored match questions must migrate seamlessly to permanent fact registry');

console.log(' All Semantic & Fact-based Anti-Repeat tests passed with 100% success!');

import type { Question, CategoryQuestionStats, Category } from '../types/game';

const PERMANENT_USED_QUESTIONS_KEY = 'tarabba_permanent_used_questions_registry_v2';
const PERMANENT_USED_SIGNATURES_KEY = 'tarabba_permanent_used_signatures_registry_v2';
const PERMANENT_USED_FACTS_KEY = 'tarabba_permanent_used_facts_registry_v1';

export interface UsedQuestionRecord {
  id: string;
  categoryId: string;
  signature: string;
  factId?: string;
  usedAt: number;
  matchId?: string;
}

/**
 * Normalizes Arabic text by stripping diacritics, normalizing hamzas,
 * unifying letters (ة -> ه, ى -> ي), and removing punctuation and excess whitespace.
 * Prevents disguised duplicates from bypassing anti-repeat.
 */
export function normalizeArabicText(text: string): string {
  if (!text) return '';
  return text
    // Remove Arabic diacritics (Tashkeel)
    .replace(/[\u064B-\u065F\u0670]/g, '')
    // Normalize Alefs
    .replace(/[أإآٱ]/g, 'ا')
    // Normalize Yaa / Alef Maksura
    .replace(/ى/g, 'ي')
    // Normalize Taa Marbuta
    .replace(/ة/g, 'ه')
    // Normalize Persian/Urdu variants if any
    .replace(/ك/g, 'ك')
    // Remove punctuation, brackets, quotes, question marks
    .replace(/[؟?!.,:;؛،\-_–—"'"«»()[\]{}*#~`\/\\|<>]/g, ' ')
    // Collapse whitespace
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Creates a deterministic signature for a question to detect duplicates
 * even if minor wording or punctuation changes occur.
 */
export function computeQuestionSignature(questionText: string, answerText: string): string {
  const normQ = normalizeArabicText(questionText);
  const normA = normalizeArabicText(answerText);
  // Pick core tokens from question and answer
  const qTokens = normQ.split(' ').filter(w => w.length > 2).slice(0, 8).join('_');
  const aTokens = normA.split(' ').slice(0, 4).join('_');
  return `${qTokens}:::${aTokens}`;
}

/**
 * Computes a deterministic factId for custom or legacy questions that don't have a static factId.
 * Links questions that test the same underlying fact or entity.
 */
export function computeFactId(question: Partial<Question>): string {
  if (question.factId) return question.factId;
  const normA = normalizeArabicText(question.answer || '');
  const normQ = normalizeArabicText(question.question || '');
  const aTokens = normA.split(' ').filter(w => w.length > 1).slice(0, 3).join('_');
  const qTokens = normQ.split(' ').filter(w => w.length > 2).slice(0, 3).join('_');
  return `fact-calc-${aTokens}__${qTokens}`;
}

/**
 * Computes Jaccard word-level similarity between two texts (0 to 1).
 */
export function computeTextSimilarity(textA: string, textB: string): number {
  const wordsA = new Set(normalizeArabicText(textA).split(' ').filter(w => w.length > 1));
  const wordsB = new Set(normalizeArabicText(textB).split(' ').filter(w => w.length > 1));
  if (wordsA.size === 0 || wordsB.size === 0) return 0;
  
  let intersection = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) intersection++;
  }
  const union = new Set([...wordsA, ...wordsB]).size;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Retrieves the persistent set of used question IDs from localStorage.
 */
export function getPermanentlyUsedQuestionRecords(): Record<string, UsedQuestionRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(PERMANENT_USED_QUESTIONS_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

/**
 * Retrieves the persistent set of used signatures from localStorage.
 */
export function getPermanentlyUsedSignatures(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(PERMANENT_USED_SIGNATURES_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

/**
 * Retrieves the persistent set of used fact IDs from localStorage.
 * Ensures the tested information/fact is never repeated across rounds and reboots.
 */
export function getPermanentlyUsedFactIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(PERMANENT_USED_FACTS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

/**
 * Synchronizes legacy stored questions from previous sessions/matches into usedFactIds.
 * Preserves 100% backward compatibility with previously played user matches.
 */
export function syncLegacyUsedDataToFacts(allQuestions: Question[] = []): void {
  if (typeof window === 'undefined') return;
  try {
    const records = getPermanentlyUsedQuestionRecords();
    const usedFacts = getPermanentlyUsedFactIds();
    let updated = false;

    // Create a fast lookup map for all questions
    const qMap = new Map<string, Question>();
    allQuestions.forEach(q => qMap.set(q.id, q));

    // Check each previously recorded question
    for (const record of Object.values(records)) {
      let fId = record.factId;
      if (!fId) {
        const foundQ = qMap.get(record.id);
        if (foundQ) {
          fId = foundQ.factId || computeFactId(foundQ);
          record.factId = fId;
          updated = true;
        }
      }
      if (fId && !usedFacts.has(fId)) {
        usedFacts.add(fId);
        updated = true;
      }
    }

    if (updated) {
      localStorage.setItem(PERMANENT_USED_QUESTIONS_KEY, JSON.stringify(records));
      localStorage.setItem(PERMANENT_USED_FACTS_KEY, JSON.stringify([...usedFacts]));
    }
  } catch (err) {
    console.error('Failed to sync legacy used data to facts', err);
  }
}

/**
 * Marks a question as permanently used across all matches and sessions.
 * Records its ID, textual signature, and factId immediately to persistent storage.
 */
export function markQuestionAsUsedPermanently(question: Question, matchId?: string): void {
  if (typeof window === 'undefined' || !question || !question.id) return;
  try {
    const records = getPermanentlyUsedQuestionRecords();
    const signatures = getPermanentlyUsedSignatures();
    const factIds = getPermanentlyUsedFactIds();
    const sig = computeQuestionSignature(question.question, question.answer);
    const factId = question.factId || computeFactId(question);

    records[question.id] = {
      id: question.id,
      categoryId: question.categoryId,
      signature: sig,
      factId,
      usedAt: Date.now(),
      matchId,
    };
    signatures.add(sig);
    if (factId) {
      factIds.add(factId);
    }

    localStorage.setItem(PERMANENT_USED_QUESTIONS_KEY, JSON.stringify(records));
    localStorage.setItem(PERMANENT_USED_SIGNATURES_KEY, JSON.stringify([...signatures]));
    localStorage.setItem(PERMANENT_USED_FACTS_KEY, JSON.stringify([...factIds]));
  } catch (err) {
    console.error('Failed to save permanently used question and fact to persistent storage', err);
  }
}

/**
 * Checks if a question OR its underlying fact has EVER been used in any match or session.
 */
export function isQuestionUsedPermanently(question: Question): boolean {
  if (!question || !question.id) return false;
  
  // 1. Check ID
  const records = getPermanentlyUsedQuestionRecords();
  if (records[question.id]) return true;

  // 2. Check textual signature
  const signatures = getPermanentlyUsedSignatures();
  const sig = computeQuestionSignature(question.question, question.answer);
  if (signatures.has(sig)) return true;

  // 3. Check underlying factId
  const factIds = getPermanentlyUsedFactIds();
  const factId = question.factId || computeFactId(question);
  if (factId && factIds.has(factId)) return true;

  return false;
}

/**
 * Returns strictly unused questions for a given category from a pool.
 * Filters out by ID, signature, and shared factId.
 */
export function getUnusedQuestionsForCategory(
  categoryId: string,
  pool: Question[],
  points?: number
): Question[] {
  const usedRecords = getPermanentlyUsedQuestionRecords();
  const usedSignatures = getPermanentlyUsedSignatures();
  const usedFactIds = getPermanentlyUsedFactIds();

  return pool.filter(q => {
    if (q.categoryId !== categoryId) return false;
    if (points !== undefined && q.points !== points) return false;
    
    // Check ID
    if (usedRecords[q.id]) return false;

    // Check Signature
    const sig = computeQuestionSignature(q.question, q.answer);
    if (usedSignatures.has(sig)) return false;

    // Check Fact ID (prevents testing the same fact again under different wording)
    const factId = q.factId || computeFactId(q);
    if (factId && usedFactIds.has(factId)) return false;

    return true;
  });
}

/**
 * Gets detailed stats about question usage and exhaustion per category.
 */
export function getCategoryQuestionStats(
  category: Category,
  pool: Question[]
): CategoryQuestionStats {
  const catQuestions = pool.filter(q => q.categoryId === category.id);
  const usedRecords = getPermanentlyUsedQuestionRecords();
  const usedSignatures = getPermanentlyUsedSignatures();
  const usedFactIds = getPermanentlyUsedFactIds();

  let usedCount = 0;
  let easyCount = 0;
  let mediumCount = 0;
  let hardCount = 0;

  catQuestions.forEach(q => {
    const sig = computeQuestionSignature(q.question, q.answer);
    const factId = q.factId || computeFactId(q);
    const isUsed = !!usedRecords[q.id] || usedSignatures.has(sig) || (!!factId && usedFactIds.has(factId));
    if (isUsed) usedCount++;

    if (q.difficulty === 'very_easy' || q.difficulty === 'easy') easyCount++;
    else if (q.difficulty === 'medium') mediumCount++;
    else hardCount++;
  });

  const remainingCount = Math.max(0, catQuestions.length - usedCount);

  return {
    categoryId: category.id,
    categoryName: category.name,
    totalCount: catQuestions.length,
    usedCount,
    remainingCount,
    easyCount,
    mediumCount,
    hardCount,
    isExhausted: remainingCount === 0,
  };
}

/**
 * Manual reset only — REQUIRES explicit confirmation parameter.
 * Can NEVER be invoked automatically upon game start.
 */
export function manualResetUsedQuestionsRegistry(userConfirmed: boolean): boolean {
  if (!userConfirmed) return false;
  try {
    localStorage.removeItem(PERMANENT_USED_QUESTIONS_KEY);
    localStorage.removeItem(PERMANENT_USED_SIGNATURES_KEY);
    localStorage.removeItem(PERMANENT_USED_FACTS_KEY);
    return true;
  } catch (err) {
    console.error('Failed to reset used questions and facts registry', err);
    return false;
  }
}

import type { Question } from '../types/game';

export const MIXED_CATEGORY_ID = 'kullshi_kallash';
export const MIXED_CATEGORY_NAME = 'كلشي وكلاشي';

export interface MixedQuestionPool {
  categoryId: string;
  questions: Question[];
}

export function selectMixedQuestion(
  pools: MixedQuestionPool[],
  playedQuestionIds: ReadonlySet<string>,
  random: () => number = Math.random
): Question | null {
  const eligiblePools = pools
    .map(pool => ({
      categoryId: pool.categoryId,
      questions: pool.questions.filter(question =>
        question.categoryId === pool.categoryId &&
        !playedQuestionIds.has(question.id)
      ),
    }))
    .filter(pool => pool.questions.length > 0);

  if (eligiblePools.length === 0) return null;

  const poolIndex = Math.min(
    eligiblePools.length - 1,
    Math.floor(random() * eligiblePools.length)
  );
  const selectedPool = eligiblePools[poolIndex];
  const questionIndex = Math.min(
    selectedPool.questions.length - 1,
    Math.floor(random() * selectedPool.questions.length)
  );
  return selectedPool.questions[questionIndex] ?? null;
}

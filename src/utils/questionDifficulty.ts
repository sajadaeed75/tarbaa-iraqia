import type { DifficultyTier, PointValue, Question } from '../types/game';

export const QUESTION_POINT_VALUES = [100, 200, 400, 600, 1000] as const;
export const CURRENT_POINT_SCALE_VERSION = 2;

const LEGACY_POINT_VALUES: Record<number, number> = {
  200: 100,
  400: 200,
  600: 400,
  800: 600,
  1000: 1000,
};

const DIFFICULTY_BY_POINTS: Record<number, DifficultyTier> = {
  100: 'very_easy',
  200: 'easy',
  400: 'medium',
  600: 'hard',
  1000: 'very_hard',
};

const DIFFICULTY_LABELS: Record<DifficultyTier, string> = {
  very_easy: 'سهل جداً',
  easy: 'سهل',
  medium: 'متوسط',
  hard: 'صعب جداً',
  very_hard: 'صعب جداً جداً جداً',
};

export function getDifficultyTierForPoints(points: number): DifficultyTier {
  return DIFFICULTY_BY_POINTS[points] ?? 'easy';
}

export function getDifficultyLabel(points: number): string {
  return DIFFICULTY_LABELS[getDifficultyTierForPoints(points)];
}

export function isQuestionPointValue(points: number): points is PointValue {
  return (QUESTION_POINT_VALUES as readonly number[]).includes(points);
}

export function migrateLegacyQuestion<T extends Question>(question: T): T {
  const points = migrateLegacyPointValue(question.points);
  return {
    ...question,
    points,
    difficulty: getDifficultyTierForPoints(points),
  };
}

export function migrateLegacyPointValue(points: number): PointValue {
  const migrated = LEGACY_POINT_VALUES[points] ?? 100;
  return isQuestionPointValue(migrated) ? migrated : 100;
}

export function normalizeQuestionDifficulty<T extends Pick<Question, 'points' | 'difficulty'>>(question: T): T {
  const points = isQuestionPointValue(question.points) ? question.points : 100;
  return {
    ...question,
    points,
    difficulty: getDifficultyTierForPoints(points),
  };
}

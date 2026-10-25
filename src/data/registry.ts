import { Question } from '../types/game';
import { getStoredCategories } from '../utils/categoryLibrary';
import { applyQuestionMoves, setStockQuestionsProvider } from '../utils/questionTransfer';
import { IRAQ_QUESTIONS } from './categories/iraq';
import { SHIA_QUESTIONS } from './categories/shia';
import { FOOTBALL_QUESTIONS } from './categories/football';
import { SPORTS_QUESTIONS } from './categories/sports';
import { GAMING_TECH_QUESTIONS } from './categories/gaming_tech';
import { MOVIES_ANIME_QUESTIONS } from './categories/movies_anime';
import { ANIME_QUESTIONS } from './categories/anime';
import { SCIENCE_NATURE_QUESTIONS } from './categories/science_nature';
import { GEOGRAPHY_QUESTIONS } from './categories/geography';
import { HISTORY_QUESTIONS } from './categories/history';
import { CULTURE_QUESTIONS } from './categories/culture';
import { LANGUAGE_QUESTIONS } from './categories/language';
import { FOOD_QUESTIONS } from './categories/food';
import { MUSIC_QUESTIONS } from './categories/music';
import { NOSTALGIA_QUESTIONS } from './categories/nostalgia';
import { DAILY_CARS_QUESTIONS } from './categories/daily_cars';
import { RIDDLES_QUESTIONS } from './categories/riddles';
import { SPECIAL_QUESTIONS } from './categories/special';

/**
 * Strict Independent Category Repository Map.
 * Each category is completely isolated in its own repository.
 */
export const CATEGORY_REPOSITORIES: Record<string, Question[]> = {
  iraq: IRAQ_QUESTIONS,
  shia: SHIA_QUESTIONS,
  football: FOOTBALL_QUESTIONS,
  sports: SPORTS_QUESTIONS,
  gaming_tech: GAMING_TECH_QUESTIONS,
  movies_anime: MOVIES_ANIME_QUESTIONS,
  anime: ANIME_QUESTIONS,
  science_nature: SCIENCE_NATURE_QUESTIONS,
  geography: GEOGRAPHY_QUESTIONS,
  history: HISTORY_QUESTIONS,
  culture: CULTURE_QUESTIONS,
  language: LANGUAGE_QUESTIONS,
  food: FOOD_QUESTIONS,
  music: MUSIC_QUESTIONS,
  nostalgia: NOSTALGIA_QUESTIONS,
  daily_cars: DAILY_CARS_QUESTIONS,
  riddles: RIDDLES_QUESTIONS,
  special: SPECIAL_QUESTIONS,
};

const ANIME_QUESTION_IDS = new Set(ANIME_QUESTIONS.map(question => question.id));

export function reconcileStoredCategoryQuestions(categoryId: string, questions: Question[]): Question[] {
  if (categoryId === 'movies_anime') {
    return questions.filter(question => !ANIME_QUESTION_IDS.has(question.id));
  }

  if (categoryId === 'history') {
    const byId = new Map(questions.map(question => [question.id, question]));
    for (const question of HISTORY_QUESTIONS) byId.set(question.id, question);
    return [...byId.values()];
  }

  return questions;
}

/**
 * Retrieves questions exclusively for a given category with strict runtime validation.
 * Guaranteed to never return questions from any other category.
 */
export function getQuestionsForCategory(categoryId: string): Question[] {
  const localCategory = getStoredCategories().find(category => category.id === categoryId);
  if (localCategory) {
    return reconcileStoredCategoryQuestions(categoryId, localCategory.questions || []).map((question, index) => ({
      ...question,
      id: question.id || `${categoryId}-${index}`,
      categoryId,
    }));
  }

  const repo = CATEGORY_REPOSITORIES[categoryId];
  if (!repo) {
    console.warn(`Category repository not found for: ${categoryId}`);
    return [];
  }

  const allMoved = applyQuestionMoves(getAllStockQuestions());
  return allMoved.filter(q => q.categoryId === categoryId);
}

/**
 * Returns all stock questions combined across all repositories.
 */
export function getAllStockQuestions(): Question[] {
  return Object.values(CATEGORY_REPOSITORIES).flat();
}

setStockQuestionsProvider(getAllStockQuestions);


/**
 * Validation guard: checks if a question belongs to the expected category.
 */
export function validateQuestionBelongsToCategory(
  question: Question,
  expectedCategoryId: string
): boolean {
  return question && question.categoryId === expectedCategoryId;
}

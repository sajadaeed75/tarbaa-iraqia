import { Question } from '../types/game';
import { IRAQ_QUESTIONS } from './categories/iraq';
import { SHIA_QUESTIONS } from './categories/shia';
import { FOOTBALL_QUESTIONS } from './categories/football';
import { IRAQI_SONGS_QUESTIONS } from './categories/iraqi_songs';
import { HUSSEINI_LATMIYAT_QUESTIONS } from './categories/husseini_latmiyat';
import { SPORTS_QUESTIONS } from './categories/sports';
import { GAMING_TECH_QUESTIONS } from './categories/gaming_tech';
import { MOVIES_ANIME_QUESTIONS } from './categories/movies_anime';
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
  iraqi_songs: IRAQI_SONGS_QUESTIONS,
  husseini_latmiyat: HUSSEINI_LATMIYAT_QUESTIONS,
  sports: SPORTS_QUESTIONS,
  gaming_tech: GAMING_TECH_QUESTIONS,
  movies_anime: MOVIES_ANIME_QUESTIONS,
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

/**
 * Retrieves questions exclusively for a given category with strict runtime validation.
 * Guaranteed to never return questions from any other category.
 */
export function getQuestionsForCategory(categoryId: string): Question[] {
  const repo = CATEGORY_REPOSITORIES[categoryId];
  if (!repo) {
    console.warn(`Category repository not found for: ${categoryId}`);
    return [];
  }

  // Runtime assertion: ensure every question in this repository matches categoryId
  return repo.filter(q => q.categoryId === categoryId);
}

/**
 * Returns all stock questions combined across all repositories.
 */
export function getAllStockQuestions(): Question[] {
  return Object.values(CATEGORY_REPOSITORIES).flat();
}

/**
 * Validation guard: checks if a question belongs to the expected category.
 */
export function validateQuestionBelongsToCategory(
  question: Question,
  expectedCategoryId: string
): boolean {
  return question && question.categoryId === expectedCategoryId;
}

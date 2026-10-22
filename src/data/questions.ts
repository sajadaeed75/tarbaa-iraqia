import { Question } from '../types/game';
import { getAllStockQuestions } from './registry';

export const INITIAL_QUESTIONS: Question[] = getAllStockQuestions();

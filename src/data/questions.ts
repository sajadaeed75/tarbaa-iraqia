import { Question } from '../types/game';
import { getAllStockQuestions } from './registry';

let cachedStockQuestions: Question[] | null = null;

export function getInitialQuestions(): Question[] {
  if (!cachedStockQuestions) {
    cachedStockQuestions = getAllStockQuestions();
  }
  return cachedStockQuestions;
}

export const INITIAL_QUESTIONS: Question[] = new Proxy([] as Question[], {
  get(target, prop, receiver) {
    const list = getInitialQuestions();
    const val = Reflect.get(list, prop, receiver);
    return typeof val === 'function' ? val.bind(list) : val;
  },
});


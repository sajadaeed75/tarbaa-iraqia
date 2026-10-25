import type { Question } from '../types/game';

const QUESTION_MOVES_KEY = 'tarabba_question_moves_v1';

export interface MovedQuestionRecord {
  questionId: string;
  sourceCategoryId: string;
  targetCategoryId: string;
  movedAt: number;
  movedBy: string;
  question?: Question;
  pendingSync?: boolean;
  localOnly?: boolean;
}

export function readMovedQuestionRecords(): Record<string, MovedQuestionRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(QUESTION_MOVES_KEY) || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function saveMovedQuestionRecords(records: Record<string, MovedQuestionRecord>): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(QUESTION_MOVES_KEY, JSON.stringify(records));
}

export function replaceRemoteQuestionMoveRecords(remote: MovedQuestionRecord[]): void {
  const local = readMovedQuestionRecords();
  const pendingLocal = Object.values(local).filter(record => record.pendingSync || record.localOnly);
  const merged: Record<string, MovedQuestionRecord> = {};
  for (const record of remote) merged[record.questionId] = record;
  for (const record of pendingLocal) merged[record.questionId] = record;
  saveMovedQuestionRecords(merged);
}

export function getMovedQuestionPayloads(): Question[] {
  return Object.values(readMovedQuestionRecords())
    .flatMap(record => record.question ? [record.question] : []);
}

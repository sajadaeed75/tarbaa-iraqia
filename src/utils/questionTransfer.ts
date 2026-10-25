import type { AppUser, Question } from '../types/game';
import { INITIAL_CATEGORIES } from '../data/categories';
import { canMoveQuestions, getFirebaseAuthOrNull, isFirebaseConfigured } from './auth';
import { moveQuestionInFirebase } from './adminApi';
import {
  getCustomQuestions,
  saveCustomQuestions,
} from './storage';
import { getDeletedCategoryIds, getStoredCategories, saveStoredCategories } from './categoryLibrary';
import {
  getMovedQuestionPayloads,
  readMovedQuestionRecords,
  replaceRemoteQuestionMoveRecords,
  saveMovedQuestionRecords,
  type MovedQuestionRecord,
} from './questionMoveStorage';

let stockQuestionsProvider: (() => Question[]) | null = null;

export function setStockQuestionsProvider(provider: () => Question[]): void {
  stockQuestionsProvider = provider;
}

export type { MovedQuestionRecord };

export function readMovedQuestionOverrides(): Record<string, MovedQuestionRecord> {
  return readMovedQuestionRecords();
}

export function saveMovedQuestionOverrides(overrides: Record<string, MovedQuestionRecord>): void {
  saveMovedQuestionRecords(overrides);
}

export interface MoveQuestionResult {
  success: boolean;
  synchronized: boolean;
  question: Question;
  sourceCategoryId: string;
  targetCategoryId: string;
}

function isRetryableNetworkError(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code ?? '';
  return ['unavailable', 'deadline-exceeded', 'network-request-failed', 'functions/unavailable']
    .some(part => code.includes(part));
}

function knownCategoryIds(): Set<string> {
  return new Set([
    ...INITIAL_CATEGORIES.map(category => category.id),
    ...getStoredCategories().map(category => category.id),
  ]);
}

function findQuestion(questionId: string): {
  question: Question;
  sourceCategoryId: string;
  customIndex: number;
  storedCategoryId?: string;
} | null {
  const overrides = readMovedQuestionOverrides();
  const custom = getCustomQuestions();
  const customIndex = custom.findIndex(question => question.id === questionId);
  if (customIndex >= 0) {
    const question = custom[customIndex];
    return {
      question: {
        ...question,
        categoryId: overrides[questionId]?.targetCategoryId ?? question.categoryId,
      },
      sourceCategoryId: overrides[questionId]?.targetCategoryId ?? question.categoryId,
      customIndex,
    };
  }

  const storedCategories = getStoredCategories();
  for (const category of storedCategories) {
    const question = category.questions?.find(item => item.id === questionId);
    if (question) {
      return {
        question: { ...question, categoryId: category.id },
        sourceCategoryId: overrides[questionId]?.targetCategoryId ?? category.id,
        customIndex: -1,
        storedCategoryId: category.id,
      };
    }
  }

  const stockQuestion = stockQuestionsProvider?.().find(question => question.id === questionId);
  const movedQuestion = overrides[questionId]?.question;
  if (movedQuestion) {
    return {
      question: movedQuestion,
      sourceCategoryId: overrides[questionId].targetCategoryId,
      customIndex: -1,
    };
  }
  if (stockQuestion) {
    return {
      question: {
        ...stockQuestion,
        categoryId: overrides[questionId]?.targetCategoryId ?? stockQuestion.categoryId,
      },
      sourceCategoryId: overrides[questionId]?.targetCategoryId ?? stockQuestion.categoryId,
      customIndex: -1,
    };
  }
  return null;
}

function persistLocalMove(
  question: Question,
  sourceCategoryId: string,
  targetCategoryId: string,
  customIndex: number,
  storedCategoryId: string | undefined,
  pendingSync: boolean,
  localOnly: boolean,
  movedBy: string
): Question {
  const movedQuestion: Question = {
    ...question,
    categoryId: targetCategoryId,
    boardCategoryId: targetCategoryId,
  };
  const oldCustomQuestions = getCustomQuestions();
  const oldStoredCategories = getStoredCategories();
  const nextCustomQuestions = [...oldCustomQuestions];
  const nextStoredCategories = oldStoredCategories.map(category => ({
    ...category,
    questions: [...category.questions],
  }));

  if (customIndex >= 0) {
    const index = nextCustomQuestions.findIndex(item => item.id === question.id);
    if (index < 0) throw new Error('تغير السؤال أثناء النقل. أعد تحميل بنك الأسئلة.');
    nextCustomQuestions[index] = movedQuestion;
  } else if (storedCategoryId) {
    const source = nextStoredCategories.find(category => category.id === storedCategoryId);
    if (!source) throw new Error('تعذر العثور على الفئة المصدر في التخزين الحالي.');
    source.questions = source.questions.filter(item => item.id !== question.id);
    source.updatedAt = Date.now();

    const target = nextStoredCategories.find(category => category.id === targetCategoryId);
    if (target) {
      if (target.questions.some(item => item.id === question.id)) {
        throw new Error('السؤال موجود مسبقاً في الفئة الهدف.');
      }
      target.questions.push(movedQuestion);
      target.updatedAt = Date.now();
    }
  } else {
    const target = nextStoredCategories.find(category => category.id === targetCategoryId);
    if (target && !target.questions.some(item => item.id === question.id)) {
      target.questions.push(movedQuestion);
      target.updatedAt = Date.now();
    }
  }

  try {
    if (customIndex >= 0) saveCustomQuestions(nextCustomQuestions);
    if (storedCategoryId || nextStoredCategories.some(category => category.id === targetCategoryId)) {
      saveStoredCategories(nextStoredCategories);
    }
  } catch (error) {
    if (customIndex >= 0) saveCustomQuestions(oldCustomQuestions);
    saveStoredCategories(oldStoredCategories);
    throw error;
  }

  const overrides = readMovedQuestionOverrides();
  overrides[question.id] = {
    questionId: question.id,
    sourceCategoryId,
    targetCategoryId,
    movedAt: Date.now(),
    movedBy,
    question: movedQuestion,
    pendingSync,
    localOnly,
  };
  saveMovedQuestionOverrides(overrides);
  return movedQuestion;
}

export async function moveQuestion(
  currentUser: AppUser | null,
  questionId: string,
  targetCategoryId: string
): Promise<MoveQuestionResult> {
  const actor = currentUser;
  if (!actor || !canMoveQuestions(actor)) {
    throw new Error('صلاحية مرفوضة: نقل الأسئلة يتطلب صلاحية نقل معتمدة من السوبر أدمن.');
  }
  if (!targetCategoryId || !knownCategoryIds().has(targetCategoryId)) {
    throw new Error('الفئة الهدف غير موجودة أو غير متاحة.');
  }

  const found = findQuestion(questionId);
  if (!found) throw new Error('السؤال المطلوب نقله غير موجود في قاعدة الأسئلة.');
  if (found.sourceCategoryId === targetCategoryId) {
    throw new Error('السؤال موجود بالفعل في الفئة المحددة.');
  }
  if (getDeletedCategoryIds().has(targetCategoryId)) {
    throw new Error('لا يمكن نقل سؤال إلى فئة محذوفة.');
  }

  const targetRecord = getStoredCategories().find(category => category.id === targetCategoryId);
  if (targetRecord?.questions.some(question => question.id === questionId)) {
    throw new Error('السؤال موجود مسبقاً في الفئة الهدف.');
  }

  let synchronized = false;
  let pendingSync = false;
  const firebaseUser = getFirebaseAuthOrNull()?.currentUser;
  const isLocalCustomQuestion = found.customIndex >= 0;
  if (isFirebaseConfigured() && firebaseUser?.uid === actor.id && !isLocalCustomQuestion) {
    try {
      await moveQuestionInFirebase(currentUser, found.question, found.sourceCategoryId, targetCategoryId);
      synchronized = true;
    } catch (error) {
      if (!isRetryableNetworkError(error)) throw error;
      pendingSync = true;
    }
  }

  const movedQuestion = persistLocalMove(
    found.question,
    found.sourceCategoryId,
    targetCategoryId,
    found.customIndex,
    found.storedCategoryId,
    pendingSync,
    !synchronized && !pendingSync,
    actor.email || actor.id
  );

  return {
    success: true,
    synchronized,
    question: movedQuestion,
    sourceCategoryId: found.sourceCategoryId,
    targetCategoryId,
  };
}

export async function syncPendingQuestionMoves(user: AppUser | null): Promise<void> {
  if (!user || !canMoveQuestions(user)) return;
  const pending = Object.values(readMovedQuestionOverrides()).filter(record => record.pendingSync);
  for (const record of pending) {
    if (!record.question) continue;
    try {
      await moveQuestionInFirebase(
        user,
        record.question,
        record.sourceCategoryId,
        record.targetCategoryId
      );
      const latest = readMovedQuestionOverrides();
      const current = latest[record.questionId];
      if (current?.pendingSync) {
        latest[record.questionId] = { ...current, pendingSync: false, localOnly: false };
        saveMovedQuestionOverrides(latest);
      }
    } catch (error) {
      if (!isRetryableNetworkError(error)) {
        console.error(`تعذر مزامنة نقل السؤال ${record.questionId}:`, error);
      }
      throw error;
    }
  }
}

export function updateRemoteQuestionMoves(records: MovedQuestionRecord[]): void {
  replaceRemoteQuestionMoveRecords(records);
}

export function getMovedQuestions(): Question[] {
  return getMovedQuestionPayloads();
}

export function applyQuestionMoves(questions: Question[]): Question[] {
  const overrides = readMovedQuestionOverrides();
  if (Object.keys(overrides).length === 0) return questions;

  const moved = questions.map(question => {
    const move = overrides[question.id];
    if (move?.targetCategoryId) {
      return {
        ...question,
        categoryId: move.targetCategoryId,
        boardCategoryId: move.targetCategoryId,
      };
    }
    return question;
  });
  const presentIds = new Set(moved.map(question => question.id));
  return [
    ...moved,
    ...getMovedQuestions().filter(question => !presentIds.has(question.id)),
  ];
}

import { ActiveMatch, MatchHistoryItem, Question } from '../types/game'
import { INITIAL_QUESTIONS } from '../data/questions';
import {
  CURRENT_POINT_SCALE_VERSION,
  migrateLegacyQuestion,
  migrateLegacyPointValue,
  normalizeQuestionDifficulty,
} from './questionDifficulty';
import { applyQuestionMoves } from './questionTransfer';

const CUSTOM_QUESTIONS_KEY = 'tarabba_custom_questions_v1';
const ACTIVE_MATCH_KEY = 'tarabba_active_match_v1';
const MATCH_HISTORY_KEY = 'tarabba_match_history_v1';
const CUSTOM_QUESTIONS_POINT_SCALE_KEY = 'tarabba_custom_questions_point_scale';

export function getCustomQuestions(): Question[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_QUESTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const scaleVersion = Number(window.localStorage.getItem(CUSTOM_QUESTIONS_POINT_SCALE_KEY) || 1);
    const questions = parsed.map((question: Question) => scaleVersion < CURRENT_POINT_SCALE_VERSION
      ? migrateLegacyQuestion(question)
      : normalizeQuestionDifficulty(question));
    if (scaleVersion < CURRENT_POINT_SCALE_VERSION) {
      window.localStorage.setItem(CUSTOM_QUESTIONS_KEY, JSON.stringify(questions));
      window.localStorage.setItem(CUSTOM_QUESTIONS_POINT_SCALE_KEY, String(CURRENT_POINT_SCALE_VERSION));
    }
    return questions;
  } catch {
    return [];
  }
}

export function saveCustomQuestions(questions: Question[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CUSTOM_QUESTIONS_KEY, JSON.stringify(questions));
    window.localStorage.setItem(CUSTOM_QUESTIONS_POINT_SCALE_KEY, String(CURRENT_POINT_SCALE_VERSION));
  } catch (err) {
    console.error('Failed to save custom questions', err);
  }
}

export function addCustomQuestion(q: Omit<Question, 'id'>): Question {
  const custom = getCustomQuestions();
  const newQ: Question = {
    ...normalizeQuestionDifficulty(q),
    id: `custom-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    isCustom: true,
  };
  custom.unshift(newQ);
  saveCustomQuestions(custom);
  return newQ;
}

export function deleteCustomQuestion(id: string) {
  const custom = getCustomQuestions().filter(q => q.id !== id);
  saveCustomQuestions(custom);
}

export function deleteCustomQuestionsForCategory(categoryId: string): number {
  const custom = getCustomQuestions();
  const remaining = custom.filter(q => q.categoryId !== categoryId);
  const removedCount = custom.length - remaining.length;
  if (removedCount > 0) {
    saveCustomQuestions(remaining);
  }
  return removedCount;
}

export function getAllQuestions(): Question[] {
  const custom = getCustomQuestions();
  const combined = [...INITIAL_QUESTIONS, ...custom];
  return applyQuestionMoves(combined);
}

export function getActiveMatch(): ActiveMatch | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(ACTIVE_MATCH_KEY);
    if (!raw) return null;
    const match = JSON.parse(raw) as Omit<ActiveMatch, 'playedQuestions'> & {
      hintedQuestionIds?: string[];
      playedQuestions: (ActiveMatch['playedQuestions'][number] & { hintUsed?: boolean })[];
    };
    if ((match.pointsVersion ?? 1) < CURRENT_POINT_SCALE_VERSION) {
      match.playedQuestions = match.playedQuestions.map(record => ({
        ...record,
        points: migrateLegacyPointValue(record.points),
      }));
      match.activeQuestion = match.activeQuestion
        ? migrateLegacyQuestion(match.activeQuestion)
        : null;
      match.pointsVersion = CURRENT_POINT_SCALE_VERSION;
      localStorage.setItem(ACTIVE_MATCH_KEY, JSON.stringify(match));
    }
    delete match.hintedQuestionIds;
    match.playedQuestions?.forEach(record => delete record.hintUsed);
    return match;
  } catch {
    return null;
  }
}

export function saveActiveMatch(match: ActiveMatch | null) {
  if (typeof window === 'undefined') return;
  try {
    if (!match) {
      localStorage.removeItem(ACTIVE_MATCH_KEY);
    } else {
      localStorage.setItem(ACTIVE_MATCH_KEY, JSON.stringify(match));
    }
  } catch (err) {
    console.error('Failed to save active match', err);
  }
}

export function getMatchHistory(): MatchHistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(MATCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMatchToHistory(match: ActiveMatch) {
  if (typeof window === 'undefined') return;
  try {
    const history = getMatchHistory();
    const winner = [...match.teams].sort((a, b) => b.score - a.score)[0];
    const item: MatchHistoryItem = {
      id: match.id || `match-${Date.now()}`,
      date: new Date().toLocaleDateString('ar-IQ', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      teams: match.teams.map(t => ({ name: t.name, score: t.score, color: t.color })),
      winnerName: winner ? winner.name : 'تعادل',
      winnerScore: winner ? winner.score : 0,
      totalQuestions: match.playedQuestions.length,
    };
    history.unshift(item);
    if (history.length > 30) history.pop();
    localStorage.setItem(MATCH_HISTORY_KEY, JSON.stringify(history));
  } catch (err) {
    console.error('Failed to save match to history', err);
  }
}

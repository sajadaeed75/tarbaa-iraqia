import type { Question } from '../types/game';

export function sanitizeQuestionText(questionText?: string, answerText?: string): string {
  let text = (questionText ?? '').trim();
  if (!text) return '';

  const answer = (answerText ?? '').trim();
  const candidate = text
    .replace(/^\s*(?:[\u2000-\u206F\u2E00-\u2E7F\\'\"\(\)\[\]\{\}]+\s*)+/, '')
    .replace(/^\s*[-–—:]+\s*/, '');

  if (/^(?:الإجابة|الجواب)\s*(?:الصحيحة|المعتمدة)?\s*[:：]/i.test(candidate)) {
    text = candidate.replace(/^(?:الإجابة|الجواب)\s*(?:الصحيحة|المعتمدة)?\s*[:：]\s*/i, '').trim();
  }

  if (answer && text.includes(answer)) {
    const answerIndex = text.indexOf(answer);
    if (answerIndex > 0) {
      const shortened = text.slice(0, answerIndex).trim();
      if (shortened.length > 0 && shortened.length < text.length) {
        text = shortened.replace(/[\s\-–—:،;]+$/, '').trim();
      }
    }
  }

  return text.trim();
}

export function sanitizeAnswerText(answerText?: string, explanationText?: string): string {
  let text = (answerText ?? '').trim();
  if (!text) return '';

  if (text === (explanationText ?? '').trim()) {
    return text;
  }

  text = text
    .replace(/^\s*(?:الإجابة|الجواب)\s*(?:الصحيحة|المعتمدة)?\s*[:：]\s*/i, '')
    .replace(/^\s*(?:answer|solution)\s*[:：]\s*/i, '')
    .replace(/^\s*(?:في\s+الجواب\s*[:：]|The\s+answer\s+is\s*[:：])\s*/i, '')
    .trim();

  return text;
}

export function sanitizeExplanationText(explanationText?: string, answerText?: string): string {
  let text = (explanationText ?? '').trim();
  if (!text) return '';

  const answer = (answerText ?? '').trim();
  if (answer && text === answer) {
    return '';
  }

  text = text
    .replace(/^\s*(?:شرح(?:\s+الإجابة)?|معلومة\s+توثيقية|explanation|explain|note)\s*[:：]\s*/i, '')
    .replace(/^\s*(?:الشرح\s*[:：]|The\s+explanation\s+is\s*[:：])\s*/i, '')
    .trim();

  return text;
}

export function getQuestionPresentation(question: Pick<Question, 'question' | 'answer' | 'explanation'>) {
  return {
    questionText: sanitizeQuestionText(question.question, question.answer),
    answerText: sanitizeAnswerText(question.answer, question.explanation),
    explanationText: sanitizeExplanationText(question.explanation, question.answer),
  };
}

import test from 'node:test';
import assert from 'node:assert';
import { getDifficultyTierForPoints, QUESTION_POINT_VALUES } from '../src/utils/questionDifficulty.ts';
import { getCorrectQuestionPoints, getStealQuestionPoints } from '../src/utils/scoring.ts';

test('QUESTION_POINT_VALUES has standard 5 tiers', () => {
  assert.deepStrictEqual(QUESTION_POINT_VALUES, [100, 200, 400, 600, 1000]);
});

test('getDifficultyTierForPoints returns correct tiers', () => {
  assert.strictEqual(getDifficultyTierForPoints(100), 'very_easy');
  assert.strictEqual(getDifficultyTierForPoints(200), 'easy');
  assert.strictEqual(getDifficultyTierForPoints(400), 'medium');
  assert.strictEqual(getDifficultyTierForPoints(600), 'hard');
  assert.strictEqual(getDifficultyTierForPoints(1000), 'very_hard');
});

test('scoring handles double points and stealing', () => {
  assert.strictEqual(getCorrectQuestionPoints(400, false), 400);
  assert.strictEqual(getCorrectQuestionPoints(400, true), 800);
  assert.strictEqual(getStealQuestionPoints(400), 400);
});

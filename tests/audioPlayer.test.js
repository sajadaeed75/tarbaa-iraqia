import test from 'node:test';
import assert from 'node:assert';
import { SOUND_CUES, isValidYoutubeId, formatAudioSeconds, computeAudioDuration } from '../src/utils/audio.ts';

test('SOUND_CUES has all required cue keys', () => {
  const required = ['click', 'select', 'timerTick', 'hurry', 'timeout', 'correct', 'wrong', 'steal', 'double', 'victory'];
  for (const key of required) {
    assert.ok(SOUND_CUES[key], `Missing sound cue: ${key}`);
    assert.ok(Array.isArray(SOUND_CUES[key]), `Sound cue ${key} must be an array`);
  }
});

test('isValidYoutubeId validates YouTube IDs', () => {
  assert.strictEqual(isValidYoutubeId('dQw4w9WgXcQ'), true);
  assert.strictEqual(isValidYoutubeId('short'), false);
  assert.strictEqual(isValidYoutubeId(null), false);
});

test('formatAudioSeconds formats time properly', () => {
  assert.strictEqual(formatAudioSeconds(65), '01:05');
  assert.strictEqual(formatAudioSeconds(0), '00:00');
  assert.strictEqual(formatAudioSeconds(599), '09:59');
});

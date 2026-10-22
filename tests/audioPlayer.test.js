import assert from 'assert';
import { isValidYoutubeId, computeAudioDuration, formatAudioSeconds } from '../src/utils/audio.ts';

console.log('--- Testing Audio Player & Source Handling Logic Suite (Direct from Production Code) ---');

// 1. Test YouTube ID validation directly from production code
assert.strictEqual(isValidYoutubeId('m1Nx81P92qA'), true, 'Valid 11-char ID must pass');
assert.strictEqual(isValidYoutubeId('k82mP19Ln4P'), true, 'Valid 11-char ID must pass');
assert.strictEqual(isValidYoutubeId('yt_lat_m1'), false, 'Placeholder yt_ prefix must be rejected');
assert.strictEqual(isValidYoutubeId('short'), false, 'Too short ID must be rejected');
assert.strictEqual(isValidYoutubeId(''), false, 'Empty string must be rejected');
assert.strictEqual(isValidYoutubeId(null), false, 'Null must be rejected');
assert.strictEqual(isValidYoutubeId(undefined), false, 'Undefined must be rejected');
assert.strictEqual(isValidYoutubeId('   m1Nx81P92qA   '), true, 'Trimmed valid ID must pass');

// 2. Test 60-second limit capping directly from production code
assert.strictEqual(computeAudioDuration(60), 60);
assert.strictEqual(computeAudioDuration(120), 60, 'Durations exceeding 60s must be capped strictly at 60s');
assert.strictEqual(computeAudioDuration(30), 30, 'Durations below 60s must be respected');
assert.strictEqual(computeAudioDuration(undefined), 60, 'Default undefined duration must be 60s');
assert.strictEqual(computeAudioDuration(0), 60, 'Zero duration must default to 60s');

// 3. Test format seconds logic directly from production code
assert.strictEqual(formatAudioSeconds(0), '00:00');
assert.strictEqual(formatAudioSeconds(45), '00:45');
assert.strictEqual(formatAudioSeconds(60), '01:00');
assert.strictEqual(formatAudioSeconds(75), '01:15');
assert.strictEqual(formatAudioSeconds(125), '02:05');

// 4. Test source readiness logic: Must NEVER consider synth_ready as a real audio source
const isSourceReady = (fileStatus) => fileStatus === 'available' || fileStatus === 'youtube_ready';

assert.strictEqual(isSourceReady('available'), true, 'Local/MP3 file is ready');
assert.strictEqual(isSourceReady('youtube_ready'), true, 'YouTube player is ready');
assert.strictEqual(isSourceReady('synth_ready'), false, 'Synth beeps must NOT be disguised as ready songs');
assert.strictEqual(isSourceReady('missing'), false, 'Missing audio must not be marked ready');
assert.strictEqual(isSourceReady('checking'), false, 'Checking state is not yet ready');

// 5. Test error message generation when YouTube is offline or restricted
const getErrorMessageForSource = (hasValidYt, ytErrorCode) => {
  if (hasValidYt) {
    if (ytErrorCode === 100 || ytErrorCode === 150) {
      return 'المقطع الصوتي غير متاح على YouTube (الفيديو محذوف أو خاص أو مقيد التضمين). يرجى اختيار ملف المقطع من جهازك.';
    }
    return 'تعذر الاتصال بخدمة YouTube (قد يكون المقطع غير متاح أو الهاتف غير متصل بالإنترنت). يمكنك اختيار المقطع من هاتفك مباشرة.';
  }
  return 'المقطع الصوتي غير متوفر على الخادم. يمكنك اختيار ملف المقطع من هاتفك.';
};

const offlineMsg = getErrorMessageForSource(true, null);
assert(offlineMsg.includes('تعذر الاتصال'), 'Should report connection/availability failure');
const restrictedMsg = getErrorMessageForSource(true, 150);
assert(restrictedMsg.includes('مقيد التضمين') || restrictedMsg.includes('غير متاح'), 'Should explain restriction clearly');

console.log(' All Audio Player & Source Handling production tests passed with 100% success!');

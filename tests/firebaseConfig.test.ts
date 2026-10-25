import test from 'node:test';
import assert from 'node:assert';
import { isFirebaseConfigured, getFirebaseConfigStatus, getEffectiveRole, ROLE_LABELS } from '../src/utils/auth.ts';

test('ROLE_LABELS maps all expected roles', () => {
  assert.ok(ROLE_LABELS.player);
  assert.ok(ROLE_LABELS.admin);
  assert.ok(ROLE_LABELS.private_category_creator);
});

test('getEffectiveRole returns player for null/unlisted users', () => {
  assert.strictEqual(getEffectiveRole(null), 'player');
  assert.strictEqual(getEffectiveRole('unknown@test.com'), 'player');
});

test('isFirebaseConfigured safely checks env', () => {
  const result = isFirebaseConfigured();
  assert.strictEqual(typeof result, 'boolean');
});

test('getFirebaseConfigStatus returns missing keys when unconfigured', () => {
  const status = getFirebaseConfigStatus();
  assert.strictEqual(typeof status.isConfigured, 'boolean');
  assert.strictEqual(status.projectId, 'tarbaa-iraqia');
  assert.ok(Array.isArray(status.missingKeys));
  if (!status.isConfigured) {
    assert.ok(status.missingKeys.includes('VITE_FIREBASE_API_KEY'));
  }
});


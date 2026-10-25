import test from 'node:test';
import assert from 'node:assert';

import type { AppUser, Question } from '../src/types/game.ts';
import {
  isSuperAdmin,
  isAdmin,
  canManageSystem,
  canEditCategories,
  canCreateCategories,
  canDeleteCategories,
  canMoveQuestions,
  canManageQuestions,
  canCreatePrivateCategories,
  ROLE_LABELS,
} from '../src/utils/auth.ts';
import {
  registerOrUpdatePlayer,
  getRegisteredPlayersList,
  updatePlayerRole,
  updatePlayerPermissions,
  SUPER_ADMIN_PRIMARY_EMAIL,
  SUPER_ADMIN_PERMISSIONS,
  DEFAULT_ADMIN_PERMISSIONS,
  DEFAULT_PLAYER_PERMISSIONS,
} from '../src/utils/playerManagement.ts';
import {
  recordPermanentDeletedCategoryId,
  getPermanentDeletedCategoryIds,
  getDeletedCategoryIds,
  deleteCategory,
  getStoredCategories,
} from '../src/utils/categoryLibrary.ts';
import {
  moveQuestion,
  readMovedQuestionOverrides,
  applyQuestionMoves,
} from '../src/utils/questionTransfer.ts';
import {
  getCustomQuestions,
  saveCustomQuestions,
  getAllQuestions,
} from '../src/utils/storage.ts';

// Mock localStorage for node:test environment if needed
if (typeof window === 'undefined') {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
  };
  (globalThis as any).window = {
    localStorage: mockStorage,
  };
  (globalThis as any).localStorage = mockStorage;
}


const superAdminUser: AppUser = {
  id: 'super-admin-uid-123',
  email: SUPER_ADMIN_PRIMARY_EMAIL,
  displayName: 'مالك اللعبة',
  role: 'super_admin',
  permissions: SUPER_ADMIN_PERMISSIONS,
  provider: 'google',
  isEmailVerified: true,
  createdAt: Date.now(),
};

const adminUserWithoutMove: AppUser = {
  id: 'admin-uid-456',
  email: 'admin1@example.com',
  displayName: 'مسؤول 1',
  role: 'admin',
  permissions: {
    canCreateCategories: false,
    canEditCategories: true,
    canDeleteCategories: false,
    canMoveQuestions: false,
    canManageQuestions: true,
    canCreatePrivateCategories: false,
  },
  provider: 'google',
  isEmailVerified: true,
  createdAt: Date.now(),
};

const adminUserWithMove: AppUser = {
  id: 'admin-uid-789',
  email: 'admin2@example.com',
  displayName: 'مسؤول 2',
  role: 'admin',
  permissions: {
    canCreateCategories: true,
    canEditCategories: true,
    canDeleteCategories: true,
    canMoveQuestions: true,
    canManageQuestions: true,
    canCreatePrivateCategories: true,
  },
  provider: 'google',
  isEmailVerified: true,
  createdAt: Date.now(),
};

const regularPlayer: AppUser = {
  id: 'player-uid-101',
  email: 'player@example.com',
  displayName: 'لاعب عادي',
  role: 'player',
  permissions: DEFAULT_PLAYER_PERMISSIONS,
  provider: 'google',
  isEmailVerified: true,
  createdAt: Date.now(),
};

test('1. Super Admin role and security validation', () => {
  assert.strictEqual(isSuperAdmin(superAdminUser), true);
  assert.strictEqual(isAdmin(superAdminUser), true);
  assert.strictEqual(canEditCategories(superAdminUser), true);
  assert.strictEqual(canDeleteCategories(superAdminUser), true);
  assert.strictEqual(canMoveQuestions(superAdminUser), true);
  assert.strictEqual(canManageQuestions(superAdminUser), true);
  assert.strictEqual(canCreateCategories(superAdminUser), true);
  assert.strictEqual(isSuperAdmin({
    ...regularPlayer,
    email: SUPER_ADMIN_PRIMARY_EMAIL,
  }), false);

  // Super Admin cannot be demoted or stripped of permissions
  registerOrUpdatePlayer(superAdminUser);
  assert.throws(() => {
    updatePlayerRole(superAdminUser, superAdminUser.id, 'player');
  }, /لا يمكن تعديل أو تخفيض رتبة مالك اللعبة/);

  assert.throws(() => {
    updatePlayerPermissions(superAdminUser, superAdminUser.id, DEFAULT_PLAYER_PERMISSIONS);
  }, /حساب مالك اللعبة محمي/);
});

test('2. Regular Admin & Player cannot access Player Management', () => {
  assert.strictEqual(isSuperAdmin(adminUserWithoutMove), false);
  assert.strictEqual(isSuperAdmin(regularPlayer), false);

  // Calling getRegisteredPlayersList throws for non-super-admin
  assert.throws(() => {
    getRegisteredPlayersList(adminUserWithoutMove);
  }, /صلاحية مرفوضة/);

  assert.throws(() => {
    getRegisteredPlayersList(regularPlayer);
  }, /صلاحية مرفوضة/);

  // Calling updatePlayerRole throws for non-super-admin
  assert.throws(() => {
    updatePlayerRole(adminUserWithoutMove, regularPlayer.id, 'admin');
  }, /صلاحية مرفوضة/);
});

test('3. Super Admin can promote player to admin and update granular permissions', () => {
  registerOrUpdatePlayer(regularPlayer);
  const promoted = updatePlayerRole(superAdminUser, regularPlayer.id, 'admin');
  assert.strictEqual(promoted.role, 'admin');

  // Grant move questions to promoted admin
  const withMove = updatePlayerPermissions(superAdminUser, regularPlayer.id, {
    canCreateCategories: false,
    canEditCategories: true,
    canDeleteCategories: false,
    canMoveQuestions: true,
    canManageQuestions: true,
    canCreatePrivateCategories: false,
  });
  assert.strictEqual(withMove.permissions.canMoveQuestions, true);
  assert.strictEqual(withMove.permissions.canDeleteCategories, false);

  const revoked = updatePlayerPermissions(superAdminUser, regularPlayer.id, DEFAULT_ADMIN_PERMISSIONS);
  assert.strictEqual(revoked.permissions.canMoveQuestions, false);

  // Demote back to player
  const demoted = updatePlayerRole(superAdminUser, regularPlayer.id, 'player');
  assert.strictEqual(demoted.role, 'player');
  assert.strictEqual(demoted.permissions.canMoveQuestions, false);
});

test('4. Granular permissions enforcement', () => {
  // adminUserWithoutMove cannot move questions or delete categories
  assert.strictEqual(canMoveQuestions(adminUserWithoutMove), false);
  assert.strictEqual(canDeleteCategories(adminUserWithoutMove), false);
  assert.strictEqual(canEditCategories(adminUserWithoutMove), true);

  // adminUserWithMove has move and delete
  assert.strictEqual(canMoveQuestions(adminUserWithMove), true);
  assert.strictEqual(canDeleteCategories(adminUserWithMove), true);

  // Player has none
  assert.strictEqual(canMoveQuestions(regularPlayer), false);
  assert.strictEqual(canDeleteCategories(regularPlayer), false);
  assert.strictEqual(canEditCategories(regularPlayer), false);
  assert.strictEqual(canCreateCategories(adminUserWithoutMove), false);
});

test('5. Moving questions between categories - authorization and persistence', async () => {
  const customQ: Question = {
    id: 'test-custom-q-1',
    categoryId: 'iraq',
    subtopic: 'معالم',
    points: 200,
    difficulty: 'easy',
    question: 'ما هو النصب الشهير في ساحة التحرير؟',
    answer: 'نصب الحرية لجواد سليم',
    isCustom: true,
  };
  saveCustomQuestions([customQ]);

  // Regular admin without permission fails
  await assert.rejects(
    moveQuestion(adminUserWithoutMove, 'test-custom-q-1', 'history'),
    /صلاحية مرفوضة/
  );

  // Player fails
  await assert.rejects(
    moveQuestion(regularPlayer, 'test-custom-q-1', 'history'),
    /صلاحية مرفوضة/
  );

  // Authorized admin succeeds
  const result = await moveQuestion(adminUserWithMove, 'test-custom-q-1', 'history');
  assert.strictEqual(result.success, true);
  assert.strictEqual(result.targetCategoryId, 'history');
  assert.strictEqual(result.question.categoryId, 'history');

  // Verify in storage
  const stored = getCustomQuestions().find(q => q.id === 'test-custom-q-1');
  assert.strictEqual(stored?.categoryId, 'history');

  // Verify getAllQuestions applies move
  const allQ = getAllQuestions();
  const found = allQ.find(q => q.id === 'test-custom-q-1');
  assert.strictEqual(found?.categoryId, 'history');
});

test('6. deletion without a verified Firebase session does not alter local category data', async () => {
  const legacyCategoryId = 'legacy-category-old-layout';
  const currentCategoryId = 'custom-category-current-layout';
  const legacyQuestion: Question = {
    id: 'legacy-question-to-remove',
    categoryId: legacyCategoryId,
    subtopic: 'قديم',
    points: 100,
    difficulty: 'very_easy',
    question: 'سؤال قديم',
    answer: 'إجابة قديمة',
  };
  const unrelatedQuestion: Question = {
    id: 'question-in-unrelated-category',
    categoryId: 'iraq',
    subtopic: 'عام',
    points: 200,
    difficulty: 'easy',
    question: 'سؤال غير مرتبط',
    answer: 'إجابة غير مرتبطة',
  };
  window.localStorage.setItem('tarabba_custom_categories_v1', JSON.stringify([
    {
      categoryId: legacyCategoryId,
      title: 'فئة قديمة',
      ownerEmail: 'legacy-owner@example.com',
      questions: [legacyQuestion],
    },
    {
      id: currentCategoryId,
      name: 'فئة جديدة',
      description: '',
      accessType: 'community',
      status: 'published',
      createdBy: 'another-owner@example.com',
      createdByUid: 'another-owner-uid',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      questions: [],
    },
  ]));
  saveCustomQuestions([legacyQuestion, unrelatedQuestion]);
  const readPersistedCategories = () => JSON.parse(
    window.localStorage.getItem('tarabba_custom_categories_v1') || '[]'
  ) as Array<{ id: string; name: string }>;

  assert.strictEqual(getStoredCategories().some(category => category.id === legacyCategoryId), true);
  await assert.rejects(deleteCategory(legacyCategoryId, { user: superAdminUser }), /Firebase/);
  assert.strictEqual(getDeletedCategoryIds().has(legacyCategoryId), false);
  assert.strictEqual(readPersistedCategories().some(category => category.id === legacyCategoryId), true);
  assert.strictEqual(readPersistedCategories().some(category => category.id === currentCategoryId), true);
  assert.strictEqual(getStoredCategories().some(category => category.id === legacyCategoryId), true);
  assert.strictEqual(getCustomQuestions().some(question => question.id === 'legacy-question-to-remove'), true);
  assert.strictEqual(getCustomQuestions().some(question => question.id === unrelatedQuestion.id), true);
});

test('7. offline deletion does not claim success or remove local questions', async () => {
  const catIdToDelete = 'custom-test-cat-to-delete-1';

  // Add questions for this category
  const q1: Question = {
    id: 'orphan-q-1',
    categoryId: catIdToDelete,
    subtopic: 'تجربة',
    points: 100,
    difficulty: 'very_easy',
    question: 'سؤال تجريبي للحذف 1',
    answer: 'إجابة 1',
    isCustom: true,
  };
  const q2: Question = {
    id: 'orphan-q-2',
    categoryId: catIdToDelete,
    subtopic: 'تجربة',
    points: 400,
    difficulty: 'medium',
    question: 'سؤال تجريبي للحذف 2',
    answer: 'إجابة 2',
    isCustom: true,
  };
  const safeQ: Question = {
    id: 'safe-q-3',
    categoryId: 'iraq',
    subtopic: 'تراث',
    points: 100,
    difficulty: 'very_easy',
    question: 'سؤال آمن',
    answer: 'إجابة آمنة',
    isCustom: true,
  };
  saveCustomQuestions([q1, q2, safeQ]);

  // Attempt deletion by unauthorized player
  await assert.rejects(async () => {
    await deleteCategory(catIdToDelete, { user: regularPlayer });
  }, /Firebase/);

  await assert.rejects(
    deleteCategory(catIdToDelete, { user: superAdminUser }),
    /Firebase/
  );

  const permanentIds = getPermanentDeletedCategoryIds();
  assert.strictEqual(permanentIds.has(catIdToDelete), false);
  assert.strictEqual(getDeletedCategoryIds().has(catIdToDelete), false);
  const remainingQuestions = getCustomQuestions();
  assert.strictEqual(remainingQuestions.some(q => q.categoryId === catIdToDelete), true);
  assert.strictEqual(remainingQuestions.some(q => q.id === 'safe-q-3'), true);
});

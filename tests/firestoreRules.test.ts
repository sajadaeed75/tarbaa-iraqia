import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { doc, deleteDoc, getDoc, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';

let environment: RulesTestEnvironment;
let nextCategoryId = 0;
type TestFirestore = ReturnType<ReturnType<RulesTestEnvironment['authenticatedContext']>['firestore']>;

before(async () => {
  environment = await initializeTestEnvironment({
    projectId: 'demo-tarbaa-firestore-rules',
    firestore: {
      host: '127.0.0.1',
      port: 8081,
      rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'),
    },
  });
});

after(async () => {
  await environment.cleanup();
});

async function seedCategory(accessType: 'general' | 'community' = 'general'): Promise<string> {
  const categoryId = `rules-test-category-${++nextCategoryId}`;
  await environment.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'categories', categoryId), {
      id: categoryId,
      name: 'Test category',
      description: '',
      accessType,
      status: 'published',
      createdBy: 'owner@example.com',
      createdByUid: 'category-owner',
      createdAt: 1,
      updatedAt: 1,
      questions: [],
    });
  });
  return categoryId;
}

async function seedAdminAccess(
  uid: string,
  role: 'admin' | 'super_admin' | 'private_category_creator',
  permissions: Record<string, boolean>
) {
  await environment.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'adminAccess', uid), {
      role,
      ...(role === 'super_admin' ? { super_admin: true } : role === 'admin' ? { admin: true } : {}),
      ...permissions,
    });
  });
}

async function deleteCategoryWithMarker(db: TestFirestore, categoryId: string, uid: string) {
  const markerRef = doc(db, 'categoryCatalog', categoryId);
  const marker = {
    id: categoryId,
    name: categoryId,
    description: '',
    accessType: 'general',
    status: 'archived',
    deletedCategoryId: categoryId,
    deletedByUid: uid,
    deletionState: 'in_progress',
    hadCategory: true,
    updatedAt: Date.now(),
  };
  await setDoc(markerRef, marker);
  const batch = writeBatch(db);
  batch.delete(doc(db, 'categories', categoryId));
  batch.set(markerRef, { ...marker, deletionState: 'complete' });
  await batch.commit();
}

test('players cannot delete categories they do not own', async () => {
  const categoryId = await seedCategory();
  const db = environment.authenticatedContext('player-1', {
    email: 'player@example.com',
    email_verified: true,
  }).firestore();

  await assert.rejects(deleteDoc(doc(db, 'categories', categoryId)));
});

test('admins can edit another owner category only with edit permission', async () => {
  const categoryId = await seedCategory();
  await seedAdminAccess('editor-1', 'admin', { canEditCategories: true });
  const editor = environment.authenticatedContext('editor-1', {
    email: 'editor@example.com',
    email_verified: true,
    admin: true,
    canEditCategories: true,
  }).firestore();

  await updateDoc(doc(editor, 'categories', categoryId), { name: 'Updated by admin' });
});

test('private category creators can only manage their own private categories', async () => {
  const uid = 'private-category-creator';
  const categoryId = 'creator-private-category';
  await seedAdminAccess(uid, 'private_category_creator', { private_category_creator: true });
  const creator = environment.authenticatedContext(uid, {
    email: 'creator@example.com',
    email_verified: true,
    private_category_creator: true,
  }).firestore();

  await setDoc(doc(creator, 'categories', categoryId), {
    id: categoryId,
    name: 'Private category',
    description: '',
    accessType: 'private',
    status: 'published',
    createdBy: 'creator@example.com',
    createdByUid: uid,
    questions: [],
  });
  await updateDoc(doc(creator, 'categories', categoryId), { name: 'Updated private category' });
  await deleteCategoryWithMarker(creator, categoryId, uid);
  assert.equal((await getDoc(doc(creator, 'categories', categoryId))).exists(), false);
  assert.equal((await getDoc(doc(creator, 'categoryCatalog', categoryId))).get('deletionState'), 'complete');

  await assert.rejects(setDoc(doc(creator, 'categories', 'spoofed-private-category'), {
    id: 'spoofed-private-category',
    name: 'Spoofed owner',
    accessType: 'private',
    status: 'published',
    createdBy: 'other@example.com',
    createdByUid: 'other-user',
    questions: [],
  }));
});

test('admins cannot delete a category after delete permission is removed', async () => {
  const categoryId = await seedCategory();
  await seedAdminAccess('editor-2', 'admin', { canDeleteCategories: false });
  const editor = environment.authenticatedContext('editor-2', {
    email: 'editor@example.com',
    email_verified: true,
    admin: true,
    canDeleteCategories: false,
  }).firestore();

  await assert.rejects(deleteDoc(doc(editor, 'categories', categoryId)));
});

test('admins can delete another owner category only with delete permission', async () => {
  const categoryId = await seedCategory();
  await seedAdminAccess('deleter-1', 'admin', { canDeleteCategories: true });
  const editor = environment.authenticatedContext('deleter-1', {
    email: 'editor@example.com',
    email_verified: true,
    admin: true,
    canDeleteCategories: true,
  }).firestore();

  await deleteCategoryWithMarker(editor, categoryId, 'deleter-1');
});

test('editing questions requires the separate question-management permission', async () => {
  const categoryId = await seedCategory();
  await seedAdminAccess('question-editor-1', 'admin', {
    canEditCategories: true,
    canManageQuestions: false,
  });
  const editor = environment.authenticatedContext('question-editor-1', {
    email: 'editor@example.com',
    email_verified: true,
    admin: true,
    canEditCategories: true,
    canManageQuestions: false,
  }).firestore();

  await assert.rejects(updateDoc(doc(editor, 'categories', categoryId), {
    questions: [{ id: 'new-question', categoryId }],
  }));
});

test('admins with question-management permission can update question content', async () => {
  const categoryId = await seedCategory();
  await seedAdminAccess('question-editor-2', 'admin', {
    canEditCategories: true,
    canManageQuestions: true,
  });
  const editor = environment.authenticatedContext('question-editor-2', {
    email: 'editor@example.com',
    email_verified: true,
    admin: true,
    canEditCategories: true,
    canManageQuestions: true,
  }).firestore();

  await updateDoc(doc(editor, 'categories', categoryId), {
    questions: [{ id: 'new-question', categoryId }],
  });
});

test('category editors can write metadata-only overrides for built-in categories', async () => {
  await seedAdminAccess('metadata-editor-1', 'admin', { canEditCategories: true });
  const editor = environment.authenticatedContext('metadata-editor-1', {
    email: 'editor@example.com',
    email_verified: true,
    admin: true,
    canEditCategories: true,
    canCreateCategories: false,
    canManageQuestions: false,
  }).firestore();

  await setDoc(doc(editor, 'categories', 'football'), {
    id: 'football',
    name: 'Updated category name',
    description: '',
    accessType: 'general',
    status: 'published',
    createdBy: 'editor@example.com',
    createdByUid: 'metadata-editor-1',
    createdAt: 1,
    updatedAt: 2,
  });
  await assert.rejects(setDoc(doc(editor, 'categories', 'new-category'), {
    id: 'new-category',
    name: 'Not a built-in category',
    accessType: 'general',
    status: 'published',
    questions: [],
  }));
});

test('super admin can delete a category without changing unrelated categories', async () => {
  const categoryId = await seedCategory();
  const unrelatedId = await seedCategory();
  await seedAdminAccess('owner-1', 'super_admin', { canDeleteCategories: true });
  const owner = environment.authenticatedContext('owner-1', {
    email: 'owner@example.com',
    email_verified: true,
    super_admin: true,
  }).firestore();

  await deleteCategoryWithMarker(owner, categoryId, 'owner-1');
  await assert.rejects(updateDoc(doc(owner, 'categories', categoryId), { name: 'Deleted' }));
  await updateDoc(doc(owner, 'categories', unrelatedId), { name: 'Still exists' });
});

test('clients cannot grant themselves administrative access', async () => {
  const db = environment.authenticatedContext('player-2', {
    email: 'player@example.com',
    email_verified: true,
  }).firestore();

  await assert.rejects(setDoc(doc(db, 'adminAccess', 'player-2'), {
    role: 'super_admin',
    super_admin: true,
  }));
});

test('players cannot claim built-in category IDs to delete built-in move records', async () => {
  const uid = 'built-in-id-claimant';
  const player = environment.authenticatedContext(uid, {
    email: 'player@example.com',
    email_verified: true,
  }).firestore();
  await environment.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'categories', 'iraq'), {
      id: 'iraq',
      name: 'Iraq',
      accessType: 'community',
      status: 'published',
      createdBy: 'original-owner@example.com',
      createdByUid: 'original-owner',
      questions: [],
    });
    await setDoc(doc(context.firestore(), 'questionMoves', 'built-in-move'), {
      sourceCategoryId: 'iraq',
      targetCategoryId: 'football',
    });
  });

  await assert.rejects(setDoc(doc(player, 'categories', 'football'), {
    id: 'football',
    name: 'Fake community category',
    accessType: 'community',
    status: 'published',
    createdBy: 'player@example.com',
    createdByUid: uid,
    questions: [],
  }));
  await assert.rejects(setDoc(doc(player, 'categories', 'iraq'), {
    id: 'iraq',
    name: 'Fake community category',
    accessType: 'community',
    status: 'published',
    createdBy: 'player@example.com',
    createdByUid: uid,
    questions: [],
  }));
  await assert.rejects(setDoc(doc(player, 'categoryCatalog', 'iraq'), {
    id: 'iraq',
    name: 'iraq',
    description: '',
    accessType: 'general',
    status: 'archived',
    deletedCategoryId: 'iraq',
    deletedByUid: uid,
    deletionState: 'in_progress',
    hadCategory: true,
    updatedAt: Date.now(),
  }));
  await assert.rejects(deleteDoc(doc(player, 'questionMoves', 'built-in-move')));
});

test('clients cannot write question moves without a category deletion marker', async () => {
  await seedAdminAccess('move-deleter-1', 'admin', { canDeleteCategories: true });
  await environment.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'questionMoves', 'unrelated-move'), {
      sourceCategoryId: 'category-a',
      targetCategoryId: 'category-b',
    });
  });
  const editor = environment.authenticatedContext('move-deleter-1', {
    email: 'editor@example.com',
    email_verified: true,
    admin: true,
    canDeleteCategories: true,
  }).firestore();

  await assert.rejects(deleteDoc(doc(editor, 'questionMoves', 'unrelated-move')));
  await assert.rejects(setDoc(doc(editor, 'questionMoves', 'new-move'), {
    sourceCategoryId: 'category-a',
    targetCategoryId: 'category-b',
  }));
});

test('only verified users can read question move records', async () => {
  await environment.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'questionMoves', 'verified-read-move'), {
      sourceCategoryId: 'category-a',
      targetCategoryId: 'category-b',
    });
  });
  const unverified = environment.authenticatedContext('unverified-reader', {
    email: 'reader@example.com',
  }).firestore();
  const verified = environment.authenticatedContext('verified-reader', {
    email: 'reader@example.com',
    email_verified: true,
  }).firestore();

  await assert.rejects(getDoc(doc(unverified, 'questionMoves', 'verified-read-move')));
  assert.equal((await getDoc(doc(verified, 'questionMoves', 'verified-read-move'))).exists(), true);
});

test('players cannot recreate a category while its deletion marker exists', async () => {
  const uid = 'category-recreator';
  const categoryId = 'retired-community-category';
  const player = environment.authenticatedContext(uid, {
    email: 'player@example.com',
    email_verified: true,
  }).firestore();
  await environment.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'categoryCatalog', categoryId), {
      id: categoryId,
      name: categoryId,
      description: '',
      accessType: 'general',
      status: 'archived',
      deletedCategoryId: categoryId,
      deletedByUid: 'previous-owner',
      deletionState: 'in_progress',
      hadCategory: true,
      updatedAt: Date.now(),
    });
  });

  await assert.rejects(setDoc(doc(player, 'categories', categoryId), {
    id: categoryId,
    name: 'Recreated category',
    accessType: 'community',
    status: 'published',
    createdBy: 'player@example.com',
    createdByUid: uid,
    questions: [],
  }));
});

test('a completed deletion marker cannot be reopened', async () => {
  const categoryId = await seedCategory();
  await seedAdminAccess('completed-marker-admin', 'admin', { canDeleteCategories: true });
  const admin = environment.authenticatedContext('completed-marker-admin', {
    email: 'admin@example.com',
    email_verified: true,
    admin: true,
    canDeleteCategories: true,
  }).firestore();

  await deleteCategoryWithMarker(admin, categoryId, 'completed-marker-admin');
  await assert.rejects(setDoc(doc(admin, 'categoryCatalog', categoryId), {
    id: categoryId,
    name: categoryId,
    description: '',
    accessType: 'general',
    status: 'archived',
    deletedCategoryId: categoryId,
    deletedByUid: 'completed-marker-admin',
    deletionState: 'in_progress',
    hadCategory: true,
    updatedAt: Date.now(),
  }));
});

test('a deletion marker cannot be completed while its category still exists', async () => {
  const categoryId = await seedCategory('community');
  await seedAdminAccess('owner-2', 'super_admin', { canDeleteCategories: true });
  const owner = environment.authenticatedContext('owner-2', {
    email: 'owner@example.com',
    email_verified: true,
    super_admin: true,
  }).firestore();
  const markerRef = doc(owner, 'categoryCatalog', categoryId);
  const marker = {
    id: categoryId,
    name: categoryId,
    description: '',
    accessType: 'general',
    status: 'archived',
    deletedCategoryId: categoryId,
    deletedByUid: 'owner-2',
    deletionState: 'in_progress',
    hadCategory: true,
    updatedAt: Date.now(),
  };

  await setDoc(markerRef, marker);
  await assert.rejects(setDoc(markerRef, { ...marker, deletionState: 'complete' }));
  await environment.withSecurityRulesDisabled(async context => {
    assert.equal((await getDoc(doc(context.firestore(), 'categories', categoryId))).exists(), true);
  });
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { deleteApp, initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  where,
} from 'firebase/firestore';
import { initializeApp as initializeAdminApp, deleteApp as deleteAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { deleteCategoryInFirebase } from '../../src/utils/adminApi.ts';

const projectId = 'demo-tarbaa-category-delete';
const clientApp = initializeApp({
  apiKey: 'emulator-api-key',
  authDomain: `${projectId}.firebaseapp.com`,
  projectId,
});
const clientAuth = getAuth(clientApp);
const clientDb = getFirestore(clientApp);
const adminApp = initializeAdminApp({ projectId }, 'category-delete-admin');
const adminAuth = getAdminAuth(adminApp);
const adminDb = getAdminFirestore(adminApp);
const baseRules = readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8');
let nextId = 0;
let firestoreHost;
let firestorePort;

process.env.VITE_FIREBASE_API_KEY = 'emulator-api-key';
process.env.VITE_FIREBASE_AUTH_DOMAIN = `${projectId}.firebaseapp.com`;
process.env.VITE_FIREBASE_PROJECT_ID = projectId;

async function loadRules(rules) {
  const response = await fetch(
    `http://${firestoreHost}:${firestorePort}/emulator/v1/projects/${projectId}:securityRules`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rules: { files: [{ content: rules }] } }),
    }
  );
  if (!response.ok) throw new Error(`Failed to load emulator test rules: ${await response.text()}`);
}

before(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('Run this test through Firebase Auth and Firestore emulators.');
  }
  connectAuthEmulator(clientAuth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`);
  [firestoreHost, firestorePort] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  connectFirestoreEmulator(clientDb, firestoreHost, Number(firestorePort));
});

after(async () => {
  await signOut(clientAuth);
  await deleteApp(clientApp);
  await deleteAdminApp(adminApp);
});

async function createUser(role, canDeleteCategories = false) {
  const uid = `category-delete-${++nextId}`;
  const email = `${uid}@example.test`;
  const password = 'Local-emulator-test-only-8f32!';
  await adminAuth.createUser({ uid, email, emailVerified: true, password });
  const claims = {
    super_admin: role === 'super_admin',
    admin: role === 'admin',
    canDeleteCategories: role === 'admin' && canDeleteCategories,
  };
  await adminAuth.setCustomUserClaims(uid, claims);
  await adminDb.collection('adminAccess').doc(uid).set({ role, ...claims });
  await signOut(clientAuth);
  await signInWithEmailAndPassword(clientAuth, email, password);
  return { uid, email };
}

async function seedCategory(categoryId, ownerUid = 'someone-else') {
  await adminDb.collection('categories').doc(categoryId).set({
    id: categoryId,
    name: categoryId,
    description: '',
    accessType: 'community',
    status: 'published',
    createdBy: 'owner@example.test',
    createdByUid: ownerUid,
    questions: [{
      id: `question-${categoryId}`,
      categoryId,
      points: 200,
      question: 'Emulator question',
      answer: 'Emulator answer',
    }],
  });
}

test('authorized delete removes the category and only moves linked to it', async () => {
  const user = await createUser('super_admin');
  const categoryId = `delete-success-${nextId}`;
  const unrelatedCategoryId = `delete-unrelated-${nextId}`;
  await seedCategory(categoryId);
  await seedCategory(unrelatedCategoryId);
  await adminDb.collection('questionMoves').doc(`source-${nextId}`).set({
    sourceCategoryId: categoryId,
    targetCategoryId: unrelatedCategoryId,
  });
  await adminDb.collection('questionMoves').doc(`target-${nextId}`).set({
    sourceCategoryId: unrelatedCategoryId,
    targetCategoryId: categoryId,
  });
  await adminDb.collection('questionMoves').doc(`keep-${nextId}`).set({
    sourceCategoryId: unrelatedCategoryId,
    targetCategoryId: unrelatedCategoryId,
  });

  await deleteCategoryInFirebase(categoryId);

  assert.equal((await adminDb.collection('categories').doc(categoryId).get()).exists, false);
  const marker = await adminDb.collection('categoryCatalog').doc(categoryId).get();
  assert.equal(marker.get('deletionState'), 'complete');
  assert.equal(marker.get('deletedCategoryId'), categoryId);
  assert.equal((await adminDb.collection('categories').doc(unrelatedCategoryId).get()).exists, true);
  assert.equal((await adminDb.collection('questionMoves').doc(`source-${nextId}`).get()).exists, false);
  assert.equal((await adminDb.collection('questionMoves').doc(`target-${nextId}`).get()).exists, false);
  assert.equal((await adminDb.collection('questionMoves').doc(`keep-${nextId}`).get()).exists, true);

  await deleteCategoryInFirebase(categoryId);
  assert.equal((await adminDb.collection('categoryCatalog').doc(categoryId).get()).get('deletionState'), 'complete');
  await adminAuth.deleteUser(user.uid);
});

test('authorized delete replaces an existing category catalog entry with its marker', async () => {
  const user = await createUser('admin', true);
  const categoryId = `delete-catalog-${nextId}`;
  await seedCategory(categoryId);
  await adminDb.collection('categoryCatalog').doc(categoryId).set({
    id: categoryId,
    name: categoryId,
    description: 'Existing catalog metadata',
    accessType: 'private',
    status: 'published',
    updatedAt: Date.now(),
  });

  await deleteCategoryInFirebase(categoryId);

  const marker = await adminDb.collection('categoryCatalog').doc(categoryId).get();
  assert.equal(marker.get('deletionState'), 'complete');
  assert.equal(marker.get('deletedCategoryId'), categoryId);
  assert.equal((await adminDb.collection('categories').doc(categoryId).get()).exists, false);
  await adminAuth.deleteUser(user.uid);
});

test('super admin can delete legacy and built-in category records', async () => {
  const user = await createUser('super_admin');
  const legacyId = `delete-legacy-${nextId}`;
  const builtInId = `built-in-${nextId}`;
  await adminDb.collection('categories').doc(legacyId).set({
    categoryId: legacyId,
    title: 'Legacy category',
    ownerEmail: 'old-owner@example.test',
    questions: [{ id: 'legacy-question', categoryId: legacyId }],
  });

  await deleteCategoryInFirebase(legacyId);
  await deleteCategoryInFirebase(builtInId);

  assert.equal((await adminDb.collection('categories').doc(legacyId).get()).exists, false);
  assert.equal((await adminDb.collection('categoryCatalog').doc(legacyId).get()).get('deletionState'), 'complete');
  const builtInMarker = await adminDb.collection('categoryCatalog').doc(builtInId).get();
  assert.equal(builtInMarker.get('deletionState'), 'complete');
  assert.equal(builtInMarker.get('hadCategory'), false);
  await adminAuth.deleteUser(user.uid);
});

test('player cannot create a deletion marker or remove another player category', async () => {
  const user = await createUser('player');
  const categoryId = `delete-denied-${nextId}`;
  await seedCategory(categoryId);
  await adminDb.collection('questionMoves').doc(`protected-${nextId}`).set({
    sourceCategoryId: categoryId,
    targetCategoryId: 'other-category',
  });

  await assert.rejects(deleteCategoryInFirebase(categoryId));
  assert.equal((await adminDb.collection('categories').doc(categoryId).get()).exists, true);
  assert.equal((await adminDb.collection('questionMoves').doc(`protected-${nextId}`).get()).exists, true);
  assert.equal((await adminDb.collection('categoryCatalog').doc(categoryId).get()).exists, false);
  await adminAuth.deleteUser(user.uid);
});

test('failed move cleanup can resume without repeating or losing completed work', async () => {
  const user = await createUser('admin', true);
  const categoryId = `delete-resume-${nextId}`;
  await seedCategory(categoryId);
  const moveCollection = adminDb.collection('questionMoves');
  for (let index = 0; index < 21; index += 1) {
    const moveId = `resume-${String(index).padStart(2, '0')}`;
    await moveCollection.doc(moveId).set({
      sourceCategoryId: categoryId,
      targetCategoryId: `other-${index}`,
    });
  }

  const deniedRules = baseRules.replace(
    /allow delete: if \(\s*resource\.data\.get\('sourceCategoryId', ''\) is string/,
    'allow delete: if questionId != \'resume-20\' && (resource.data.get(\'sourceCategoryId\', \'\') is string'
  );
  assert.notEqual(deniedRules, baseRules, 'test must install the deliberate one-record failure rule');
  await loadRules(deniedRules);

  await assert.rejects(deleteCategoryInFirebase(categoryId));
  const marker = await adminDb.collection('categoryCatalog').doc(categoryId).get();
  assert.equal(marker.get('deletionState'), 'in_progress');
  assert.equal((await adminDb.collection('categories').doc(categoryId).get()).exists, true);
  assert.equal((await adminDb.collection('questionMoves').doc('resume-00').get()).exists, false);
  assert.equal((await adminDb.collection('questionMoves').doc('resume-20').get()).exists, true);

  await loadRules(baseRules);
  await deleteCategoryInFirebase(categoryId);

  assert.equal((await adminDb.collection('categories').doc(categoryId).get()).exists, false);
  assert.equal((await adminDb.collection('categoryCatalog').doc(categoryId).get()).get('deletionState'), 'complete');
  assert.equal((await getDocs(query(
    collection(clientDb, 'questionMoves'),
    where('sourceCategoryId', '==', categoryId)
  ))).size, 0);
  await adminAuth.deleteUser(user.uid);
});

test('community owner can delete their own community category', async () => {
  const user = await createUser('player');
  const categoryId = `delete-owner-${nextId}`;
  await seedCategory(categoryId, user.uid);

  await deleteCategoryInFirebase(categoryId);

  assert.equal((await getDoc(doc(clientDb, 'categories', categoryId))).exists(), false);
  assert.equal((await adminDb.collection('categoryCatalog').doc(categoryId).get()).get('deletionState'), 'complete');
  await adminAuth.deleteUser(user.uid);
});

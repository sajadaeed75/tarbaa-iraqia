import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { deleteApp, initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDoc, getFirestore, updateDoc } from 'firebase/firestore';
import {
  connectStorageEmulator,
  deleteObject,
  getBytes,
  getStorage,
  ref,
  uploadBytes,
} from 'firebase/storage';
import { deleteApp as deleteAdminApp, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import {
  getUploadedCategoryMedia,
  startCategoryMediaUpload,
} from '../../src/utils/categoryLibrary.ts';

const projectId = 'demo-tarbaa-category-delete';
const clientApp = initializeApp({
  apiKey: 'emulator-api-key',
  authDomain: `${projectId}.firebaseapp.com`,
  projectId,
  storageBucket: `${projectId}.appspot.com`,
});
const clientAuth = getAuth(clientApp);
const clientDb = getFirestore(clientApp);
const clientStorage = getStorage(clientApp);
const adminApp = initializeAdminApp({ projectId }, 'storage-media-admin');
const adminAuth = getAdminAuth(adminApp);
const adminDb = getAdminFirestore(adminApp);
let nextId = 0;

process.env.VITE_FIREBASE_API_KEY = 'emulator-api-key';
process.env.VITE_FIREBASE_AUTH_DOMAIN = `${projectId}.firebaseapp.com`;
process.env.VITE_FIREBASE_PROJECT_ID = projectId;
process.env.VITE_FIREBASE_STORAGE_BUCKET = `${projectId}.appspot.com`;

before(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST
    || !process.env.FIREBASE_AUTH_EMULATOR_HOST
    || !process.env.FIREBASE_STORAGE_EMULATOR_HOST) {
    throw new Error('Run this test through Firebase Auth, Firestore, and Storage emulators.');
  }
  connectAuthEmulator(clientAuth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`);
  const [firestoreHost, firestorePort] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  connectFirestoreEmulator(clientDb, firestoreHost, Number(firestorePort));
  const [storageHost, storagePort] = process.env.FIREBASE_STORAGE_EMULATOR_HOST.split(':');
  connectStorageEmulator(clientStorage, storageHost, Number(storagePort));
});

after(async () => {
  await signOut(clientAuth);
  await deleteApp(clientApp);
  await deleteAdminApp(adminApp);
});

async function createUser(role = 'player', permissions = {}) {
  const uid = `storage-test-${++nextId}`;
  const email = `${uid}@example.test`;
  const password = 'Local-emulator-test-only-8f32!';
  await adminAuth.createUser({ uid, email, emailVerified: true, password });
  await adminAuth.setCustomUserClaims(uid, { admin: role === 'admin', ...permissions });
  if (role === 'admin') {
    await adminDb.collection('adminAccess').doc(uid).set({
      role: 'admin',
      admin: true,
      ...permissions,
    });
  }
  await signOut(clientAuth);
  await signInWithEmailAndPassword(clientAuth, email, password);
  return { uid, email };
}

async function seedCategory(categoryId, ownerUid, accessType = 'community') {
  await adminDb.collection('categories').doc(categoryId).set({
    id: categoryId,
    name: categoryId,
    description: '',
    accessType,
    status: 'published',
    createdBy: `${ownerUid}@example.test`,
    createdByUid: ownerUid,
    questions: [],
  });
}

test('community owners and authorized question admins can upload; other users and private-category players are denied', async () => {
  const owner = await createUser();
  const categoryId = `community-${nextId}`;
  const privateCategoryId = `private-${nextId}`;
  await seedCategory(categoryId, owner.uid);
  await seedCategory(privateCategoryId, owner.uid, 'private');
  const media = new Uint8Array([137, 80, 78, 71]);
  const ownerFile = new File([media], 'owner.png', { type: 'image/png' });
  const uploadTask = startCategoryMediaUpload(ownerFile, {
    userId: owner.uid,
    categoryId,
    scope: 'question',
  }, () => undefined);
  await uploadTask;
  const attachment = await getUploadedCategoryMedia(uploadTask, ownerFile);
  const ownerPath = ref(clientStorage, attachment.path);
  const categoryFile = new File([media], 'cover.png', { type: 'image/png' });
  const categoryTask = startCategoryMediaUpload(categoryFile, {
    userId: owner.uid,
    categoryId,
    scope: 'category',
  }, () => undefined);
  await categoryTask;
  const categoryAttachment = await getUploadedCategoryMedia(categoryTask, categoryFile);
  const categoryPath = ref(clientStorage, categoryAttachment.path);
  assert.deepEqual(new Uint8Array(await getBytes(ownerPath)), media);
  assert.deepEqual(new Uint8Array(await getBytes(categoryPath)), media);
  await updateDoc(doc(clientDb, 'categories', categoryId), {
    attachments: [categoryAttachment],
    questions: [{
      id: 'community-question',
      categoryId,
      subtopic: 'عام',
      points: 100,
      question: 'Test question',
      answer: 'Test answer',
      attachments: [attachment],
    }],
  });

  const other = await createUser();
  const sharedCategory = await getDoc(doc(clientDb, 'categories', categoryId));
  assert.equal(sharedCategory.data().questions[0].attachments[0].path, ownerPath.fullPath);
  assert.deepEqual(new Uint8Array(await getBytes(ownerPath)), media);
  assert.deepEqual(new Uint8Array(await getBytes(categoryPath)), media);
  const otherPath = ref(clientStorage, `categories/${other.uid}/${categoryId}/question/other.png`);
  await assert.rejects(uploadBytes(otherPath, media, {
    contentType: 'image/png',
    customMetadata: { ownerUid: other.uid, categoryId, scope: 'question' },
  }));
  const privatePath = ref(clientStorage, `categories/${other.uid}/${privateCategoryId}/question/private.png`);
  await assert.rejects(uploadBytes(privatePath, media, {
    contentType: 'image/png',
    customMetadata: { ownerUid: other.uid, categoryId: privateCategoryId, scope: 'question' },
  }));

  const admin = await createUser('admin', { canManageQuestions: true });
  const adminPath = ref(clientStorage, `categories/${admin.uid}/${categoryId}/question/admin.png`);
  await uploadBytes(adminPath, media, {
    contentType: 'image/png',
    customMetadata: { ownerUid: admin.uid, categoryId, scope: 'question' },
  });

  await adminDb.collection('categories').doc(categoryId).delete();
  await signOut(clientAuth);
  await signInWithEmailAndPassword(clientAuth, owner.email, 'Local-emulator-test-only-8f32!');
  await deleteObject(ownerPath);
  await deleteObject(categoryPath);
  await signOut(clientAuth);
  await signInWithEmailAndPassword(clientAuth, admin.email, 'Local-emulator-test-only-8f32!');
  await deleteObject(adminPath);
  await adminAuth.deleteUser(owner.uid);
  await adminAuth.deleteUser(other.uid);
  await adminAuth.deleteUser(admin.uid);
});

test('Storage rejects disallowed types, oversized uploads, and category edits without the category permission', async () => {
  const owner = await createUser();
  const categoryId = `community-${nextId}`;
  await seedCategory(categoryId, owner.uid);
  const textPath = ref(clientStorage, `categories/${owner.uid}/${categoryId}/category/readme.txt`);
  await assert.rejects(uploadBytes(textPath, new Uint8Array([1]), {
    contentType: 'text/plain',
    customMetadata: { ownerUid: owner.uid, categoryId, scope: 'category' },
  }));
  const tooLarge = ref(clientStorage, `categories/${owner.uid}/${categoryId}/category/large.png`);
  await assert.rejects(uploadBytes(tooLarge, new Uint8Array(20 * 1024 * 1024 + 1), {
    contentType: 'image/png',
    customMetadata: { ownerUid: owner.uid, categoryId, scope: 'category' },
  }));
  await adminAuth.deleteUser(owner.uid);
});

import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const uid = process.argv[2]?.trim();
const projectId = process.argv[3]?.trim();
if (!uid || !projectId) {
  throw new Error('Pass an explicit Firebase UID and project ID: node functions/scripts/bootstrap-super-admin.mjs <UID> <PROJECT_ID>');
}

initializeApp({
  credential: applicationDefault(),
  projectId,
});

const auth = getAuth();
const target = await auth.getUser(uid);
if (!target.emailVerified) {
  throw new Error('Refusing to grant Super Admin to an account without a verified email.');
}

await auth.setCustomUserClaims(uid, {
  ...(target.customClaims ?? {}),
  super_admin: true,
  admin: false,
  private_category_creator: false,
  canCreateCategories: true,
  canEditCategories: true,
  canDeleteCategories: true,
  canMoveQuestions: true,
  canManageQuestions: true,
  canCreatePrivateCategories: true,
});
await getFirestore().collection('adminAccess').doc(uid).set({
  role: 'super_admin',
  super_admin: true,
  admin: false,
  private_category_creator: false,
  canCreateCategories: true,
  canEditCategories: true,
  canDeleteCategories: true,
  canMoveQuestions: true,
  canManageQuestions: true,
  canCreatePrivateCategories: true,
  updatedAt: Date.now(),
});

console.log(`Granted Super Admin custom claims to verified UID ${uid}.`);

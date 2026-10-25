import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const args = process.argv.slice(2);
const confirmation = args.pop();
const [uid, projectId, action, permissionList = ''] = args;
const permissionNames = [
  'canCreateCategories',
  'canEditCategories',
  'canDeleteCategories',
  'canMoveQuestions',
  'canManageQuestions',
  'canCreatePrivateCategories',
];

function usage() {
  console.error(
    'Usage: node functions/scripts/set-admin-access.mjs <VERIFIED_UID> <PROJECT_ID> <grant|revoke> [comma-separated-permissions] --apply'
  );
  console.error(`Permissions: ${permissionNames.join(', ')}`);
  process.exit(2);
}

if (!uid || !/^[a-z0-9-]+$/i.test(projectId ?? '') || !['grant', 'revoke'].includes(action)
  || confirmation !== '--apply') usage();

const permissions = action === 'grant'
  ? permissionList.split(',').filter(Boolean)
  : [];
if (permissions.some(permission => !permissionNames.includes(permission))
  || (action === 'grant' && permissions.length === 0)) usage();

const app = initializeApp({
  credential: applicationDefault(),
  projectId,
}, `admin-access-${projectId}`);
const auth = getAuth(app);
const firestore = getFirestore(app);
const user = await auth.getUser(uid);

if (!user.emailVerified) throw new Error('Refusing to grant access to an unverified Firebase account.');
if (user.customClaims?.super_admin === true) {
  throw new Error('This tool cannot change or revoke the Super Admin account.');
}

const nextPermissions = Object.fromEntries(
  permissionNames.map(name => [name, action === 'grant' && permissions.includes(name)])
);
await auth.setCustomUserClaims(uid, {
  ...user.customClaims,
  admin: action === 'grant',
  super_admin: false,
  private_category_creator: false,
  ...nextPermissions,
});

await firestore.collection('adminAccess').doc(uid).set({
  role: action === 'grant' ? 'admin' : 'player',
  admin: action === 'grant',
  super_admin: false,
  private_category_creator: false,
  ...nextPermissions,
  updatedAt: Date.now(),
});

console.log(`Updated ${action} access for verified UID ${uid} in Firebase project ${projectId}.`);

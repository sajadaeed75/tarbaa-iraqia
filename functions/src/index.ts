import { initializeApp } from 'firebase-admin/app';
import { getAuth, type UserRecord } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';

initializeApp();

const auth = getAuth();
const firestore = getFirestore();
const FUNCTIONS_REGION = 'us-central1';
const permissionNames = [
  'canCreateCategories',
  'canEditCategories',
  'canDeleteCategories',
  'canMoveQuestions',
  'canManageQuestions',
  'canCreatePrivateCategories',
] as const;

type PermissionName = typeof permissionNames[number];
type Role = 'player' | 'admin' | 'private_category_creator';
type Permissions = Record<PermissionName, boolean>;

const noPermissions: Permissions = {
  canCreateCategories: false,
  canEditCategories: false,
  canDeleteCategories: false,
  canMoveQuestions: false,
  canManageQuestions: false,
  canCreatePrivateCategories: false,
};

async function requireSuperAdmin(request: CallableRequest<unknown>): Promise<void> {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'يجب تسجيل الدخول.');
  }
  const access = await firestore.collection('adminAccess').doc(request.auth.uid).get();
  if (request.auth.token.email_verified !== true
    || request.auth.token.super_admin !== true
    || access.get('role') !== 'super_admin') {
    throw new HttpsError('permission-denied', 'هذه العملية مخصصة للسوبر أدمن.');
  }
}

function isMap(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function normalizePermissions(value: unknown): Permissions {
  if (!isMap(value) || permissionNames.some(name => typeof value[name] !== 'boolean')) {
    throw new HttpsError('invalid-argument', 'يجب تحديد كل صلاحية بقيمة منطقية صحيحة.');
  }
  return Object.fromEntries(permissionNames.map(name => [name, value[name]])) as Permissions;
}

function roleClaims(role: Role, permissions = noPermissions): Record<string, boolean> {
  return {
    super_admin: false,
    admin: role === 'admin',
    private_category_creator: role === 'private_category_creator',
    ...Object.fromEntries(permissionNames.map(name => [name, role === 'admin' && permissions[name]])),
  };
}

async function applyRole(uid: string, role: Role, permissions = noPermissions): Promise<void> {
  const target = await auth.getUser(uid);
  const access = await firestore.collection('adminAccess').doc(uid).get();
  if (target.customClaims?.super_admin === true || access.get('role') === 'super_admin') {
    throw new HttpsError('failed-precondition', 'حساب السوبر أدمن محمي ولا يمكن تغيير دوره.');
  }
  const claims = {
    ...(target.customClaims ?? {}),
    ...roleClaims(role, permissions),
  };
  await auth.setCustomUserClaims(uid, claims);
  await firestore.collection('adminAccess').doc(uid).set({
    role,
    ...roleClaims(role, permissions),
    updatedAt: Date.now(),
  });
  await auth.revokeRefreshTokens(uid);
}

function roleOf(user: UserRecord): Role | 'super_admin' {
  if (user.customClaims?.super_admin === true) return 'super_admin';
  if (user.customClaims?.admin === true) return 'admin';
  if (user.customClaims?.private_category_creator === true) return 'private_category_creator';
  return 'player';
}

function permissionsOf(user: UserRecord): Permissions {
  return Object.fromEntries(permissionNames.map(name => [
    name,
    user.customClaims?.[name] === true,
  ])) as Permissions;
}

function playerRecord(user: UserRecord) {
  const role = roleOf(user);
  return {
    uid: user.uid,
    email: user.email ?? '',
    displayName: user.displayName ?? user.email ?? 'لاعب',
    ...(user.photoURL ? { photoURL: user.photoURL } : {}),
    role,
    permissions: role === 'admin' || role === 'super_admin' ? permissionsOf(user) : noPermissions,
    provider: user.providerData.some(provider => provider.providerId.includes('google'))
      ? 'google'
      : user.providerData.some(provider => provider.providerId.includes('facebook')) ? 'facebook' : 'local',
    isEmailVerified: user.emailVerified,
    createdAt: Date.parse(user.metadata.creationTime) || 0,
    lastLoginAt: Date.parse(user.metadata.lastSignInTime) || 0,
    isSuperAdminProtected: role === 'super_admin',
  };
}

export const listPlayers = onCall({ region: FUNCTIONS_REGION }, async request => {
  await requireSuperAdmin(request);
  const users = [];
  let pageToken: string | undefined;
  do {
    const page = await auth.listUsers(1000, pageToken);
    users.push(...page.users);
    pageToken = page.pageToken;
  } while (pageToken);
  return users.map(playerRecord);
});

export const setPlayerRole = onCall({ region: FUNCTIONS_REGION }, async request => {
  await requireSuperAdmin(request);
  const data = request.data;
  if (!isMap(data) || typeof data.uid !== 'string'
    || (data.role !== 'admin' && data.role !== 'player')) {
    throw new HttpsError('invalid-argument', 'معرّف المستخدم أو الدور غير صالح.');
  }
  const target = await auth.getUser(data.uid);
  if (data.role === 'admin' && !target.emailVerified) {
    throw new HttpsError('failed-precondition', 'يجب توثيق بريد الحساب قبل ترقيته إلى مسؤول.');
  }
  await applyRole(data.uid, data.role, noPermissions);
});

export const setPlayerPermissions = onCall({ region: FUNCTIONS_REGION }, async request => {
  await requireSuperAdmin(request);
  const data = request.data;
  if (!isMap(data) || typeof data.uid !== 'string') {
    throw new HttpsError('invalid-argument', 'معرّف المستخدم غير صالح.');
  }
  const permissions = normalizePermissions(data.permissions);
  const target = await auth.getUser(data.uid);
  const access = await firestore.collection('adminAccess').doc(data.uid).get();
  if (!target.emailVerified || target.customClaims?.admin !== true
    || target.customClaims?.super_admin === true || access.get('role') !== 'admin') {
    throw new HttpsError('failed-precondition', 'تُمنح الصلاحيات الدقيقة للمسؤولين فقط.');
  }
  await auth.setCustomUserClaims(data.uid, {
    ...(target.customClaims ?? {}),
    ...roleClaims('admin', permissions),
  });
  await firestore.collection('adminAccess').doc(data.uid).set({
    role: 'admin',
    ...roleClaims('admin', permissions),
    updatedAt: Date.now(),
  });
  await auth.revokeRefreshTokens(data.uid);
});

export const setAccountRole = onCall({ region: FUNCTIONS_REGION }, async request => {
  await requireSuperAdmin(request);
  const data = request.data;
  if (!isMap(data) || typeof data.email !== 'string'
    || !['admin', 'private_category_creator', 'player'].includes(String(data.role))) {
    throw new HttpsError('invalid-argument', 'البريد الإلكتروني أو الدور غير صالح.');
  }
  const email = data.email.trim().toLowerCase();
  let target: UserRecord;
  try {
    target = await auth.getUserByEmail(email);
  } catch {
    throw new HttpsError('not-found', 'لا يوجد حساب Firebase مسجل بهذا البريد الإلكتروني.');
  }
  if (!target.emailVerified) {
    throw new HttpsError('failed-precondition', 'يجب توثيق البريد الإلكتروني للحساب المستهدف.');
  }
  const role = data.role as Role;
  await applyRole(target.uid, role, noPermissions);
});

export const moveStoredQuestion = onCall({ region: FUNCTIONS_REGION }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'يجب تسجيل الدخول.');
  const uid = request.auth.uid;
  const claims = request.auth.token;
  if (claims.email_verified !== true) {
    throw new HttpsError('permission-denied', 'يجب توثيق البريد الإلكتروني لنقل الأسئلة.');
  }
  const access = await firestore.collection('adminAccess').doc(uid).get();
  const role = access.get('role');
  const isSuper = claims.super_admin === true && role === 'super_admin';
  const canMove = claims.admin === true && role === 'admin'
    && claims.canMoveQuestions === true && access.get('canMoveQuestions') === true;
  if (!isSuper && !canMove) {
    throw new HttpsError('permission-denied', 'نقل الأسئلة يتطلب صلاحية نقل موثوقة.');
  }

  const data = request.data;
  if (!isMap(data)) {
    throw new HttpsError('invalid-argument', 'بيانات نقل السؤال غير صالحة.');
  }
  const questionId = data.questionId;
  const sourceCategoryId = data.sourceCategoryId;
  const targetCategoryId = data.targetCategoryId;
  if (typeof questionId !== 'string' || typeof sourceCategoryId !== 'string'
    || typeof targetCategoryId !== 'string' || questionId.includes('/')
    || sourceCategoryId.includes('/') || targetCategoryId.includes('/')
    || sourceCategoryId === targetCategoryId) {
    throw new HttpsError('invalid-argument', 'بيانات نقل السؤال غير صالحة.');
  }

  const sourceRef = firestore.collection('categories').doc(sourceCategoryId);
  const targetRef = firestore.collection('categories').doc(targetCategoryId);
  const moveRef = firestore.collection('questionMoves').doc(questionId);
  const staticCategoryIds = new Set([
    'iraq', 'shia', 'football', 'sports', 'gaming_tech', 'movies_anime', 'anime',
    'science_nature', 'geography', 'history', 'culture', 'language', 'food', 'music',
    'nostalgia', 'daily_cars', 'riddles', 'special', 'kullshi_kallash',
  ]);

  await firestore.runTransaction(async transaction => {
    const [sourceSnapshot, targetSnapshot] = await Promise.all([
      transaction.get(sourceRef),
      transaction.get(targetRef),
    ]);
    const sourceCatalog = await transaction.get(firestore.collection('categoryCatalog').doc(sourceCategoryId));
    const targetCatalog = await transaction.get(firestore.collection('categoryCatalog').doc(targetCategoryId));
    const sourceIsStatic = staticCategoryIds.has(sourceCategoryId);
    const targetIsStatic = staticCategoryIds.has(targetCategoryId);
    if ((!sourceSnapshot.exists && !sourceIsStatic) || (!targetSnapshot.exists && !targetIsStatic)) {
      throw new HttpsError('not-found', 'لم يتم العثور على الفئة المصدر أو الهدف.');
    }
    if (sourceCatalog.get('status') === 'archived' || targetCatalog.get('status') === 'archived'
      || (sourceSnapshot.exists && sourceSnapshot.get('status') === 'archived')
      || (targetSnapshot.exists && targetSnapshot.get('status') === 'archived')) {
      throw new HttpsError('failed-precondition', 'لا يمكن نقل الأسئلة من فئة مؤرشفة أو إليها.');
    }

    const sourceQuestions = sourceSnapshot.exists && Array.isArray(sourceSnapshot.get('questions'))
      ? sourceSnapshot.get('questions') as Array<Record<string, unknown>>
      : [];
    const sourceQuestion = sourceQuestions.find(question => question.id === questionId);
    const targetQuestions = targetSnapshot.exists && Array.isArray(targetSnapshot.get('questions'))
      ? targetSnapshot.get('questions') as Array<Record<string, unknown>>
      : [];
    const previousMove = await transaction.get(moveRef);
    const alreadyInTarget = targetQuestions.find(question => question.id === questionId);
    if (!sourceQuestion && alreadyInTarget) {
      if (alreadyInTarget.categoryId === targetCategoryId) return;
      throw new HttpsError('already-exists', 'السؤال موجود مسبقاً في الفئة الهدف.');
    }
    if (!sourceQuestion && !sourceIsStatic) {
      throw new HttpsError('not-found', 'السؤال غير موجود في الفئة المصدر.');
    }

    const movedQuestion = sourceQuestion
      ? { ...sourceQuestion, categoryId: targetCategoryId, boardCategoryId: targetCategoryId }
      : isMap(data.question) && data.question.id === questionId
        ? { ...data.question, categoryId: targetCategoryId, boardCategoryId: targetCategoryId }
        : undefined;
    if (sourceSnapshot.exists && sourceQuestion) {
      transaction.update(sourceRef, {
        questions: sourceQuestions.filter(question => question.id !== questionId),
        updatedAt: Date.now(),
      });
    }
    if (targetSnapshot.exists && movedQuestion) {
      transaction.update(targetRef, {
        questions: [...targetQuestions, movedQuestion],
        updatedAt: Date.now(),
      });
    }
    if (!sourceQuestion || !sourceSnapshot.exists || !targetSnapshot.exists) {
      transaction.set(moveRef, {
        questionId,
        sourceCategoryId,
        targetCategoryId,
        ...(movedQuestion ? { question: movedQuestion } : {}),
        movedByUid: uid,
        movedAt: Date.now(),
      });
    } else if (previousMove.exists) {
      transaction.delete(moveRef);
    }
  });
});

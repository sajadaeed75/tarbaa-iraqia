import { getFunctions, httpsCallable } from 'firebase/functions';
import { getIdTokenResult } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { AdminPermissions, AppUser, Question } from '../types/game';
import {
  getFirebaseAuthOrNull,
  getFirebaseAppOrNull,
  isSuperAdmin,
  canMoveQuestions,
} from './auth';
import type { RegisteredPlayerRecord } from './playerManagement';

export const FIREBASE_FUNCTIONS_REGION = 'us-central1';
const categoryDeletionOperations = new Map<string, Promise<void>>();

function regionalFunctions(app: NonNullable<ReturnType<typeof getFirebaseAppOrNull>>) {
  return getFunctions(app, FIREBASE_FUNCTIONS_REGION);
}

export async function verifySuperAdminBackendAccess(user: AppUser): Promise<boolean> {
  if (!isSuperAdmin(user) || !user.isEmailVerified) return false;
  const firebaseUser = getFirebaseAuthOrNull()?.currentUser;
  const app = getFirebaseAppOrNull();
  if (!firebaseUser || firebaseUser.uid !== user.id || !app) return false;

  const token = await getIdTokenResult(firebaseUser, true);
  if (token.claims.super_admin !== true || token.claims.email_verified !== true) return false;
  const access = await getDoc(doc(getFirestore(app), 'adminAccess', firebaseUser.uid));
  return access.exists() && access.get('role') === 'super_admin'
    && access.get('super_admin') === true;
}

async function getSuperAdminFunctions(user: AppUser) {
  if (!isSuperAdmin(user)) {
    throw new Error('هذه العملية مخصصة للسوبر أدمن.');
  }

  const auth = getFirebaseAuthOrNull();
  const firebaseUser = auth?.currentUser;
  if (!firebaseUser || firebaseUser.uid !== user.id) {
    throw new Error('تعذر التحقق من جلسة Firebase الحالية. سجّل الدخول مجدداً.');
  }

  const token = await getIdTokenResult(firebaseUser, true);
  if (token.claims.super_admin !== true) {
    throw new Error('لا يحتوي حساب Firebase الحالي على مطالبة السوبر أدمن الموثوقة.');
  }

  const app = getFirebaseAppOrNull();
  if (!app) throw new Error('خدمات Firebase غير مهيأة.');
  return regionalFunctions(app);
}

export async function listFirebasePlayers(user: AppUser): Promise<RegisteredPlayerRecord[]> {
  const functions = await getSuperAdminFunctions(user);
  const listPlayers = httpsCallable<void, RegisteredPlayerRecord[]>(functions, 'listPlayers');
  const result = await listPlayers();
  return result.data;
}

export async function setFirebasePlayerRole(
  user: AppUser,
  uid: string,
  role: 'admin' | 'player'
): Promise<void> {
  const functions = await getSuperAdminFunctions(user);
  const setPlayerRole = httpsCallable<{ uid: string; role: 'admin' | 'player' }, void>(
    functions,
    'setPlayerRole'
  );
  await setPlayerRole({ uid, role });
}

export async function setFirebasePlayerPermissions(
  user: AppUser,
  uid: string,
  permissions: AdminPermissions
): Promise<void> {
  const functions = await getSuperAdminFunctions(user);
  const setPlayerPermissions = httpsCallable<
    { uid: string; permissions: AdminPermissions },
    void
  >(functions, 'setPlayerPermissions');
  await setPlayerPermissions({ uid, permissions });
}

export async function moveQuestionInFirebase(
  user: AppUser,
  question: Question,
  sourceCategoryId: string,
  targetCategoryId: string
): Promise<void> {
  if (!canMoveQuestions(user)) {
    throw new Error('صلاحية مرفوضة: لا تملك صلاحية نقل الأسئلة.');
  }
  const auth = getFirebaseAuthOrNull();
  const firebaseUser = auth?.currentUser;
  if (!firebaseUser || firebaseUser.uid !== user.id) {
    throw new Error('تعذر التحقق من جلسة Firebase الحالية. سجّل الدخول مجدداً.');
  }
  const token = await getIdTokenResult(firebaseUser, true);
  if (token.claims.super_admin !== true
    && !(token.claims.admin === true && token.claims.canMoveQuestions === true)) {
    throw new Error('لا يحتوي حساب Firebase الحالي على مطالبة نقل الأسئلة الموثوقة.');
  }
  const app = getFirebaseAppOrNull();
  if (!app) throw new Error('خدمات Firebase غير مهيأة.');
  const move = httpsCallable<
    {
      questionId: string;
      question: Question;
      sourceCategoryId: string;
      targetCategoryId: string;
    },
    void
  >(regionalFunctions(app), 'moveStoredQuestion');
  await move({
    questionId: question.id,
    question,
    sourceCategoryId,
    targetCategoryId,
  });
}

export async function deleteCategoryInFirebase(categoryId: string): Promise<void> {
  const normalizedId = categoryId.trim();
  if (!normalizedId || normalizedId.includes('/')) {
    throw new Error('معرّف الفئة غير صالح للحذف.');
  }
  const existingOperation = categoryDeletionOperations.get(normalizedId);
  if (existingOperation) return existingOperation;
  const operation = performCategoryDeletion(normalizedId);
  categoryDeletionOperations.set(normalizedId, operation);
  try {
    await operation;
  } finally {
    if (categoryDeletionOperations.get(normalizedId) === operation) {
      categoryDeletionOperations.delete(normalizedId);
    }
  }
}

async function performCategoryDeletion(normalizedId: string): Promise<void> {
  const auth = getFirebaseAuthOrNull();
  const firebaseUser = auth?.currentUser;
  if (!firebaseUser || !firebaseUser.emailVerified) {
    throw new Error('يجب تسجيل الدخول بحساب Firebase موثّق قبل حذف الفئة.');
  }
  const app = getFirebaseAppOrNull();
  if (!app) throw new Error('خدمات Firebase غير مهيأة.');
  const db = getFirestore(app);
  const categoryRef = doc(db, 'categories', normalizedId);
  const catalogRef = doc(db, 'categoryCatalog', normalizedId);
  const [categorySnapshot, catalogSnapshot] = await Promise.all([
    getDoc(categoryRef),
    getDoc(catalogRef),
  ]);
  const existingMarker = catalogSnapshot.data();

  if (existingMarker?.deletionState === 'complete'
    && existingMarker.deletedCategoryId === normalizedId) {
    if (categorySnapshot.exists()) {
      throw new Error('علامة حذف مكتملة موجودة لكن مستند الفئة ما زال موجوداً. أوقف العملية وراجع بيانات Firebase.');
    }
    return;
  }

  const sameInProgressDeletion = existingMarker?.deletionState === 'in_progress'
    && existingMarker.deletedCategoryId === normalizedId
    && existingMarker.deletedByUid === firebaseUser.uid;
  const deletionMarker = {
    id: normalizedId,
    name: normalizedId,
    description: '',
    accessType: 'general',
    status: 'archived',
    deletedCategoryId: normalizedId,
    deletedByUid: firebaseUser.uid,
    deletionState: 'in_progress',
    hadCategory: sameInProgressDeletion
      ? existingMarker.hadCategory === true
      : categorySnapshot.exists(),
    updatedAt: Date.now(),
  };
  await setDoc(catalogRef, deletionMarker);

  while (true) {
    const [sourceMoves, targetMoves] = await Promise.all([
      getDocs(query(
        collection(db, 'questionMoves'),
        where('sourceCategoryId', '==', normalizedId),
        limit(20)
      )),
      getDocs(query(
        collection(db, 'questionMoves'),
        where('targetCategoryId', '==', normalizedId),
        limit(20)
      )),
    ]);
    const moveRefs = [...new Map([...sourceMoves.docs, ...targetMoves.docs]
      .map(move => [move.ref.path, move.ref] as const)).values()];
    if (moveRefs.length === 0) break;

    for (let start = 0; start < moveRefs.length; start += 20) {
      const batch = writeBatch(db);
      moveRefs.slice(start, start + 20).forEach(moveRef => batch.delete(moveRef));
      await batch.commit();
    }
  }

  const finalize = writeBatch(db);
  if (deletionMarker.hadCategory) finalize.delete(categoryRef);
  finalize.set(catalogRef, {
    ...deletionMarker,
    deletionState: 'complete',
    updatedAt: Date.now(),
  });
  await finalize.commit();
}

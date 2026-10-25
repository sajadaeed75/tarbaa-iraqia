import { getApp, getApps, initializeApp } from 'firebase/app';
import { getIdTokenResult } from 'firebase/auth';
import { collection, doc, getDoc, getFirestore, onSnapshot, query, where, writeBatch } from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  getStorage,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import type { AppUser, Category, CategoryAccessType, CategoryMedia, Question } from '../types/game';
import { INITIAL_CATEGORIES } from '../data/categories';
import {
  canCreateCategories,
  canCreatePrivateCategories,
  canDeleteCategories,
  canEditCategories,
  canManageQuestions,
  getCurrentTrustedRole,
  getFirebaseAuthOrNull,
  getFirebaseConfig,
  isFirebaseConfigured,
  isSuperAdmin,
} from './auth';
import { deleteCustomQuestionsForCategory } from './storage';
import { replaceRemoteQuestionMoveRecords, type MovedQuestionRecord } from './questionMoveStorage';
import { deleteCategoryInFirebase } from './adminApi';
import { DEFAULT_PLAYER_PERMISSIONS } from './playerManagement';
import {
  CURRENT_POINT_SCALE_VERSION,
  isQuestionPointValue,
  migrateLegacyQuestion,
  normalizeQuestionDifficulty,
} from './questionDifficulty';

export interface StoredCategoryRecord {
  id: string;
  name: string;
  description: string;
  imageUrl?: string;
  accessType: CategoryAccessType;
  status: 'draft' | 'published' | 'archived';
  createdBy: string;
  createdByUid?: string;
  createdAt: number;
  updatedAt: number;
  questions: Question[];
  attachments?: CategoryMedia[];
  pointsVersion?: number;
  contentAvailable?: boolean;
  isDeleted?: boolean;
  deletedCategoryId?: string;
}

const CATEGORY_STORE_KEY = 'tarabba_custom_categories_v1';
const REMOTE_CATEGORY_CACHE_KEY = 'tarabba_remote_categories_v1';
const PENDING_CATEGORY_CHANGES_KEY = 'tarabba_pending_category_changes_v1';
const CATEGORIES_COLLECTION = 'categories';
const BUILT_IN_CATEGORY_IDS = new Set(INITIAL_CATEGORIES.map(category => category.id));
const RETIRED_BUILT_IN_CATEGORY_IDS = new Set(['iraqi_songs', 'husseini_latmiyat']);
let pendingCategorySync: Promise<void> | null = null;
type PendingCategoryChange =
  | { id: string; operation: 'upsert'; record: StoredCategoryRecord; hideBuiltIn?: boolean }
  | { id: string; operation: 'delete'; record?: StoredCategoryRecord; tombstone?: boolean };

function readPendingCategoryChanges(): PendingCategoryChange[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(PENDING_CATEGORY_CHANGES_KEY) || '[]');
    const changes = Array.isArray(parsed)
      ? parsed
        .filter(change => !RETIRED_BUILT_IN_CATEGORY_IDS.has(change?.id))
        .map(change => change.operation === 'upsert'
          ? { ...change, record: normalizeStoredCategoryPointScale(change.record) }
          : change)
      : [];
    if (Array.isArray(parsed) && JSON.stringify(changes) !== JSON.stringify(parsed)) {
      savePendingCategoryChanges(changes);
    }
    return changes;
  } catch {
    return [];
  }
}

function savePendingCategoryChanges(changes: PendingCategoryChange[]) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(
    PENDING_CATEGORY_CHANGES_KEY,
    JSON.stringify(changes.filter(change => !RETIRED_BUILT_IN_CATEGORY_IDS.has(change.id)))
  );
}

function queueCategoryChange(change: PendingCategoryChange) {
  const pending = readPendingCategoryChanges();
  savePendingCategoryChanges([
    change,
    ...pending.filter(item => item.id !== change.id),
  ]);
}

function normalizeStoredCategoryPointScale(record: StoredCategoryRecord): StoredCategoryRecord {
  if (!Array.isArray(record.questions)) return { ...record, pointsVersion: CURRENT_POINT_SCALE_VERSION, questions: [] };
  const questions = record.pointsVersion === CURRENT_POINT_SCALE_VERSION
    ? record.questions.map(normalizeQuestionDifficulty)
    : record.questions.map(migrateLegacyQuestion);
  return {
    ...record,
    pointsVersion: CURRENT_POINT_SCALE_VERSION,
    questions,
  };
}

function collectCategoryMedia(record: StoredCategoryRecord | undefined): CategoryMedia[] {
  if (!record) return [];
  return [
    ...(record.attachments ?? []),
    ...record.questions.flatMap(question => question.attachments ?? []),
  ];
}

function normalizeLegacyStoredCategory(value: unknown): StoredCategoryRecord | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const outer = value as Record<string, unknown>;
  const nested = outer.category && typeof outer.category === 'object' && !Array.isArray(outer.category)
    ? outer.category as Record<string, unknown>
    : {};
  const record = { ...nested, ...outer };
  const idValue = record.id ?? record.categoryId;
  if (typeof idValue !== 'string' && typeof idValue !== 'number') return null;
  const id = String(idValue).trim();
  if (!id) return null;
  const accessType = record.accessType === 'general' || record.accessType === 'private'
    || record.accessType === 'community' ? record.accessType : 'community';
  const status = record.status === 'draft' || record.status === 'archived'
    || record.status === 'published' ? record.status : 'published';
  const createdAt = Number(record.createdAt);
  const updatedAt = Number(record.updatedAt);
  const questions = Array.isArray(record.questions) ? record.questions : [];

  return normalizeStoredCategoryPointScale({
    ...record,
    id,
    name: typeof record.name === 'string' ? record.name : typeof record.title === 'string' ? record.title : id,
    description: typeof record.description === 'string' ? record.description : '',
    accessType,
    status,
    createdBy: typeof record.createdBy === 'string'
      ? record.createdBy
      : typeof record.ownerEmail === 'string' ? record.ownerEmail : '',
    ...(typeof record.createdByUid === 'string' ? { createdByUid: record.createdByUid } : {}),
    createdAt: Number.isFinite(createdAt) ? createdAt : 0,
    updatedAt: Number.isFinite(updatedAt) ? updatedAt : 0,
    questions: questions as Question[],
  } as StoredCategoryRecord);
}

function isRetryableNetworkError(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code ?? '';
  return [
    'unavailable',
    'deadline-exceeded',
    'network-request-failed',
    'functions/unavailable',
    'functions/deadline-exceeded',
  ].some(part => code.includes(part));
}

async function commitWithTimeout(batch: ReturnType<typeof writeBatch>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      batch.commit(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Object.assign(
          new Error('انتهت مهلة الاتصال بـ Firebase. بقيت التغييرات محلياً.'),
          { code: 'unavailable' }
        )), 15000);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function getFirebaseAppOrNull() {
  if (!isFirebaseConfigured()) return null;
  return getApps().length ? getApp() : initializeApp(getFirebaseConfig());
}

export function getFirebaseFirestoreOrNull() {
  const app = getFirebaseAppOrNull();
  return app ? getFirestore(app) : null;
}

export function getFirebaseStorageOrNull() {
  const app = getFirebaseAppOrNull();
  return app ? getStorage(app) : null;
}

export function getStoredCategories(): StoredCategoryRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CATEGORY_STORE_KEY);
    const parsedLocalRecords = raw ? JSON.parse(raw) : [];
    const remoteRaw = window.localStorage.getItem(REMOTE_CATEGORY_CACHE_KEY);
    const parsedRemoteRecords = remoteRaw ? JSON.parse(remoteRaw) : [];
    const isRetiredRecord = (record: StoredCategoryRecord | null | undefined) =>
      !!record && (
        RETIRED_BUILT_IN_CATEGORY_IDS.has(record.id)
        || (!!record.deletedCategoryId && RETIRED_BUILT_IN_CATEGORY_IDS.has(record.deletedCategoryId))
      );
    const localRecords = Array.isArray(parsedLocalRecords)
      ? parsedLocalRecords
        .map(normalizeLegacyStoredCategory)
        .filter((record): record is StoredCategoryRecord => !!record && !isRetiredRecord(record))
      : [];
    const remoteRecords = Array.isArray(parsedRemoteRecords)
      ? parsedRemoteRecords
        .map(normalizeLegacyStoredCategory)
        .filter((record): record is StoredCategoryRecord => !!record && !isRetiredRecord(record))
      : [];
    if (Array.isArray(parsedLocalRecords) && JSON.stringify(localRecords) !== JSON.stringify(parsedLocalRecords)) {
      window.localStorage.setItem(CATEGORY_STORE_KEY, JSON.stringify(localRecords));
    }
    if (Array.isArray(parsedRemoteRecords) && JSON.stringify(remoteRecords) !== JSON.stringify(parsedRemoteRecords)) {
      window.localStorage.setItem(REMOTE_CATEGORY_CACHE_KEY, JSON.stringify(remoteRecords));
    }
    const records = new Map<string, StoredCategoryRecord>();
    for (const record of [...localRecords, ...remoteRecords]) {
      if (!record || typeof record.id !== 'string') continue;
      if (record.isDeleted) continue;
      const previous = records.get(record.id);
      if (!previous || (record.updatedAt ?? 0) >= (previous.updatedAt ?? 0)) {
        records.set(record.id, record);
      }
    }

    const deletedIds = getDeletedCategoryIds();
    const trustedRole = getCurrentTrustedRole();
    if (!isFirebaseConfigured()) {
      return [...records.values()].filter(category =>
        !deletedIds.has(category.id)
        && (
          category.accessType !== 'private'
          || category.contentAvailable === false
        )
      );
    }

    const authUser = getFirebaseAuthOrNull()?.currentUser;
    const verifiedEmail = authUser?.emailVerified ? authUser.email?.toLowerCase() : undefined;
    if (trustedRole === 'admin') {
      return [...records.values()];
    }
    const userId = authUser?.uid;
    return [...records.values()].filter(category =>
      !deletedIds.has(category.id)
      && !category.isDeleted
      && ((category.accessType === 'general' && category.status === 'published')
      || (category.accessType === 'community' && category.status === 'published')
      || (
        category.accessType === 'private'
        && category.contentAvailable === false
      )
      || (
        category.accessType === 'private'
        && category.contentAvailable !== false
        && trustedRole === 'private_category_creator'
        && (
          (!!userId && category.createdByUid === userId)
          || (!!verifiedEmail && (category.createdBy ?? '').toLowerCase() === verifiedEmail)
        )
      )
      || (
        category.accessType === 'community'
        && (
          (!!userId && category.createdByUid === userId)
          || (!!verifiedEmail && (category.createdBy ?? '').toLowerCase() === verifiedEmail)
        )
      ))
    );
  } catch {
    return [];
  }

}

const DELETED_CATEGORIES_REGISTRY_KEY = 'tarabba_deleted_categories_permanent_v1';

export function getPermanentDeletedCategoryIds(): Set<string> {
  if (typeof window === 'undefined') return new Set(RETIRED_BUILT_IN_CATEGORY_IDS);
  try {
    const raw = window.localStorage.getItem(DELETED_CATEGORIES_REGISTRY_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const set = new Set<string>(Array.isArray(list) ? list : []);
    RETIRED_BUILT_IN_CATEGORY_IDS.forEach(id => set.add(id));
    return set;
  } catch {
    return new Set(RETIRED_BUILT_IN_CATEGORY_IDS);
  }
}

export function recordPermanentDeletedCategoryId(categoryId: string): void {
  if (typeof window === 'undefined') throw new Error('لا يتوفر تخزين محلي لتسجيل حذف الفئة.');
  const existing = getPermanentDeletedCategoryIds();
  existing.add(categoryId);
  window.localStorage.setItem(DELETED_CATEGORIES_REGISTRY_KEY, JSON.stringify([...existing]));
}

function clearPermanentDeletedCategoryId(categoryId: string): void {
  if (typeof window === 'undefined') return;
  const existing = getPermanentDeletedCategoryIds();
  existing.delete(categoryId);
  window.localStorage.setItem(DELETED_CATEGORIES_REGISTRY_KEY, JSON.stringify([...existing]));
}

export function getDeletedCategoryIds(): Set<string> {
  const permanent = getPermanentDeletedCategoryIds();
  const cached = [
    ...readCategoryCache(CATEGORY_STORE_KEY),
    ...getRemoteCategoryCache(),
  ].filter(category => category.isDeleted)
    .map(category => category.deletedCategoryId ?? category.id);
  const queued = readPendingCategoryChanges()
    .filter(change => change.operation === 'delete')
    .map(change => change.id);
  return new Set([...permanent, ...cached, ...queued]);
}

export function saveStoredCategories(categories: StoredCategoryRecord[]) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(
    CATEGORY_STORE_KEY,
    JSON.stringify(categories
      .filter(category => !RETIRED_BUILT_IN_CATEGORY_IDS.has(category.id))
      .map(normalizeStoredCategoryPointScale))
  );
}

function saveRemoteCategoryCache(categories: StoredCategoryRecord[]) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(
    REMOTE_CATEGORY_CACHE_KEY,
    JSON.stringify(categories
      .filter(category =>
        !RETIRED_BUILT_IN_CATEGORY_IDS.has(category.id)
        && (!category.deletedCategoryId || !RETIRED_BUILT_IN_CATEGORY_IDS.has(category.deletedCategoryId))
      )
      .map(normalizeStoredCategoryPointScale))
  );
}

export function isRetiredBuiltInCategoryId(categoryId: string): boolean {
  return RETIRED_BUILT_IN_CATEGORY_IDS.has(categoryId);
}

export function getCategoryMetadataList(): Category[] {
  return getStoredCategories().map(category => ({
    id: category.id,
    name: category.name,
    iconName: 'Layers3',
    color: '#f59e0b',
    gradient: 'from-amber-500 to-yellow-700',
    description: category.description,
    subtopics: ['فئة مخصصة', ...(category.questions?.slice(0, 2).map(q => q.subtopic || 'أسئلة متنوعة') ?? [])],
    accessType: category.accessType,
    imageUrl: category.imageUrl,
    attachments: category.attachments,
    isCustomCategory: true,
    createdBy: category.createdBy,
    isLocked: category.accessType === 'private'
      && getCurrentTrustedRole() !== 'admin'
      && getCurrentTrustedRole() !== 'private_category_creator',
  }));
}

export function getCustomCategoryQuestions(categoryId: string): Question[] {
  const record = getStoredCategories().find(category => category.id === categoryId);
  if (!record) return [];
  return record.questions.map((question, index) => ({
    ...question,
    id: question.id || `${record.id}-${index}`,
    categoryId: record.id,
    points: question.points || 100,
  }));
}

export function getPublishedCommunityCategories(): StoredCategoryRecord[] {
  return getStoredCategories().filter(category => category.accessType === 'community' && category.status === 'published');
}

export function getUserOwnedCategories(userEmail?: string, userId?: string): StoredCategoryRecord[] {
  const email = (userEmail ?? '').trim().toLowerCase();
  if (!email && !userId) return [];
  const currentRole = getCurrentTrustedRole();
  const canManageOwnedPrivate = currentRole === 'private_category_creator'
    || currentRole === 'admin'
    || currentRole === 'super_admin';
  return getStoredCategories().filter(category =>
    (category.accessType === 'community' || (canManageOwnedPrivate && category.accessType === 'private'))
    && (
      (!!userId && category.createdByUid === userId)
      || (!!email && (category.createdBy ?? '').toLowerCase() === email)
    )
  );
}

export function startCategoryMediaUpload(
  file: File,
  options: { userId: string; categoryId: string; scope: 'category' | 'question' },
  onProgress: (progress: number) => void
) {
  const storage = getFirebaseStorageOrNull();
  if (!storage) throw new Error('تخزين Firebase غير مهيأ.');
  const allowedTypes = [
    'image/jpeg', 'image/png', 'image/webp',
    'video/mp4', 'video/webm',
    'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/mp4', 'audio/x-m4a',
  ];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('نوع الملف غير مسموح به.');
  }

  const maxSizeBytes = 20 * 1024 * 1024;
  if (file.size > maxSizeBytes) {
    throw new Error('حجم الملف كبير جداً. الحد الأقصى 20MB.');
  }

  const safeName = `${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9_.-]/g, '_')}`;
  const fileRef = ref(storage, `categories/${options.userId}/${options.categoryId}/${options.scope}/${safeName}`);
  const task = uploadBytesResumable(fileRef, file, {
    contentType: file.type,
    customMetadata: {
      ownerUid: options.userId,
      categoryId: options.categoryId,
      scope: options.scope,
    },
  });
  task.on('state_changed', snapshot => {
    onProgress(snapshot.totalBytes ? snapshot.bytesTransferred / snapshot.totalBytes : 0);
  });
  return task;
}

export async function getUploadedCategoryMedia(
  task: ReturnType<typeof startCategoryMediaUpload>,
  file: File
): Promise<CategoryMedia> {
  const url = await getDownloadURL(task.snapshot.ref);
  return {
    id: task.snapshot.ref.name,
    name: file.name,
    path: task.snapshot.ref.fullPath,
    url,
    contentType: file.type,
    size: file.size,
  };
}

export async function deleteCategoryMedia(media: CategoryMedia): Promise<void> {
  const storage = getFirebaseStorageOrNull();
  if (!storage) throw new Error('تخزين Firebase غير مهيأ.');
  if (!media.path.startsWith('categories/')) throw new Error('مسار المرفق غير صالح.');
  try {
    await deleteObject(ref(storage, media.path));
  } catch (error) {
    if ((error as { code?: string })?.code !== 'storage/object-not-found') throw error;
  }
}

export async function upsertCategory(
  record: StoredCategoryRecord,
  options: { user: AppUser | null; hideBuiltIn?: boolean }
) {
  if (!record || !record.id || !record.name || !record.questions) {
    throw new Error('بيانات الفئة غير صالحة.');
  }

  if (!['general', 'community', 'private'].includes(record.accessType)) {
    throw new Error('نوع الفئة غير مسموح به.');
  }

  if (!['draft', 'published', 'archived'].includes(record.status)) {
    throw new Error('حالة الفئة غير مسموح بها.');
  }

  let user = options.user;
  if (!user || !user.isEmailVerified) {
    throw new Error('يجب تسجيل الدخول بحساب موثّق قبل حفظ الفئة.');
  }
  const authUser = getFirebaseAuthOrNull()?.currentUser;
  if (!authUser || authUser.uid !== user.id || !authUser.emailVerified) {
    throw new Error('تعذر التحقق من جلسة Firebase الحالية. سجّل الدخول مجدداً.');
  }
  const db = getFirebaseFirestoreOrNull();
  if (!db) throw new Error('لا يمكن تأكيد حذف الفئة دون اتصال Firebase.');
  if (db && user.role !== 'player') {
    const accessSnapshot = await getDoc(doc(db, 'adminAccess', user.id));
    const serverRole = accessSnapshot.exists() ? accessSnapshot.get('role') : 'player';
    if (serverRole !== user.role) {
      user = { ...user, role: 'player', permissions: DEFAULT_PLAYER_PERMISSIONS };
    } else if (user.role === 'admin') {
      user = {
        ...user,
        permissions: {
          canCreateCategories: user.permissions?.canCreateCategories === true && accessSnapshot.get('canCreateCategories') === true,
          canEditCategories: user.permissions?.canEditCategories === true && accessSnapshot.get('canEditCategories') === true,
          canDeleteCategories: user.permissions?.canDeleteCategories === true && accessSnapshot.get('canDeleteCategories') === true,
          canMoveQuestions: user.permissions?.canMoveQuestions === true && accessSnapshot.get('canMoveQuestions') === true,
          canManageQuestions: user.permissions?.canManageQuestions === true && accessSnapshot.get('canManageQuestions') === true,
          canCreatePrivateCategories: user.permissions?.canCreatePrivateCategories === true && accessSnapshot.get('canCreatePrivateCategories') === true,
        },
      };
    }
  }
  const isSuper = isSuperAdmin(user);
  const isAdmin = user.role === 'admin' || isSuper;
  const hideBuiltIn = options.hideBuiltIn === true;
  const metadataOnlyBuiltIn = hideBuiltIn
    && BUILT_IN_CATEGORY_IDS.has(record.id)
    && !isSuper
    && !canManageQuestions(user);
  const current = readCategoryCache(CATEGORY_STORE_KEY);
  const existingIndex = current.findIndex(item => item.id === record.id);
  const remoteRecords = getRemoteCategoryCache();
  const remoteExisting = remoteRecords.find(item => item.id === record.id);
  const remoteTombstone = remoteRecords.find(item => item.deletedCategoryId === record.id);
  let existing = getStoredCategories().find(item => item.id === record.id) ?? remoteExisting;

  if (db && isAdmin) {
    try {
      const snapshot = await getDoc(doc(db, CATEGORIES_COLLECTION, record.id));
      if (snapshot.exists()) {
        const data = snapshot.data() as StoredCategoryRecord;
        existing = {
          ...data,
          id: snapshot.id,
          questions: Array.isArray(data.questions) ? data.questions : [],
          contentAvailable: Array.isArray(data.questions) || !BUILT_IN_CATEGORY_IDS.has(snapshot.id),
        };
      } else {
        existing = undefined;
      }
    } catch (error) {
      if (!isRetryableNetworkError(error) || (!existing && record.createdAt !== 0)) throw error;
    }
  }

  const currentUserEmail = authUser?.email?.trim().toLowerCase();
  if (existing && existing.updatedAt > (record.updatedAt ?? 0)) {
    throw new Error('عُدّلت هذه الفئة من جهاز آخر. أعد فتح تفاصيلها ثم أعد تطبيق تغييراتك.');
  }
  const hasExistingCategory = !!existing || hideBuiltIn;
  const isOwner = !!existing && (
    (!!existing.createdByUid && existing.createdByUid === user.id)
    || (!!existing.createdBy && existing.createdBy.trim().toLowerCase() === user.email.trim().toLowerCase())
  );
  const isCommunityOwner = isOwner && existing?.accessType === 'community';
  const isPrivateCategoryOwner = isOwner
    && existing?.accessType === 'private'
    && canCreatePrivateCategories(user);

  if (hasExistingCategory) {
    if (!isSuper && !(isAdmin && canEditCategories(user)) && !isCommunityOwner && !isPrivateCategoryOwner) {
      throw new Error('صلاحية مرفوضة: لا تملك صلاحية تعديل هذه الفئة.');
    }
    if (existing && JSON.stringify(existing.questions ?? []) !== JSON.stringify(record.questions ?? [])
      && !metadataOnlyBuiltIn && !isSuper && !(isAdmin && canManageQuestions(user))
      && !isCommunityOwner && !isPrivateCategoryOwner) {
      throw new Error('صلاحية مرفوضة: لا تملك صلاحية تعديل أسئلة هذه الفئة.');
    }
  } else if (record.accessType === 'community') {
    if (isAdmin && !isSuper && !canCreateCategories(user)) {
      throw new Error('صلاحية مرفوضة: لم يمنحك مالك اللعبة صلاحية إنشاء الفئات.');
    }
  } else if (record.accessType === 'private' && canCreatePrivateCategories(user)) {
    // Private-category creation is a separate grant.
  } else if (!isSuper && !(isAdmin && canCreateCategories(user))) {
    throw new Error('صلاحية مرفوضة: إنشاء الفئات العامة أو الخاصة يتطلب صلاحية إنشاء الفئات.');
  }

  if (!hasExistingCategory && isAdmin && !isSuper
    && record.questions.length > 0 && !canManageQuestions(user)) {
    throw new Error('صلاحية مرفوضة: إنشاء فئة بأسئلة يتطلب صلاحية إدارة الأسئلة.');
  }

  if (record.accessType === 'private' && existing?.accessType !== 'private'
    && !isSuper && !canCreatePrivateCategories(user)
    && !(hideBuiltIn && BUILT_IN_CATEGORY_IDS.has(record.id) && canEditCategories(user))) {
    throw new Error('تغيير الفئة إلى خاصة يتطلب صلاحية إنشاء الفئات الخاصة.');
  }
  if (record.accessType === 'general' && existing?.accessType !== 'general'
    && !isSuper && !(isAdmin && (hasExistingCategory ? canEditCategories(user) : canCreateCategories(user)))) {
    throw new Error('تغيير الفئة إلى عامة يتطلب صلاحية تعديل الفئات.');
  }
  if (existing && !isOwner && !isSuper && !(isAdmin && canEditCategories(user))) {
    throw new Error('لا يمكن حفظ فئة باسم مالك آخر.');
  }

  const ownerUid = existing
    ? existing.createdByUid
      ?? (existing.createdBy.trim().toLowerCase() === user.email.trim().toLowerCase() ? user.id : undefined)
    : user.id;
  const normalizedRecord = {
    ...record,
    pointsVersion: CURRENT_POINT_SCALE_VERSION,
    questions: record.questions.map(question => {
      if (!isQuestionPointValue(question.points)) {
        throw new Error(`قيمة النقاط غير مدعومة للسؤال ${question.id}.`);
      }
      return normalizeQuestionDifficulty(question);
    }),
    description: record.description ?? '',
    createdBy: existing?.createdBy ?? (user.email.trim().toLowerCase() || currentUserEmail || 'unknown@local'),
    ...(ownerUid ? { createdByUid: ownerUid } : {}),
    createdAt: record.createdAt || Date.now(),
    updatedAt: Date.now(),
    contentAvailable: true,
  };
  if (new TextEncoder().encode(JSON.stringify(normalizedRecord)).length > 700_000) {
    throw new Error('حجم بيانات الفئة كبير جداً. قلّل عدد الأسئلة أو طول محتواها قبل الحفظ.');
  }
  const questionIds = normalizedRecord.questions.map(question => question.id);
  if (normalizedRecord.questions.length > 100 || new Set(questionIds).size !== questionIds.length || normalizedRecord.questions.some(question =>
    !question.id || question.categoryId !== normalizedRecord.id
    || !question.question.trim() || question.question.length > 4000
    || !question.answer.trim() || question.answer.length > 2000
    || (question.explanation?.length ?? 0) > 4000
  )) {
    throw new Error('تحقق من الأسئلة: يجب أن يحتوي كل سؤال على نص وإجابة، وأن تكون الحقول ضمن الحدود المسموحة.');
  }
  const media = collectCategoryMedia(normalizedRecord);
  if (media.length > 30 || media.some(item =>
    item.path.split('/').length !== 5
    || item.path.split('/')[0] !== 'categories'
    || item.path.split('/')[2] !== normalizedRecord.id
    || !['category', 'question'].includes(item.path.split('/')[3])
    || !item.url.startsWith('https://')
    || item.size <= 0
    || item.size > 20 * 1024 * 1024
  )) {
    throw new Error('توجد مرفقات غير صالحة أو تجاوزت الفئة الحد الأقصى للمرفقات (30).');
  }

  const localRecord = { ...normalizedRecord, status: 'draft' as const };
  const next = [...current];
  if (existingIndex >= 0) {
    next[existingIndex] = localRecord;
  } else {
    next.unshift(localRecord);
  }

  saveStoredCategories(next);

  if (db) {
    const batch = writeBatch(db);
    const categoryRef = doc(db, CATEGORIES_COLLECTION, normalizedRecord.id);
    const { contentAvailable: _contentAvailable, ...firestoreRecord } = normalizedRecord;
    const categoryData = metadataOnlyBuiltIn
      ? Object.fromEntries(Object.entries(firestoreRecord).filter(([key]) => key !== 'questions'))
      : { ...firestoreRecord, questions: normalizedRecord.questions };
    batch.set(categoryRef, categoryData, { merge: true });
    const catalogRef = doc(db, 'categoryCatalog', normalizedRecord.id);
    if (normalizedRecord.accessType === 'private' && normalizedRecord.status === 'published') {
      batch.set(catalogRef, {
        id: normalizedRecord.id,
        name: normalizedRecord.name,
        description: normalizedRecord.description,
        ...(normalizedRecord.imageUrl ? { imageUrl: normalizedRecord.imageUrl } : {}),
        accessType: 'private',
        status: 'published',
        updatedAt: normalizedRecord.updatedAt,
      });
    } else if (
      (normalizedRecord.accessType === 'general' && normalizedRecord.status !== 'published')
      || (hideBuiltIn && normalizedRecord.status !== 'published')
    ) {
      batch.set(catalogRef, {
        id: normalizedRecord.id,
        name: normalizedRecord.id,
        description: '',
        accessType: 'general',
        status: 'archived',
        updatedAt: normalizedRecord.updatedAt,
      });
    } else if (
      existing?.isDeleted
      || remoteTombstone
      || (existing?.accessType === 'private' && existing.status === 'published')
      || (remoteExisting?.accessType === 'private' && remoteExisting.status === 'published')
    ) {
      batch.delete(catalogRef);
    }
    try {
      await commitWithTimeout(batch);
    } catch (error) {
      if (isRetryableNetworkError(error)) {
        queueCategoryChange({
          id: normalizedRecord.id,
          operation: 'upsert',
          record: normalizedRecord,
          hideBuiltIn,
        });
        throw new Error('تعذر الاتصال بالخادم. حُفظت مسودة محلية وستعاد مزامنتها عند عودة الاتصال.');
      }
      throw error;
    }
    savePendingCategoryChanges(readPendingCategoryChanges().filter(change => change.id !== normalizedRecord.id));
    const remoteCategories = getRemoteCategoryCache()
      .filter(category => category.id !== normalizedRecord.id && category.deletedCategoryId !== normalizedRecord.id);
    const hideLocalCategory = (
      (normalizedRecord.accessType === 'general' && normalizedRecord.status !== 'published')
      || (hideBuiltIn && normalizedRecord.status !== 'published')
    );
    saveRemoteCategoryCache([
      ...(hideLocalCategory ? [{
        id: `__deleted__${normalizedRecord.id}`,
        deletedCategoryId: normalizedRecord.id,
        name: normalizedRecord.id,
        description: '',
        accessType: 'general' as const,
        status: 'archived' as const,
        createdBy: '',
        createdAt: normalizedRecord.createdAt,
        updatedAt: normalizedRecord.updatedAt,
        questions: [],
        contentAvailable: false,
        isDeleted: true,
      }] : []),
      { ...normalizedRecord, contentAvailable: true },
      ...remoteCategories,
    ]);
    const savedPaths = new Set(media.map(item => item.path));
    const removedMedia = collectCategoryMedia(existing).filter(item =>
      !savedPaths.has(item.path) && item.path.split('/')[1] === authUser.uid
    );
    try {
      await Promise.all(removedMedia.map(deleteCategoryMedia));
    } catch (error) {
      throw new Error(
        `حُفظت بيانات الفئة في Firebase، لكن تعذر تنظيف مرفق قديم: ${error instanceof Error ? error.message : String(error)}`
      );
    }
    clearPermanentDeletedCategoryId(normalizedRecord.id);
    return normalizedRecord;
  }

  if (record.accessType !== 'community') {
    throw new Error('لا يمكن حفظ الفئات العامة أو الخاصة دون Firebase وصلاحية مسؤول موثوقة.');
  }

  clearPermanentDeletedCategoryId(normalizedRecord.id);
  return localRecord;
}

export async function deleteCategory(
  categoryId: string,
  options: { keepBuiltInTombstone?: boolean; user: AppUser | null }
): Promise<boolean> {
  if (!categoryId.trim()) throw new Error('معرّف الفئة غير صالح.');
  const user = options.user;
  if (!user || !user.isEmailVerified) {
    throw new Error('يجب تسجيل الدخول بحساب موثّق قبل حذف الفئة.');
  }
  const authUser = getFirebaseAuthOrNull()?.currentUser;
  if (!authUser || authUser.uid !== user.id || !authUser.emailVerified) {
    throw new Error('تعذر التحقق من جلسة Firebase الحالية. سجّل الدخول مجدداً.');
  }
  const db = getFirebaseFirestoreOrNull();
  if (!db) throw new Error('لا يمكن حذف الفئة دون اتصال بخدمات Firebase.');
  const previous = [...readCategoryCache(CATEGORY_STORE_KEY), ...getRemoteCategoryCache()]
    .find(category => category.id === categoryId || category.deletedCategoryId === categoryId);
  const keepBuiltInTombstone = options.keepBuiltInTombstone === true;

  const isSuper = isSuperAdmin(user);
  const hasAdminDelete = canDeleteCategories(user);
  const isOwner = !!previous && (
    (previous.createdByUid && previous.createdByUid === user.id) ||
    (previous.createdBy && previous.createdBy.trim().toLowerCase() === user.email.trim().toLowerCase())
  );
  const isPrivateCategoryOwner = isOwner
    && previous?.accessType === 'private'
    && canCreatePrivateCategories(user);
  if (!isSuper && !hasAdminDelete
    && (!isOwner || (previous?.accessType !== 'community' && !isPrivateCategoryOwner))) {
    throw new Error('صلاحية مرفوضة: لا تملك صلاحية حذف هذه الفئة.');
  }

  await deleteCategoryInFirebase(categoryId);
  const removableMedia = collectCategoryMedia(previous).filter(media =>
    media.path.split('/')[1] === authUser.uid
  );
  try {
    await Promise.all(removableMedia.map(deleteCategoryMedia));
  } catch (error) {
    throw new Error(
      `حُذفت الفئة في Firebase، لكن تعذر تنظيف أحد مرفقات هذا الحساب: ${error instanceof Error ? error.message : String(error)}. أعد المحاولة للتنظيف.`
    );
  }
  savePendingCategoryChanges(readPendingCategoryChanges().filter(change => change.id !== categoryId));
  applyLocalCategoryDeletion(categoryId, previous, keepBuiltInTombstone, Date.now());
  return true;

}

function applyLocalCategoryDeletion(
  categoryId: string,
  previous: StoredCategoryRecord | undefined,
  keepBuiltInTombstone: boolean,
  deletedAt: number
): void {
  recordPermanentDeletedCategoryId(categoryId);
  deleteCustomQuestionsForCategory(categoryId);
  saveStoredCategories(readCategoryCache(CATEGORY_STORE_KEY).filter(category => category.id !== categoryId));
  saveRemoteCategoryCache(keepBuiltInTombstone
    ? [{
      id: `__deleted__${categoryId}`,
      deletedCategoryId: categoryId,
      name: categoryId,
      description: '',
      accessType: 'general',
      status: 'archived',
      createdBy: '',
      createdAt: previous?.createdAt ?? deletedAt,
      updatedAt: deletedAt,
      questions: [],
      contentAvailable: false,
      isDeleted: true,
    }, ...getRemoteCategoryCache().filter(category =>
      category.id !== categoryId && category.deletedCategoryId !== categoryId
    )]
    : getRemoteCategoryCache().filter(category =>
      category.id !== categoryId && category.deletedCategoryId !== categoryId
    ));
}

export function syncPendingCategoryChanges(): Promise<void> {
  if (pendingCategorySync) return pendingCategorySync;
  pendingCategorySync = flushPendingCategoryChanges().finally(() => {
    pendingCategorySync = null;
  });
  return pendingCategorySync;
}

async function flushPendingCategoryChanges(): Promise<void> {
  const db = getFirebaseFirestoreOrNull();
  const auth = getFirebaseAuthOrNull()?.currentUser;
  if (!db || !auth || !auth.emailVerified) return;

  for (const change of readPendingCategoryChanges()) {
    try {
      if (change.operation === 'delete') {
        await deleteCategoryInFirebase(change.id);
      } else {
        const batch = writeBatch(db);
        const { contentAvailable: _contentAvailable, ...record } = change.record;
        batch.set(doc(db, CATEGORIES_COLLECTION, change.id), record);
        if (record.accessType === 'private' && record.status === 'published') {
          batch.set(doc(db, 'categoryCatalog', change.id), {
            id: record.id,
            name: record.name,
            description: record.description,
            ...(record.imageUrl ? { imageUrl: record.imageUrl } : {}),
            accessType: 'private',
            status: 'published',
            updatedAt: record.updatedAt,
          });
        } else if (record.accessType === 'general' && record.status !== 'published') {
          batch.set(doc(db, 'categoryCatalog', change.id), {
            id: record.id,
            name: record.id,
            description: '',
            accessType: 'general',
            status: 'archived',
            updatedAt: record.updatedAt,
          });
        } else if (change.hideBuiltIn && record.status !== 'published') {
          batch.set(doc(db, 'categoryCatalog', change.id), {
            id: record.id,
            name: record.id,
            description: '',
            accessType: 'general',
            status: 'archived',
            updatedAt: record.updatedAt,
          });
        } else {
          batch.delete(doc(db, 'categoryCatalog', change.id));
        }
        await commitWithTimeout(batch);
      }

      savePendingCategoryChanges(readPendingCategoryChanges().filter(item => item.id !== change.id));
      if (change.operation === 'delete') {
        recordPermanentDeletedCategoryId(change.id);
        saveStoredCategories(readCategoryCache(CATEGORY_STORE_KEY).filter(category => category.id !== change.id));
        saveRemoteCategoryCache(change.tombstone
          ? [{
            id: `__deleted__${change.id}`,
            deletedCategoryId: change.id,
            name: change.id,
            description: '',
            accessType: 'general',
            status: 'archived',
            createdBy: '',
            createdAt: change.record?.createdAt ?? Date.now(),
            updatedAt: Date.now(),
            questions: [],
            contentAvailable: false,
            isDeleted: true,
          }, ...getRemoteCategoryCache().filter(category =>
            category.id !== change.id && category.deletedCategoryId !== change.id
          )]
          : getRemoteCategoryCache().filter(category =>
            category.id !== change.id && category.deletedCategoryId !== change.id
          ));
      } else {
        const remoteRecords = getRemoteCategoryCache()
          .filter(category => category.id !== change.id && category.deletedCategoryId !== change.id);
        const shouldHide = (
          (change.record.accessType === 'general' && change.record.status !== 'published')
          || (change.hideBuiltIn && change.record.status !== 'published')
        );
        saveRemoteCategoryCache([
          ...(shouldHide ? [{
            id: `__deleted__${change.id}`,
            deletedCategoryId: change.id,
            name: change.id,
            description: '',
            accessType: 'general' as const,
            status: 'archived' as const,
            createdBy: '',
            createdAt: change.record.createdAt,
            updatedAt: change.record.updatedAt,
            questions: [],
            contentAvailable: false,
            isDeleted: true,
          }] : []),
          { ...change.record, contentAvailable: true },
          ...remoteRecords,
        ]);
      }
    } catch (err: unknown) {
      console.warn('تنبيه أثناء مزامنة التغييرات المعلقة للفئات:', err);
    }
  }

}

function readCategoryCache(key: string): StoredCategoryRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getRemoteCategoryCache(): StoredCategoryRecord[] {
  return readCategoryCache(REMOTE_CATEGORY_CACHE_KEY);
}

export function subscribeToRemoteCategories(
  _user: AppUser | null,
  onUpdate: (categories: StoredCategoryRecord[]) => void,
  onError: (error: Error) => void = error => console.warn('Firebase category sync status:', error)
) {
  const db = getFirebaseFirestoreOrNull();
  if (!db) {
    const localCategories = getStoredCategories();
    onUpdate(localCategories);
    return () => undefined;
  }

  const recordGroups = new Map<string, Map<string, StoredCategoryRecord>>([
    ['metadata', new Map()],
    ['tombstones', new Map()],
    ['general', new Map()],
    ['community', new Map()],
    ['owned', new Map()],
    ['private', new Map()],
    ['admin', new Map()],
  ]);
  const emit = () => {
    const merged = new Map<string, StoredCategoryRecord>();
    for (const groupName of [
      'metadata', 'general', 'community', 'owned', 'private', 'admin', 'tombstones',
    ]) {
      for (const [id, record] of recordGroups.get(groupName) ?? []) merged.set(id, record);
    }
    const remoteRecords = [...merged.values()];
    saveRemoteCategoryCache(remoteRecords);
    onUpdate(getStoredCategories());
  };
  const listen = (
    groupName: string,
    categoryQuery: ReturnType<typeof query>,
    transform: (id: string, data: Record<string, unknown>) => StoredCategoryRecord = (id, data) => {
      const hasQuestionContent = Array.isArray(data.questions);
      return {
        ...(data as unknown as StoredCategoryRecord),
        id,
        questions: hasQuestionContent ? data.questions as Question[] : [],
        contentAvailable: hasQuestionContent || !BUILT_IN_CATEGORY_IDS.has(id),
      };
    }
  ) => onSnapshot(categoryQuery, snapshot => {
      const records = recordGroups.get(groupName);
      if (!records) return;
      records.clear();
      for (const item of snapshot.docs) {
        const data = item.data() as Record<string, unknown>;
        if (groupName === 'tombstones' && data.deletionState === 'in_progress') continue;
        records.set(item.id, normalizeStoredCategoryPointScale(
          transform(item.id, data)
        ));
      }
      emit();
    }, handleError);

  const handleError = (error: Error) => {
    const isPermissionError = (error as { code?: string })?.code === 'permission-denied'
      || error?.message?.includes('insufficient permissions');
    if (isPermissionError) {
      onUpdate(getStoredCategories());
    }
    onError(error);
  };
  const stops: Array<() => void> = [];
  stops.push(onSnapshot(collection(db, 'questionMoves'), snapshot => {
    const moves: MovedQuestionRecord[] = snapshot.docs.flatMap(item => {
      const data = item.data();
      if (typeof data.sourceCategoryId !== 'string'
        || typeof data.targetCategoryId !== 'string') return [];
      const question = data.question && typeof data.question === 'object' && !Array.isArray(data.question)
        ? data.question as Question
        : undefined;
      return [{
        questionId: typeof data.questionId === 'string' ? data.questionId : item.id,
        sourceCategoryId: data.sourceCategoryId,
        targetCategoryId: data.targetCategoryId,
        movedAt: typeof data.movedAt === 'number' ? data.movedAt : 0,
        movedBy: typeof data.movedByUid === 'string' ? data.movedByUid : '',
        ...(question ? { question } : {}),
      }];
    });
    replaceRemoteQuestionMoveRecords(moves);
    onUpdate(getStoredCategories());
  }, handleError));
  stops.push(listen('community', query(
    collection(db, CATEGORIES_COLLECTION),
    where('accessType', '==', 'community'),
    where('status', '==', 'published')
  )));
  stops.push(listen('general', query(
    collection(db, CATEGORIES_COLLECTION),
    where('accessType', '==', 'general'),
    where('status', '==', 'published')
  )));
  stops.push(listen('metadata', query(
    collection(db, 'categoryCatalog'),
    where('accessType', '==', 'private'),
    where('status', '==', 'published')
  ), (id, data) => ({
    ...(data as unknown as StoredCategoryRecord),
    id,
    questions: [],
    contentAvailable: false,
  })));
  stops.push(listen('tombstones', query(
    collection(db, 'categoryCatalog'),
    where('status', '==', 'archived')
  ), (id, data) => ({
    ...(data as unknown as StoredCategoryRecord),
    id: `__deleted__${id}`,
    deletedCategoryId: typeof data.deletedCategoryId === 'string' ? data.deletedCategoryId : id,
    questions: [],
    contentAvailable: false,
    isDeleted: true,
  })));

  const auth = getFirebaseAuthOrNull()?.currentUser;
  if (auth?.email && auth.emailVerified) {
    stops.push(listen('owned', query(
      collection(db, CATEGORIES_COLLECTION),
      where('createdByUid', '==', auth.uid),
      where('accessType', '==', 'community')
    )));
  }

  let stopped = false;
  let stopClaimedPrivate: () => void = () => undefined;
  let stopAdmin: () => void = () => undefined;
  if (auth?.email && auth.emailVerified) {
    void getIdTokenResult(auth).then(token => {
      if (stopped) return;
      if (token.claims.admin === true) {
        stopAdmin = listen('admin', collection(db, CATEGORIES_COLLECTION));
      } else if (token.claims.private_category_creator === true) {
        stopClaimedPrivate = listen('private', query(
          collection(db, CATEGORIES_COLLECTION),
          where('createdByUid', '==', auth.uid),
          where('accessType', '==', 'private')
        ));
      }
    }).catch(handleError);
  }

  const retryPending = () => {
    void syncPendingCategoryChanges().then(emit).catch(handleError);
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('online', retryPending);
    retryPending();
  }

  return () => {
    stopped = true;
    stops.forEach(stop => stop());
    stopClaimedPrivate();
    stopAdmin();
    if (typeof window !== 'undefined') window.removeEventListener('online', retryPending);
  };
}

export function createCategoryDraft(params: {
  name: string;
  description: string;
  accessType: CategoryAccessType;
  imageUrl?: string;
  createdBy: string;
  questions?: Question[];
}): StoredCategoryRecord {
  const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const record: StoredCategoryRecord = {
    id,
    name: params.name.trim(),
    description: params.description.trim(),
    imageUrl: params.imageUrl || '',
    accessType: params.accessType,
    status: 'draft',
    createdBy: params.createdBy,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    questions: (params.questions ?? []).map(question => ({
      ...question,
      id: question.id || `custom-question-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      categoryId: id,
      points: question.points || 100,
    })),
  };
  return record;
}

export async function publishCategory(categoryId: string, isPublished: boolean, user: AppUser) {
  const existing = getStoredCategories().find(category => category.id === categoryId);
  if (!existing) throw new Error('لم يتم العثور على الفئة.');
  await upsertCategory(
    { ...existing, status: isPublished ? 'published' : 'draft', updatedAt: Date.now() },
    { user }
  );
}

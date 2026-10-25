import {
  GoogleAuthProvider,
  getAuth,
  getIdTokenResult,
  onIdTokenChanged,
  signInAnonymously,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { getApp, getApps, initializeApp, type FirebaseOptions } from 'firebase/app';
import { getFunctions, httpsCallable } from 'firebase/functions';
import type { AppUser, UserRole } from '../types/game';

import {
  isSuperAdminAccount,
  registerOrUpdatePlayer,
  SUPER_ADMIN_PERMISSIONS,
  DEFAULT_PLAYER_PERMISSIONS,
} from './playerManagement';

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'مالك اللعبة (Super Admin)',
  admin: 'مسؤول (Admin)',
  private_category_creator: 'منشئ فئات خاصة',
  player: 'لاعب (Player)',
};

const AUTH_STORAGE_KEY = 'tarabba_auth_user_v1';

type TrustedRole = 'private_category_creator' | 'admin';
let currentTrustedRole: UserRole = 'player';

function normalizeEmail(value?: string | null): string {
  return (value ?? '').trim().toLowerCase();
}

export const DEFAULT_FIREBASE_CLIENT_CONFIG = {
  apiKey: 'AIzaSyAzqUgrl5kghKgxX2266o8m9PKgyWss4jA',
  projectId: 'tarbaa-iraqia',
  authDomain: 'tarbaa-iraqia.firebaseapp.com',
  storageBucket: 'tarbaa-iraqia.firebasestorage.app',
  messagingSenderId: '599381063317',
  appId: '1:599381063317:web:40d362f75a182b27774d9c',
  measurementId: 'G-JZM7NEGMQW',
};

function getRuntimeEnv(): Record<string, string | undefined> {
  const customWindow = typeof window !== 'undefined'
    ? (window as unknown as {
        __FIREBASE_CONFIG__?: Record<string, string>;
        FIREBASE_CONFIG?: Record<string, string>;
        __env__?: Record<string, string>;
      })
    : undefined;
  const windowConfig = {
    ...(customWindow?.__FIREBASE_CONFIG__ ?? {}),
    ...(customWindow?.FIREBASE_CONFIG ?? {}),
    ...(customWindow?.__env__ ?? {}),
  };

  const env: Record<string, string | undefined> = {};
  if (typeof import.meta !== 'undefined' && import.meta.env) {
    Object.assign(env, import.meta.env);
  }
  if (typeof process !== 'undefined' && process.env) {
    Object.assign(env, process.env);
  }

  return {
    ...env,
    VITE_FIREBASE_API_KEY: env.VITE_FIREBASE_API_KEY || windowConfig.apiKey || windowConfig.VITE_FIREBASE_API_KEY || DEFAULT_FIREBASE_CLIENT_CONFIG.apiKey,
    VITE_FIREBASE_AUTH_DOMAIN: env.VITE_FIREBASE_AUTH_DOMAIN || windowConfig.authDomain || windowConfig.VITE_FIREBASE_AUTH_DOMAIN || DEFAULT_FIREBASE_CLIENT_CONFIG.authDomain,
    VITE_FIREBASE_PROJECT_ID: env.VITE_FIREBASE_PROJECT_ID || windowConfig.projectId || windowConfig.VITE_FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_CLIENT_CONFIG.projectId,
    VITE_FIREBASE_STORAGE_BUCKET: env.VITE_FIREBASE_STORAGE_BUCKET || windowConfig.storageBucket || windowConfig.VITE_FIREBASE_STORAGE_BUCKET || DEFAULT_FIREBASE_CLIENT_CONFIG.storageBucket,
    VITE_FIREBASE_MESSAGING_SENDER_ID: env.VITE_FIREBASE_MESSAGING_SENDER_ID || windowConfig.messagingSenderId || windowConfig.VITE_FIREBASE_MESSAGING_SENDER_ID || DEFAULT_FIREBASE_CLIENT_CONFIG.messagingSenderId,
    VITE_FIREBASE_APP_ID: env.VITE_FIREBASE_APP_ID || windowConfig.appId || windowConfig.VITE_FIREBASE_APP_ID || DEFAULT_FIREBASE_CLIENT_CONFIG.appId,
    VITE_FIREBASE_MEASUREMENT_ID: env.VITE_FIREBASE_MEASUREMENT_ID || windowConfig.measurementId || DEFAULT_FIREBASE_CLIENT_CONFIG.measurementId,
  };
}

export function getFirebaseConfig(): FirebaseOptions {
  const env = getRuntimeEnv();
  return {
    apiKey: env.VITE_FIREBASE_API_KEY ?? '',
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
    projectId: env.VITE_FIREBASE_PROJECT_ID ?? '',
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET ?? '',
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '',
    appId: env.VITE_FIREBASE_APP_ID ?? '',
  };
}

export interface FirebaseConfigStatus {
  isConfigured: boolean;
  projectId: string;
  missingKeys: string[];
}

export function getFirebaseConfigStatus(): FirebaseConfigStatus {
  const config = getFirebaseConfig();
  const missingKeys: string[] = [];

  const check = (val?: string) =>
    typeof val === 'string' && val.trim().length > 0 && !/(your_|my_|placeholder|example)/i.test(val);

  if (!check(config.apiKey)) missingKeys.push('VITE_FIREBASE_API_KEY');
  if (!check(config.authDomain)) missingKeys.push('VITE_FIREBASE_AUTH_DOMAIN');
  if (!check(config.projectId)) missingKeys.push('VITE_FIREBASE_PROJECT_ID');
  if (!check(config.appId)) missingKeys.push('VITE_FIREBASE_APP_ID');

  return {
    isConfigured: missingKeys.length === 0,
    projectId: config.projectId || 'tarbaa-iraqia',
    missingKeys,
  };
}

export function isFirebaseConfigured(): boolean {
  return getFirebaseConfigStatus().isConfigured;
}

export function getFirebaseAppOrNull() {
  if (!isFirebaseConfigured()) {
    return null;
  }

  try {
    return getApps().length ? getApp() : initializeApp(getFirebaseConfig());
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error('Firebase initialization failure:', errorMsg);
    return getApps().length ? getApp() : null;
  }
}

export function getFirebaseAuthOrNull() {
  const app = getFirebaseAppOrNull();
  if (!app) {
    return null;
  }

  try {
    return getAuth(app);
  } catch {
    return null;
  }
}

export function createLocalUserFromEmail(email: string, displayName = 'Local User'): AppUser {
  const cleanEmail = normalizeEmail(email);
  return {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    email: cleanEmail,
    displayName: displayName || 'Local User',
    provider: 'local',
    role: 'player',
    isEmailVerified: true,
    createdAt: Date.now(),
  };
}

export function getStoredUser(): AppUser | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw) as Partial<AppUser> | null;
    if (!parsed || typeof parsed.email !== 'string') {
      return null;
    }

    return {
      ...parsed,
      email: normalizeEmail(parsed.email),
      role: getEffectiveRole(parsed.email),
      provider: parsed.provider ?? 'local',
      displayName: parsed.displayName ?? 'مستخدم',
    } as AppUser;
  } catch {
    return null;
  }
}

export function saveStoredUser(user: AppUser | null) {
  if (typeof window === 'undefined') {
    return;
  }

  if (!user) {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    return;
  }

  const isSuper = isSuperAdminAccount(user);
  const safeUser: AppUser = {
    ...user,
    email: normalizeEmail(user.email),
    role: isSuper ? 'super_admin' : (user.role ?? 'player'),
    permissions: isSuper ? SUPER_ADMIN_PERMISSIONS : user.permissions,
    provider: user.provider ?? 'local',
  };
  window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(safeUser));
}

export function getEffectiveRole(email: string | null | undefined): UserRole {
  void email;
  return 'player';
}

export function getCurrentTrustedRole(): UserRole {
  return currentTrustedRole;
}

export function getTrustedEmailRoles(): Record<string, TrustedRole> {
  return {};
}

export function isClientRoleGrantEnabled(): boolean {
  return isFirebaseConfigured();
}

async function changeAccountRole(email: string, role: TrustedRole | 'player'): Promise<void> {
  const app = getFirebaseAppOrNull();
  if (!app) {
    throw new Error('إدارة الأدوار تتطلب خادم موثوق وإعداد Firebase صالحاً.');
  }

  const setAccountRole = httpsCallable(getFunctions(app, 'us-central1'), 'setAccountRole');
  await setAccountRole({ email: normalizeEmail(email), role });
}

export function setApprovedEmail(email: string, role: TrustedRole): Promise<void> {
  return changeAccountRole(email, role);
}

export function removeApprovedEmail(email: string): Promise<void> {
  return changeAccountRole(email, 'player');
}

export function isSuperAdmin(user: AppUser | null | undefined): boolean {
  return isSuperAdminAccount(user);
}

export function isAdmin(user: AppUser | null | undefined): boolean {
  if (!user || !user.isEmailVerified) return false;
  return isSuperAdmin(user) || user.role === 'admin';
}

export function canManageSystem(user: AppUser | null | undefined): boolean {
  return isAdmin(user);
}

export function canCreateCategories(user: AppUser | null | undefined): boolean {
  if (!user || !user.isEmailVerified) return false;
  if (isSuperAdmin(user)) return true;
  return user.role === 'admin' && user.permissions?.canCreateCategories === true;
}

export function canEditCategories(user: AppUser | null | undefined): boolean {
  if (!user || !user.isEmailVerified) return false;
  if (isSuperAdmin(user)) return true;
  if (user.role === 'admin') {
    return user.permissions?.canEditCategories === true;
  }
  return false;
}

export function canDeleteCategories(user: AppUser | null | undefined): boolean {
  if (!user || !user.isEmailVerified) return false;
  if (isSuperAdmin(user)) return true;
  if (user.role === 'admin') {
    return user.permissions?.canDeleteCategories === true;
  }
  return false;
}

export function canMoveQuestions(user: AppUser | null | undefined): boolean {
  if (!user || !user.isEmailVerified) return false;
  if (isSuperAdmin(user)) return true;
  if (user.role === 'admin') {
    return user.permissions?.canMoveQuestions === true;
  }
  return false;
}

export function canManageQuestions(user: AppUser | null | undefined): boolean {
  if (!user || !user.isEmailVerified) return false;
  if (isSuperAdmin(user)) return true;
  if (user.role === 'admin') {
    return user.permissions?.canManageQuestions === true;
  }
  return false;
}

export function canCreatePrivateCategories(user: AppUser | null | undefined): boolean {
  if (!user || !user.isEmailVerified) return false;
  if (isSuperAdmin(user)) return true;
  if (user.role === 'admin') {
    return user.permissions?.canCreatePrivateCategories === true;
  }
  return user.role === 'private_category_creator';
}

function roleFromClaims(claims: Record<string, unknown>): UserRole {
  if (claims.super_admin === true) return 'super_admin';
  if (claims.admin === true) return 'admin';
  if (claims.private_category_creator === true) return 'private_category_creator';
  return 'player';
}

function permissionsFromClaims(claims: Record<string, unknown>) {
  return {
    canCreateCategories: claims.canCreateCategories === true,
    canEditCategories: claims.canEditCategories === true,
    canDeleteCategories: claims.canDeleteCategories === true,
    canMoveQuestions: claims.canMoveQuestions === true,
    canManageQuestions: claims.canManageQuestions === true,
    canCreatePrivateCategories: claims.canCreatePrivateCategories === true,
  };
}

function mapFirebaseUser(
  firebaseUser: User | null,
  roleHint: UserRole = 'player',
  providerHint?: 'google' | 'facebook' | 'local',
  permissions = DEFAULT_PLAYER_PERMISSIONS
): AppUser | null {
  if (!firebaseUser) {
    return null;
  }

  const email = normalizeEmail(firebaseUser.email ?? '');
  const isSuper = roleHint === 'super_admin' && firebaseUser.emailVerified;

  const normalizedProvider = providerHint ?? (
    firebaseUser.providerData?.some(entry => entry?.providerId?.includes('facebook')) ? 'facebook' :
    firebaseUser.providerData?.some(entry => entry?.providerId?.includes('google')) ? 'google' : 'local'
  );

  const initialUser: AppUser = {
    id: firebaseUser.uid,
    email,
    displayName: firebaseUser.displayName || email || (firebaseUser.isAnonymous ? 'ضيف' : 'مستخدم'),
    photoURL: firebaseUser.photoURL ?? undefined,
    provider: normalizedProvider,
    role: isSuper ? 'super_admin' : roleHint,
    permissions: isSuper ? SUPER_ADMIN_PERMISSIONS : permissions,
    isEmailVerified: firebaseUser.emailVerified ?? false,
    createdAt: Date.now(),
  };

  return {
    ...initialUser,
  };
}

async function mapFirebaseUserWithClaims(
  firebaseUser: User | null,
  providerHint?: 'google' | 'facebook' | 'local',
  forceRefresh = false
): Promise<AppUser | null> {
  if (!firebaseUser) return null;
  const token = await getIdTokenResult(firebaseUser, forceRefresh);
  const role = firebaseUser.emailVerified ? roleFromClaims(token.claims) : 'player';
  const permissions = role === 'super_admin'
    ? SUPER_ADMIN_PERMISSIONS
    : firebaseUser.emailVerified ? permissionsFromClaims(token.claims) : DEFAULT_PLAYER_PERMISSIONS;
  const mapped = mapFirebaseUser(firebaseUser, role, providerHint, permissions);
  if (mapped && !firebaseUser.isAnonymous) registerOrUpdatePlayer(mapped);
  return mapped;
}

export async function signInWithProvider(): Promise<AppUser> {
  if (!isFirebaseConfigured()) {
    throw new Error('لم يتم إعداد Firebase في هذا المشروع بعد. يجب توفير متغيرات VITE_FIREBASE_* قبل تسجيل الدخول.');
  }

  const auth = getFirebaseAuthOrNull();
  if (!auth) {
    throw new Error('تعذر تهيئة Firebase Auth.');
  }

  const authProvider = new GoogleAuthProvider();
  try {
    const result = await signInWithPopup(auth, authProvider);
    const appUser = await mapFirebaseUserWithClaims(result.user, 'google', true);

    if (!appUser) {
      throw new Error('فشل تعيين بيانات المستخدم بعد تسجيل الدخول.');
    }

    currentTrustedRole = appUser.role;
    saveStoredUser(appUser);
    return appUser;
  } catch (error: any) {
    const code = error?.code || '';
    if (code === 'auth/popup-blocked') {
      const err = new Error('تم حظر النافذة المنبثقة من قبل المتصفح أو إطار المعاينة. يرجى السماح بالنوافذ المنبثقة.');
      (err as any).code = code;
      throw err;
    }
    if (code === 'auth/unauthorized-domain') {
      const err = new Error('نطاق المعاينة غير مضاف إلى قائمة النطاقات المصرح بها (Authorized Domains) في Firebase Console.');
      (err as any).code = code;
      throw err;
    }
    if (code === 'auth/popup-closed-by-user') {
      const err = new Error('تم إغلاق نافذة تسجيل الدخول قبل اكتمال العملية.');
      (err as any).code = code;
      throw err;
    }
    throw error;
  }
}

export async function signInAsGuest(): Promise<AppUser | null> {
  if (!isFirebaseConfigured()) {
    return null;
  }

  const auth = getFirebaseAuthOrNull();
  if (!auth) {
    throw new Error('تعذر تهيئة Firebase Auth لإنشاء جلسة ضيف.');
  }

  const result = await signInAnonymously(auth);
  const appUser = await mapFirebaseUserWithClaims(result.user, 'local', true);
  if (!appUser) {
    throw new Error('تعذر إعداد جلسة الضيف بعد مصادقة Firebase.');
  }

  currentTrustedRole = 'player';
  saveStoredUser(appUser);
  return appUser;
}

export async function signOutCurrentUser() {
  const auth = getFirebaseAuthOrNull();
  if (auth) {
    await signOut(auth);
  }
  currentTrustedRole = 'player';
  saveStoredUser(null);
}

export function subscribeToAuthState(onUser: (user: AppUser | null) => void) {
  const auth = getFirebaseAuthOrNull();
  if (!auth) {
    currentTrustedRole = 'player';
    onUser(getStoredUser());
    return () => undefined;
  }

  let authStateVersion = 0;
  let forceInitialTokenRefresh = true;
  return onIdTokenChanged(auth, firebaseUser => {
    const currentVersion = ++authStateVersion;
    const forceRefresh = forceInitialTokenRefresh;
    forceInitialTokenRefresh = false;
    currentTrustedRole = 'player';
    const providerHint = firebaseUser?.providerData?.[0]?.providerId === 'facebook.com'
      ? 'facebook'
      : firebaseUser?.providerData?.[0]?.providerId === 'google.com' ? 'google' : 'local';
    void mapFirebaseUserWithClaims(firebaseUser, providerHint, forceRefresh).then(appUser => {
      if (currentVersion !== authStateVersion) return;
      currentTrustedRole = appUser?.role ?? 'player';
      saveStoredUser(appUser);
      onUser(appUser);
    }).catch(error => {
      if (currentVersion !== authStateVersion) return;
      console.warn('تعذر قراءة أدوار Firebase الموثوقة:', error);
      const safeUser = mapFirebaseUser(firebaseUser, 'player', providerHint);
      saveStoredUser(safeUser);
      onUser(safeUser);
    });
  });
}

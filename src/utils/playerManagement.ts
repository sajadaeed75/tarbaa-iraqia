import type { AppUser, AdminPermissions, UserRole } from '../types/game';

export interface RegisteredPlayerRecord {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  permissions: AdminPermissions;
  provider: 'google' | 'facebook' | 'local';
  isEmailVerified: boolean;
  createdAt: number;
  lastLoginAt: number;
  isSuperAdminProtected?: boolean;
}

const REGISTERED_PLAYERS_KEY = 'tarabba_registered_players_v1';
export const SUPER_ADMIN_PRIMARY_EMAIL = 'sajadarabic0@gmail.com';

export const DEFAULT_ADMIN_PERMISSIONS: AdminPermissions = {
  canCreateCategories: false,
  canEditCategories: false,
  canDeleteCategories: false, // Explicitly granted by Super Admin
  canMoveQuestions: false,     // Explicitly granted by Super Admin
  canManageQuestions: false,
  canCreatePrivateCategories: false,
};

export const SUPER_ADMIN_PERMISSIONS: AdminPermissions = {
  canCreateCategories: true,
  canEditCategories: true,
  canDeleteCategories: true,
  canMoveQuestions: true,
  canManageQuestions: true,
  canCreatePrivateCategories: true,
};

export const DEFAULT_PLAYER_PERMISSIONS: AdminPermissions = {
  canCreateCategories: false,
  canEditCategories: false,
  canDeleteCategories: false,
  canMoveQuestions: false,
  canManageQuestions: false,
  canCreatePrivateCategories: false,
};

function normalizeEmail(email?: string | null): string {
  return (email ?? '').trim().toLowerCase();
}

export function isSuperAdminAccount(user: AppUser | null | undefined): boolean {
  return !!user && user.role === 'super_admin' && user.isEmailVerified;
}

export function readRegisteredPlayers(): RegisteredPlayerRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(REGISTERED_PLAYERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRegisteredPlayers(players: RegisteredPlayerRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REGISTERED_PLAYERS_KEY, JSON.stringify(players));
  } catch (err) {
    console.warn('Failed to save registered players:', err);
  }
}

/**
 * Registers or updates an authenticated user in the player registry.
 * Guarantees that the Super Admin primary account is always given role 'super_admin'
 * and full permissions, and protected against overwrite.
 */
export function registerOrUpdatePlayer(user: AppUser): RegisteredPlayerRecord {
  const players = readRegisteredPlayers();
  const normalizedEmail = normalizeEmail(user.email);
  const isSuper = user.role === 'super_admin' && user.isEmailVerified;

  const existingIndex = players.findIndex(p => p.uid === user.id || normalizeEmail(p.email) === normalizedEmail);

  let record: RegisteredPlayerRecord;

  if (existingIndex >= 0) {
    const prev = players[existingIndex];
    const role: UserRole = isSuper ? 'super_admin' : (user.role === 'admin' && user.isEmailVerified
      ? 'admin'
      : user.role === 'private_category_creator' && user.isEmailVerified
        ? 'private_category_creator'
        : 'player');
    const permissions: AdminPermissions = isSuper
      ? SUPER_ADMIN_PERMISSIONS
      : (role === 'admin' ? { ...DEFAULT_ADMIN_PERMISSIONS, ...(user.permissions ?? {}) } : DEFAULT_PLAYER_PERMISSIONS);

    record = {
      ...prev,
      uid: user.id || prev.uid,
      email: normalizedEmail || prev.email,
      displayName: user.displayName || prev.displayName,
      photoURL: user.photoURL || prev.photoURL,
      provider: user.provider || prev.provider,
      isEmailVerified: user.isEmailVerified,
      role,
      permissions,
      lastLoginAt: Date.now(),
      isSuperAdminProtected: isSuper,
    };
    players[existingIndex] = record;
  } else {
    const role: UserRole = isSuper ? 'super_admin' : (user.isEmailVerified ? user.role : 'player');
    const permissions: AdminPermissions = isSuper
      ? SUPER_ADMIN_PERMISSIONS
      : (role === 'admin'
        ? { ...DEFAULT_ADMIN_PERMISSIONS, ...(user.permissions ?? {}) }
        : DEFAULT_PLAYER_PERMISSIONS);

    record = {
      uid: user.id,
      email: normalizedEmail,
      displayName: user.displayName || 'لاعب',
      photoURL: user.photoURL,
      provider: user.provider,
      isEmailVerified: user.isEmailVerified,
      role,
      permissions,
      createdAt: user.createdAt || Date.now(),
      lastLoginAt: Date.now(),
      isSuperAdminProtected: isSuper,
    };
    players.push(record);
  }

  saveRegisteredPlayers(players);
  return record;
}

/**
 * Returns registered players list.
 * STRICT SECURITY: ONLY callable by the Super Admin.
 */
export function getRegisteredPlayersList(currentUser: AppUser | null): RegisteredPlayerRecord[] {
  if (!isSuperAdminAccount(currentUser)) {
    throw new Error('صلاحية مرفوضة: قائمة اللاعبين الإدارية مخصصة لمالك اللعبة (Super Admin) حصراً.');
  }

  const list = readRegisteredPlayers();
  // Ensure super admin record exists in list if not already
  if (currentUser && !list.some(p => normalizeEmail(p.email) === normalizeEmail(currentUser.email))) {
    const record = registerOrUpdatePlayer(currentUser);
    return [record, ...list];
  }
  return list;
}

/**
 * Updates a player's role (Super Admin only).
 * Protected against demoting or modifying the Super Admin.
 */
export function updatePlayerRole(
  currentUser: AppUser | null,
  targetUid: string,
  newRole: 'admin' | 'player'
): RegisteredPlayerRecord {
  if (!isSuperAdminAccount(currentUser)) {
    throw new Error('صلاحية مرفوضة: تغيير أدوار اللاعبين محصور بمالك اللعبة (Super Admin).');
  }

  const players = readRegisteredPlayers();
  const targetIndex = players.findIndex(p => p.uid === targetUid);
  if (targetIndex < 0) {
    throw new Error('المستخدم المطلوب غير موجود في سجل اللاعبين.');
  }

  const target = players[targetIndex];
  if (normalizeEmail(target.email) === SUPER_ADMIN_PRIMARY_EMAIL || target.role === 'super_admin') {
    throw new Error('لا يمكن تعديل أو تخفيض رتبة مالك اللعبة (Super Admin). الحساب محمي بالكامل.');
  }

  const updatedPermissions: AdminPermissions = newRole === 'admin'
    ? { ...DEFAULT_ADMIN_PERMISSIONS, ...(target.permissions || {}) }
    : DEFAULT_PLAYER_PERMISSIONS;

  const updated: RegisteredPlayerRecord = {
    ...target,
    role: newRole,
    permissions: updatedPermissions,
  };

  players[targetIndex] = updated;
  saveRegisteredPlayers(players);
  return updated;
}

/**
 * Updates an Admin's granular permissions (Super Admin only).
 */
export function updatePlayerPermissions(
  currentUser: AppUser | null,
  targetUid: string,
  permissions: AdminPermissions
): RegisteredPlayerRecord {
  if (!isSuperAdminAccount(currentUser)) {
    throw new Error('صلاحية مرفوضة: تعديل الصلاحيات الإدارية محصور بمالك اللعبة (Super Admin).');
  }

  const players = readRegisteredPlayers();
  const targetIndex = players.findIndex(p => p.uid === targetUid);
  if (targetIndex < 0) {
    throw new Error('المستخدم المطلوب غير موجود.');
  }

  const target = players[targetIndex];
  if (normalizeEmail(target.email) === SUPER_ADMIN_PRIMARY_EMAIL || target.role === 'super_admin') {
    throw new Error('حساب مالك اللعبة محمي ويمتلك كافة الصلاحيات دائماً.');
  }

  if (target.role !== 'admin') {
    throw new Error('لا يمكن تعديل الصلاحيات الإدارية للاعب عادي؛ يجب ترقيته إلى مسؤول أولاً.');
  }

  const updated: RegisteredPlayerRecord = {
    ...target,
    permissions: { ...permissions },
  };

  players[targetIndex] = updated;
  saveRegisteredPlayers(players);
  return updated;
}

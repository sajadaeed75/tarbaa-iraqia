import React, { useEffect, useState } from 'react';
import { ArrowRight, Layers3, LogOut, ShieldCheck } from 'lucide-react';
import type { AppUser } from '../types/game';
import { CategoryManagementModal } from './CategoryManagementModal';
import {
  canCreateCategories,
  canDeleteCategories,
  canEditCategories,
  canManageQuestions,
  canManageSystem,
  isSuperAdmin,
  signInWithProvider,
  signOutCurrentUser,
  subscribeToAuthState,
} from '../utils/auth';
import {
  deleteCategory,
  getStoredCategories,
  subscribeToRemoteCategories,
  upsertCategory,
  type StoredCategoryRecord,
} from '../utils/categoryLibrary';

export const AdminDashboard: React.FC = () => {
  const [user, setUser] = useState<AppUser | null>(null);
  const [records, setRecords] = useState<StoredCategoryRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const hasDashboardPermission = !!user && user.isEmailVerified && (
    isSuperAdmin(user)
    || canCreateCategories(user)
    || canEditCategories(user)
    || canDeleteCategories(user)
    || canManageQuestions(user)
  );

  useEffect(() => subscribeToAuthState(setUser), []);

  useEffect(() => {
    if (!user || !hasDashboardPermission) {
      setRecords([]);
      return;
    }
    setRecords(getStoredCategories());
    return subscribeToRemoteCategories(user, setRecords, syncError => {
      setError(`تعذرت مزامنة المحتوى: ${syncError.message}`);
    });
  }, [user?.id, user?.role, user?.isEmailVerified, hasDashboardPermission]);

  const logIn = async () => {
    setBusy(true);
    setError('');
    try {
      await signInWithProvider();
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'تعذر تسجيل الدخول بواسطة Google.');
    } finally {
      setBusy(false);
    }
  };

  const logOut = async () => {
    await signOutCurrentUser();
    setUser(null);
  };

  const saveCategory = async (record: StoredCategoryRecord) => {
    if (!user || !canManageSystem(user)) throw new Error('هذه اللوحة مخصصة للمسؤولين المخوّلين.');
    return upsertCategory(record, { user });
  };

  const removeCategory = async (categoryId: string) => {
    if (!user || !canManageSystem(user)) throw new Error('هذه العملية مخصصة للمسؤولين المخوّلين.');
    return deleteCategory(categoryId, { user, keepBuiltInTombstone: isSuperAdmin(user) });
  };

  const isAuthorized = !!user && hasDashboardPermission && canManageSystem(user);

  return (
    <main dir="rtl" className="min-h-screen bg-slate-950 text-white">
      <header className="border-b border-slate-800 bg-slate-900/80 px-4 py-4 sm:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-amber-400/10 p-2 text-amber-300"><Layers3 className="h-5 w-5" /></div>
            <div>
              <p className="text-xs font-bold text-amber-300">تَرَبَّعْ عِرَاقِي</p>
              <h1 className="font-black">لوحة إدارة المحتوى</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {user && <span className="hidden text-sm text-slate-300 sm:block">{user.displayName}</span>}
            {user && <button type="button" onClick={() => void logOut()} className="flex items-center gap-2 rounded-xl border border-slate-700 px-3 py-2 text-sm"><LogOut className="h-4 w-4" /> خروج</button>}
            <a href="/" className="flex items-center gap-2 rounded-xl bg-slate-800 px-3 py-2 text-sm"><ArrowRight className="h-4 w-4" /> إلى اللعبة</a>
          </div>
        </div>
      </header>
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-8">
        {!user ? (
          <div className="mx-auto max-w-xl rounded-3xl border border-slate-800 bg-slate-900 p-8 text-center shadow-2xl">
            <ShieldCheck className="mx-auto h-10 w-10 text-amber-300" />
            <h2 className="mt-4 text-2xl font-black">دخول المسؤولين المخوّلين</h2>
            <p className="mt-2 text-sm leading-7 text-slate-300">سجّل الدخول بحساب Google المرتبط بصلاحية إدارية موثّقة. تسجيل الدخول وحده لا يمنح صلاحية الإدارة.</p>
            {error && <p role="alert" className="mt-4 text-sm text-rose-300">{error}</p>}
            <button type="button" disabled={busy} onClick={() => void logIn()} className="mt-6 rounded-xl bg-amber-400 px-5 py-3 font-black text-slate-950 disabled:opacity-50">
              {busy ? 'جارٍ تسجيل الدخول…' : 'تسجيل الدخول عبر Google'}
            </button>
          </div>
        ) : !isAuthorized ? (
          <div className="mx-auto max-w-xl rounded-3xl border border-rose-500/30 bg-rose-950/20 p-8 text-center">
            <ShieldCheck className="mx-auto h-10 w-10 text-rose-300" />
            <h2 className="mt-4 text-xl font-black">لا توجد صلاحية إدارية</h2>
            <p className="mt-2 text-sm text-slate-300">تم التحقق من الحساب، لكنه غير مخوّل لإدارة محتوى اللعبة. لا تمنح هذه الصفحة الصلاحيات تلقائياً.</p>
          </div>
        ) : (
          <div>
            <div className="mb-4 rounded-2xl border border-emerald-500/20 bg-emerald-950/20 p-4 text-sm text-emerald-100">
              دخول موثّق · {isSuperAdmin(user) ? 'سوبر أدمن' : 'مسؤول مخوّل'} · التغييرات تحفظ مباشرة عبر Firebase.
            </div>
            {error && <p role="alert" className="mb-4 rounded-xl bg-rose-950/40 p-3 text-sm text-rose-200">{error}</p>}
            <CategoryManagementModal
              user={user}
              records={records}
              isAdmin
              standalone
              onClose={() => window.location.assign('/')}
              onSave={saveCategory}
              onDelete={removeCategory}
            />
          </div>
        )}
      </section>
    </main>
  );
};

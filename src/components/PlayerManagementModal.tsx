import React, { useState, useEffect } from 'react';
import {
  X,
  Crown,
  Shield,
  ShieldAlert,
  ShieldCheck,
  User,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Search,
  Settings,
  UserCheck,
  UserMinus,
  Loader2,
} from 'lucide-react';
import type { AppUser, AdminPermissions } from '../types/game';
import {
  isSuperAdminAccount,
  type RegisteredPlayerRecord,
} from '../utils/playerManagement';
import {
  listFirebasePlayers,
  setFirebasePlayerPermissions,
  setFirebasePlayerRole,
} from '../utils/adminApi';
import { soundManager } from '../utils/audio';

interface PlayerManagementModalProps {
  currentUser: AppUser;
  onClose: () => void;
  onPlayerRoleChanged?: () => void;
}

export const PlayerManagementModal: React.FC<PlayerManagementModalProps> = ({
  currentUser,
  onClose,
  onPlayerRoleChanged,
}) => {
  // Hard security check: ONLY Super Admin may access
  const isSuper = isSuperAdminAccount(currentUser);

  const [players, setPlayers] = useState<RegisteredPlayerRecord[]>([]);
  const [loadingPlayers, setLoadingPlayers] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState<string | null>(null);

  // Modal for editing granular admin permissions
  const [permTarget, setPermTarget] = useState<RegisteredPlayerRecord | null>(null);
  const [draftPerms, setDraftPerms] = useState<AdminPermissions>({
    canCreateCategories: false,
    canEditCategories: false,
    canDeleteCategories: false,
    canMoveQuestions: false,
    canManageQuestions: false,
    canCreatePrivateCategories: false,
  });

  const loadPlayers = async () => {
    setLoadingPlayers(true);
    setError(null);
    try {
      const list = await listFirebasePlayers(currentUser);
      setPlayers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل قائمة اللاعبين.');
    } finally {
      setLoadingPlayers(false);
    }
  };

  useEffect(() => {
    if (isSuper) {
      loadPlayers();
    }
  }, [isSuper]);

  if (!isSuper) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4">
        <div className="w-full max-w-md rounded-3xl border border-red-500/40 bg-slate-900 p-6 text-center text-white">
          <ShieldAlert className="w-12 h-12 mx-auto text-red-400 mb-3" />
          <h3 className="text-xl font-bold">صلاحية غير كافية</h3>
          <p className="mt-2 text-xs text-slate-300">
            هذه الصفحة الإدارية مخصصة لمالك اللعبة (Super Admin) حصراً.
          </p>
          <button
            onClick={onClose}
            className="mt-5 w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-bold text-white transition"
          >
            إغلاق
          </button>
        </div>
      </div>
    );
  }

  const handleCopyUid = async (uid: string) => {
    try {
      await navigator.clipboard.writeText(uid);
      setCopiedUid(uid);
      setTimeout(() => setCopiedUid(null), 2000);
    } catch {
      // fallback
    }
  };

  const handleToggleRole = async (target: RegisteredPlayerRecord) => {
    if (target.isSuperAdminProtected || target.role === 'super_admin') {
      alert('حساب مالك اللعبة محمي ولا يمكن تعديله أو تخفيضه.');
      return;
    }

    const nextRole: 'admin' | 'player' = target.role === 'admin' ? 'player' : 'admin';
    const confirmMsg = nextRole === 'admin'
      ? `هل تريد ترقية اللاعب «${target.displayName || target.email}» إلى مسؤول (Admin)؟`
      : `هل تريد تخفيض المسؤول «${target.displayName || target.email}» إلى لاعب عادي وسحب صلاحياته؟`;

    if (!window.confirm(confirmMsg)) return;

    setBusyUid(target.uid);
    setError(null);
    setNotice(null);
    try {
      soundManager.playClick();
      await setFirebasePlayerRole(currentUser, target.uid, nextRole);
      setNotice(`تم تغيير دور ${target.displayName || target.email} بنجاح إلى ${nextRole === 'admin' ? 'مسؤول (Admin)' : 'لاعب عادي'}.`);
      await loadPlayers();
      onPlayerRoleChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'فشل تغيير دور المستخدم.');
    } finally {
      setBusyUid(null);
    }
  };

  const openPermModal = (player: RegisteredPlayerRecord) => {
    setPermTarget(player);
    setDraftPerms({
      canCreateCategories: player.permissions?.canCreateCategories ?? false,
      canEditCategories: player.permissions?.canEditCategories ?? false,
      canDeleteCategories: player.permissions?.canDeleteCategories ?? false,
      canMoveQuestions: player.permissions?.canMoveQuestions ?? false,
      canManageQuestions: player.permissions?.canManageQuestions ?? false,
      canCreatePrivateCategories: player.permissions?.canCreatePrivateCategories ?? false,
    });
  };

  const handleSavePermissions = async () => {
    if (!permTarget) return;
    setBusyUid(permTarget.uid);
    setError(null);
    try {
      soundManager.playSelect();
      await setFirebasePlayerPermissions(currentUser, permTarget.uid, draftPerms);
      setNotice(`تم تحديث الصلاحيات الدقيقة للمسؤول «${permTarget.displayName || permTarget.email}» بنجاح.`);
      setPermTarget(null);
      await loadPlayers();
      onPlayerRoleChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'فشل حفظ الصلاحيات.');
    } finally {
      setBusyUid(null);
    }
  };

  const filteredPlayers = players.filter(p => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      p.displayName?.toLowerCase().includes(term) ||
      p.email?.toLowerCase().includes(term) ||
      p.uid?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-5 backdrop-blur-md">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-amber-500/30 bg-slate-900 shadow-2xl shadow-black/80">
        {/* Header */}
        <header className="flex items-center justify-between border-b border-slate-800 bg-slate-950/60 p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400">
              <Crown className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-widest text-amber-400">خاص بالسوبر أدمن</span>
                <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300 border border-amber-500/30">
                  مالك اللعبة
                </span>
              </div>
              <h2 className="mt-0.5 text-lg sm:text-xl font-black text-white">إدارة اللاعبين والأدوار والصلاحيات</h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white transition cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        {/* Status Messages */}
        {notice && (
          <div className="m-4 mb-0 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{notice}</span>
          </div>
        )}
        {error && (
          <div className="m-4 mb-0 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {/* Toolbar */}
        <div className="p-4 bg-slate-900 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="ابحث بالاسم أو البريد الإلكتروني أو معرّف UID..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-9 pl-3 py-2 text-xs text-white placeholder-slate-500 font-bold focus:outline-none focus:border-amber-400 transition"
            />
          </div>
          <div className="flex items-center gap-2 text-xs font-bold text-slate-400">
            <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300">
              إجمالي الحسابات: <strong className="text-white">{players.length}</strong>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-cyan-950/40 border border-cyan-800/40 text-cyan-300">
              المسؤولون: <strong className="text-white">{players.filter(p => p.role === 'admin').length}</strong>
            </span>
          </div>
        </div>

        {/* Players List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 scrollbar-thin scrollbar-thumb-slate-700">
          {loadingPlayers ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm font-bold text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin" />
              جارٍ تحميل حسابات Firebase...
            </div>
          ) : filteredPlayers.length === 0 ? (
            <div className="text-center py-12 text-slate-500 space-y-2">
              <User className="w-10 h-10 mx-auto opacity-30" />
              <p className="text-sm font-bold">لا يوجد لاعبون مسجلون يطابقون بحثك.</p>
            </div>
          ) : (
            filteredPlayers.map(player => {
              const isSuperTarget = player.isSuperAdminProtected || player.role === 'super_admin';
              const isAdminTarget = player.role === 'admin';
              const isCurrentSessionUser = player.uid === currentUser.id;

              return (
                <div
                  key={player.uid}
                  className={`p-4 rounded-2xl border transition flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                    isSuperTarget
                      ? 'bg-amber-950/20 border-amber-500/40'
                      : isAdminTarget
                      ? 'bg-cyan-950/20 border-cyan-500/30'
                      : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {/* Left: Player Info */}
                  <div className="flex items-start gap-3">
                    <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 font-black text-sm ${
                      isSuperTarget
                        ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20'
                        : isAdminTarget
                        ? 'bg-cyan-600 text-white'
                        : 'bg-slate-800 text-slate-300'
                    }`}>
                      {isSuperTarget ? (
                        <Crown className="w-5 h-5" />
                      ) : isAdminTarget ? (
                        <Shield className="w-5 h-5" />
                      ) : (
                        <User className="w-5 h-5" />
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-black text-sm text-white">
                          {player.displayName || 'لاعب'}
                        </span>
                        {isCurrentSessionUser && (
                          <span className="text-[10px] bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded border border-slate-700">
                            أنت
                          </span>
                        )}
                        {/* Role Badge */}
                        {isSuperTarget ? (
                          <span className="flex items-center gap-1 text-[11px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2 py-0.5 rounded-md">
                            <Crown className="w-3 h-3 text-amber-400" />
                            مالك اللعبة (Super Admin)
                          </span>
                        ) : isAdminTarget ? (
                          <span className="flex items-center gap-1 text-[11px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 px-2 py-0.5 rounded-md">
                            <ShieldCheck className="w-3 h-3 text-cyan-400" />
                            مسؤول (Admin)
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold bg-slate-800 text-slate-400 px-2 py-0.5 rounded-md border border-slate-700">
                            لاعب (Player)
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 font-mono">
                        <span className="text-slate-300">{player.email}</span>
                        <div className="flex items-center gap-1 text-[10px] text-slate-500 bg-slate-900/80 px-2 py-0.5 rounded border border-slate-800">
                          <span>UID:</span>
                          <span className="truncate max-w-[120px]">{player.uid}</span>
                          <button
                            onClick={() => handleCopyUid(player.uid)}
                            className="text-slate-400 hover:text-amber-400 transition"
                            title="نسخ معرّف UID"
                          >
                            {copiedUid === player.uid ? (
                              <Check className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Display active granular permissions for Admin */}
                      {isAdminTarget && player.permissions && (
                        <div className="flex flex-wrap gap-1 pt-1 text-[10px]">
                          {player.permissions.canEditCategories && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-800/40">
                              ✓ تعديل الفئات
                            </span>
                          )}
                          {player.permissions.canCreateCategories && (
                            <span className="px-1.5 py-0.5 rounded bg-teal-950/60 text-teal-300 border border-teal-800/40">
                              ✓ إنشاء الفئات
                            </span>
                          )}
                          {player.permissions.canDeleteCategories && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-950/60 text-rose-300 border border-rose-800/40">
                              ✓ حذف الفئات
                            </span>
                          )}
                          {player.permissions.canMoveQuestions && (
                            <span className="px-1.5 py-0.5 rounded bg-purple-950/60 text-purple-300 border border-purple-800/40">
                              ✓ نقل الأسئلة
                            </span>
                          )}
                          {player.permissions.canManageQuestions && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-950/60 text-blue-300 border border-blue-800/40">
                              ✓ إدارة محتوى الأسئلة
                            </span>
                          )}
                          {player.permissions.canCreatePrivateCategories && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-950/60 text-amber-300 border border-amber-800/40">
                              ✓ إنشاء فئات خاصة
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                    {isSuperTarget ? (
                      <span className="text-xs font-bold text-amber-400/80 bg-amber-500/10 px-3 py-1.5 rounded-xl border border-amber-500/20">
                        حساب محمي دائماً
                      </span>
                    ) : (
                      <>
                        {isAdminTarget && (
                          <button
                            onClick={() => openPermModal(player)}
                            disabled={busyUid !== null}
                            className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 transition cursor-pointer disabled:opacity-50"
                          >
                            <Settings className="w-3.5 h-3.5 text-cyan-400" />
                            <span>تعديل الصلاحيات</span>
                          </button>
                        )}

                        <button
                          onClick={() => handleToggleRole(player)}
                          disabled={busyUid !== null}
                          className={`flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer disabled:opacity-50 ${
                            isAdminTarget
                              ? 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30'
                              : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          }`}
                        >
                          {busyUid === player.uid ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : isAdminTarget ? (
                            <>
                              <UserMinus className="w-3.5 h-3.5" />
                              <span>تخفيض إلى لاعب</span>
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>ترقية إلى مسؤول</span>
                            </>
                          )}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Permissions Editor Modal */}
      {permTarget && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-md rounded-3xl border border-cyan-500/40 bg-slate-900 p-5 shadow-2xl shadow-black/80 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <p className="text-[11px] font-bold text-cyan-400 uppercase tracking-widest">تخصيص الصلاحيات</p>
                <h3 className="text-base font-black text-white mt-0.5">
                  صلاحيات المسؤول: {permTarget.displayName || permTarget.email}
                </h3>
              </div>
              <button
                onClick={() => setPermTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              حدّد بدقة العمليات التي يحق لهذا المسؤول إجراؤها. لن يتمكن من تنفيذ أي عملية لم يتم تحديدها هنا:
            </p>

            <div className="space-y-2.5 pt-1">
              <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-slate-700 cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={draftPerms.canCreateCategories}
                  onChange={e => setDraftPerms(prev => ({ ...prev, canCreateCategories: e.target.checked }))}
                  className="mt-0.5 h-4 w-4 rounded accent-teal-500"
                />
                <div className="text-xs">
                  <p className="font-bold text-white">إنشاء الفئات العامة والمجتمعية</p>
                  <p className="text-slate-400 text-[11px]">السماح بإنشاء فئات جديدة؛ لا يمنح هذا الإذن تعديل الفئات القائمة أو حذفها</p>
                </div>
              </label>
              {/* canEditCategories */}
              <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-slate-700 cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={draftPerms.canEditCategories}
                  onChange={e => setDraftPerms(prev => ({ ...prev, canEditCategories: e.target.checked }))}
                  className="mt-0.5 h-4 w-4 rounded accent-cyan-500"
                />
                <div className="text-xs">
                  <p className="font-bold text-white">تعديل الفئات</p>
                  <p className="text-slate-400 text-[11px]">السماح بتعديل أسماء وأوصاف وصور الفئات</p>
                </div>
              </label>

              {/* canDeleteCategories */}
              <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-slate-700 cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={draftPerms.canDeleteCategories}
                  onChange={e => setDraftPerms(prev => ({ ...prev, canDeleteCategories: e.target.checked }))}
                  className="mt-0.5 h-4 w-4 rounded accent-rose-500"
                />
                <div className="text-xs">
                  <p className="font-bold text-white">حذف الفئات وأسئلتها</p>
                  <p className="text-slate-400 text-[11px]">السماح بحذف الفئات والبيانات المرتبطة بها نهائياً</p>
                </div>
              </label>

              {/* canMoveQuestions */}
              <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-slate-700 cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={draftPerms.canMoveQuestions}
                  onChange={e => setDraftPerms(prev => ({ ...prev, canMoveQuestions: e.target.checked }))}
                  className="mt-0.5 h-4 w-4 rounded accent-purple-500"
                />
                <div className="text-xs">
                  <p className="font-bold text-white">نقل الأسئلة بين الفئات</p>
                  <p className="text-slate-400 text-[11px]">السماح بنقل الأسئلة من فئة إلى فئة أخرى في بنك الأسئلة</p>
                </div>
              </label>

              {/* canManageQuestions */}
              <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-slate-700 cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={draftPerms.canManageQuestions}
                  onChange={e => setDraftPerms(prev => ({ ...prev, canManageQuestions: e.target.checked }))}
                  className="mt-0.5 h-4 w-4 rounded accent-blue-500"
                />
                <div className="text-xs">
                  <p className="font-bold text-white">إدارة محتوى الأسئلة</p>
                  <p className="text-slate-400 text-[11px]">السماح بإضافة وتعديل وحذف أسئلة الفئات</p>
                </div>
              </label>

              {/* canCreatePrivateCategories */}
              <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-slate-700 cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={draftPerms.canCreatePrivateCategories}
                  onChange={e => setDraftPerms(prev => ({ ...prev, canCreatePrivateCategories: e.target.checked }))}
                  className="mt-0.5 h-4 w-4 rounded accent-amber-500"
                />
                <div className="text-xs">
                  <p className="font-bold text-white">إنشاء الفئات الخاصة</p>
                  <p className="text-slate-400 text-[11px]">السماح بإنشاء ونشر فئات خاصة (Private)</p>
                </div>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setPermTarget(null)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 transition"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleSavePermissions}
                disabled={busyUid !== null}
                className="px-4 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-xs font-black text-white transition flex items-center gap-1.5"
              >
                {busyUid !== null && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>حفظ الصلاحيات</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React from 'react';
import { X, LogOut, Shield, UserRound, Mail, KeyRound, CheckCircle2 } from 'lucide-react';
import type { AppUser } from '../types/game';
import { ROLE_LABELS } from '../utils/auth';

interface ProfileModalProps {
  user: AppUser | null;
  verifiedSuperAdmin: boolean;
  onClose: () => void;
  onLogout: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ user, verifiedSuperAdmin, onClose, onLogout }) => {
  if (!user) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-3xl border border-slate-700 bg-slate-900 p-5 shadow-2xl shadow-black/50">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.2em] text-amber-300">الملف الشخصي</p>
            <h3 className="mt-2 text-2xl font-black text-white">{user.displayName}</h3>
          </div>
          <button onClick={onClose} className="rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-200 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-[140px_1fr]">
          <div className="flex items-center justify-center rounded-3xl bg-gradient-to-br from-amber-500/20 to-sky-500/20 p-2">
            {user.photoURL ? (
              <img src={user.photoURL} alt={user.displayName} className="h-28 w-28 rounded-full object-cover border border-white/20" />
            ) : (
              <div className="flex h-28 w-28 items-center justify-center rounded-full border border-slate-700 bg-slate-800 text-2xl font-black text-amber-300">
                <UserRound className="h-10 w-10" />
              </div>
            )}
          </div>

          <div className="space-y-3 text-sm text-slate-200">
            <div className="flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-950/60 p-3">
              <Mail className="h-4 w-4 text-sky-300" />
              <span>{user.email || 'ضيف بدون بريد إلكتروني'}</span>
            </div>
            <div className="flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-950/60 p-3">
              <Shield className="h-4 w-4 text-emerald-300" />
              <span>الدور: {ROLE_LABELS[user.role]}</span>
            </div>
            <div className="flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-950/60 p-3">
              <KeyRound className="h-4 w-4 text-violet-300" />
              <span>مزود الحساب: {!user.email ? 'Firebase Anonymous' : user.provider === 'google' ? 'Google' : user.provider === 'facebook' ? 'Facebook (حساب سابق)' : 'محلي'}</span>
            </div>
          </div>
        </div>

        {verifiedSuperAdmin && (
          <div className="mt-5 flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>مشروع Firebase مهيأ بنجاح</span>
          </div>
        )}

        <div className="mt-6 flex justify-end gap-3">
          <button onClick={onLogout} className="flex items-center gap-2 rounded-xl border border-rose-700 bg-rose-500/10 px-4 py-2 text-sm font-black text-rose-200 cursor-pointer">
            <LogOut className="h-4 w-4" />
            تسجيل الخروج
          </button>
          <button onClick={onClose} className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-black text-white cursor-pointer">
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};

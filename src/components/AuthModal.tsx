import React, { useState } from 'react';
import { X, ShieldCheck, Chrome, AlertCircle, Loader2, Globe, Copy, Check } from 'lucide-react';
import { getFirebaseConfigStatus } from '../utils/auth';

interface AuthModalProps {
  onClose: () => void;
  onSignIn: () => Promise<void> | void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ onClose, onSignIn }) => {
  const status = getFirebaseConfigStatus();
  const configured = status.isConfigured;
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDomainError, setIsDomainError] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const currentHostname = typeof window !== 'undefined' ? window.location.hostname : '';

  const handleCopyHostname = async () => {
    if (!currentHostname) return;
    try {
      await navigator.clipboard.writeText(currentHostname);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      // Fallback if clipboard API is restricted
      const textarea = document.createElement('textarea');
      textarea.value = currentHostname;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setErrorMessage(null);
    setIsDomainError(false);
    try {
      await onSignIn();
    } catch (err: any) {
      const msg = err?.code === 'auth/operation-not-allowed'
        ? 'تسجيل الدخول عبر Google غير مفعّل في إعدادات Firebase لهذا المشروع.'
        : err?.code === 'auth/network-request-failed'
          ? 'تعذر الاتصال بخدمة المصادقة. تحقق من اتصال الإنترنت ثم أعد المحاولة.'
          : err instanceof Error ? err.message : 'حدث خطأ غير متوقع أثناء تسجيل الدخول.';
      setErrorMessage(msg);
      if (
        err?.code === 'auth/unauthorized-domain' ||
        msg.includes('Authorized Domains') ||
        msg.includes('نطاق المعاينة غير مضاف')
      ) {
        setIsDomainError(true);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-slate-700 bg-slate-900 p-5 shadow-2xl shadow-black/50">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.2em] text-amber-300">الحساب</p>
            <h3 className="mt-2 text-2xl font-black text-white">تسجيل الدخول</h3>
          </div>
          <button onClick={onClose} className="rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-200 cursor-pointer hover:bg-slate-700 transition">
            <X className="h-4 w-4" />
          </button>
        </div>

        {errorMessage && (
          <div className="mt-4 rounded-2xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-200 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-red-300">تعذر إكمال تسجيل الدخول</p>
              <p className="leading-relaxed text-[11px]">{errorMessage}</p>
            </div>
          </div>
        )}

        {isDomainError && (
          <div className="mt-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200 space-y-3">
            <div className="flex items-center gap-2 font-bold text-amber-300">
              <Globe className="w-4 h-4 shrink-0" />
              <span>خطوة مطلوبة في Firebase Console: إضافة نطاق المعاينة</span>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-300">
              لتسجيل الدخول بـ Google في المعاينة، يجب إضافة هذا النطاق إلى <strong className="text-amber-200">Authorized Domains</strong> داخل مشروع Firebase <span className="font-mono text-amber-300 font-bold">{status.projectId}</span>:
            </p>
            <div className="rounded-xl bg-slate-950/80 p-2.5 border border-amber-500/30 flex items-center justify-between gap-2">
              <div className="overflow-hidden">
                <p className="text-[10px] text-slate-400">النطاق المطلوب إضافته:</p>
                <p className="font-mono text-xs font-bold text-emerald-400 truncate dir-ltr select-all">
                  {currentHostname || 'ais-dev-7v6otitose6hrmxujqmdij-198513260203.europe-west2.run.app'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyHostname}
                className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30 text-xs font-bold transition cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>تم النسخ!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ النطاق</span>
                  </>
                )}
              </button>
            </div>
            <div className="text-[11px] text-slate-400 space-y-1">
              <p className="font-bold text-amber-300/90">خطوات الإضافة:</p>
              <ol className="list-decimal list-inside space-y-0.5 text-[10px] text-slate-300 pr-1">
                <li>افتح Firebase Console واختر المشروع: <strong className="text-amber-200">{status.projectId}</strong></li>
                <li>انتقل إلى <strong>Authentication</strong> ثم تبويب <strong>Settings</strong></li>
                <li>اختر <strong>Authorized domains</strong> ثم اضغط <strong>Add domain</strong> والصق النطاق</li>
              </ol>
            </div>
          </div>
        )}

        {!configured ? (
          <div className="mt-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-100 space-y-2">
            <div className="flex items-center gap-2 font-bold text-amber-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>تسجيل الدخول غير متاح حالياً</span>
            </div>
            <p className="text-[11px]">
              إعدادات الاتصال بـ Firebase غير مكتملة؛ أزرار الدخول معطّلة حتى تُستكمل إعدادات المشروع المطلوبة.
            </p>
          </div>
        ) : null}

        <div className="mt-5 space-y-3">
          <button
            onClick={() => void handleGoogleSignIn()}
            disabled={!configured || loading}
            className="flex w-full items-center justify-center gap-3 rounded-2xl border border-slate-700 bg-white/5 px-4 py-3 font-black text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="h-5 w-5 text-emerald-400 animate-spin" />
            ) : (
              <Chrome className="h-5 w-5 text-emerald-400" />
            )}
            <span>{loading ? 'جاري الاتصال بـ Google...' : 'تسجيل الدخول عبر Google'}</span>
          </button>

          <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-slate-950/60 px-4 py-3 text-xs text-slate-300">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>تسجيل دخول حقيقي وآمن عبر مزود المصادقة المعتمدة</span>
          </div>
        </div>
      </div>
    </div>
  );
};

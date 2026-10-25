import React from 'react';
import { Chrome, Loader2, Play } from 'lucide-react';

interface WelcomeScreenProps {
  busy: boolean;
  onLogin: () => void;
  onPlayAsGuest: () => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  busy,
  onLogin,
  onPlayAsGuest,
}) => (
  <main
    dir="rtl"
    className="fixed inset-0 z-40 flex min-h-[100dvh] items-center justify-center overflow-y-auto bg-slate-950 px-4 py-8 text-white"
  >
    <div className="pointer-events-none absolute -right-20 top-0 h-72 w-72 rounded-full bg-amber-500/10 blur-3xl" />
    <div className="pointer-events-none absolute -bottom-20 -left-10 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />
    <section className="relative w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/95 p-7 text-center shadow-2xl sm:p-9">
      <img
        src="/pwa-512x512.png"
        alt="استكان شاي عراقي — تربع عراقي"
        className="mx-auto h-24 w-24 rounded-2xl"
      />
      <p className="mt-5 text-xs font-black tracking-widest text-amber-300">هلا بيك</p>
      <h1 className="mt-2 text-3xl font-black text-white">تَرَبَّعْ عِرَاقِي</h1>
      <p className="mt-3 text-sm leading-7 text-slate-300">
        سجّل دخولك لمزامنة حسابك، أو العب كضيف وابدأ التحدي مباشرةً.
      </p>
      <div className="mt-7 space-y-3">
        <button
          type="button"
          onClick={onLogin}
          disabled={busy}
          className="flex w-full items-center justify-center gap-3 rounded-2xl bg-amber-400 px-5 py-4 font-black text-slate-950 transition hover:bg-amber-300 disabled:cursor-wait disabled:opacity-60"
        >
          <Chrome className="h-5 w-5" />
          <span>تسجيل الدخول</span>
        </button>
        <button
          type="button"
          onClick={onPlayAsGuest}
          disabled={busy}
          className="flex w-full items-center justify-center gap-3 rounded-2xl border border-slate-700 bg-slate-800 px-5 py-4 font-black text-white transition hover:bg-slate-700 disabled:cursor-wait disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Play className="h-5 w-5" />}
          <span>{busy ? 'جارٍ فتح اللعبة…' : 'اللعب كضيف'}</span>
        </button>
      </div>
      <p className="mt-5 text-xs text-slate-500">
        اللعب كضيف لا يمنح صلاحيات إدارة أو مزامنة تتطلب حساباً موثّقاً.
      </p>
    </section>
  </main>
);

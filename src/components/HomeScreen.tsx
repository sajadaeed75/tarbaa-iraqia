import React, { useState } from 'react';
import {
  Play,
  RotateCcw,
  Trophy,
  HelpCircle,
  Volume2,
  VolumeX,
  Sparkles,
  GraduationCap,
  UserRound,
  Layers3,
  ShieldCheck,
  LogIn,
  LogOut,
  Crown,
  Menu,
  X,
} from 'lucide-react';
import { ActiveMatch, AppUser, Category } from '../types/game'
import { soundManager } from '../utils/audio';
import { TutorialNotice } from './TutorialNotice';

interface HomeScreenProps {
  categories: Category[];
  totalQuestionsCount: number;
  activeMatch: ActiveMatch | null;
  currentUser: AppUser | null;
  onResumeMatch: () => void;
  onStartNew: () => void;
  onOpenHistory: () => void;
  onOpenBank: () => void;
  onOpenRules: () => void;
  onOpenAuth: () => void;
  onOpenProfile: () => void;
  onLogout: () => void;
  onOpenCategoryEditor: () => void;
  onOpenMyCategories: () => void;
  onOpenAdminCategories: () => void;
  onOpenDeveloperDashboard?: () => void;
  onOpenPlayerManagement?: () => void;
  canManageCategories: boolean;
  canAccessDeveloperDashboard?: boolean;
  canMoveQuestions: boolean;
  isSuperAdminUser?: boolean;
  tutorialsEnabled: boolean;
  showWelcomeGuide: boolean;
  onDismissWelcomeGuide: () => void;
  onToggleTutorials: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  categories,
  totalQuestionsCount,
  activeMatch,
  currentUser,
  onResumeMatch,
  onStartNew,
  onOpenHistory,
  onOpenBank,
  onOpenRules,
  onOpenAuth,
  onOpenProfile,
  onLogout,
  onOpenCategoryEditor,
  onOpenMyCategories,
  onOpenAdminCategories,
  onOpenDeveloperDashboard,
  onOpenPlayerManagement,
  canManageCategories,
  canAccessDeveloperDashboard = canManageCategories,
  canMoveQuestions,
  isSuperAdminUser,
  tutorialsEnabled,
  showWelcomeGuide,
  onDismissWelcomeGuide,
  onToggleTutorials,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  const runMenuAction = (action: () => void) => {
    setMenuOpen(false);
    action();
  };

  return (
    <div className="app-screen app-safe-area home-screen bg-slate-950 text-slate-100 flex flex-col justify-between relative overflow-x-hidden select-none">
      
      {/* Background glow effects */}
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 left-1/4 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Top Bar with sound toggle */}
      <div className="relative z-10 max-w-5xl mx-auto w-full flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-xs font-black tracking-wider text-slate-400">لعبة التحديات والمعلومات الجماعية</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onToggleTutorials}
            aria-pressed={tutorialsEnabled}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-slate-300 transition active:scale-95 cursor-pointer"
          >
            <GraduationCap className={`w-4 h-4 ${tutorialsEnabled ? 'text-sky-300' : 'text-slate-500'}`} />
            <span>{tutorialsEnabled ? 'الإرشادات مفعلة' : 'الإرشادات متوقفة'}</span>
          </button>

          <button
            onClick={() => soundManager.toggleMute()}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-slate-300 transition active:scale-95 cursor-pointer"
          >
            {soundManager.isEnabled() ? (
              <>
                <Volume2 className="w-4 h-4 text-emerald-400" />
                <span>الصوت مفعل</span>
              </>
            ) : (
              <>
                <VolumeX className="w-4 h-4 text-rose-400" />
                <span>الصوت مكتوم</span>
              </>
            )}
          </button>

          <div className="relative">
            <button
              type="button"
              aria-label={menuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(open => !open)}
              className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-300 transition hover:bg-slate-800"
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              <span>{currentUser?.displayName ?? 'القائمة'}</span>
            </button>
            {menuOpen && (
              <div className="absolute left-0 top-full z-30 mt-2 min-w-56 rounded-2xl border border-slate-700 bg-slate-900 p-2 shadow-2xl">
                {currentUser ? (
                  <button
                    type="button"
                    onClick={() => runMenuAction(onOpenProfile)}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-right text-sm font-bold text-slate-200 hover:bg-slate-800"
                  >
                    <UserRound className="h-4 w-4 text-emerald-400" /> الملف الشخصي
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => runMenuAction(onOpenAuth)}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-right text-sm font-bold text-slate-200 hover:bg-slate-800"
                  >
                    <LogIn className="h-4 w-4 text-amber-400" /> تسجيل الدخول
                  </button>
                )}
                {canManageCategories && (
                  <button
                    type="button"
                    onClick={() => runMenuAction(onOpenAdminCategories)}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-right text-sm font-bold text-slate-200 hover:bg-slate-800"
                  >
                    <ShieldCheck className="h-4 w-4 text-violet-400" /> إدارة الفئات
                  </button>
                )}
                {canAccessDeveloperDashboard && (
                  <button
                    type="button"
                    onClick={() => runMenuAction(() => onOpenDeveloperDashboard?.())}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-right text-sm font-bold text-slate-200 hover:bg-slate-800"
                  >
                    <ShieldCheck className="h-4 w-4 text-amber-300" /> لوحة المطوّرين
                  </button>
                )}
                {canMoveQuestions && (
                  <button
                    type="button"
                    onClick={() => runMenuAction(onOpenBank)}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-right text-sm font-bold text-slate-200 hover:bg-slate-800"
                  >
                    <Layers3 className="h-4 w-4 text-sky-400" /> نقل الأسئلة
                  </button>
                )}
                {isSuperAdminUser && (
                  <button
                    type="button"
                    onClick={() => runMenuAction(() => onOpenPlayerManagement?.())}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-right text-sm font-black text-amber-200 hover:bg-amber-950/50"
                  >
                    <Crown className="h-4 w-4 text-amber-400" /> إدارة اللاعبين والحسابات
                  </button>
                )}
                {currentUser && (
                  <button
                    type="button"
                    onClick={() => runMenuAction(onLogout)}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-right text-sm font-bold text-rose-200 hover:bg-rose-950/40"
                  >
                    <LogOut className="h-4 w-4" /> تسجيل الخروج
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {showWelcomeGuide && (
        <div className="relative z-10 max-w-5xl mx-auto w-full">
          <TutorialNotice
            title="هلا بيك بتربع العراقية!"
            message="كوّنوا فرقكم، اختاروا ست فئات، وتناوبوا على الإجابة. تقدرون تشوفون الإرشادات لأول مرة فقط، أو توقفوها من زر الإعدادات بالأعلى."
            onDismiss={onDismissWelcomeGuide}
          />
        </div>
      )}

      {/* Hero Center Content */}
      <div className="relative z-10 max-w-xl mx-auto w-full flex flex-col items-center text-center my-auto py-4 sm:py-6 space-y-5">
        
        {/* Authentic Iraqi Istikan Tea Glass Logo (استكان شاي عراقي مهيّل) */}
        <div className="relative group cursor-pointer" onClick={() => soundManager.playSelect()}>
          <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-3xl bg-gradient-to-tr from-amber-500/30 via-yellow-400/20 to-amber-600/30 p-1.5 shadow-2xl shadow-amber-500/25 flex items-center justify-center transition-transform hover:scale-105 active:scale-95 duration-300 border border-amber-400/30">
            <img
              src="/pwa-512x512.png"
              alt="استكان شاي عراقي — تربع عراقي"
              className="w-full h-full object-contain rounded-[20px] drop-shadow-xl"
            />
          </div>
          <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 px-3.5 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 font-black text-[11px] shadow-lg border border-amber-300 whitespace-nowrap">
            استكان شاي ولمة حبايب ☕
          </span>
        </div>

        {/* Title */}
        <div className="space-y-1 pt-1">
          <h1 className="text-4xl sm:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 drop-shadow-sm tracking-tight">
            تَرَبَّعْ عِرَاقِي
          </h1>
          <p className="text-sm sm:text-base font-black text-slate-200">
            لعبة التحديات والمعلومات الجماعية
          </p>
          <p className="text-xs text-slate-400 font-medium">
            للأصدقاء والعائلات — بنكهة وهوية عراقية أصيلة
          </p>
        </div>

        {/* Live Bank Badge */}
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs bg-slate-900/90 px-4 py-2 rounded-2xl border border-slate-800 shadow-inner">
          <span className="font-bold text-amber-300 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <strong className="font-mono">{totalQuestionsCount}</strong> سؤال موثق
          </span>
          <span className="text-slate-600">•</span>
          <span className="font-bold text-emerald-400">
            {categories.length} فئة رئيسية
          </span>
          <span className="text-slate-600">•</span>
          <span className="font-bold text-sky-400">
            الأسئلة النصية تعمل دون إنترنت
          </span>
        </div>

        {/* Primary Action Buttons */}
        <div className="w-full max-w-sm space-y-3 pt-2">
          {activeMatch && activeMatch.status === 'playing' && (
            <button
              onClick={() => {
                soundManager.playSelect();
                onResumeMatch();
              }}
              className="w-full flex items-center justify-center gap-3 px-6 py-4 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-base sm:text-lg shadow-xl shadow-emerald-950/60 border border-emerald-400/40 active:scale-[0.98] transition cursor-pointer"
            >
              <RotateCcw className="w-5 h-5 animate-spin" />
              <span>استكمال المباراة السابقة</span>
            </button>
          )}

          <button
            onClick={() => {
              soundManager.playSelect();
              onStartNew();
            }}
            className="w-full flex items-center justify-center gap-3 px-6 py-4 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-600 to-yellow-600 hover:from-amber-400 hover:to-yellow-500 text-slate-950 font-black text-base sm:text-lg shadow-xl shadow-amber-950/60 border border-amber-300/60 active:scale-[0.98] transition cursor-pointer"
          >
            <Play className="w-5 h-5 fill-slate-950" />
            <span>بدء مسابقة جديدة</span>
          </button>
        </div>

        {/* Quick Menu Icons Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 w-full max-w-md pt-1">
          <button
            onClick={() => {
              soundManager.playClick();
              onOpenHistory();
            }}
            className="flex flex-col items-center justify-center p-3 rounded-2xl bg-slate-900/90 hover:bg-slate-800/90 border border-slate-800 hover:border-amber-500/40 text-slate-200 transition group active:scale-95 cursor-pointer"
          >
            <Trophy className="w-5 h-5 text-amber-400 group-hover:scale-110 transition-transform mb-1" />
            <span className="text-xs font-bold">سجل الفائزين</span>
          </button>

          <button
            onClick={() => {
              soundManager.playClick();
              onOpenRules();
            }}
            className="flex flex-col items-center justify-center p-3 rounded-2xl bg-slate-900/90 hover:bg-slate-800/90 border border-slate-800 hover:border-purple-500/40 text-slate-200 transition group active:scale-95 cursor-pointer"
          >
            <HelpCircle className="w-5 h-5 text-purple-400 group-hover:scale-110 transition-transform mb-1" />
            <span className="text-xs font-bold">طريقة اللعب</span>
          </button>

          <button
            onClick={() => {
              soundManager.playClick();
              if (!currentUser) {
                onOpenAuth();
                return;
              }
              onOpenCategoryEditor();
            }}
            className="flex flex-col items-center justify-center p-3 rounded-2xl bg-slate-900/90 hover:bg-slate-800/90 border border-slate-800 hover:border-emerald-500/40 text-slate-200 transition group active:scale-95 cursor-pointer"
          >
            <Layers3 className="w-5 h-5 text-emerald-400 group-hover:scale-110 transition-transform mb-1" />
            <span className="text-xs font-bold">إنشاء فئة</span>
          </button>

          {currentUser && (
            <button
              onClick={() => {
                soundManager.playClick();
                onOpenMyCategories();
              }}
              className="flex flex-col items-center justify-center p-3 rounded-2xl bg-slate-900/90 hover:bg-slate-800/90 border border-slate-800 hover:border-amber-500/40 text-slate-200 transition group active:scale-95 cursor-pointer"
            >
              <Layers3 className="w-5 h-5 text-amber-400 group-hover:scale-110 transition-transform mb-1" />
              <span className="text-xs font-bold">فئاتي</span>
            </button>
          )}

        </div>
      </div>

      {/* Bottom Category Badges Preview & Developer Credit */}
      <div className="relative z-10 max-w-4xl mx-auto w-full pt-4 border-t border-slate-900/90 text-center space-y-3">
        <p className="text-[11px] text-slate-400 font-bold flex items-center justify-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span>الفئات الرئيسية الـ {categories.length} المتاحة للمسابقات:</span>
        </p>

        <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
          {categories.map(cat => (
            <span
              key={cat.id}
              className="px-2.5 py-1 rounded-lg bg-slate-900/80 border border-slate-800 text-[11px] font-semibold text-slate-300 hover:text-amber-300 hover:border-amber-500/30 transition cursor-default"
            >
              {cat.name}
            </span>
          ))}
        </div>

        {/* Developer Credit */}
        <div className="pt-2 text-[11px] text-slate-400 flex items-center justify-center gap-2 font-bold">
          <span>جلسات ولمة الأصدقاء والعائلة</span>
          <span>•</span>
          <span className="text-amber-300 flex items-center gap-1">
            <span>تم التطوير بواسطة سجاد الجوهر</span>
          </span>
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import {
  Trophy,
  Flame,
  Volume2,
  VolumeX,
  HelpCircle,
  ArrowRight,
  Sparkles,
  Smartphone,
  Landmark,
  Activity,
  Gamepad2,
  Clapperboard,
  Atom,
  Globe,
  Scroll,
  BookOpen,
  Languages,
  UtensilsCrossed,
  Music,
  Car,
  Brain,
  Check,
} from 'lucide-react';
import { ActiveMatch, Category, PointValue, Question } from '../types/game'
import { soundManager } from '../utils/audio';
import { QUESTION_POINT_VALUES } from '../utils/questionDifficulty';

interface GameScreenProps {
  match: ActiveMatch;
  categories: Category[];
  allQuestions: Question[];
  onSelectQuestion: (categoryId: string, points: PointValue) => void;
  onToggleDouble: () => void;
  onFinishMatch: () => void;
  onOpenRules: () => void;
  onExitHome: () => void;
  onAdjustScore: (teamId: string, delta: number) => void;
}

// Icon mapper for categories
const getCategoryIcon = (iconName: string, className: string = 'w-4 h-4') => {
  switch (iconName) {
    case 'Landmark': return <Landmark className={className} />;
    case 'Trophy': return <Trophy className={className} />;
    case 'Activity': return <Activity className={className} />;
    case 'Gamepad2': return <Gamepad2 className={className} />;
    case 'Clapperboard': return <Clapperboard className={className} />;
    case 'Atom': return <Atom className={className} />;
    case 'Globe': return <Globe className={className} />;
    case 'Scroll': return <Scroll className={className} />;
    case 'BookOpen': return <BookOpen className={className} />;
    case 'Languages': return <Languages className={className} />;
    case 'UtensilsCrossed': return <UtensilsCrossed className={className} />;
    case 'Music': return <Music className={className} />;
    case 'Volume2': return <Volume2 className={className} />;
    case 'Sparkles': return <Sparkles className={className} />;
    case 'Car': return <Car className={className} />;
    case 'Brain': return <Brain className={className} />;
    case 'Flame': return <Flame className={className} />;
    default: return <Sparkles className={className} />;
  }
};

export const GameScreen: React.FC<GameScreenProps> = ({
  match,
  categories,
  onSelectQuestion,
  onToggleDouble,
  onFinishMatch,
  onOpenRules,
  onExitHome,
  onAdjustScore,
}) => {
  // Ensure selected categories match the active match settings
  const selectedCategories = match.settings.selectedCategoryIds
    .map(id => categories.find(c => c.id === id))
    .filter((c): c is Category => !!c);

  const currentTeam = match.teams[match.currentTeamIndex] || match.teams[0];
  const pointValues = QUESTION_POINT_VALUES;

  const isQuestionPlayed = (categoryId: string, points: number) => {
    return match.playedQuestions.some(
      pq => (pq.categoryId || pq.sourceCategoryId) === categoryId && pq.points === points
    );
  };

  const playedCount = match.playedQuestions.length;
  const totalSlots = selectedCategories.length * pointValues.length;

  return (
    <div className="app-screen app-safe-area game-screen flex flex-col bg-slate-950 text-slate-100 overflow-x-hidden select-none">
      
      {/* Top Header Navigation */}
      <header className="game-header sticky top-0 z-40 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 px-3 sm:px-6">
        <div className="game-header-inner mx-auto flex items-center justify-between gap-2 sm:gap-4">
          
          <div className="game-header-brand flex items-center gap-2 sm:gap-3">
            <button
              onClick={() => {
                soundManager.playClick();
                onExitHome();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-bold transition border border-slate-700 active:scale-95"
              title="العودة للقائمة الرئيسية"
            >
              <ArrowRight className="w-4 h-4" />
              <span className="hidden sm:inline">الرئيسية</span>
            </button>

            {/* Logo with Iraqi Istikan tea */}
            <div className="flex items-center gap-2">
              <img
                src="/pwa-512x512.png"
                alt="استكان شاي"
                className="w-7 h-7 object-contain drop-shadow"
              />
              <span className="text-xs sm:text-sm font-black text-amber-400">تَرَبَّعْ عِرَاقِي</span>
            </div>
          </div>

          {/* Progress & Quick Stats */}
          <div className="game-header-actions flex items-center gap-2 sm:gap-3">
            <span className="text-[11px] sm:text-xs font-bold bg-slate-950/80 px-2.5 py-1 rounded-lg border border-slate-800 text-slate-300">
              <span className="game-progress-label">تمت الإجابة: </span>
              <strong className="text-amber-400 font-mono tabular-nums">{playedCount}</strong> / <span className="font-mono tabular-nums">{totalSlots}</span>
            </span>

            <button
              onClick={() => soundManager.toggleMute()}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition border border-slate-700 active:scale-95"
              title="كتم / تشغيل الصوت"
            >
              {soundManager.isEnabled() ? (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-rose-400" />
              )}
            </button>

            <button
              onClick={() => {
                soundManager.playClick();
                onOpenRules();
              }}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition border border-slate-700 active:scale-95"
              title="طريقة اللعب"
            >
              <HelpCircle className="w-4 h-4 text-sky-400" />
            </button>

            <button
              onClick={() => {
                soundManager.playVictory();
                onFinishMatch();
              }}
              aria-label="إنهاء المسابقة"
              className="game-finish-match flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-600 to-yellow-600 hover:from-amber-500 hover:to-yellow-500 text-slate-950 text-xs font-black shadow-md border border-amber-400/40 active:scale-95 transition"
            >
              <Trophy className="w-3.5 h-3.5" />
              <span className="game-finish-label">إنهاء المسابقة</span>
            </button>
          </div>
        </div>
      </header>

      {/* Rotation Advisory Banner for Mobile Portrait */}
      <div className="game-rotation-advisory bg-gradient-to-r from-amber-500/10 via-amber-500/20 to-amber-500/10 border-b border-amber-500/20 px-3 py-1.5 text-center text-[11px] text-amber-300 sm:hidden items-center justify-center gap-1.5 font-bold">
        <Smartphone className="w-3.5 h-3.5 animate-bounce text-amber-400" />
        <span>تدوير شاشة الموبايل بالعرض 🔄 يعطيك تجربة مسابقة مثالية وكاملة</span>
      </div>

      {/* Teams Scores & Active Turn Bar */}
      <div className="game-score-strip bg-slate-900/70 border-b border-slate-800/80 px-3 sm:px-6">
        <div className="game-score-inner max-w-7xl mx-auto flex items-center justify-between">
          
          {/* Turn Indicator with Double Option */}
          <div className="game-turn-controls flex items-center gap-2.5">
            <div className="game-turn-status items-center gap-2">
              <span className="text-xs font-bold text-slate-400">دور الفريق:</span>
              <div
                className="px-3.5 py-1 rounded-xl text-white font-black text-xs sm:text-sm shadow-md flex items-center gap-2 animate-pulse"
                style={{ backgroundColor: currentTeam.color }}
              >
                <span>{currentTeam.name}</span>
              </div>
            </div>

            {match.settings.allowDoubleOrLoss && (
              <button
                onClick={() => {
                  soundManager.playDouble();
                  onToggleDouble();
                }}
                className={`game-double-toggle flex items-center gap-1.5 rounded-xl font-black text-xs transition border active:scale-95 ${
                  match.isDoubleActive
                    ? 'bg-rose-600 text-white border-rose-400 shadow-md shadow-rose-950/60 animate-bounce'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                }`}
                title="مضاعفة النقاط مع المخاطرة بخصمها عند الخطأ"
              >
                <Flame className={`w-3.5 h-3.5 ${match.isDoubleActive ? 'fill-current' : 'text-rose-400'}`} />
                <span>{match.isDoubleActive ? 'دبل النقاط مفعّل (2x) 🔥' : 'تفعيل الدبل'}</span>
              </button>
            )}
          </div>

          {/* Teams Scoreboard Chips */}
          <div className="game-score-team-list flex flex-wrap items-center justify-center">
            {match.teams.map((t, idx) => {
              const isCurrent = idx === match.currentTeamIndex;
              return (
                <div
                  key={t.id}
                  className={`game-score-chip flex items-center gap-2 rounded-xl border transition-all ${
                    isCurrent
                      ? 'bg-slate-800/90 border-amber-400 ring-2 ring-amber-400/50 shadow-md scale-105'
                      : 'bg-slate-900/80 border-slate-800 hover:border-slate-700 opacity-90'
                  }`}
                >
                  <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                  <span className="text-xs font-bold text-slate-200">{t.name}</span>
                  <span className="text-xs font-black font-mono text-amber-400 tabular-nums">
                    {t.score}
                  </span>
                  
                  {/* Quick score adjust (+ / -) */}
                  <div className="flex items-center gap-0.5 border-r border-slate-800 pr-1 mr-1">
                    <button
                      onClick={() => onAdjustScore(t.id, 100)}
                      className="p-0.5 hover:text-emerald-400 text-slate-500 transition text-[10px]"
                      title="زيادة 100 نقطة يدوياً"
                    >
                      +
                    </button>
                    <button
                      onClick={() => onAdjustScore(t.id, -100)}
                      className="p-0.5 hover:text-rose-400 text-slate-500 transition text-[10px]"
                      title="خصم 100 نقطة يدوياً"
                    >
                      -
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Board Container: RENDERED STRICTLY COLUMN-BY-COLUMN TO PREVENT ANY OVERLAP OR CROSS-POLLINATION */}
      <main className="game-board-main flex-1 max-w-7xl mx-auto w-full flex flex-col justify-start">
        <div className="game-board-scroll w-full">
          <div className="game-category-grid">
            
            {/* Each category is an isolated vertical column containing its header and its exact 5 question cards */}
            {selectedCategories.map(cat => (
              <div
                key={cat.id}
                className="game-category-column"
              >
                {/* Category Header Card */}
                <div
                  className={`game-category-header rounded-2xl bg-gradient-to-b ${cat.gradient} border border-white/10 shadow-md text-center flex flex-col items-center justify-center`}
                >
                  <div className="game-category-header-icon rounded-xl bg-white/15 backdrop-blur-md border border-white/20 items-center justify-center text-white shadow-inner">
                    {getCategoryIcon(cat.iconName, 'w-4 h-4 text-amber-300')}
                  </div>
                  <h4 className="game-category-name font-black text-white">
                    {cat.name}
                  </h4>
                  {cat.isAudioCategory && (
                    <span className="game-category-audio-badge game-question-label font-bold text-amber-300/90 mt-0.5 bg-black/30 px-1.5 py-0.2 rounded-full">
                      تحدي صوتي
                    </span>
                  )}
                </div>

                {/* 5 Points Cards strictly for THIS category */}
                {pointValues.map(points => {
                  const played = isQuestionPlayed(cat.id, points);

                  return (
                    <button
                      key={`${cat.id}-${points}`}
                      disabled={played}
                      onClick={() => {
                        soundManager.playSelect();
                        onSelectQuestion(cat.id, points);
                      }}
                      className={`game-question-cell rounded-2xl font-black transition-all duration-200 flex flex-col items-center justify-center relative overflow-hidden group ${
                        played
                          ? 'bg-slate-950/40 text-slate-700 border border-slate-900 cursor-not-allowed opacity-40'
                          : 'bg-slate-900 hover:bg-slate-800 text-amber-400 hover:text-amber-300 border border-slate-800 hover:border-amber-400/60 shadow-md hover:shadow-xl hover:shadow-amber-500/10 hover:-translate-y-0.5 active:translate-y-0 active:scale-95 cursor-pointer'
                      }`}
                    >
                      {played ? (
                        <div className="flex items-center gap-1 text-slate-700">
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                          <span className="game-question-label font-bold tracking-wider">تم</span>
                        </div>
                      ) : (
                        <>
                          <span className="font-mono tabular-nums tracking-wider drop-shadow-sm">
                            {points}
                          </span>
                          <span className="game-question-label font-bold text-slate-400 group-hover:text-amber-300 -mt-0.5">
                            نقطة
                          </span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
};

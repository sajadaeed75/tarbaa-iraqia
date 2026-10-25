import React, { useEffect } from 'react';
import {
  Trophy,
  RotateCcw,
  Home,
  Sparkles,
  Swords,
  CheckCircle2,
  Medal,
  Flame,
} from 'lucide-react';
import { ActiveMatch, Team } from '../types/game'
import { soundManager } from '../utils/audio';

interface WinnerScreenProps {
  match: ActiveMatch;
  onRematch: () => void;
  onExitHome: () => void;
}

export const WinnerScreen: React.FC<WinnerScreenProps> = ({
  match,
  onRematch,
  onExitHome,
}) => {
  const sortedTeams = [...match.teams].sort((a, b) => b.score - a.score);
  const champion = sortedTeams[0];
  const runnerUp = sortedTeams[1];
  const margin = runnerUp ? champion.score - runnerUp.score : champion.score;

  useEffect(() => {
    soundManager.playVictory();
  }, []);

  return (
    <div className="app-screen winner-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center overflow-y-auto select-none">
      <div className="w-full max-w-xl mx-auto bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl shadow-black/80 text-center space-y-6 relative overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-300">
        
        {/* Glow effect */}
        <div
          className="absolute -top-24 left-1/2 -translate-x-1/2 w-64 h-64 rounded-full blur-3xl opacity-30 pointer-events-none"
          style={{ backgroundColor: champion.color }}
        />

        {/* Crown & Trophy */}
        <div className="relative z-10 flex flex-col items-center">
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-gradient-to-tr from-amber-500 via-yellow-400 to-amber-600 p-0.5 shadow-2xl shadow-amber-500/30 flex items-center justify-center animate-bounce duration-1000">
            <div className="w-full h-full bg-slate-950 rounded-[22px] flex items-center justify-center">
              <Trophy className="w-10 h-10 sm:w-12 sm:h-12 text-amber-400 fill-amber-400/20" />
            </div>
          </div>
          <span className="text-xs uppercase tracking-widest text-amber-400 font-black mt-3">
            بطل مسابقة تربع عراقي 👑
          </span>
          <h2
            className="text-3xl sm:text-4xl font-black drop-shadow-md mt-1"
            style={{ color: champion.color }}
          >
            {champion.name}
          </h2>
          <p className="text-sm text-slate-300 font-semibold mt-1">
            حقق المركز الأول بمجموع{' '}
            <span className="text-amber-400 font-black text-xl tabular-nums">
              {champion.score}
            </span>{' '}
            نقطة!
          </p>
        </div>

        {/* Match Statistics Badges */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2">
          <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 text-center">
            <span className="text-[11px] text-slate-400 font-bold block">مجموع الأسئلة</span>
            <span className="text-lg font-black font-mono text-white tabular-nums">
              {match.playedQuestions.length}
            </span>
          </div>

          <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 text-center">
            <span className="text-[11px] text-slate-400 font-bold block">فارق الصدارة</span>
            <span className="text-lg font-black font-mono text-emerald-400 tabular-nums">
              +{margin}
            </span>
          </div>

          <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 text-center col-span-2 sm:col-span-1">
            <span className="text-[11px] text-slate-400 font-bold block">إجمالي السرقات</span>
            <span className="text-lg font-black font-mono text-purple-400 tabular-nums">
              {match.teams.reduce((acc, t) => acc + (t.stealsCount || 0), 0)}
            </span>
          </div>
        </div>

        {/* Podium Standings */}
        <div className="space-y-2 text-right pt-2">
          <h4 className="text-xs font-black text-slate-400 uppercase tracking-wider mb-2">
            الترتيب النهائي للفرق:
          </h4>
          <div className="space-y-2">
            {sortedTeams.map((t, index) => (
              <div
                key={t.id}
                className={`p-3 rounded-2xl border flex items-center justify-between transition ${
                  index === 0
                    ? 'bg-amber-500/10 border-amber-400/40 text-white font-black'
                    : 'bg-slate-950/80 border-slate-800 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-full bg-slate-800 flex items-center justify-center font-mono text-xs font-black">
                    {index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : index + 1}
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: t.color }} />
                    <span className="text-sm font-bold">{t.name}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-base font-black font-mono tabular-nums">{t.score}</span>
                  <span className="text-xs text-slate-500 font-bold">نقطة</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
          <button
            onClick={() => {
              soundManager.playSelect();
              onRematch();
            }}
            className="flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-600 to-yellow-600 hover:from-amber-400 hover:to-yellow-500 text-slate-950 font-black text-sm shadow-xl shadow-amber-950/50 active:scale-95 transition"
          >
            <RotateCcw className="w-4 h-4" />
            <span>مباراة ثأرية جديدة بنفس الفرق</span>
          </button>

          <button
            onClick={() => {
              soundManager.playClick();
              onExitHome();
            }}
            className="flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white font-bold text-sm active:scale-95 transition border border-slate-700"
          >
            <Home className="w-4 h-4" />
            <span>القائمة الرئيسية</span>
          </button>
        </div>
      </div>
    </div>
  );
};

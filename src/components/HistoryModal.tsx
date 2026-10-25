import React from 'react';
import { X, Trophy, Calendar, Users, Trash2 } from 'lucide-react';
import { MatchHistoryItem } from '../types/game'
import { soundManager } from '../utils/audio';

interface HistoryModalProps {
  history: MatchHistoryItem[];
  onClear: () => void;
  onClose: () => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  history,
  onClear,
  onClose,
}) => {
  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md overflow-y-auto">
      <div className="modal-panel relative w-full max-w-xl bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl shadow-black/80 overflow-hidden my-auto flex flex-col animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="p-4 sm:p-5 bg-slate-950 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-white">
                سجل الفائزين والمباريات السابقة
              </h3>
              <p className="text-xs text-slate-400">
                أحدث {history.length} مباراة مسجلة محلياً
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {history.length > 0 && (
              <button
                onClick={() => {
                  if (confirm('هل تريد مسح سجل المباريات السابقة؟')) {
                    soundManager.playClick();
                    onClear();
                  }
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 transition"
                title="مسح السجل"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            <button
              onClick={() => {
                soundManager.playClick();
                onClose();
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="min-h-0 p-4 sm:p-6 overflow-y-auto space-y-3 flex-1 scrollbar-thin scrollbar-thumb-slate-700">
          {history.length === 0 ? (
            <div className="text-center py-12 text-slate-500 space-y-2">
              <Trophy className="w-10 h-10 mx-auto opacity-30" />
              <p className="text-sm font-bold">لا توجد مباريات سابقة مسجلة بعد.</p>
              <p className="text-xs text-slate-600">ستظهر هنا نتائج الجلسات والمباريات بعد انتهائها وتتويج الفائزين.</p>
            </div>
          ) : (
            history.map(item => (
              <div
                key={item.id}
                className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 text-slate-400 font-mono">
                    <Calendar className="w-3.5 h-3.5 text-slate-500" />
                    <span>{item.date}</span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {item.totalQuestions} سؤال
                  </span>
                </div>

                <div className="flex items-center justify-between border-t border-slate-900 pt-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-amber-400 font-bold">الفائز:</span>
                    <span className="text-sm font-black text-white flex items-center gap-1">
                      <span>👑</span>
                      <span>{item.winnerName}</span>
                    </span>
                  </div>
                  <span className="text-base font-black font-mono text-amber-400 tabular-nums">
                    {item.winnerScore} نقطة
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-900/60">
                  {item.teams.map((t, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-0.5 rounded-lg text-xs font-bold flex items-center gap-1.5"
                      style={{ backgroundColor: t.color + '22', color: t.color }}
                    >
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: t.color }} />
                      <span>{t.name}:</span>
                      <strong className="font-mono">{t.score}</strong>
                    </span>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Eye,
  CheckCircle2,
  XCircle,
  Clock,
  Swords,
  Sparkles,
  Flame,
} from 'lucide-react';
import { Question, Team, Category } from '../types/game'
import { soundManager } from '../utils/audio';
import { AudioPlayerWidget } from './AudioPlayerWidget';
import { getCorrectQuestionPoints, getStealQuestionPoints } from '../utils/scoring';
import { getQuestionPresentation } from '../utils/questionPresentation';

interface QuestionModalProps {
  question: Question;
  category: Category;
  displayCategoryName?: string;
  currentTeam: Team;
  allTeams: Team[];
  isDoubleActive: boolean;
  durationSeconds: number; // e.g. 60, 30, 45, 0
  allowStealing: boolean;
  onCorrect: (teamId: string, points: number) => void;
  onWrong: (pointsToDeduct: number) => void;
  onSteal: (stealingTeamId: string, points: number) => void;
  onPass: () => void;
  onClose: () => void;
}

export const QuestionModal: React.FC<QuestionModalProps> = ({
  question,
  category,
  displayCategoryName,
  currentTeam,
  allTeams,
  isDoubleActive,
  durationSeconds,
  allowStealing,
  onCorrect,
  onWrong,
  onSteal,
  onPass,
  onClose,
}) => {
  const [isAnswerRevealed, setIsAnswerRevealed] = useState<boolean>(false);
  const [timeLeft, setTimeLeft] = useState<number>(durationSeconds);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(durationSeconds > 0);
  const [stealMode, setStealMode] = useState<boolean>(false);

  const contentContainerRef = useRef<HTMLDivElement>(null);
  const answerRef = useRef<HTMLDivElement>(null);
  const previousTimeLeftRef = useRef(timeLeft);

  const effectivePoints = isDoubleActive ? question.points * 2 : question.points;
  const correctPoints = getCorrectQuestionPoints(question.points, isDoubleActive);
  const stealPoints = getStealQuestionPoints(question.points);
  const isAudio = !!question.audioClipType;
  const { questionText, answerText, explanationText } = getQuestionPresentation(question);

  // Countdown Timer
  useEffect(() => {
    if (!isTimerRunning || isAnswerRevealed) return;

    const interval = setInterval(() => {
      setTimeLeft(previous => Math.max(0, previous - 1));
    }, 1000);

    return () => clearInterval(interval);
  }, [isTimerRunning, isAnswerRevealed]);

  useEffect(() => {
    const previousTimeLeft = previousTimeLeftRef.current;
    previousTimeLeftRef.current = timeLeft;
    if (!isTimerRunning || isAnswerRevealed || previousTimeLeft === timeLeft) return;

    if (timeLeft === 0) {
      setIsTimerRunning(false);
      soundManager.playTimeout();
    } else if (timeLeft <= 6) {
      soundManager.playHurry();
    } else if (timeLeft % 5 === 0) {
      soundManager.playTimerTick();
    }
  }, [timeLeft, isTimerRunning, isAnswerRevealed]);

  // Auto-scroll down when answer is revealed so the answer is immediately visible
  useEffect(() => {
    if (isAnswerRevealed) {
      setTimeout(() => {
        if (answerRef.current) {
          answerRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } else if (contentContainerRef.current) {
          contentContainerRef.current.scrollTop = contentContainerRef.current.scrollHeight;
        }
      }, 50);
    }
  }, [isAnswerRevealed]);

  const handleRevealAnswer = () => {
    soundManager.playClick();
    soundManager.stopMelody();
    setIsTimerRunning(false);
    setIsAnswerRevealed(true);
  };

  const handleCorrect = () => {
    soundManager.playCorrect();
    soundManager.stopMelody();
    onCorrect(currentTeam.id, correctPoints);
  };

  const handleWrong = () => {
    soundManager.playWrong();
    soundManager.stopMelody();
    if (allowStealing && allTeams.length > 1) {
      setStealMode(true);
    } else {
      onWrong(isDoubleActive ? effectivePoints : 0);
    }
  };

  const handleStealConfirm = (stealingTeamId: string) => {
    soundManager.playSteal();
    soundManager.stopMelody();
    onSteal(stealingTeamId, stealPoints);
  };

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md">
      <div className="modal-panel relative w-full max-w-2xl flex flex-col bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl shadow-black/80 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Top Header Banner (Shrink-0) */}
        <div className={`shrink-0 p-3 sm:p-4 bg-gradient-to-r ${category.gradient} border-b border-white/10 text-white flex items-center justify-between`}>
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-inner">
              <Sparkles className="w-4 h-4 text-amber-300" />
            </div>
            <div>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="break-words text-[11px] sm:text-xs font-black tracking-wider uppercase text-amber-300 bg-amber-400/20 px-2 py-0.5 rounded-full border border-amber-300/30">
                  {displayCategoryName || category.name}
                </span>
                <span className="break-words text-[11px] sm:text-xs text-white/80 font-medium">
                  {question.subtopic}
                </span>
              </div>
              <h3 className="text-sm sm:text-base font-black mt-0.5 flex items-center gap-2">
                <span>سؤال بقيمة {question.points} نقطة</span>
                {isDoubleActive && (
                  <span className="text-[10px] sm:text-xs bg-rose-500 text-white px-2 py-0.5 rounded-full font-black animate-pulse flex items-center gap-1">
                    <Flame className="w-3 h-3" />
                    {`دبل: ${effectivePoints}`}
                  </span>
                )}
              </h3>
            </div>
          </div>

          <button
            onClick={() => {
              soundManager.stopMelody();
              onClose();
            }}
            className="p-1.5 sm:p-2 rounded-xl bg-black/20 hover:bg-black/40 text-white/80 hover:text-white transition cursor-pointer"
            title="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Turn & Status Bar (Shrink-0) */}
        <div className="shrink-0 px-4 sm:px-5 py-2 bg-slate-950/80 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
          <div className="flex items-center gap-2">
            <span className="text-slate-400 font-bold text-xs">الدور الحالي:</span>
            <span
              className="px-2.5 py-0.5 rounded-xl font-black text-white shadow-sm flex items-center gap-1.5 text-xs sm:text-sm"
              style={{ backgroundColor: currentTeam.color }}
            >
              <span>{currentTeam.name}</span>
              <span className="text-[11px] opacity-85">(<span className="font-mono tabular-nums">{currentTeam.score}</span> نقطة)</span>
            </span>
          </div>

          {durationSeconds > 0 && (
            <div className={`flex items-center gap-1.5 font-bold text-xs px-2.5 py-1 rounded-xl border ${
              timeLeft <= 5
                ? 'bg-rose-500/20 text-rose-400 border-rose-500/40 animate-pulse'
                : 'bg-slate-800/80 text-amber-300 border-slate-700'
            }`}>
              <Clock className="w-3.5 h-3.5" />
              <span>المتبقي: <span className="font-mono tabular-nums font-black">{timeLeft}</span> ثانية</span>
            </div>
          )}
        </div>

        {/* Scrollable Modal Content Body (Flex-1 overflow-y-auto) */}
        <div
          ref={contentContainerRef}
          className="min-h-0 flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3.5 overscroll-contain"
        >
          {/* Audio Player if Audio Category - collapses to mini player once answer is revealed */}
          {isAudio && (
            <AudioPlayerWidget
              key={question.id}
              type={question.audioClipType === 'latmiya' ? 'latmiya' : 'song'}
              questionId={question.id}
              youtubeId={question.youtubeId}
              soundcloudUrl={question.soundcloudUrl}
              audioStartTime={question.audioStartTime}
              audioDuration={question.audioDuration}
              customAudioUrl={question.customAudioUrl}
              title={question.audioTitle}
              artist={question.audioArtist}
              snippetName={question.audioSnippetName}
              isCompact={isAnswerRevealed}
            />
          )}

          {question.attachments?.map(attachment => (
            <div key={attachment.path} className="overflow-hidden rounded-2xl border border-slate-700 bg-slate-950/70 p-2">
              {attachment.contentType.startsWith('image/') ? (
                <img src={attachment.url} alt={attachment.name} className="mx-auto max-h-72 rounded-xl object-contain" />
              ) : attachment.contentType.startsWith('video/') ? (
                <video src={attachment.url} controls preload="metadata" className="max-h-72 w-full rounded-xl" />
              ) : (
                <audio src={attachment.url} controls preload="metadata" className="w-full" />
              )}
            </div>
          ))}

          {/* Question Text Formulation (صيغة السؤال المباشرة) */}
          <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-950/80 border border-slate-800 shadow-inner">
            <div className="flex items-start gap-2.5">
              <span className="w-6 h-6 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0 font-black text-xs">
                ؟
              </span>
              <div className="min-w-0 space-y-0.5">
                <span className="text-[11px] font-bold text-amber-400/90 tracking-wide">
                  نص السؤال والمطلوب:
                </span>
                <p className="break-words text-sm sm:text-base font-black text-white leading-relaxed select-text">
                  {questionText || question.question}
                </p>
              </div>
            </div>
          </div>

          {/* Revealed Answer Box */}
          {isAnswerRevealed && (
            <div
              ref={answerRef}
              className="space-y-2.5 animate-in fade-in slide-in-from-top-2 duration-200"
            >
              <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-br from-emerald-950/70 via-slate-900 to-slate-950 border border-emerald-500/50 shadow-lg shadow-emerald-950/30">
                <div className="flex items-start gap-2.5">
                  <div className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
                      الإجابة الصحيحة المعتمدة:
                    </span>
                    <p className="break-words text-sm sm:text-base font-black text-white leading-snug">
                      {answerText || question.answer}
                    </p>
                  </div>
                </div>

                {explanationText && (
                  <div className="mt-2.5 break-words pt-2 border-t border-emerald-500/20 text-xs text-slate-300 leading-relaxed">
                    <span className="font-bold text-emerald-300">شرح الإجابة: </span>
                    <span>{explanationText}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Anchored Bottom Actions Footer (Shrink-0) - ALWAYS VISIBLE */}
        <div className="shrink-0 p-3 sm:p-3.5 bg-slate-950/95 border-t border-slate-800/90 backdrop-blur-md">
          {isAnswerRevealed ? (
            stealMode ? (
              /* Steal Mode Selection */
              <div className="space-y-2 animate-in fade-in duration-150">
                <div className="flex items-center justify-between text-xs font-bold text-purple-300">
                  <div className="flex items-center gap-1.5">
                    <Swords className="w-4 h-4" />
                    <span>حدد الفريق الذي خطف وسرق السؤال بنجاح:</span>
                  </div>
                  <button
                    onClick={() => setStealMode(false)}
                    className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
                  >
                    إلغاء السرقة
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {allTeams
                    .filter(t => t.id !== currentTeam.id)
                    .map(rival => (
                      <button
                        key={rival.id}
                        onClick={() => handleStealConfirm(rival.id)}
                        className="flex items-center justify-between p-2 rounded-xl border border-white/10 hover:border-purple-400/50 active:scale-[0.98] transition font-black text-white cursor-pointer"
                        style={{ backgroundColor: rival.color + '33' }}
                      >
                        <div className="flex items-center gap-2">
                          <div className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: rival.color }} />
                          <span className="text-xs sm:text-sm">{rival.name}</span>
                        </div>
                        <span className="text-xs bg-black/40 px-2 py-0.5 rounded-md text-amber-300">
                          <span className="font-mono tabular-nums font-black">+{stealPoints}</span> نقطة
                        </span>
                      </button>
                    ))}
                </div>
                <button
                  onClick={() => onWrong(isDoubleActive ? effectivePoints : 0)}
                  className="w-full py-1 text-xs text-slate-400 hover:text-slate-200 transition text-center cursor-pointer"
                >
                  لم يسرقه أي فريق (خصم أو بدون نقاط)
                </button>
              </div>
            ) : (
              /* Scoring Action Buttons */
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  onClick={handleCorrect}
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs sm:text-sm active:scale-95 transition shadow-lg shadow-emerald-950/50 border border-emerald-400/40 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>إجابة صحيحة (+{correctPoints})</span>
                </button>

                <button
                  onClick={handleWrong}
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-red-700 hover:from-rose-500 hover:to-red-600 text-white font-black text-xs sm:text-sm active:scale-95 transition shadow-lg shadow-rose-950/50 border border-rose-400/40 cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  <span>إجابة خاطئة {isDoubleActive ? `(-${effectivePoints})` : ''}</span>
                </button>

                {allowStealing && allTeams.length > 1 ? (
                  <button
                    onClick={() => setStealMode(true)}
                    className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-700 hover:from-purple-500 hover:to-indigo-600 text-white font-black text-xs sm:text-sm active:scale-95 transition shadow-lg shadow-purple-950/50 border border-purple-400/40 cursor-pointer"
                  >
                    <Swords className="w-4 h-4" />
                    <span>سرقة السؤال للمنافس</span>
                  </button>
                ) : (
                  <button
                    onClick={onPass}
                    className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs sm:text-sm active:scale-95 transition border border-slate-700 cursor-pointer"
                  >
                    <span>تخطي دون نقاط</span>
                  </button>
                )}
              </div>
            )
          ) : (
            /* Reveal Answer Button */
            <div className="grid grid-cols-1 gap-2">
              <button
                onClick={handleRevealAnswer}
                className="flex items-center justify-center gap-2 px-3 py-3 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-600 to-yellow-600 hover:from-amber-400 hover:to-yellow-500 text-slate-950 font-black text-xs sm:text-sm shadow-lg shadow-amber-950/60 border border-amber-300/60 active:scale-[0.98] transition cursor-pointer"
              >
                <Eye className="h-5 w-5 shrink-0" />
                <span>إظهار الإجابة والحل الصحيح</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

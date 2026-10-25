import React, { useState } from 'react';
import {
  X,
  Search,
  Plus,
  Download,
  Upload,
  Sparkles,
  BookOpen,
  Trash2,
  CheckCircle2,
  Filter,
  HelpCircle,
  ArrowLeftRight,
} from 'lucide-react';
import { Category, PointValue, Question, AppUser } from '../types/game'
import { soundManager } from '../utils/audio';
import { addCustomQuestion, deleteCustomQuestion, getCustomQuestions } from '../utils/storage';
import { TutorialNotice } from './TutorialNotice';
import { MIXED_CATEGORY_ID } from '../utils/mixedCategory';
import { canMoveQuestions } from '../utils/auth';
import { moveQuestion } from '../utils/questionTransfer';
import {
  CURRENT_POINT_SCALE_VERSION,
  getDifficultyLabel,
  getDifficultyTierForPoints,
  isQuestionPointValue,
  migrateLegacyPointValue,
  QUESTION_POINT_VALUES,
} from '../utils/questionDifficulty';

interface QuestionBankModalProps {
  categories: Category[];
  allQuestions: Question[];
  currentUser?: AppUser | null;
  showBankGuide: boolean;
  onDismissBankGuide: () => void;
  onRefresh: () => void;
  onClose: () => void;
}

export const QuestionBankModal: React.FC<QuestionBankModalProps> = ({
  categories,
  allQuestions,
  currentUser,
  showBankGuide,
  onDismissBankGuide,
  onRefresh,
  onClose,
}) => {
  const isAuthorizedToMove = canMoveQuestions(currentUser);
  const [movingQuestionId, setMovingQuestionId] = useState<string | null>(null);
  const [targetMoveCatId, setTargetMoveCatId] = useState<string>('');
  const [moveFeedback, setMoveFeedback] = useState<string | null>(null);
  const [isMovingQuestion, setIsMovingQuestion] = useState(false);
  const questionCategories = categories.filter(category => category.id !== MIXED_CATEGORY_ID);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedCatFilter, setSelectedCatFilter] = useState<string>('all');
  const [selectedPointFilter, setSelectedPointFilter] = useState<number | 'all'>('all');
  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [localQuestionNotice, setLocalQuestionNotice] = useState<string | null>(null);
  const localQuestionIds = new Set(getCustomQuestions().map(question => question.id));

  // Form states for new question
  const [newCatId, setNewCatId] = useState<string>(categories[0]?.id || 'iraq');
  const [newSubtopic, setNewSubtopic] = useState<string>('');
  const [newPoints, setNewPoints] = useState<PointValue>(100);
  const [newQuestionText, setNewQuestionText] = useState<string>('');
  const [newAnswerText, setNewAnswerText] = useState<string>('');
  const [newExplanation, setNewExplanation] = useState<string>('');

  const filteredQuestions = allQuestions.filter(q => {
    if (selectedCatFilter !== 'all' && q.categoryId !== selectedCatFilter) return false;
    if (selectedPointFilter !== 'all' && q.points !== selectedPointFilter) return false;
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      return (
        q.question.toLowerCase().includes(term) ||
        q.answer.toLowerCase().includes(term) ||
        q.subtopic.toLowerCase().includes(term)
      );
    }
    return true;
  });

  const handleCreateQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestionText.trim() || !newAnswerText.trim()) {
      alert('يرجى كتابة نص السؤال والإجابة الصحيحة!');
      return;
    }
    addCustomQuestion({
      categoryId: newCatId,
      subtopic: newSubtopic.trim() || 'عام',
      points: newPoints,
      difficulty: getDifficultyTierForPoints(newPoints),
      question: newQuestionText.trim(),
      answer: newAnswerText.trim(),
      explanation: newExplanation.trim() || undefined,
    });
    setNewQuestionText('');
    setNewAnswerText('');
    setNewExplanation('');
    setShowAddForm(false);
    setLocalQuestionNotice('حُفظ السؤال على هذا الجهاز فقط؛ لن يظهر للمستخدمين الآخرين. لإضافة سؤال مشترك، احفظه ضمن فئة من إدارة الفئات.');
    onRefresh();
  };

  const handleStartMove = (questionId: string, currentCatId: string) => {
    setMovingQuestionId(questionId);
    const otherCat = questionCategories.find(c => c.id !== currentCatId);
    setTargetMoveCatId(otherCat?.id || '');
    setMoveFeedback(null);
  };

  const handleConfirmMove = async (questionId: string) => {
    if (!targetMoveCatId) return;
    if (isMovingQuestion) return;
    setIsMovingQuestion(true);
    try {
      soundManager.playClick();
      const result = await moveQuestion(currentUser || null, questionId, targetMoveCatId);
      const targetCat = categories.find(c => c.id === targetMoveCatId);
      setMoveFeedback(result.synchronized
        ? `تم نقل السؤال إلى فئة «${targetCat?.name || targetMoveCatId}» ومزامنته مع Firebase.`
        : `تم نقل السؤال إلى «${targetCat?.name || targetMoveCatId}» محلياً. لم يؤكد Firebase العملية بعد؛ قد تبقى على هذا الجهاز فقط.`);
      setMovingQuestionId(null);
      if (result.synchronized) soundManager.playCorrect();
      onRefresh();
      setTimeout(() => setMoveFeedback(null), 4000);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'فشل نقل السؤال.');
    } finally {
      setIsMovingQuestion(false);
    }
  };

  const handleDelete = (id: string) => {
    if (!localQuestionIds.has(id)) {
      alert('هذا السؤال ليس ضمن الأسئلة المحلية لهذا الجهاز، لذلك لم يُحذف.');
      return;
    }
    if (confirm('هل تريد حذف هذا السؤال المحلي من هذا الجهاز فقط؟ لن يتأثر أي سؤال محفوظ في Firebase.')) {
      soundManager.playClick();
      deleteCustomQuestion(id);
      setLocalQuestionNotice('حُذف السؤال المحلي من هذا الجهاز.');
      onRefresh();
    }
  };

  const handleExportJSON = () => {
    soundManager.playSelect();
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify({
      pointScaleVersion: CURRENT_POINT_SCALE_VERSION,
      questions: allQuestions,
    }, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `tarabba_questions_backup_${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        const importedQuestions = Array.isArray(json) ? json : json?.questions;
        const pointScaleVersion = Array.isArray(json) ? 1 : Number(json?.pointScaleVersion) || 1;
        if (Array.isArray(importedQuestions)) {
          let count = 0;
          importedQuestions.forEach(item => {
            if (item.question && item.answer && item.categoryId) {
              const sourcePoints = Number(item.points) || 200;
              const pts = pointScaleVersion >= CURRENT_POINT_SCALE_VERSION
                ? (isQuestionPointValue(sourcePoints) ? sourcePoints : 100)
                : migrateLegacyPointValue(sourcePoints);
              addCustomQuestion({
                categoryId: item.categoryId,
                subtopic: item.subtopic || 'عام',
                points: pts,
                difficulty: getDifficultyTierForPoints(pts),
                question: item.question,
                answer: item.answer,
                explanation: item.explanation,
              });
              count++;
            }
          });

          soundManager.playCorrect();
          alert(`تم استيراد ${count} سؤال بنجاح!`);
          onRefresh();
        }
      } catch (err) {
        alert('ملف النسخة الاحتياطية غير صالح.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md overflow-y-auto">
      <div className="modal-panel relative w-full max-w-4xl bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl shadow-black/80 overflow-hidden my-auto flex flex-col animate-in fade-in zoom-in-95 duration-200">
        
        {/* Modal Top */}
        <div className="p-4 sm:p-5 bg-slate-950 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-white">
                استعراض بنك الأسئلة والأسئلة المحلية
              </h3>
              <p className="text-xs text-slate-400">
                إجمالي الأسئلة المتاحة: <strong className="text-amber-400">{allQuestions.length} سؤال</strong> عبر {questionCategories.length} فئة
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                soundManager.playClick();
                setShowAddForm(!showAddForm);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition"
            >
              <Plus className="w-4 h-4" />
              <span>{showAddForm ? 'إلغاء' : 'إضافة سؤال جديد'}</span>
            </button>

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

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {showBankGuide && (
            <div className="p-4 pb-0">
              <TutorialNotice
                title="بنك الأسئلة"
                message="هنا تستعرض الأسئلة المتاحة وتدير أسئلتك المخصصة. لإضافة سؤال، استخدم زر «إضافة سؤال جديد» أعلى النافذة."
                onDismiss={onDismissBankGuide}
              />
            </div>
          )}
          {/* Add Question Form if toggled */}
          {showAddForm && (
            <form onSubmit={handleCreateQuestion} className="p-4 sm:p-5 bg-slate-950/95 border-b border-slate-800 space-y-3 shrink-0 animate-in fade-in duration-200">
              <h4 className="text-xs font-black text-amber-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>إضافة سؤال مخصص لبنك الأسئلة:</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] text-slate-400 font-bold block mb-1">الفئة الرئيسية:</label>
                  <select
                    value={newCatId}
                    onChange={(e) => setNewCatId(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white font-bold"
                  >
                    {questionCategories.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 font-bold block mb-1">الموضوع الفرعي:</label>
                  <input
                    type="text"
                    value={newSubtopic}
                    onChange={(e) => setNewSubtopic(e.target.value)}
                    placeholder="مثال: تاريخ، معالم..."
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white font-bold"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 font-bold block mb-1">قيمة النقاط والمستوى:</label>
                  <select
                    value={newPoints}
                    onChange={(e) => {
                      const points = Number(e.target.value);
                      if (isQuestionPointValue(points)) setNewPoints(points);
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white font-bold font-mono"
                  >
                    {QUESTION_POINT_VALUES.map(p => (
                      <option key={p} value={p}>{p} نقطة — {getDifficultyLabel(p)}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] text-slate-400 font-bold block mb-1">نص السؤال:</label>
                <textarea
                  value={newQuestionText}
                  onChange={(e) => setNewQuestionText(e.target.value)}
                  placeholder="اكتب نص السؤال بدقة ووضوح..."
                  rows={2}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white font-bold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] text-slate-400 font-bold block mb-1">الإجابة الصحيحة المعتمدة:</label>
                  <input
                    type="text"
                    value={newAnswerText}
                    onChange={(e) => setNewAnswerText(e.target.value)}
                    placeholder="الجواب الصحيح المعتمد..."
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-emerald-400 font-black"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 font-bold block mb-1">شرح مختصر أو معلومة توثيقية (اختياري):</label>
                  <input
                    type="text"
                    value={newExplanation}
                    onChange={(e) => setNewExplanation(e.target.value)}
                    placeholder="معلومة إضافية تظهر عند كشف الحل..."
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-300"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs transition"
                >
                  حفظ وإضافة السؤال لبنك الأسئلة
                </button>
              </div>
            </form>
          )}

          {/* Filter and Search Bar */}
          <div className="p-3 sm:p-4 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ابحث في نص الأسئلة أو الإجابات..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-9 pl-3 py-1.5 text-xs text-white font-bold focus:outline-none focus:border-amber-400 transition"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={selectedCatFilter}
                onChange={(e) => setSelectedCatFilter(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-300 font-bold"
              >
                <option value="all">جميع الفئات ({questionCategories.length})</option>
                {questionCategories.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>

              <select
                value={selectedPointFilter}
                onChange={(e) => setSelectedPointFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-300 font-bold font-mono"
              >
                <option value="all">جميع النقاط</option>
                {QUESTION_POINT_VALUES.map(p => (
                  <option key={p} value={p}>{p} نقطة — {getDifficultyLabel(p)}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={handleExportJSON}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition border border-slate-700"
                title="تصدير نسخة احتياطية من الأسئلة"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">تصدير</span>
              </button>

              <label className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition border border-slate-700 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">استيراد</span>
                <input type="file" accept=".json" onChange={handleImportJSON} className="hidden" />
              </label>
            </div>
          </div>

          {moveFeedback && (
            <div className="mx-4 mt-3 rounded-2xl border border-purple-500/40 bg-purple-950/40 p-3 text-xs text-purple-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-purple-400 shrink-0" />
              <span>{moveFeedback}</span>
            </div>
          )}
          {localQuestionNotice && (
            <div role="status" className="mx-4 mt-3 rounded-2xl border border-amber-500/40 bg-amber-950/40 p-3 text-xs text-amber-100">
              {localQuestionNotice}
            </div>
          )}

          {/* Questions List */}
          <div className="p-4 sm:p-5 space-y-2.5 scrollbar-thin scrollbar-thumb-slate-700">
            {filteredQuestions.length === 0 ? (
              <div className="text-center py-12 text-slate-500 space-y-2">
                <HelpCircle className="w-10 h-10 mx-auto opacity-40" />
                <p className="text-sm font-bold">لا توجد أسئلة تطابق بحثك حالياً.</p>
              </div>
            ) : (
              filteredQuestions.map((q, idx) => {
                const cat = categories.find(c => c.id === q.categoryId);
                const isCurrentlyMoving = movingQuestionId === q.id;

                return (
                  <div
                    key={q.id || idx}
                    className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800/90 space-y-2 hover:border-slate-700 transition"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="break-words font-black px-2 py-0.5 rounded-md text-[11px] text-white" style={{ backgroundColor: cat?.color || '#475569' }}>
                          {cat?.name || q.categoryId}
                        </span>
                        <span className="text-slate-400 text-[11px]">{q.subtopic}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded-md border border-amber-400/20 text-xs tabular-nums">
                          {q.points} نقطة
                        </span>

                        {isAuthorizedToMove && (
                          <button
                            type="button"
                            onClick={() => handleStartMove(q.id, q.categoryId)}
                            className="p-1 rounded-md text-slate-400 hover:text-purple-300 hover:bg-purple-950/50 transition cursor-pointer"
                            title="نقل السؤال إلى فئة أخرى"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {q.isCustom && localQuestionIds.has(q.id) && (
                          <button
                            onClick={() => handleDelete(q.id)}
                            className="p-1 text-slate-500 hover:text-rose-400 transition"
                            title="حذف السؤال المحلي من هذا الجهاز فقط"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="break-words text-sm font-bold text-slate-200">
                      {q.question}
                    </p>

                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 bg-emerald-950/30 px-2.5 py-1 rounded-lg border border-emerald-500/20">
                      <span className="text-slate-400">الإجابة:</span>
                      <span className="break-words">{q.answer}</span>
                    </div>

                    {isCurrentlyMoving && (
                      <div className="mt-2 p-2.5 rounded-xl bg-purple-950/50 border border-purple-500/40 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ArrowLeftRight className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                          <span className="text-xs font-bold text-purple-200">نقل إلى فئة:</span>
                          <select
                            value={targetMoveCatId}
                            onChange={e => setTargetMoveCatId(e.target.value)}
                            className="bg-slate-950 border border-purple-500/50 rounded-lg px-2.5 py-1 text-xs text-white font-bold"
                          >
                            {questionCategories
                              .filter(c => c.id !== q.categoryId)
                              .map(c => (
                                <option key={c.id} value={c.id}>{c.name}</option>
                              ))}
                          </select>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setMovingQuestionId(null)}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-700 transition"
                          >
                            إلغاء
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleConfirmMove(q.id)}
                            disabled={isMovingQuestion}
                            className="px-3 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-black transition cursor-pointer"
                          >
                            تأكيد النقل
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { X, Plus, Trash2, Save, Layers3 } from 'lucide-react';
import type { AppUser, CategoryAccessType, Question } from '../types/game';
import type { StoredCategoryRecord } from '../utils/categoryLibrary';
import { canCreatePrivateCategories } from '../utils/auth';
import {
  CURRENT_POINT_SCALE_VERSION,
  getDifficultyLabel,
  getDifficultyTierForPoints,
  isQuestionPointValue,
  QUESTION_POINT_VALUES,
} from '../utils/questionDifficulty';

interface CategoryEditorModalProps {
  user: AppUser | null;
  canCreateOfficialCategories?: boolean;
  onClose: () => void;
  onSave: (record: StoredCategoryRecord) => Promise<void> | void;
}

const emptyQuestion = (): Question => ({
  id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  categoryId: 'draft-category',
  subtopic: 'عام',
  points: 100,
  difficulty: 'very_easy',
  question: '',
  answer: '',
  explanation: '',
  type: 'text',
});

export const CategoryEditorModal: React.FC<CategoryEditorModalProps> = ({
  user,
  canCreateOfficialCategories = false,
  onClose,
  onSave,
}) => {
  const canCreatePrivate = !!user && canCreatePrivateCategories(user);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [accessType, setAccessType] = useState<CategoryAccessType>(
    canCreateOfficialCategories ? 'general' : canCreatePrivate ? 'private' : 'community'
  );
  const [questions, setQuestions] = useState<Question[]>([emptyQuestion()]);
  const [saving, setSaving] = useState(false);

  const updateQuestion = (index: number, updates: Partial<Question>) => {
    setQuestions(current => current.map((question, questionIndex) => questionIndex === index
      ? {
        ...question,
        ...updates,
        ...(updates.points !== undefined ? { difficulty: getDifficultyTierForPoints(updates.points) } : {}),
      }
      : question));
  };

  const addQuestion = () => setQuestions(current => [...current, emptyQuestion()]);
  const removeQuestion = (index: number) => {
    if (!window.confirm('هل تريد حذف هذا السؤال قبل حفظ الفئة؟')) return;
    setQuestions(current => current.filter((_, questionIndex) => questionIndex !== index));
  };

  const handleSave = async () => {
    if (saving) return;
    if (!user) {
      alert('يجب أن تسجل الدخول أولاً.');
      return;
    }
    const trimmedName = name.trim();
    const trimmedDescription = description.trim();
    if (!trimmedName) {
      alert('أدخل اسم الفئة قبل الحفظ.');
      return;
    }

    const validQuestions = questions.filter(question => question.question.trim() && question.answer.trim());
    if (validQuestions.length === 0) {
      alert('يجب إضافة سؤال واحد على الأقل يحتوي على نص السؤال والإجابة.');
      return;
    }

    const categoryId = `custom-${Date.now()}`;
    const finalQuestions = validQuestions.map((question, index) => ({
      ...question,
      id: question.id || `${categoryId}-${index}`,
      categoryId,
      subtopic: question.subtopic || 'عام',
      points: question.points || 100,
      type: question.type || 'text',
      difficulty: getDifficultyTierForPoints(question.points),
    }));

    setSaving(true);
    try {
      await onSave({
      id: categoryId,
      name: trimmedName,
      description: trimmedDescription,
      imageUrl: imageUrl.trim(),
      accessType,
      status: accessType === 'community' || canCreateOfficialCategories || canCreatePrivate ? 'published' : 'draft',
      createdBy: user.email,
      createdByUid: user.id,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      questions: finalQuestions,
      pointsVersion: CURRENT_POINT_SCALE_VERSION,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-slate-700 bg-slate-900 p-5 shadow-2xl shadow-black/50">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.2em] text-amber-300">الفئات</p>
            <h3 className="mt-2 text-2xl font-black text-white">إنشاء فئة جديدة</h3>
          </div>
          <button onClick={onClose} className="rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-200 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <label className="block text-sm font-bold text-slate-200">اسم الفئة</label>
            <input value={name} onChange={e => setName(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white outline-none" />
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-bold text-slate-200">نوع الفئة</label>
            <select
              value={accessType}
              onChange={e => setAccessType(e.target.value as CategoryAccessType)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white outline-none"
              disabled={!canCreatePrivate && accessType === 'private'}
            >
              {canCreateOfficialCategories && <option value="general">الفئة العامة الرسمية</option>}
              {canCreatePrivate && <option value="private">الفئة الخاصة</option>}
              <option value="community">فئة المجتمع</option>
            </select>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          <label className="block text-sm font-bold text-slate-200">وصف الفئة</label>
          <textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white outline-none" />
        </div>

        <div className="mt-4 space-y-2">
          <label className="block text-sm font-bold text-slate-200">رابط صورة الغلاف (اختياري)</label>
          <input value={imageUrl} onChange={e => setImageUrl(e.target.value)} placeholder="https://..." className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white outline-none" />
        </div>

        <div className="mt-6 flex items-center justify-between">
          <div className="flex items-center gap-2 text-amber-300">
            <Layers3 className="h-4 w-4" />
            <span className="text-sm font-black">الأسئلة ({questions.length})</span>
          </div>
          <button onClick={addQuestion} className="flex items-center gap-2 rounded-xl bg-amber-500 px-3 py-2 text-sm font-black text-slate-950 cursor-pointer">
            <Plus className="h-4 w-4" />
            إضافة سؤال
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {questions.map((question, index) => (
            <div key={question.id} className="rounded-2xl border border-slate-700 bg-slate-950/40 p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-black text-slate-200">السؤال {index + 1}</span>
                {questions.length > 1 && (
                  <button onClick={() => removeQuestion(index)} className="flex items-center gap-1 text-rose-300 cursor-pointer">
                    <Trash2 className="h-4 w-4" />
                    حذف
                  </button>
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2 md:col-span-2">
                  <label className="block text-xs font-bold text-slate-300">نص السؤال</label>
                  <textarea value={question.question} onChange={e => updateQuestion(index, { question: e.target.value })} rows={2} className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white outline-none" />
                </div>
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-300">الإجابة الصحيحة</label>
                  <input value={question.answer} onChange={e => updateQuestion(index, { answer: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white outline-none" />
                </div>
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-300">النقاط — {getDifficultyLabel(question.points)}</label>
                  <select value={question.points} onChange={e => {
                    const points = Number(e.target.value);
                    if (isQuestionPointValue(points)) updateQuestion(index, { points });
                  }} className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white outline-none">
                    {QUESTION_POINT_VALUES.map(point => <option key={point} value={point}>{point}</option>)}
                  </select>
                </div>
                <div className="space-y-2 md:col-span-2">
                  <label className="block text-xs font-bold text-slate-300">شرح الإجابة (اختياري)</label>
                  <textarea value={question.explanation ?? ''} onChange={e => updateQuestion(index, { explanation: e.target.value })} rows={2} className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white outline-none" />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button onClick={onClose} disabled={saving} className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-black text-white cursor-pointer disabled:opacity-50">
            إلغاء
          </button>
          <button onClick={() => void handleSave()} disabled={saving} className="flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-black text-slate-950 cursor-pointer disabled:opacity-50">
            <Save className="h-4 w-4" />
            {saving ? 'جارٍ الحفظ...' : 'حفظ الفئة'}
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { ArrowRight, Plus, Save, Trash2, X } from 'lucide-react';
import type { AppUser, CategoryAccessType, Question } from '../types/game';
import type { StoredCategoryRecord } from '../utils/categoryLibrary';
import {
  isSuperAdmin,
  canCreateCategories,
  canCreatePrivateCategories,
  canEditCategories,
  canDeleteCategories,
  canManageQuestions,
} from '../utils/auth';
import { soundManager } from '../utils/audio';
import { CategoryMediaField } from './CategoryMediaField';
import {
  CURRENT_POINT_SCALE_VERSION,
  getDifficultyLabel,
  getDifficultyTierForPoints,
  isQuestionPointValue,
  QUESTION_POINT_VALUES,
} from '../utils/questionDifficulty';

interface CategoryManagementModalProps {
  user: AppUser;
  records: StoredCategoryRecord[];
  isAdmin: boolean;
  onClose: () => void;
  onSave: (record: StoredCategoryRecord, isAdmin: boolean) => Promise<StoredCategoryRecord>;
  onDelete: (categoryId: string) => Promise<boolean>;
  standalone?: boolean;
}

const inputClass = 'w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-400';

function createQuestion(categoryId: string): Question {
  const id = `question-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    categoryId,
    subtopic: 'عام',
    points: 100,
    difficulty: 'very_easy',
    question: '',
    answer: '',
    explanation: '',
    type: 'text',
  };
}

function createRecord(user: AppUser): StoredCategoryRecord {
  const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    name: '',
    description: '',
    accessType: 'community',
    status: 'published',
    createdBy: user.email,
    createdByUid: user.id,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    questions: [],
    pointsVersion: CURRENT_POINT_SCALE_VERSION,
  };
}

export const CategoryManagementModal: React.FC<CategoryManagementModalProps> = ({
  user,
  records,
  isAdmin,
  onClose,
  onSave,
  onDelete,
  standalone = false,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(records[0]?.id ?? null);
  const [draft, setDraft] = useState<StoredCategoryRecord | null>(records[0] ?? null);
  const [savedDraft, setSavedDraft] = useState<StoredCategoryRecord | null>(records[0] ?? null);
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const hasUnsavedChanges = draft !== null
    && (isNew || JSON.stringify(draft) !== JSON.stringify(savedDraft));
  const normalizedSearch = search.trim().toLocaleLowerCase('ar');
  const filteredRecords = normalizedSearch
    ? records.filter(record => [record.name, record.description, record.createdBy, record.id]
      .some(value => value?.toLocaleLowerCase('ar').includes(normalizedSearch)))
    : records;

  useEffect(() => {
    if (!selectedId || hasUnsavedChanges) return;
    const latest = records.find(record => record.id === selectedId);
    if (!latest) return;
    setDraft(current => current && (
      JSON.stringify(current) === JSON.stringify(latest) ? current : latest
    ));
    setSavedDraft(current => current && (
      JSON.stringify(current) === JSON.stringify(latest) ? current : latest
    ));
  }, [records, selectedId, hasUnsavedChanges]);

  const confirmDiscardChanges = () => !hasUnsavedChanges
    || window.confirm('لديك تغييرات غير محفوظة. هل تريد تجاهلها؟');

  const close = () => {
    if (!busy && confirmDiscardChanges()) onClose();
  };

  const returnToList = () => {
    if (!confirmDiscardChanges()) return;
    setDraft(null);
    setSavedDraft(null);
    setSelectedId(null);
    setIsNew(false);
  };

  const selectRecord = (record: StoredCategoryRecord) => {
    if (!confirmDiscardChanges()) return;
    setIsNew(false);
    setSelectedId(record.id);
    setDraft(record);
    setSavedDraft(record);
    setError('');
    setNotice('');
  };

  const startCreate = () => {
    if (!confirmDiscardChanges()) return;
    const next = createRecord(user);
    setIsNew(true);
    setSelectedId(null);
    setDraft(next);
    setSavedDraft(null);
    setError('');
    setNotice('');
  };

  const updateQuestion = (questionId: string, updates: Partial<Question>) => {
    setDraft(current => current && ({
      ...current,
      questions: current.questions.map(question =>
        question.id === questionId
          ? {
            ...question,
            ...updates,
            ...(updates.points !== undefined ? { difficulty: getDifficultyTierForPoints(updates.points) } : {}),
          }
          : question
      ),
    }));
  };

  const addQuestion = () => {
    setDraft(current => current && ({
      ...current,
      questions: [...current.questions, createQuestion(current.id)],
    }));
  };

  const removeQuestion = (questionId: string) => {
    if (!window.confirm('هل تريد حذف هذا السؤال؟ لن يُحذف من Firebase حتى تحفظ تغييرات الفئة.')) return;
    setDraft(current => current && ({
      ...current,
      questions: current.questions.filter(question => question.id !== questionId),
    }));
  };

  const save = async () => {
    if (!draft || busy) return;
    const name = draft.name.trim();
    if (!name) {
      setError('أدخل اسم الفئة.');
      return;
    }
    if (draft.questions.some(question => !question.question.trim() || !question.answer.trim())) {
      setError('أكمل نص السؤال والإجابة أو احذف السؤال غير المكتمل قبل الحفظ.');
      return;
    }
    const normalized: StoredCategoryRecord = {
      ...draft,
      name,
      description: draft.description.trim(),
      createdBy: isNew ? user.email : draft.createdBy,
      createdByUid: isNew ? user.id : draft.createdByUid,
      pointsVersion: CURRENT_POINT_SCALE_VERSION,
      questions: draft.questions.map(question => ({
        ...question,
        categoryId: draft.id,
        difficulty: getDifficultyTierForPoints(question.points),
      })),
    };

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const saved = await onSave(normalized, isAdmin);
      setDraft(saved);
      setSavedDraft(saved);
      setIsNew(false);
      setSelectedId(saved.id);
      setNotice(saved.status === 'published'
        ? 'تم حفظ التغييرات وتأكيدها بنجاح.'
        : 'حُفظت نسخة محلية كمسودة. ستظهر منشورة بعد تأكيد المزامنة.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'تعذر حفظ الفئة.');
    } finally {
      setBusy(false);
    }
  };

  const isOwner = !!draft && (
    (draft.createdByUid && draft.createdByUid === user.id) ||
    (draft.createdBy && draft.createdBy.toLowerCase() === user.email?.toLowerCase())
  );
  const isSuper = isSuperAdmin(user);
  const isCommunityOwner = isOwner && draft?.accessType === 'community';
  const isPrivateCategoryOwner = isOwner
    && draft?.accessType === 'private'
    && canCreatePrivateCategories(user);
  const canCreateNewCategory = user.isEmailVerified
    && (isSuper || canCreateCategories(user) || (user.role !== 'admin' && user.role !== 'super_admin'));
  const canManageDraftQuestions = isSuper || canManageQuestions(user) || isCommunityOwner || isPrivateCategoryOwner;
  const canDeleteThisCategory = isSuper || canDeleteCategories(user) || isCommunityOwner || isPrivateCategoryOwner;
  const canEditThisCategory = isSuper || canEditCategories(user) || isCommunityOwner || isPrivateCategoryOwner;

  const removeCategory = async () => {
    if (!draft || busy) return;
    if (!canDeleteThisCategory) {
      setError('لا تملك صلاحية حذف هذه الفئة.');
      return;
    }
    const qCount = draft.questions?.length || 0;
    const confirmPrompt = `تأكيد الحذف النهائي:\nسيتم حذف الفئة «${draft.name}» نهائياً بما يشمل ${qCount} سؤالاً مرتبطاً بها.\n\nهل أنت متأكد من الحذف الدائم؟`;
    if (!window.confirm(confirmPrompt)) return;
    setBusy(true);
    setError('');
    try {
      soundManager.playClick();
      const synchronized = await onDelete(draft.id);
      if (!synchronized) {
        throw new Error('لم يؤكد Firebase اكتمال حذف الفئة. لم تُحذف من الواجهة.');
      }
      setDraft(null);
      setSavedDraft(null);
      setSelectedId(null);
      setIsNew(false);
      setNotice(`تم حذف الفئة «${draft.name}» ومزامنة الحذف مع Firebase.`);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'تعذر حذف الفئة.');
    } finally {
      setBusy(false);
    }
  };

  const changeAccessType = (accessType: CategoryAccessType) => {
    if (!isAdmin || !canEditThisCategory || !draft) return;
    setDraft({ ...draft, accessType });
  };

  return (
    <div className={standalone
      ? 'flex w-full justify-center'
      : 'fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-3 backdrop-blur-sm'}>
      <div className={`flex w-full flex-col overflow-hidden border border-slate-700 bg-slate-900 shadow-2xl ${standalone ? 'h-[78vh] rounded-3xl' : 'max-h-[94vh] max-w-6xl rounded-3xl'}`}>
        <header className="flex items-center justify-between border-b border-slate-800 p-4 sm:p-5">
          <div>
            <p className="text-xs font-black tracking-widest text-amber-300">{isAdmin ? 'إدارة اللعبة' : 'مكتبتك'}</p>
            <h2 className="mt-1 text-xl font-black text-white">{isAdmin ? 'إدارة الفئات والأسئلة' : 'فئاتي'}</h2>
          </div>
          <button onClick={close} disabled={busy} className="rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-200 disabled:opacity-50" aria-label="إغلاق">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="grid min-h-0 flex-1 md:grid-cols-[250px_minmax(0,1fr)]">
          <aside className="max-h-40 overflow-y-auto border-b border-slate-800 p-3 md:max-h-none md:border-b-0 md:border-l">
            {canCreateNewCategory && (
              <button onClick={startCreate} disabled={busy} className="mb-2 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-3 py-2 text-sm font-black text-slate-950 disabled:opacity-50">
                <Plus className="h-4 w-4" /> فئة جديدة
              </button>
            )}
            <label className="mb-3 block">
              <span className="sr-only">ابحث عن فئة</span>
              <input
                type="search"
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="ابحث عن فئة أو مالكها"
                className={inputClass}
              />
            </label>
            {records.length === 0 && !isAdmin && (
              <p className="p-3 text-center text-sm text-slate-400">لم تنشئ فئات بعد.</p>
            )}
            <div className="space-y-2">
              {filteredRecords.map(record => (
                <button
                  key={record.id}
                  onClick={() => selectRecord(record)}
                  disabled={busy}
                  className={`w-full rounded-xl border p-3 text-right disabled:opacity-50 ${selectedId === record.id ? 'border-amber-400 bg-amber-400/10' : 'border-slate-800 bg-slate-950/60'}`}
                >
                  <span className="block truncate text-sm font-bold text-white">{record.name}</span>
                  <span className="mt-1 block text-[11px] text-slate-400">
                    {record.accessType === 'general' ? 'عامة' : record.accessType === 'private' ? 'خاصة' : 'مجتمع'}
                    {' · '}{record.questions.length} سؤال
                    {isAdmin && <span className="block truncate">{record.createdBy}</span>}
                  </span>
                </button>
              ))}
            </div>
          </aside>

          <main className="min-h-0 overflow-y-auto p-4 sm:p-6">
            {!draft ? (
              <div className="flex h-full min-h-48 flex-col items-center justify-center gap-3 text-center text-slate-400">
                {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
                {notice && <p role="status" className="text-sm text-emerald-200">{notice}</p>}
                <p>{isAdmin ? 'اختر فئة لإدارتها أو أنشئ فئة جديدة.' : 'اختر إحدى فئاتك لعرض أسئلتها وإدارتها.'}</p>
                {canCreateNewCategory && <button onClick={startCreate} className="rounded-xl bg-amber-500 px-4 py-2 font-bold text-slate-950">إنشاء فئة</button>}
              </div>
            ) : (
              <fieldset disabled={busy} className="min-w-0 space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <button onClick={returnToList} disabled={busy} className="flex items-center gap-1 text-sm font-bold text-slate-300 disabled:opacity-50">
                    <ArrowRight className="h-4 w-4" /> قائمة الفئات
                  </button>
                  <span className="text-xs text-slate-500">المعرّف: {draft.id}</span>
                </div>

                <section className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-xs font-bold text-slate-300">
                    اسم الفئة
                    <input className={inputClass} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} maxLength={100} disabled={!canEditThisCategory} />
                  </label>
                  <label className="space-y-1 text-xs font-bold text-slate-300">
                    نوع الفئة
                    <select
                      className={inputClass}
                      value={draft.accessType}
                      disabled={!isAdmin || !canEditThisCategory}
                      onChange={event => changeAccessType(event.target.value as CategoryAccessType)}
                    >
                      {(canCreateCategories(user) || draft.accessType === 'general')
                        && <option value="general">عامة</option>}
                      <option value="community">مجتمع</option>
                      {(canCreatePrivateCategories(user) || draft.accessType === 'private')
                        && <option value="private">خاصة</option>}
                    </select>
                  </label>
                  <label className="space-y-1 text-xs font-bold text-slate-300 sm:col-span-2">
                    الوصف
                    <textarea className={inputClass} value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} maxLength={1000} rows={2} disabled={!canEditThisCategory} />
                  </label>
                  <label className="space-y-1 text-xs font-bold text-slate-300">
                    صورة الغلاف (اختيارية)
                    <input className={inputClass} value={draft.imageUrl ?? ''} onChange={event => setDraft({ ...draft, imageUrl: event.target.value })} maxLength={2048} disabled={!canEditThisCategory} />
                  </label>
                  <label className="space-y-1 text-xs font-bold text-slate-300">
                    الحالة
                    <select
                      className={inputClass}
                      value={draft.status}
                      disabled={!canEditThisCategory}
                      onChange={event => setDraft({ ...draft, status: event.target.value as StoredCategoryRecord['status'] })}
                    >
                      <option value="draft">مسودة</option>
                      <option value="published">منشورة</option>
                      {isAdmin && <option value="archived">مؤرشفة</option>}
                    </select>
                  </label>
                </section>
                <section>
                  <CategoryMediaField
                    userId={user.id}
                    categoryId={draft.id}
                    scope="category"
                    value={draft.attachments ?? []}
                    disabled={!canEditThisCategory || isNew}
                    maxItems={5}
                    onChange={attachments => setDraft(current => {
                      if (!current) return current;
                      const oldCover = current.attachments?.find(item => item.contentType.startsWith('image/'))?.url;
                      const newCover = attachments.find(item => item.contentType.startsWith('image/'))?.url;
                      return {
                        ...current,
                        attachments,
                        ...(newCover ? { imageUrl: newCover } : oldCover && current.imageUrl === oldCover
                          ? { imageUrl: '' }
                          : {}),
                      };
                    })}
                  />
                  {isNew && <p className="mt-2 text-xs text-amber-200">احفظ الفئة أولاً، ثم أضف المرفقات لتُرفع بمسار مرتبط بملكيتها.</p>}
                </section>

                <fieldset disabled={!canManageDraftQuestions} className="space-y-3">
                <section>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h3 className="font-black text-white">الأسئلة ({draft.questions.length})</h3>
                    <button onClick={addQuestion} disabled={busy || !canManageDraftQuestions} className="flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-black text-amber-200 disabled:opacity-50">
                      <Plus className="h-4 w-4" /> إضافة سؤال
                    </button>
                  </div>
                  {draft.contentAvailable === false && (
                    <p className="mb-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-100">
                      تظهر بيانات الفئة الخاصة فقط. سجّل الدخول بحساب مخوّل لإدارة محتواها.
                    </p>
                  )}
                  <div className="space-y-3">
                    {draft.questions.map((question, index) => (
                      <article key={question.id} className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/60 p-3">
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-black text-amber-200">السؤال {index + 1}</h4>
                          <button onClick={() => removeQuestion(question.id)} disabled={busy} className="flex items-center gap-1 text-xs font-bold text-rose-300 disabled:opacity-50">
                            <Trash2 className="h-4 w-4" /> حذف
                          </button>
                        </div>
                        <textarea className={inputClass} placeholder="نص السؤال" value={question.question} onChange={event => updateQuestion(question.id, { question: event.target.value })} rows={2} maxLength={4000} />
                        <input className={inputClass} placeholder="الإجابة الصحيحة" value={question.answer} onChange={event => updateQuestion(question.id, { answer: event.target.value })} maxLength={2000} />
                        <textarea className={inputClass} placeholder="تفسير الإجابة (اختياري)" value={question.explanation ?? ''} onChange={event => updateQuestion(question.id, { explanation: event.target.value })} rows={2} maxLength={4000} />
                        <input className={inputClass} placeholder="الموضوع الفرعي" value={question.subtopic ?? ''} onChange={event => updateQuestion(question.id, { subtopic: event.target.value })} maxLength={100} />
                        <input className={inputClass} placeholder="المصدر أو المرجع (اختياري)" value={question.reference ?? ''} onChange={event => updateQuestion(question.id, { reference: event.target.value })} maxLength={500} />
                        <CategoryMediaField
                          userId={user.id}
                          categoryId={draft.id}
                          scope="question"
                          value={question.attachments ?? []}
                          disabled={!canManageDraftQuestions || isNew}
                          maxItems={5}
                          onChange={attachments => updateQuestion(question.id, { attachments })}
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <select className={inputClass} aria-label="قيمة النقاط" value={question.points} onChange={event => {
                            const points = Number(event.target.value);
                            if (isQuestionPointValue(points)) updateQuestion(question.id, { points });
                          }}>
                            {QUESTION_POINT_VALUES.map(points => <option key={points} value={points}>{points} نقطة</option>)}
                          </select>
                          <div className={`${inputClass} flex items-center`} aria-label="مستوى الصعوبة حسب النقاط">
                            {getDifficultyLabel(question.points)}
                          </div>
                        </div>
                      </article>
                    ))}
                    {draft.questions.length === 0 && <p className="rounded-xl border border-dashed border-slate-700 p-5 text-center text-sm text-slate-400">لا توجد أسئلة بعد. أضف سؤالاً للبدء.</p>}
                  </div>
                </section>
                </fieldset>

                {error && <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
                {notice && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{notice}</p>}

                <footer className="flex flex-wrap justify-between gap-2 border-t border-slate-800 pt-4">
                  {!isNew && canDeleteThisCategory && (
                    <button
                      type="button"
                      onClick={() => void removeCategory()}
                      disabled={busy}
                      className="flex items-center gap-2 rounded-xl border border-rose-700 bg-rose-950/30 px-3 py-2 text-sm font-bold text-rose-200 hover:bg-rose-900/40 transition disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" /> حذف الفئة
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void save()}
                    disabled={busy || !canEditThisCategory || draft.contentAvailable === false}
                    className="mr-auto flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-sm font-black text-slate-950 transition disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="h-4 w-4" /> {busy ? 'جارٍ الحفظ...' : 'حفظ التغييرات'}
                  </button>
                </footer>
              </fieldset>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};

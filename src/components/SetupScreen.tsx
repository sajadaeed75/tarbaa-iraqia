import React, { useState } from 'react';
import {
  ArrowRight,
  Play,
  Users,
  Settings,
  Flame,
  Swords,
  Clock,
  Sparkles,
  Check,
  RotateCcw,
  Volume2,
  VolumeX,
  LockKeyhole,
  Globe2,
  UsersRound,
} from 'lucide-react';
import { Category, MatchSettings, Team } from '../types/game'
import { soundManager } from '../utils/audio';
import { TutorialNotice } from './TutorialNotice';

interface SetupScreenProps {
  categories: Category[];
  categorySyncStatus: 'local' | 'loading' | 'synced' | 'offline' | 'error';
  showCategoryGuide: boolean;
  onDismissCategoryGuide: () => void;
  onBack: () => void;
  onStartMatch: (teams: Team[], settings: MatchSettings) => void;
}

const TEAM_NAMES_PRESETS = [
  'أسود الرافدين',
  'دجلة والفرات',
  'شناشيل بغداد',
  'ملوية سامراء',
  'نوارس دجلة',
  'صقور بابل',
  'فرسان دجلة',
  'أوروك القديمة',
];

const COLOR_PRESETS = [
  { name: 'أزرق ملكي', bg: 'bg-blue-600', border: 'border-blue-400', text: 'text-blue-400', hex: '#2563eb' },
  { name: 'أخضر زمردي', bg: 'bg-emerald-600', border: 'border-emerald-400', text: 'text-emerald-400', hex: '#059669' },
  { name: 'أحمر قرمزي', bg: 'bg-rose-600', border: 'border-rose-400', text: 'text-rose-400', hex: '#e11d48' },
  { name: 'ذهبي عنبري', bg: 'bg-amber-500', border: 'border-amber-400', text: 'text-amber-400', hex: '#f59e0b' },
  { name: 'بنفسجي', bg: 'bg-purple-600', border: 'border-purple-400', text: 'text-purple-400', hex: '#9333ea' },
  { name: 'فيروزي', bg: 'bg-teal-600', border: 'border-teal-400', text: 'text-teal-400', hex: '#0d9488' },
  { name: 'برتقالي ناري', bg: 'bg-orange-600', border: 'border-orange-400', text: 'text-orange-400', hex: '#ea580c' },
  { name: 'نيلي', bg: 'bg-indigo-600', border: 'border-indigo-400', text: 'text-indigo-400', hex: '#4f46e5' },
];

export const SetupScreen: React.FC<SetupScreenProps> = ({
  categories,
  categorySyncStatus,
  showCategoryGuide,
  onDismissCategoryGuide,
  onBack,
  onStartMatch,
}) => {
  const [teamCount, setTeamCount] = useState<number>(2);
  const [teams, setTeams] = useState<Team[]>([
    {
      id: 'team-1',
      name: 'أسود الرافدين',
      color: COLOR_PRESETS[0].hex,
      bgClass: COLOR_PRESETS[0].bg,
      borderClass: COLOR_PRESETS[0].border,
      textClass: COLOR_PRESETS[0].text,
      score: 0,
      correctCount: 0,
      wrongCount: 0,
      stealsCount: 0,
    },
    {
      id: 'team-2',
      name: 'دجلة والفرات',
      color: COLOR_PRESETS[1].hex,
      bgClass: COLOR_PRESETS[1].bg,
      borderClass: COLOR_PRESETS[1].border,
      textClass: COLOR_PRESETS[1].text,
      score: 0,
      correctCount: 0,
      wrongCount: 0,
      stealsCount: 0,
    },
    {
      id: 'team-3',
      name: 'شناشيل بغداد',
      color: COLOR_PRESETS[2].hex,
      bgClass: COLOR_PRESETS[2].bg,
      borderClass: COLOR_PRESETS[2].border,
      textClass: COLOR_PRESETS[2].text,
      score: 0,
      correctCount: 0,
      wrongCount: 0,
      stealsCount: 0,
    },
    {
      id: 'team-4',
      name: 'ملوية سامراء',
      color: COLOR_PRESETS[3].hex,
      bgClass: COLOR_PRESETS[3].bg,
      borderClass: COLOR_PRESETS[3].border,
      textClass: COLOR_PRESETS[3].text,
      score: 0,
      correctCount: 0,
      wrongCount: 0,
      stealsCount: 0,
    },
  ]);

  // Requirement 6: Duration seconds, default to 60s
  const [questionDuration, setQuestionDuration] = useState<number>(60);
  const [allowStealing, setAllowStealing] = useState<boolean>(true);
  const [allowDouble, setAllowDouble] = useState<boolean>(true);

  // Select six available categories by default.
  const [selectedCatIds, setSelectedCatIds] = useState<string[]>([
    'iraq',
    'shia',
    'football',
    'geography',
    'history',
    'special',
  ]);
  const [activeCategoryGroup, setActiveCategoryGroup] = useState<'general' | 'community' | 'private'>('general');

  const categoryGroups = [
    {
      id: 'general' as const,
      title: 'الفئات العامة',
      icon: Globe2,
      categories: categories.filter(category => !category.accessType || category.accessType === 'general'),
    },
    {
      id: 'private' as const,
      title: 'الفئات الخاصة',
      icon: Sparkles,
      categories: categories.filter(category => category.accessType === 'private'),
    },
    {
      id: 'community' as const,
      title: 'فئات المجتمع',
      icon: UsersRound,
      categories: categories.filter(category => category.accessType === 'community'),
    },
  ];
  const selectableCategoryIds = new Set(categories.filter(category => !category.isLocked).map(category => category.id));
  const validSelectedCatIds = [...new Set(selectedCatIds)]
    .filter(id => selectableCategoryIds.has(id))
    .slice(0, 6);
  const canStartMatch = validSelectedCatIds.length === 6;

  React.useEffect(() => {
    setSelectedCatIds(current => {
      const validIds = [...new Set(current)]
        .filter(id => selectableCategoryIds.has(id))
        .slice(0, 6);
      return validIds.length === current.length ? current : validIds;
    });
  }, [categories]);

  const handleUpdateTeamName = (index: number, name: string) => {
    const updated = [...teams];
    updated[index].name = name;
    setTeams(updated);
  };

  const handleUpdateTeamColor = (index: number, preset: typeof COLOR_PRESETS[0]) => {
    soundManager.playClick();
    const updated = [...teams];
    updated[index].color = preset.hex;
    updated[index].bgClass = preset.bg;
    updated[index].borderClass = preset.border;
    updated[index].textClass = preset.text;
    setTeams(updated);
  };

  const toggleCategory = (id: string) => {
    soundManager.playClick();
    if (!selectableCategoryIds.has(id)) return;
    setSelectedCatIds(previous => {
      const selected = [...new Set(previous)];
      if (selected.includes(id)) return selected.filter(categoryId => categoryId !== id);
      if (selected.length >= 6) return [...selected.slice(0, 5), id];
      return [...selected, id];
    });
  };

  const applyCategoryPreset = (ids: string[]) => {
    soundManager.playSelect();
    setSelectedCatIds([...new Set(ids)].filter(id => selectableCategoryIds.has(id)).slice(0, 6));
  };

  const handleStart = () => {
    if (!canStartMatch) {
      alert(`يرجى اختيار 6 فئات متاحة ومختلفة تماماً (المختار حالياً: ${validSelectedCatIds.length} من 6)`);
      return;
    }
    soundManager.playSelect();
    const activeTeams = teams.slice(0, teamCount);
    onStartMatch(activeTeams, {
      selectedCategoryIds: validSelectedCatIds,
      questionDurationSeconds: questionDuration,
      allowStealing,
      allowDoubleOrLoss: allowDouble,
    });
  };

  return (
    <div className="app-screen setup-screen bg-slate-950 text-slate-100 overflow-y-auto select-none">
      <div className="max-w-4xl mx-auto space-y-6 pb-12">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <button
            onClick={() => {
              soundManager.playClick();
              onBack();
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition text-xs sm:text-sm font-bold"
          >
            <ArrowRight className="w-4 h-4" />
            <span>رجوع</span>
          </button>

          <h1 className="text-xl sm:text-2xl font-black text-amber-400 flex items-center gap-2">
            <Settings className="w-6 h-6" />
            <span>إعداد المباراة والفرق</span>
          </h1>

          <div className="w-16" />
        </div>

        {/* Section 1: Teams Configuration */}
        <div className="p-4 sm:p-6 rounded-3xl bg-slate-900/80 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-amber-400" />
              <h3 className="text-base sm:text-lg font-black text-white">عدد الفرق المتنافسة:</h3>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-2xl border border-slate-800">
              {[2, 3, 4].map(count => (
                <button
                  key={count}
                  onClick={() => {
                    soundManager.playClick();
                    setTeamCount(count);
                  }}
                  className={`px-4 py-1.5 rounded-xl font-black text-xs sm:text-sm transition ${
                    teamCount === count
                      ? 'bg-amber-500 text-slate-950 shadow-md'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {count} فرق
                </button>
              ))}
            </div>
          </div>

          {/* Teams inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            {teams.slice(0, teamCount).map((team, idx) => (
              <div
                key={team.id}
                className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800/90 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-400">فريق {idx + 1}:</span>
                  <div className="flex items-center gap-1">
                    {COLOR_PRESETS.map(preset => (
                      <button
                        key={preset.hex}
                        onClick={() => handleUpdateTeamColor(idx, preset)}
                        className={`w-5 h-5 rounded-full transition-transform ${preset.bg} ${
                          team.color === preset.hex ? 'ring-2 ring-white scale-110 shadow-sm' : 'opacity-60 hover:opacity-100'
                        }`}
                        title={preset.name}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={team.name}
                    onChange={(e) => handleUpdateTeamName(idx, e.target.value)}
                    placeholder={`اسم الفريق ${idx + 1}`}
                    className="flex-1 bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-2 text-sm font-bold text-white focus:outline-none focus:border-amber-400 transition"
                  />
                  <select
                    onChange={(e) => handleUpdateTeamName(idx, e.target.value)}
                    className="bg-slate-900 border border-slate-700/80 rounded-xl px-2 py-2 text-xs text-slate-300 font-bold focus:outline-none cursor-pointer"
                    defaultValue=""
                  >
                    <option value="" disabled>اسم جاهز</option>
                    {TEAM_NAMES_PRESETS.map(preset => (
                      <option key={preset} value={preset}>{preset}</option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Section 2: Match Rules & Timers (Includes 60s option per Req #6) */}
        <div className="p-4 sm:p-6 rounded-3xl bg-slate-900/80 border border-slate-800 space-y-5">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-sky-400" />
            <h3 className="text-base sm:text-lg font-black text-white">خيارات المباراة والقوانين:</h3>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-300 block">
              مؤقت السؤال (وقت الإجابة المتاح):
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {[
                { label: 'بدون مؤقت', val: 0 },
                { label: '15 ثانية', val: 15 },
                { label: '30 ثانية', val: 30 },
                { label: '45 ثانية', val: 45 },
                { label: '60 ثانية (دقيقة كاملة ⏱️)', val: 60 },
                { label: '90 ثانية', val: 90 },
              ].map(opt => (
                <button
                  key={opt.val}
                  onClick={() => {
                    soundManager.playClick();
                    setQuestionDuration(opt.val);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black transition border ${
                    questionDuration === opt.val
                      ? 'bg-amber-500 text-slate-950 border-amber-300 shadow-md shadow-amber-950/40 font-black'
                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Stealing & Double Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div
              onClick={() => {
                soundManager.playClick();
                setAllowStealing(!allowStealing);
              }}
              className={`p-4 rounded-2xl border cursor-pointer transition flex items-center justify-between ${
                allowStealing
                  ? 'bg-purple-950/30 border-purple-500/50 text-white'
                  : 'bg-slate-950 border-slate-800 text-slate-400'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center">
                  <Swords className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-black">سرقة السؤال للمنافسين</p>
                  <p className="text-[11px] text-slate-400">إتاحة سرقة النقاط إذا أخطأ الفريق الحالي</p>
                </div>
              </div>
              <div className={`w-5 h-5 rounded-lg border flex items-center justify-center ${allowStealing ? 'bg-purple-600 border-purple-400' : 'border-slate-700'}`}>
                {allowStealing && <Check className="w-3.5 h-3.5 text-white" />}
              </div>
            </div>

            <div
              onClick={() => {
                soundManager.playClick();
                setAllowDouble(!allowDouble);
              }}
              className={`p-4 rounded-2xl border cursor-pointer transition flex items-center justify-between ${
                allowDouble
                  ? 'bg-rose-950/30 border-rose-500/50 text-white'
                  : 'bg-slate-950 border-slate-800 text-slate-400'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center">
                  <Flame className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-black">دبل أو خسارة (المضاعفة)</p>
                  <p className="text-[11px] text-slate-400">مضاعفة النقاط مع المخاطرة بخصمها</p>
                </div>
              </div>
              <div className={`w-5 h-5 rounded-lg border flex items-center justify-center ${allowDouble ? 'bg-rose-600 border-rose-400' : 'border-slate-700'}`}>
                {allowDouble && <Check className="w-3.5 h-3.5 text-white" />}
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: Categories Selection (6 Categories for the match) */}
        <div className="p-4 sm:p-6 rounded-3xl bg-slate-900/80 border border-slate-800 space-y-4">
          {showCategoryGuide && (
            <TutorialNotice
              title="اختيار الفئات"
              message="اختر ست فئات للمباراة. فئة «كلشي وكلاشي» تسحب أسئلة عشوائية من الفئات الأصلية الثماني عشرة، ولا تنسخ بنك الأسئلة."
              onDismiss={onDismissCategoryGuide}
            />
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-400" />
              <h3 className="text-base sm:text-lg font-black text-white">
                اختيار 6 فئات للمسابقة:
              </h3>
            </div>
            <span className="text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-500/30 px-3 py-1 rounded-full">
              المختار: {validSelectedCatIds.length} من 6
            </span>
          </div>
          {validSelectedCatIds.length === 6 && (
            <p className="text-[11px] font-bold text-slate-400">
              لاختيار فئة بديلة، اضغط عليها وسيُستبدل آخر اختيار.
            </p>
          )}

          {categorySyncStatus !== 'synced' && (
            <p
              role={categorySyncStatus === 'error' ? 'alert' : 'status'}
              className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                categorySyncStatus === 'error'
                  ? 'border-rose-500/30 bg-rose-950/30 text-rose-200'
                  : 'border-slate-700 bg-slate-950/70 text-slate-300'
              }`}
            >
              {categorySyncStatus === 'local' && 'تعمل الفئات المحلية؛ المزامنة عبر الإنترنت غير مُعدّة حالياً.'}
              {categorySyncStatus === 'loading' && 'جارٍ تحديث فئات المجتمع والفئات الخاصة من Firebase…'}
              {categorySyncStatus === 'offline' && 'لا يوجد اتصال بالإنترنت؛ تظهر الفئات المحفوظة محلياً وقد لا تشمل آخر التحديثات.'}
              {categorySyncStatus === 'error' && 'تعذّر تحديث الفئات من Firebase؛ يمكنك المتابعة بالفئات المتاحة محلياً.'}
            </p>
          )}

          {/* Quick Presets */}
          <div className="flex flex-wrap items-center gap-2 pb-2">
            <span className="text-xs text-slate-400 font-bold">تشكيلات سريعة:</span>
            <button
              onClick={() => applyCategoryPreset(['iraq', 'shia', 'football', 'geography', 'history', 'special'])}
              className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1 rounded-lg border border-slate-700 font-bold transition"
            >
              العراق، الشيعة، الأغاني، والقصائد 🌟
            </button>
            <button
              onClick={() => applyCategoryPreset(['football', 'sports', 'gaming_tech', 'movies_anime', 'anime', 'daily_cars'])}
              className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1 rounded-lg border border-slate-700 font-bold transition"
            >
              كورة، ألعاب، وسوالف شباب ⚽
            </button>
            <button
              onClick={() => applyCategoryPreset(['history', 'geography', 'culture', 'language', 'science_nature', 'riddles'])}
              className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1 rounded-lg border border-slate-700 font-bold transition"
            >
              ثقافة، علوم، وتاريخ 📚
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" role="tablist" aria-label="أقسام الفئات">
            {categoryGroups.map(group => {
              const GroupIcon = group.icon;
              const isActive = activeCategoryGroup === group.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={`category-panel-${group.id}`}
                  onClick={() => {
                    soundManager.playClick();
                    setActiveCategoryGroup(group.id);
                  }}
                  className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-3 text-right transition ${
                    isActive
                      ? 'border-amber-400/60 bg-amber-500/10 text-amber-200'
                      : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2 text-xs font-black sm:text-sm">
                    <GroupIcon className="h-4 w-4 shrink-0" />
                    <span>{group.title}</span>
                  </span>
                  <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-200">
                    {group.categories.length}
                  </span>
                </button>
              );
            })}
          </div>

          {categoryGroups.map(group => {
            if (group.id !== activeCategoryGroup) return null;
            return (
              <section
                key={group.id}
                id={`category-panel-${group.id}`}
                role="tabpanel"
                aria-label={group.title}
                className="space-y-3"
              >
                {group.categories.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-950/60 px-4 py-8 text-center">
                    <p className="text-sm font-black text-slate-200">
                      {group.id === 'community'
                        ? 'لا توجد فئات مجتمع متاحة حالياً.'
                        : group.id === 'private'
                          ? 'لا توجد فئات خاصة متاحة حالياً.'
                          : 'لا توجد فئات عامة متاحة حالياً.'}
                    </p>
                    {group.id === 'community' && categorySyncStatus !== 'synced' && (
                      <p className="mt-2 text-xs text-slate-400">تحقق من الاتصال لتحديث قائمة فئات المجتمع.</p>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                    {group.categories.map(cat => {
                      const isSelected = validSelectedCatIds.includes(cat.id);
                      const GroupIcon = group.icon;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => toggleCategory(cat.id)}
                          disabled={cat.isLocked}
                          aria-pressed={isSelected}
                          className={`p-2.5 sm:p-3 rounded-2xl border text-right transition flex flex-col justify-between gap-2 active:scale-95 overflow-hidden group ${
                            isSelected
                              ? `bg-gradient-to-br ${cat.gradient} border-amber-300/80 shadow-lg shadow-black/40 text-white font-black ring-1 ring-amber-300/40`
                              : cat.isLocked
                                ? 'bg-slate-950/60 border-slate-800/80 text-slate-500 cursor-not-allowed'
                                : 'bg-slate-950 border-slate-800/80 text-slate-400 hover:border-slate-700 hover:text-slate-200 cursor-pointer'
                          }`}
                        >
                          {cat.imageUrl && (
                            <div className="relative w-full h-20 -mt-1 -mx-0.5 rounded-xl overflow-hidden bg-slate-900 border border-slate-800/60 shadow-inner">
                              <img
                                src={cat.imageUrl}
                                alt={cat.name}
                                loading="lazy"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-transparent" />
                            </div>
                          )}
                          {(cat.attachments ?? []).filter(media => !media.contentType.startsWith('image/')).map(media => (
                            <div key={media.path} className="w-full" onClick={event => event.stopPropagation()}>
                              {media.contentType.startsWith('video/') ? (
                                <video src={media.url} controls preload="metadata" className="max-h-28 w-full rounded-lg" />
                              ) : (
                                <audio src={media.url} controls preload="metadata" className="w-full" />
                              )}
                            </div>
                          ))}
                          <div className="flex items-center justify-between w-full">
                            <span className="min-w-0 text-xs font-black leading-tight break-words">{cat.name}</span>
                            <div className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${isSelected ? 'bg-amber-400 border-amber-300 text-slate-950' : 'border-slate-700'}`}>
                              {cat.isLocked ? <LockKeyhole className="w-3 h-3" /> : isSelected ? <Check className="w-3 h-3 stroke-[3]" /> : <GroupIcon className="w-3 h-3" />}
                            </div>
                          </div>
                          <p className="text-[10px] text-slate-300/80 leading-tight line-clamp-2">{cat.description}</p>
                          <span className="text-[10px] font-bold text-amber-300">
                            {cat.accessType === 'private' ? (cat.isLocked ? 'خاص — يتطلب صلاحية' : 'فئة خاصة') : cat.accessType === 'community' ? 'فئة مجتمع' : 'فئة عامة'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>

        {/* Start Button */}
        <div className="pt-2">
          <button
            onClick={handleStart}
            disabled={!canStartMatch}
            className={`w-full flex items-center justify-center gap-3 px-6 py-4 rounded-2xl border font-black text-lg sm:text-xl transition ${
              canStartMatch
                ? 'bg-gradient-to-r from-amber-500 via-amber-600 to-yellow-600 hover:from-amber-400 hover:to-yellow-500 text-slate-950 shadow-xl shadow-amber-950/60 border-amber-300/60 active:scale-[0.98] cursor-pointer'
                : 'bg-slate-800 text-slate-500 border-slate-700 cursor-not-allowed'
            }`}
          >
            <Play className="w-6 h-6 fill-slate-950" />
            <span>{canStartMatch ? 'ابدأ المسابقة الآن!' : `اختر ${6 - validSelectedCatIds.length} فئات أخرى للمتابعة`}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

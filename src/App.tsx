import React, { useState, useEffect } from 'react';
import { Category, Question, ActiveMatch, MatchSettings, Team, MatchHistoryItem, AppUser, PointValue } from './types/game'
import { INITIAL_CATEGORIES } from './data/categories';
import { INITIAL_QUESTIONS } from './data/questions';
import { getQuestionsForCategory, reconcileStoredCategoryQuestions } from './data/registry';
import { completeTutorial as markTutorialComplete, loadTutorialProgress, saveTutorialProgress } from './utils/tutorialProgress';
import { MIXED_CATEGORY_ID, selectMixedQuestion } from './utils/mixedCategory';
import type { TutorialProgress } from './utils/tutorialProgress';
import {
  getAllQuestions,
  getCustomQuestions,
  getActiveMatch,
  saveActiveMatch,
  getMatchHistory,
  saveMatchToHistory,
} from './utils/storage';
import { soundManager } from './utils/audio';
import {
  markQuestionAsUsedPermanently,
  getUnusedQuestionsForCategory,
  syncLegacyUsedDataToFacts,
} from './utils/antiRepeat';
import {
  getCategoryMetadataList,
  getDeletedCategoryIds,
  getStoredCategories,
  getUserOwnedCategories,
  subscribeToRemoteCategories,
  upsertCategory,
  deleteCategory,
  type StoredCategoryRecord,
} from './utils/categoryLibrary';
import {
  getStoredUser,
  saveStoredUser,
  signInWithProvider,
  signInAsGuest,
  signOutCurrentUser,
  subscribeToAuthState,
  canCreatePrivateCategories,
  canCreateCategories,
  canManageSystem,
  isSuperAdmin,
  canEditCategories,
  canDeleteCategories,
  canMoveQuestions,
  canManageQuestions,
  isFirebaseConfigured,
} from './utils/auth';
import { verifySuperAdminBackendAccess } from './utils/adminApi';

import { HomeScreen } from './components/HomeScreen';
import { SetupScreen } from './components/SetupScreen';
import { GameScreen } from './components/GameScreen';
import { QuestionModal } from './components/QuestionModal';
import { WinnerScreen } from './components/WinnerScreen';
import { RulesModal } from './components/RulesModal';
import { QuestionBankModal } from './components/QuestionBankModal';
import { HistoryModal } from './components/HistoryModal';
import { AuthModal } from './components/AuthModal';
import { WelcomeScreen } from './components/WelcomeScreen';
import { ProfileModal } from './components/ProfileModal';
import { CategoryEditorModal } from './components/CategoryEditorModal';
import { CategoryManagementModal } from './components/CategoryManagementModal';
import { PlayerManagementModal } from './components/PlayerManagementModal';
import { CURRENT_POINT_SCALE_VERSION } from './utils/questionDifficulty';
import { applyQuestionMoves, syncPendingQuestionMoves } from './utils/questionTransfer';

const ENTRY_CHOICE_KEY = 'tarabba_entry_choice_v1';

function hasPreviousEntryChoice(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(ENTRY_CHOICE_KEY) === 'true';
  } catch (error) {
    console.warn('تعذر قراءة اختيار الدخول المحفوظ:', error);
    return false;
  }
}

export default function App() {
  const [categories, setCategories] = useState<Category[]>(() => {
    const initialIds = new Set(INITIAL_CATEGORIES.map(category => category.id));
    const stored = getStoredCategories();
    const availableIds = new Set(stored.filter(category => category.status === 'published').map(category => category.id));
    const deletedIds = getDeletedCategoryIds();
    return [
      ...INITIAL_CATEGORIES.filter(category => !deletedIds.has(category.id)),
      ...getCategoryMetadataList().filter(category =>
        !initialIds.has(category.id)
        && availableIds.has(category.id)
        && !deletedIds.has(category.id)
      ),
    ];
  });
  const [allQuestions, setAllQuestions] = useState<Question[]>(() => getAllQuestions());
  const [activeMatch, setActiveMatch] = useState<ActiveMatch | null>(() => getActiveMatch());
  const [screen, setScreen] = useState<'home' | 'setup' | 'game' | 'winner'>('home');
  const [history, setHistory] = useState<MatchHistoryItem[]>(() => getMatchHistory());
  const [tutorialProgress, setTutorialProgress] = useState<TutorialProgress>(() => loadTutorialProgress());
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => getStoredUser());
  const [authReady, setAuthReady] = useState(false);
  const [hasEnteredBefore, setHasEnteredBefore] = useState(hasPreviousEntryChoice);
  const [guestBusy, setGuestBusy] = useState(false);
  const [guestNotice, setGuestNotice] = useState('');
  const [verifiedSuperAdmin, setVerifiedSuperAdmin] = useState(false);
  const [categorySyncStatus, setCategorySyncStatus] = useState<'local' | 'loading' | 'synced' | 'offline' | 'error'>(
    () => isFirebaseConfigured() ? 'loading' : 'local'
  );
  const [showAuth, setShowAuth] = useState<boolean>(false);
  const [showProfile, setShowProfile] = useState<boolean>(false);
  const [showCategoryEditor, setShowCategoryEditor] = useState<boolean>(false);
  const [showCategoryManager, setShowCategoryManager] = useState<boolean>(false);
  const [manageAllCategories, setManageAllCategories] = useState<boolean>(false);
  const [showPlayerManagement, setShowPlayerManagement] = useState<boolean>(false);

  // Modal visibility states
  const [showRules, setShowRules] = useState<boolean>(false);
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [showBank, setShowBank] = useState<boolean>(false);
  const [activeQuestion, setActiveQuestion] = useState<Question | null>(null);

  const applyCategoryRecords = (records = getStoredCategories()) => {
    const recordsById = new Map(records.map(record => [record.id, record]));
    const deletedIds = getDeletedCategoryIds();
    const initial = INITIAL_CATEGORIES.filter(category =>
      !deletedIds.has(category.id)
      && (!recordsById.has(category.id) || recordsById.get(category.id)?.status === 'published')
    ).map(category => {
      const record = recordsById.get(category.id);
      const accessType = category.accessType ?? record?.accessType ?? 'general';
      return {
        ...category,
        ...(record ? {
          name: record.name,
          description: record.description,
          accessType: record.accessType ?? category.accessType,
          imageUrl: record.imageUrl,
          attachments: record.attachments,
          createdBy: record.createdBy,
          isCustomCategory: true,
        } : { accessType }),
        isLocked: category.accessType !== 'private'
          && accessType === 'private'
          && !canCreatePrivateCategories(currentUser),
      };
    });
    const initialIds = new Set(initial.map(category => category.id));
    const custom = getCategoryMetadataList()
      .filter(category => !initialIds.has(category.id))
      .filter(category => recordsById.get(category.id)?.status === 'published')
      .filter(category => !deletedIds.has(category.id))
      .map(category => ({
        ...category,
        isLocked: category.accessType === 'private' && !canCreatePrivateCategories(currentUser),
      }));
    setCategories([...initial, ...custom]);

    const contentRecords = records.filter(record => record.contentAvailable !== false);
    const replacedIds = new Set(contentRecords.map(record => record.id));
    const baseQuestions = getAllQuestions().filter(question => !replacedIds.has(question.categoryId));
    const remoteQuestions = applyQuestionMoves(contentRecords.flatMap(record =>
      reconcileStoredCategoryQuestions(record.id, record.questions)
    ));
    const uniqueQuestions = new Map<string, Question>();
    for (const question of [...baseQuestions, ...remoteQuestions]) {
      uniqueQuestions.set(question.id, question);
    }
    setAllQuestions([...uniqueQuestions.values()]);
  };

  const refreshCategoryCatalog = () => {
    applyCategoryRecords();
  };

  useEffect(() => {
    saveStoredUser(currentUser);
  }, [currentUser]);

  const completeEntryChoice = () => {
    setHasEnteredBefore(true);
    try {
      window.localStorage.setItem(ENTRY_CHOICE_KEY, 'true');
    } catch (error) {
      console.warn('تعذر حفظ اختيار الدخول:', error);
      setGuestNotice('تعذر حفظ اختيار الدخول على هذا الجهاز؛ قد تظهر شاشة الترحيب مرة أخرى بعد تحديث الصفحة.');
    }
  };

  useEffect(() => subscribeToAuthState(user => {
    setCurrentUser(user);
    setAuthReady(true);
    if (user) completeEntryChoice();
  }), []);

  useEffect(() => {
    let active = true;
    setVerifiedSuperAdmin(false);
    if (!currentUser || !isSuperAdmin(currentUser)) return () => { active = false; };
    void verifySuperAdminBackendAccess(currentUser).then(verified => {
      if (active) setVerifiedSuperAdmin(verified);
    }).catch(error => {
      console.warn('تعذر التحقق من صلاحيات مالك اللعبة على الخادم:', error);
      if (active) setVerifiedSuperAdmin(false);
    });
    return () => { active = false; };
  }, [currentUser?.id, currentUser?.role]);

  useEffect(() => {
    refreshCategoryCatalog();
  }, [showCategoryEditor]);

  useEffect(() => {
    const firebaseConfigured = isFirebaseConfigured();
    const updateConnectionStatus = () => {
      if (firebaseConfigured && !navigator.onLine) setCategorySyncStatus('offline');
      else if (firebaseConfigured) setCategorySyncStatus('loading');
    };
    updateConnectionStatus();
    const unsubscribe = subscribeToRemoteCategories(currentUser, records => {
      applyCategoryRecords(records.filter(Boolean));
      setCategorySyncStatus(firebaseConfigured
        ? (navigator.onLine ? 'synced' : 'offline')
        : 'local');
    }, error => {
      const isPermissionDenied = (error as { code?: string })?.code === 'permission-denied'
        || error?.message?.includes('insufficient permissions')
        || error?.message?.includes('Missing or insufficient permissions');

      if (isPermissionDenied) {
        console.warn('تنبيه: مزامنة الفئات السحابية غير مصرح بها للمستخدم الحالي (Missing or insufficient permissions). يتم استخدام الفئات والأسئلة المحلية المدمجة.');
        setCategorySyncStatus('local');
        return;
      }
      console.warn('تنبيه مزامنة الفئات:', error?.message || error);
      setCategorySyncStatus(navigator.onLine ? 'local' : 'offline');
    });
    if (firebaseConfigured) {
      window.addEventListener('online', updateConnectionStatus);
      window.addEventListener('offline', updateConnectionStatus);
    }
    return () => {
      unsubscribe();
      window.removeEventListener('online', updateConnectionStatus);
      window.removeEventListener('offline', updateConnectionStatus);
    };
  }, [currentUser]);

  useEffect(() => {
    const retryMoves = () => {
      void syncPendingQuestionMoves(currentUser).catch(error => {
        console.warn('تعذر مزامنة عمليات نقل الأسئلة المعلقة:', error);
      });
    };
    window.addEventListener('online', retryMoves);
    if (navigator.onLine) retryMoves();
    return () => window.removeEventListener('online', retryMoves);
  }, [currentUser]);

  // Sync active match with LocalStorage
  useEffect(() => {
    saveActiveMatch(activeMatch);
  }, [activeMatch]);

  // Sync legacy match and stored question records to permanent fact registry
  useEffect(() => {
    syncLegacyUsedDataToFacts(allQuestions);
  }, [allQuestions]);

  const refreshQuestions = () => {
    applyCategoryRecords();
  };

  const refreshHistory = () => {
    setHistory(getMatchHistory());
  };

  const handleAuthWithProvider = async () => {
    try {
      const user = await signInWithProvider();
      setCurrentUser(user);
      setShowAuth(false);
      completeEntryChoice();
      refreshCategoryCatalog();
    } catch (error: any) {
      const isUnauthorizedDomain = error?.code === 'auth/unauthorized-domain'
        || error?.message?.includes('Authorized Domains')
        || error?.message?.includes('نطاق المعاينة غير مضاف');

      if (isUnauthorizedDomain) {
        console.warn('تنبيه: نطاق المعاينة غير مضاف إلى قائمة النطاقات المصرح بها (Authorized Domains) في Firebase Console.');
      } else {
        console.warn('تنبيه أثناء تسجيل الدخول:', error?.message || error);
      }
      throw error;
    }
  };

  const handlePlayAsGuest = async () => {
    setGuestBusy(true);
    setGuestNotice('');
    try {
      const guest = await signInAsGuest();
      if (guest) setCurrentUser(guest);
    } catch (error) {
      const code = (error as { code?: string })?.code;
      console.warn('تعذر إنشاء جلسة Firebase للضيف؛ سيتم فتح اللعب المحلي:', code || error);
      setGuestNotice(code === 'auth/operation-not-allowed'
        ? 'اللعب كضيف متاح محلياً، لكن المزامنة السحابية تتطلب تفعيل Anonymous في Firebase Authentication.'
        : 'تعذر الاتصال بمصادقة Firebase؛ دخلت كضيف محلي ويمكنك اللعب دون اتصال.');
    } finally {
      completeEntryChoice();
      setGuestBusy(false);
    }
  };

  const handleLogout = async () => {
    await signOutCurrentUser();
    setCurrentUser(null);
    setShowProfile(false);
  };

  const handleCreateCategory = async (record: StoredCategoryRecord) => {
    if (!currentUser) {
      alert('يجب تسجيل الدخول قبل إنشاء الفئة.');
      setShowAuth(true);
      return;
    }

    if (record.accessType === 'private' && !canCreatePrivateCategories(currentUser)) {
      alert('لا يمكن إنشاء فئة خاصة إلا لمنشئ الفئات الخاصة أو المسؤول.');
      return;
    }

    const normalizedRecord: StoredCategoryRecord = {
      ...record,
      createdBy: currentUser.email,
      createdByUid: currentUser.id,
      questions: record.questions.map(question => ({ ...question, categoryId: record.id })),
      status: record.accessType === 'community' || canCreatePrivateCategories(currentUser)
        ? 'published'
        : 'draft',
    };
    try {
      const savedRecord = await upsertCategory(normalizedRecord, { user: currentUser });
      refreshCategoryCatalog();
      refreshQuestions();
      setShowCategoryEditor(false);
      if (savedRecord.status === 'published') {
        setManageAllCategories(false);
        setShowCategoryManager(true);
      }
      if (savedRecord.status !== 'published') {
        alert('حُفظت الفئة كمسودة محلية. النشر العام يحتاج اتصالاً ومزامنة Firebase ناجحة.');
      }
    } catch (error) {
      refreshCategoryCatalog();
      refreshQuestions();
      const localDraft = getStoredCategories().some(category =>
        category.id === record.id && category.status === 'draft'
      );
      const message = error instanceof Error ? error.message : 'حدث خطأ غير معروف.';
      alert(localDraft
        ? `تعذرت مزامنة الفئة. بقيت نسخة مسودة محلية فقط: ${message}`
        : `تعذر حفظ الفئة: ${message}`);
    }
  };

  const handleSaveManagedCategory = async (record: StoredCategoryRecord, adminRequest: boolean) => {
    if (!currentUser) throw new Error('انتهت جلسة تسجيل الدخول. سجّل الدخول مجدداً.');
    const isAdmin = adminRequest && canManageSystem(currentUser);
    if (adminRequest && !isAdmin) throw new Error('لا تملك صلاحية الإدارة.');
    const ownsPrivate = record.accessType === 'private'
      && canCreatePrivateCategories(currentUser)
      && getUserOwnedCategories(currentUser.email, currentUser.id).some(category => category.id === record.id);
    if (!isAdmin && record.accessType !== 'community' && !ownsPrivate) {
      throw new Error('يمكنك إدارة فئات المجتمع التي تملكها فقط، والفئات الخاصة التابعة لك إذا كنت مخوّلاً.');
    }
    const saved = await upsertCategory(record, {
      user: currentUser,
      hideBuiltIn: isAdmin && INITIAL_CATEGORIES.some(category => category.id === record.id),
    });
    applyCategoryRecords();
    return saved;
  };

  const handleDeleteManagedCategory = async (categoryId: string) => {
    if (!currentUser) throw new Error('انتهت جلسة تسجيل الدخول. سجّل الدخول مجدداً.');
    const synchronized = await deleteCategory(categoryId, {
      user: currentUser,
      keepBuiltInTombstone: canManageSystem(currentUser)
        && INITIAL_CATEGORIES.some(category => category.id === categoryId),
    });
    applyCategoryRecords();
    return synchronized;
  };

  const getManageableCategoryRecords = () => {
    if (!currentUser) return [];
    const stored = getStoredCategories();
    if (!manageAllCategories || !canManageSystem(currentUser)) {
      return getUserOwnedCategories(currentUser.email, currentUser.id);
    }

    const byId = new Map(stored.map(record => [record.id, record]));
    const deletedIds = getDeletedCategoryIds();
    const records = INITIAL_CATEGORIES.map(category => {
      const existing = byId.get(category.id);
      const stored: StoredCategoryRecord = existing ?? {
        id: category.id,
        name: category.name,
        description: category.description,
        accessType: category.accessType ?? 'general',
        status: deletedIds.has(category.id) ? 'archived' : 'published',
        createdBy: currentUser.email,
        createdByUid: currentUser.id,
        createdAt: 0,
        updatedAt: 0,
        questions: getQuestionsForCategory(category.id),
      };
      const base: StoredCategoryRecord = {
        ...stored,
        name: existing?.name ?? category.name,
        description: existing?.description ?? category.description,
        accessType: existing?.accessType ?? category.accessType ?? 'general',
        questions: existing?.contentAvailable === false
          ? getQuestionsForCategory(category.id)
          : stored.questions,
      };
      byId.delete(category.id);
      return base;
    });
    return [...records, ...byId.values()].sort((left, right) => left.name.localeCompare(right.name, 'ar'));
  };

  const handleStartNewMatch = (teams: Team[], settings: MatchSettings) => {
    const newMatch: ActiveMatch = {
      id: `tarabba-${Date.now()}`,
      createdAt: Date.now(),
      teams,
      currentTeamIndex: 0,
      settings,
      playedQuestions: [],
      activeQuestion: null,
      isAnswerRevealed: false,
      isDoubleActive: false,
      status: 'playing',
      pointsVersion: CURRENT_POINT_SCALE_VERSION,
    };
    setActiveMatch(newMatch);
    setScreen('game');
  };

  const handleResumeMatch = () => {
    if (activeMatch && activeMatch.status === 'playing') {
      setScreen('game');
    }
  };


  const handleSelectQuestion = (categoryId: string, points: PointValue) => {
    if (!activeMatch) return;

    const playedInMatchIds = new Set(activeMatch.playedQuestions.map(pq => pq.questionId));
    const customQuestions = getCustomQuestions();

    if (categoryId === MIXED_CATEGORY_ID) {
      const sourcePools = categories
        .filter(category => category.id !== MIXED_CATEGORY_ID)
        .map(category => {
          const savedCategory = getStoredCategories().find(record =>
            record.id === category.id && record.contentAvailable !== false
          );
          const stock = savedCategory?.questions ?? getQuestionsForCategory(category.id);
          const custom = savedCategory
            ? []
            : customQuestions.filter(question => question.categoryId === category.id);
          const unused = getUnusedQuestionsForCategory(category.id, [...stock, ...custom]);
          return {
            categoryId: category.id,
            questions: unused.filter(question =>
              question.points === points && !playedInMatchIds.has(question.id)
            ),
          };
        });
      const randomQuestion = selectMixedQuestion(sourcePools, playedInMatchIds);
      if (!randomQuestion) {
        alert('لا توجد أسئلة متاحة بهذه القيمة في «كلشي وكلاشي». جرّب قيمة نقاط أخرى أو فئة ثانية.');
        return;
      }
      setActiveQuestion({ ...randomQuestion, boardCategoryId: categoryId });
      return;
    }

    // Retrieve questions EXCLUSIVELY from this category's dedicated repository
    const savedCategory = getStoredCategories().find(record =>
      record.id === categoryId && record.contentAvailable !== false
    );
    const stockCatQuestions = savedCategory?.questions ?? getQuestionsForCategory(categoryId);
    const customCatQuestions = savedCategory
      ? []
      : customQuestions.filter(q => q.categoryId === categoryId);
    const pool = [...stockCatQuestions, ...customCatQuestions];

    // Exclude permanently used questions across all games and reboots via Anti-Repeat Engine
    const permanentlyUnused = getUnusedQuestionsForCategory(categoryId, pool);
    const availablePool = permanentlyUnused.filter(q => !playedInMatchIds.has(q.id));

    if (availablePool.length === 0) {
      const catObj = categories.find(c => c.id === categoryId);
      const catName = catObj ? catObj.name : categoryId;
      alert(`⚠️ تنبيه استنفاد الأسئلة:\nلقد تم استنفاد جميع الأسئلة غير المستخدمة في فئة "${catName}" عبر جميع المباريات السابقة!\nحفاظاً على مبدأ منع التكرار التام، لن يتم تكرار أي سؤال قديم تلقائياً. يمكنك إضافة أسئلة مخصصة جديدة من بنك الأسئلة أو اختيار فئة أخرى.`);
      return;
    }

    // Prioritize unplayed questions matching this exact category and points
    const exactTierQuestions = availablePool.filter(q => q.points === points);

    if (exactTierQuestions.length > 0) {
      const randomQ = exactTierQuestions[Math.floor(Math.random() * exactTierQuestions.length)];
      if (randomQ.categoryId === categoryId) {
        setActiveQuestion({ ...randomQ, boardCategoryId: categoryId });
        return;
      }
    }

    // Fallback: ONLY from the EXACT SAME category's unused pool
    const randomQ = availablePool[Math.floor(Math.random() * availablePool.length)];
    if (randomQ.categoryId === categoryId) {
      setActiveQuestion({ ...randomQ, points, boardCategoryId: categoryId });
      return;
    }
  };

  const handleCompleteTutorial = (lessonId: string) => {
    setTutorialProgress(current => {
      const next = markTutorialComplete(current, lessonId);
      saveTutorialProgress(next);
      return next;
    });
  };

  const handleToggleTutorials = () => {
    setTutorialProgress(current => {
      const next = { ...current, enabled: !current.enabled };
      saveTutorialProgress(next);
      return next;
    });
  };

  const advanceTurnAndCheckFinish = (updatedMatch: ActiveMatch) => {
    // Total available question slots
    const totalSlots = updatedMatch.settings.selectedCategoryIds.length * 5;
    const isFinished = updatedMatch.playedQuestions.length >= totalSlots;

    if (isFinished) {
      const finishedMatch: ActiveMatch = {
        ...updatedMatch,
        status: 'finished',
        isDoubleActive: false,
      };
      saveMatchToHistory(finishedMatch);
      refreshHistory();
      setActiveMatch(finishedMatch);
      setActiveQuestion(null);
      setScreen('winner');
    } else {
      // Advance to next team
      const nextIndex = (updatedMatch.currentTeamIndex + 1) % updatedMatch.teams.length;
      setActiveMatch({
        ...updatedMatch,
        currentTeamIndex: nextIndex,
        isDoubleActive: false,
      });
      setActiveQuestion(null);
    }
  };

  const handleQuestionCorrect = (teamId: string, pointsAwarded: number) => {
    if (!activeMatch || !activeQuestion) return;

    // Permanently record question as used across all matches and reboots
    markQuestionAsUsedPermanently(activeQuestion, activeMatch.id);

    const updatedTeams = activeMatch.teams.map(t => {
      if (t.id === teamId) {
        return {
          ...t,
          score: t.score + pointsAwarded,
          correctCount: t.correctCount + 1,
        };
      }
      return t;
    });

    const updatedMatch: ActiveMatch = {
      ...activeMatch,
      teams: updatedTeams,
      playedQuestions: [
        ...activeMatch.playedQuestions,
        {
          questionId: activeQuestion.id,
          categoryId: activeQuestion.boardCategoryId || activeQuestion.categoryId,
          sourceCategoryId: activeQuestion.categoryId,
          points: activeQuestion.points,
          teamId,
          result: 'correct',
          wasDouble: activeMatch.isDoubleActive,
        },
      ],
    };

    advanceTurnAndCheckFinish(updatedMatch);
  };

  const handleQuestionWrong = (pointsToDeduct: number) => {
    if (!activeMatch || !activeQuestion) return;

    // Permanently record question as used across all matches and reboots
    markQuestionAsUsedPermanently(activeQuestion, activeMatch.id);

    const currentTeam = activeMatch.teams[activeMatch.currentTeamIndex];
    const updatedTeams = activeMatch.teams.map((t, idx) => {
      if (idx === activeMatch.currentTeamIndex) {
        return {
          ...t,
          score: t.score - pointsToDeduct,
          wrongCount: t.wrongCount + 1,
        };
      }
      return t;
    });

    const updatedMatch: ActiveMatch = {
      ...activeMatch,
      teams: updatedTeams,
      playedQuestions: [
        ...activeMatch.playedQuestions,
        {
          questionId: activeQuestion.id,
          categoryId: activeQuestion.boardCategoryId || activeQuestion.categoryId,
          sourceCategoryId: activeQuestion.categoryId,
          points: activeQuestion.points,
          teamId: currentTeam.id,
          result: 'wrong',
          wasDouble: activeMatch.isDoubleActive,
        },
      ],
    };

    advanceTurnAndCheckFinish(updatedMatch);
  };

  const handleQuestionSteal = (stealingTeamId: string, pointsAwarded: number) => {
    if (!activeMatch || !activeQuestion) return;

    // Permanently record question as used across all matches and reboots
    markQuestionAsUsedPermanently(activeQuestion, activeMatch.id);

    const currentTeam = activeMatch.teams[activeMatch.currentTeamIndex];
    const updatedTeams = activeMatch.teams.map(t => {
      if (t.id === stealingTeamId) {
        return {
          ...t,
          score: t.score + pointsAwarded,
          stealsCount: t.stealsCount + 1,
          correctCount: t.correctCount + 1,
        };
      }
      return t;
    });

    const updatedMatch: ActiveMatch = {
      ...activeMatch,
      teams: updatedTeams,
      playedQuestions: [
        ...activeMatch.playedQuestions,
        {
          questionId: activeQuestion.id,
          categoryId: activeQuestion.boardCategoryId || activeQuestion.categoryId,
          sourceCategoryId: activeQuestion.categoryId,
          points: activeQuestion.points,
          teamId: currentTeam.id,
          result: 'stolen',
          stolenByTeamId: stealingTeamId,
          wasDouble: activeMatch.isDoubleActive,
        },
      ],
    };

    advanceTurnAndCheckFinish(updatedMatch);
  };

  const handleQuestionPass = () => {
    if (!activeMatch || !activeQuestion) return;

    // Permanently record question as used across all matches and reboots
    markQuestionAsUsedPermanently(activeQuestion, activeMatch.id);

    const currentTeam = activeMatch.teams[activeMatch.currentTeamIndex];
    const updatedMatch: ActiveMatch = {
      ...activeMatch,
      playedQuestions: [
        ...activeMatch.playedQuestions,
        {
          questionId: activeQuestion.id,
          categoryId: activeQuestion.boardCategoryId || activeQuestion.categoryId,
          sourceCategoryId: activeQuestion.categoryId,
          points: activeQuestion.points,
          teamId: currentTeam.id,
          result: 'passed',
        },
      ],
    };

    advanceTurnAndCheckFinish(updatedMatch);
  };

  const handleToggleDouble = () => {
    if (!activeMatch) return;
    setActiveMatch({
      ...activeMatch,
      isDoubleActive: !activeMatch.isDoubleActive,
    });
  };

  const handleAdjustScore = (teamId: string, delta: number) => {
    if (!activeMatch) return;
    const updatedTeams = activeMatch.teams.map(t => {
      if (t.id === teamId) {
        return { ...t, score: t.score + delta };
      }
      return t;
    });
    setActiveMatch({
      ...activeMatch,
      teams: updatedTeams,
    });
  };

  const handleFinishMatchManually = () => {
    if (!activeMatch) return;
    const finishedMatch: ActiveMatch = {
      ...activeMatch,
      status: 'finished',
    };
    saveMatchToHistory(finishedMatch);
    refreshHistory();
    setActiveMatch(finishedMatch);
    setScreen('winner');
  };

  const handleRematch = () => {
    if (!activeMatch) return;
    const resetTeams = activeMatch.teams.map(t => ({
      ...t,
      score: 0,
      correctCount: 0,
      wrongCount: 0,
      stealsCount: 0,
    }));
    const newMatch: ActiveMatch = {
      ...activeMatch,
      id: `tarabba-${Date.now()}`,
      createdAt: Date.now(),
      teams: resetTeams,
      currentTeamIndex: 0,
      playedQuestions: [],
      activeQuestion: null,
      isAnswerRevealed: false,
      isDoubleActive: false,
      status: 'playing',
      pointsVersion: CURRENT_POINT_SCALE_VERSION,
    };
    setActiveMatch(newMatch);
    setScreen('game');
  };

  // Find category object for the active question
  const activeCategory = activeQuestion
    ? categories.find(c => c.id === activeQuestion.categoryId) || categories[0]
    : null;
  const activeBoardCategory = activeQuestion
    ? categories.find(c => c.id === activeQuestion.boardCategoryId) || activeCategory
    : null;

  return (
    <div className="app-screen bg-slate-950 text-slate-100 font-['Cairo',sans-serif] selection:bg-amber-500 selection:text-slate-950">
      
      {/* Screen Routing */}
      {screen === 'home' && (
        <HomeScreen
          categories={categories}
          totalQuestionsCount={allQuestions.length}
          activeMatch={activeMatch}
          currentUser={currentUser}
          onResumeMatch={handleResumeMatch}
          onStartNew={() => setScreen('setup')}
          onOpenHistory={() => setShowHistory(true)}
          onOpenBank={() => setShowBank(true)}
          onOpenRules={() => setShowRules(true)}
          onOpenAuth={() => setShowAuth(true)}
          onOpenProfile={() => setShowProfile(true)}
          onLogout={() => void handleLogout()}
          onOpenCategoryEditor={() => setShowCategoryEditor(true)}
          onOpenMyCategories={() => {
            setManageAllCategories(false);
            setShowCategoryManager(true);
          }}
          onOpenAdminCategories={() => {
            if (!canManageSystem(currentUser)) return;
            setManageAllCategories(true);
            setShowCategoryManager(true);
          }}
          onOpenDeveloperDashboard={() => {
            if (!canManageSystem(currentUser)) return;
            window.location.assign('/admin');
          }}
          onOpenPlayerManagement={() => {
            if (!isSuperAdmin(currentUser)) return;
            setShowPlayerManagement(true);
          }}
          canManageCategories={isSuperAdmin(currentUser)
            || (currentUser?.role === 'admin' && (
              canEditCategories(currentUser)
              || canDeleteCategories(currentUser)
              || canManageQuestions(currentUser)
            ))}
          canAccessDeveloperDashboard={isSuperAdmin(currentUser)
            || (currentUser?.role === 'admin' && (
              canCreateCategories(currentUser)
              || canEditCategories(currentUser)
              || canDeleteCategories(currentUser)
              || canManageQuestions(currentUser)
            ))}
          canMoveQuestions={canMoveQuestions(currentUser)}
          isSuperAdminUser={isSuperAdmin(currentUser)}
          tutorialsEnabled={tutorialProgress.enabled}
          showWelcomeGuide={tutorialProgress.enabled && !tutorialProgress.completed.includes('welcome')}
          onDismissWelcomeGuide={() => handleCompleteTutorial('welcome')}
          onToggleTutorials={handleToggleTutorials}
        />
      )}

      {screen === 'setup' && (
        <SetupScreen
          categories={categories}
          categorySyncStatus={categorySyncStatus}
          showCategoryGuide={tutorialProgress.enabled && !tutorialProgress.completed.includes('category-selection')}
          onDismissCategoryGuide={() => handleCompleteTutorial('category-selection')}
          onBack={() => setScreen('home')}
          onStartMatch={handleStartNewMatch}
        />
      )}

      {screen === 'game' && activeMatch && (
        <GameScreen
          match={activeMatch}
          categories={categories}
          allQuestions={allQuestions}
          onSelectQuestion={handleSelectQuestion}
          onToggleDouble={handleToggleDouble}
          onFinishMatch={handleFinishMatchManually}
          onOpenRules={() => setShowRules(true)}
          onExitHome={() => setScreen('home')}
          onAdjustScore={handleAdjustScore}
        />
      )}

      {screen === 'winner' && activeMatch && (
        <WinnerScreen
          match={activeMatch}
          onRematch={handleRematch}
          onExitHome={() => setScreen('home')}
        />
      )}

      {/* Active Question Modal (Question Formulation -> Reveal Answer, without options!) */}
      {activeQuestion && activeCategory && activeMatch && (
        <QuestionModal
          question={activeQuestion}
          category={activeCategory}
          currentTeam={activeMatch.teams[activeMatch.currentTeamIndex]}
          allTeams={activeMatch.teams}
          isDoubleActive={activeMatch.isDoubleActive}
          durationSeconds={activeMatch.settings.questionDurationSeconds}
          allowStealing={activeMatch.settings.allowStealing}
          displayCategoryName={activeBoardCategory?.name}
          onCorrect={handleQuestionCorrect}
          onWrong={handleQuestionWrong}
          onSteal={handleQuestionSteal}
          onPass={handleQuestionPass}
          onClose={() => setActiveQuestion(null)}
        />
      )}

      {showAuth && (
        <AuthModal
          onClose={() => setShowAuth(false)}
          onSignIn={handleAuthWithProvider}
        />
      )}

      {guestNotice && (
        <div role="status" className="fixed inset-x-4 top-4 z-[70] mx-auto flex max-w-xl items-start justify-between gap-4 rounded-2xl border border-amber-400/30 bg-slate-900 p-4 text-sm leading-6 text-amber-100 shadow-2xl">
          <p>{guestNotice}</p>
          <button
            type="button"
            onClick={() => setGuestNotice('')}
            className="shrink-0 rounded-lg px-2 py-1 font-bold text-amber-300 hover:bg-white/10"
          >
            إغلاق
          </button>
        </div>
      )}

      {!authReady && !hasEnteredBefore && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950 text-sm font-bold text-slate-300" role="status">
          جارٍ التحقق من جلسة الدخول…
        </div>
      )}

      {authReady && !currentUser && !hasEnteredBefore && (
        <WelcomeScreen
          busy={guestBusy}
          onLogin={() => setShowAuth(true)}
          onPlayAsGuest={() => void handlePlayAsGuest()}
        />
      )}

      {showProfile && currentUser && (
        <ProfileModal
          user={currentUser}
          verifiedSuperAdmin={verifiedSuperAdmin}
          onClose={() => setShowProfile(false)}
          onLogout={handleLogout}
        />
      )}

      {showCategoryEditor && currentUser && (
        <CategoryEditorModal
          user={currentUser}
          canCreateOfficialCategories={canCreateCategories(currentUser)}
          onClose={() => setShowCategoryEditor(false)}
          onSave={handleCreateCategory}
        />
      )}

      {showCategoryManager && currentUser && (
        <CategoryManagementModal
          user={currentUser}
          records={getManageableCategoryRecords()}
          isAdmin={manageAllCategories && canManageSystem(currentUser)}
          onClose={() => setShowCategoryManager(false)}
          onSave={handleSaveManagedCategory}
          onDelete={handleDeleteManagedCategory}
        />
      )}

      {/* Rules Modal */}
      {showRules && <RulesModal onClose={() => setShowRules(false)} />}

      {/* Question Bank Explorer & Manager Modal */}
      {showBank && (
        <QuestionBankModal
          categories={categories}
          allQuestions={allQuestions}
          currentUser={currentUser}
          showBankGuide={tutorialProgress.enabled && !tutorialProgress.completed.includes('question-bank')}
          onDismissBankGuide={() => handleCompleteTutorial('question-bank')}
          onRefresh={refreshQuestions}
          onClose={() => setShowBank(false)}
        />
      )}

      {/* Super Admin Player & Permissions Management Modal */}
      {showPlayerManagement && currentUser && isSuperAdmin(currentUser) && (
        <PlayerManagementModal
          currentUser={currentUser}
          onClose={() => setShowPlayerManagement(false)}
          onPlayerRoleChanged={() => {
            applyCategoryRecords();
            refreshQuestions();
          }}
        />
      )}

      {/* History Modal */}
      {showHistory && (
        <HistoryModal
          history={history}
          onClear={() => {
            localStorage.removeItem('tarabba_match_history_v1');
            refreshHistory();
          }}
          onClose={() => setShowHistory(false)}
        />
      )}
    </div>
  );
}

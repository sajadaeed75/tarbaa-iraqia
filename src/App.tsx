import React, { useState, useEffect } from 'react';
import { Category, Question, ActiveMatch, MatchSettings, Team, MatchHistoryItem } from './types/game';
import { INITIAL_CATEGORIES } from './data/categories';
import { INITIAL_QUESTIONS } from './data/questions';
import { getQuestionsForCategory } from './data/registry';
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

import { HomeScreen } from './components/HomeScreen';
import { SetupScreen } from './components/SetupScreen';
import { GameScreen } from './components/GameScreen';
import { QuestionModal } from './components/QuestionModal';
import { WinnerScreen } from './components/WinnerScreen';
import { RulesModal } from './components/RulesModal';
import { QuestionBankModal } from './components/QuestionBankModal';
import { HistoryModal } from './components/HistoryModal';

export default function App() {
  const [categories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [allQuestions, setAllQuestions] = useState<Question[]>(() => getAllQuestions());
  const [activeMatch, setActiveMatch] = useState<ActiveMatch | null>(() => getActiveMatch());
  const [screen, setScreen] = useState<'home' | 'setup' | 'game' | 'winner'>('home');
  const [history, setHistory] = useState<MatchHistoryItem[]>(() => getMatchHistory());

  // Modal visibility states
  const [showRules, setShowRules] = useState<boolean>(false);
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [showBank, setShowBank] = useState<boolean>(false);
  const [activeQuestion, setActiveQuestion] = useState<Question | null>(null);

  // Sync active match with LocalStorage
  useEffect(() => {
    saveActiveMatch(activeMatch);
  }, [activeMatch]);

  // Sync legacy match and stored question records to permanent fact registry
  useEffect(() => {
    syncLegacyUsedDataToFacts(allQuestions);
  }, [allQuestions]);

  const refreshQuestions = () => {
    setAllQuestions(getAllQuestions());
  };

  const refreshHistory = () => {
    setHistory(getMatchHistory());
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
    };
    setActiveMatch(newMatch);
    setScreen('game');
  };

  const handleResumeMatch = () => {
    if (activeMatch && activeMatch.status === 'playing') {
      setScreen('game');
    }
  };


  const handleSelectQuestion = (categoryId: string, points: number) => {
    if (!activeMatch) return;

    // Retrieve questions EXCLUSIVELY from this category's dedicated repository
    const stockCatQuestions = getQuestionsForCategory(categoryId);
    const customCatQuestions = getCustomQuestions().filter(q => q.categoryId === categoryId);
    const pool = [...stockCatQuestions, ...customCatQuestions];

    const playedInMatchIds = new Set(activeMatch.playedQuestions.map(pq => pq.questionId));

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
        setActiveQuestion(randomQ);
        return;
      }
    }

    // Fallback: ONLY from the EXACT SAME category's unused pool
    const randomQ = availablePool[Math.floor(Math.random() * availablePool.length)];
    if (randomQ.categoryId === categoryId) {
      setActiveQuestion({ ...randomQ, points });
      return;
    }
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
          categoryId: activeQuestion.categoryId,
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
          categoryId: activeQuestion.categoryId,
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
          categoryId: activeQuestion.categoryId,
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
          categoryId: activeQuestion.categoryId,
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
    };
    setActiveMatch(newMatch);
    setScreen('game');
  };

  // Find category object for the active question
  const activeCategory = activeQuestion
    ? categories.find(c => c.id === activeQuestion.categoryId) || categories[0]
    : null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-['Cairo',sans-serif] selection:bg-amber-500 selection:text-slate-950">
      
      {/* Screen Routing */}
      {screen === 'home' && (
        <HomeScreen
          categories={categories}
          totalQuestionsCount={allQuestions.length}
          activeMatch={activeMatch}
          onResumeMatch={handleResumeMatch}
          onStartNew={() => setScreen('setup')}
          onOpenHistory={() => setShowHistory(true)}
          onOpenBank={() => setShowBank(true)}
          onOpenRules={() => setShowRules(true)}
        />
      )}

      {screen === 'setup' && (
        <SetupScreen
          categories={categories}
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
          onCorrect={handleQuestionCorrect}
          onWrong={handleQuestionWrong}
          onSteal={handleQuestionSteal}
          onPass={handleQuestionPass}
          onClose={() => setActiveQuestion(null)}
        />
      )}

      {/* Rules Modal */}
      {showRules && <RulesModal onClose={() => setShowRules(false)} />}

      {/* Question Bank Explorer & Manager Modal */}
      {showBank && (
        <QuestionBankModal
          categories={categories}
          allQuestions={allQuestions}
          onRefresh={refreshQuestions}
          onClose={() => setShowBank(false)}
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

export type DifficultyTier = 'easy' | 'medium' | 'hard';
export type PointValue = 200 | 400 | 600 | 800 | 1000;

export interface Category {
  id: string;
  name: string;
  iconName: string;
  color: string;
  gradient: string;
  description: string;
  subtopics: string[];
  isAudioCategory?: boolean;
}

export interface Question {
  id: string;
  categoryId: string;
  subtopic: string;
  points: number; // 200, 400, 600, 800, 1000
  difficulty: DifficultyTier; // 'easy' (20%), 'medium' (30%), 'hard' (50%)
  question: string;
  answer: string;
  explanation?: string;
  reference?: string; // المصدر أو المرجع الموثق
  
  // Audio fields for Iraqi Songs and Husseini Latmiyat
  type?: 'text' | 'audio';
  audioClipType?: 'song' | 'latmiya';
  audioSourceType?: 'youtube' | 'mp3' | 'file';
  youtubeId?: string; // YouTube video ID for IFrame Audio Player
  audioStartTime?: number; // Start seconds offset
  audioDuration?: number; // 60s max
  customAudioUrl?: string;
  audioTitle?: string; // Hidden from player UI until revealed
  audioArtist?: string; // Hidden from player UI until revealed
  audioSnippetName?: string;
  
  // Signature and Fact ID for anti-repeat duplicate detection
  normalizedSignature?: string;
  factId?: string; // المعرف الثابت للحقيقة لمنع تكرار المعلومة
  isCustom?: boolean;
}

export interface Team {
  id: string;
  name: string;
  color: string;
  bgClass: string;
  borderClass: string;
  textClass: string;
  score: number;
  correctCount: number;
  wrongCount: number;
  stealsCount: number;
}

export interface MatchSettings {
  selectedCategoryIds: string[];
  questionDurationSeconds: number; // 0 = unlimited, 15, 30, 45, 60, 90
  allowStealing: boolean;
  allowDoubleOrLoss: boolean;
  roundCount?: number;
}

export interface PlayedQuestionRecord {
  questionId: string;
  categoryId: string;
  points: number;
  teamId: string;
  result: 'correct' | 'wrong' | 'stolen' | 'passed';
  stolenByTeamId?: string;
  wasDouble?: boolean;
  timestamp?: number;
}

export interface ActiveMatch {
  id: string;
  createdAt: number;
  teams: Team[];
  currentTeamIndex: number;
  settings: MatchSettings;
  playedQuestions: PlayedQuestionRecord[];
  activeQuestion: Question | null;
  isAnswerRevealed: boolean;
  isDoubleActive: boolean;
  status: 'playing' | 'finished';
}

export interface MatchHistoryItem {
  id: string;
  date: string;
  teams: { name: string; score: number; color: string }[];
  winnerName: string;
  winnerScore: number;
  totalQuestions: number;
}

export interface CategoryQuestionStats {
  categoryId: string;
  categoryName: string;
  totalCount: number;
  usedCount: number;
  remainingCount: number;
  easyCount: number;
  mediumCount: number;
  hardCount: number;
  isExhausted: boolean;
}

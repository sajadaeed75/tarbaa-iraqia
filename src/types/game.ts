export type DifficultyTier = 'very_easy' | 'easy' | 'medium' | 'hard' | 'very_hard';
export type PointValue = 100 | 200 | 400 | 600 | 1000;
export type UserRole = 'player' | 'private_category_creator' | 'admin' | 'super_admin';
export type CategoryAccessType = 'general' | 'private' | 'community';

export interface AdminPermissions {
  canCreateCategories: boolean;
  canEditCategories: boolean;
  canDeleteCategories: boolean;
  canMoveQuestions: boolean;
  canManageQuestions: boolean;
  canCreatePrivateCategories: boolean;
}

export interface Category {
  id: string;
  name: string;
  iconName: string;
  color: string;
  gradient: string;
  description: string;
  subtopics: string[];
  isAudioCategory?: boolean;
  accessType?: CategoryAccessType;
  imageUrl?: string;
  attachments?: CategoryMedia[];
  isCustomCategory?: boolean;
  createdBy?: string;
  createdByUid?: string;
  isLocked?: boolean;
}

export interface CategoryMedia {
  id: string;
  name: string;
  path: string;
  url: string;
  contentType: string;
  size: number;
}

export interface AppUser {
  id: string;
  email: string;
  displayName: string;
  photoURL?: string;
  provider: 'google' | 'facebook' | 'local';
  role: UserRole;
  permissions?: AdminPermissions;
  isEmailVerified: boolean;
  createdAt: number;
}

export interface Question {
  id: string;
  categoryId: string;
  boardCategoryId?: string;
  subtopic: string;
  points: PointValue;
  difficulty: DifficultyTier;
  question: string;
  answer: string;
  explanation?: string;
  reference?: string; // المصدر أو المرجع الموثق
  
  // Audio fields for Iraqi Songs and Husseini Latmiyat
  type?: 'text' | 'audio';
  audioClipType?: 'song' | 'latmiya';
  audioSourceType?: 'youtube' | 'mp3' | 'file';
  youtubeId?: string; // YouTube video ID for IFrame Audio Player
  soundcloudUrl?: string; // Official SoundCloud track page for its embedded widget player
  audioStartTime?: number; // Start seconds offset
  audioDuration?: number; // 60s max
  customAudioUrl?: string;
  attachments?: CategoryMedia[];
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
  sourceCategoryId?: string;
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
  pointsVersion?: number;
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

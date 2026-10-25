const TUTORIAL_PROGRESS_KEY = 'tarabba_tutorial_progress_v1';

export interface TutorialProgress {
  enabled: boolean;
  completed: string[];
}

export const DEFAULT_TUTORIAL_PROGRESS: TutorialProgress = {
  enabled: true,
  completed: [],
};

export function loadTutorialProgress(): TutorialProgress {
  if (typeof window === 'undefined') return DEFAULT_TUTORIAL_PROGRESS;
  try {
    const raw = window.localStorage.getItem(TUTORIAL_PROGRESS_KEY);
    if (!raw) return DEFAULT_TUTORIAL_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<TutorialProgress>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      completed: Array.isArray(parsed.completed)
        ? parsed.completed.filter((id): id is string => typeof id === 'string')
        : [],
    };
  } catch (error) {
    console.warn('Unable to read tutorial progress from local storage.', error);
    return DEFAULT_TUTORIAL_PROGRESS;
  }
}

export function saveTutorialProgress(progress: TutorialProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TUTORIAL_PROGRESS_KEY, JSON.stringify(progress));
  } catch (error) {
    console.error('Unable to save tutorial progress.', error);
  }
}

export function completeTutorial(
  progress: TutorialProgress,
  lessonId: string
): TutorialProgress {
  if (progress.completed.includes(lessonId)) return progress;
  return { ...progress, completed: [...progress.completed, lessonId] };
}

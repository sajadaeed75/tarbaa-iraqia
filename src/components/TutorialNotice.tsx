import React, { useEffect } from 'react';
import { BookOpen, X } from 'lucide-react';

interface TutorialNoticeProps {
  title: string;
  message: string;
  onDismiss: () => void;
}

export const TutorialNotice: React.FC<TutorialNoticeProps> = ({
  title,
  message,
  onDismiss,
}) => {
  useEffect(() => {
    const timeout = window.setTimeout(onDismiss, 9000);
    return () => window.clearTimeout(timeout);
  }, [onDismiss]);

  return (
    <aside
      role="status"
      className="flex items-start gap-3 rounded-2xl border border-sky-400/30 bg-sky-950/80 p-3 text-right shadow-lg shadow-black/20"
    >
      <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-black text-sky-200">{title}</p>
        <p className="mt-1 break-words text-xs leading-relaxed text-slate-200">{message}</p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="إغلاق الإرشاد"
        className="shrink-0 rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>
    </aside>
  );
};

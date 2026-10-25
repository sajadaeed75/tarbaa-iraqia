import React, { useRef, useState } from 'react';
import { LoaderCircle, Paperclip, Trash2, Upload, X } from 'lucide-react';
import type { CategoryMedia } from '../types/game';
import {
  getUploadedCategoryMedia,
  startCategoryMediaUpload,
} from '../utils/categoryLibrary';

interface CategoryMediaFieldProps {
  userId: string;
  categoryId: string;
  scope: 'category' | 'question';
  value: CategoryMedia[];
  disabled?: boolean;
  maxItems?: number;
  onChange: (media: CategoryMedia[]) => void;
}

const mediaAccept = 'image/jpeg,image/png,image/webp,video/mp4,video/webm,audio/mpeg,audio/mp3,audio/wav,audio/mp4,audio/x-m4a';

export const CategoryMediaField: React.FC<CategoryMediaFieldProps> = ({
  userId,
  categoryId,
  scope,
  value,
  disabled = false,
  maxItems = 5,
  onChange,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const taskRef = useRef<ReturnType<typeof startCategoryMediaUpload> | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [pendingName, setPendingName] = useState('');
  const [error, setError] = useState('');

  const upload = async (file?: File) => {
    if (!file || disabled || taskRef.current) return;
    if (value.length >= maxItems) {
      setError(`الحد الأقصى ${maxItems} مرفقات.`);
      return;
    }
    setError('');
    setPendingName(file.name);
    setProgress(0);
    try {
      const task = startCategoryMediaUpload(file, { userId, categoryId, scope }, setProgress);
      taskRef.current = task;
      await task;
      const media = await getUploadedCategoryMedia(task, file);
      onChange([...value, media]);
      setProgress(null);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'تعذر رفع المرفق.');
      setProgress(null);
    } finally {
      taskRef.current = null;
      setPendingName('');
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs font-bold text-slate-300">
          <Paperclip className="h-4 w-4 text-amber-300" /> المرفقات ({value.length}/{maxItems})
        </span>
        <button
          type="button"
          disabled={disabled || progress !== null || value.length >= maxItems}
          onClick={() => inputRef.current?.click()}
          className="flex items-center gap-1 rounded-lg border border-amber-400/30 px-2.5 py-1.5 text-xs font-bold text-amber-200 disabled:opacity-50"
        >
          <Upload className="h-3.5 w-3.5" /> اختيار صورة أو فيديو أو صوت
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={mediaAccept}
          className="hidden"
          onChange={event => void upload(event.target.files?.[0])}
        />
      </div>
      <p className="text-[11px] text-slate-500">JPG/PNG/WebP، MP4/WebM، MP3/WAV/M4A — حتى 20MB للملف.</p>
      {progress !== null && (
        <div className="space-y-1" role="status">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span className="flex items-center gap-1"><LoaderCircle className="h-3.5 w-3.5 animate-spin" /> {pendingName}</span>
            <button type="button" onClick={() => taskRef.current?.cancel()} className="flex items-center gap-1 text-rose-300">
              <X className="h-3.5 w-3.5" /> إلغاء
            </button>
          </div>
          <progress className="h-2 w-full accent-amber-400" max={1} value={progress} />
          <span className="text-[11px] text-slate-400">{Math.round(progress * 100)}%</span>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
      {value.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {value.map(media => (
            <div key={media.path} className="min-w-0 rounded-lg border border-slate-800 p-2">
              {media.contentType.startsWith('image/') ? (
                <img src={media.url} alt={media.name} className="mb-2 h-28 w-full rounded object-cover" />
              ) : media.contentType.startsWith('video/') ? (
                <video src={media.url} controls preload="metadata" className="mb-2 h-28 w-full rounded object-contain" />
              ) : (
                <audio src={media.url} controls preload="metadata" className="mb-2 w-full" />
              )}
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0 break-all text-[11px] text-slate-300">
                  {media.name} · {(media.size / (1024 * 1024)).toFixed(2)}MB
                </span>
                <button
                  type="button"
                  disabled={disabled || progress !== null}
                  onClick={() => onChange(value.filter(item => item.path !== media.path))}
                  className="shrink-0 text-rose-300 disabled:opacity-50"
                  aria-label={`إزالة ${media.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

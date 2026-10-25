import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw, Upload, AlertCircle, Music, Youtube } from 'lucide-react';
import {
  soundManager,
  loadYouTubeIframeApi,
  loadSoundCloudWidgetApi,
  isValidYoutubeId,
  getSoundCloudEmbedUrl,
  isPlayableAudioContentType,
  computeAudioDuration,
  getYouTubePlaybackErrorMessage,
  formatAudioSeconds,
  SoundCloudWidget,
} from '../utils/audio';

interface AudioPlayerWidgetProps {
  type: 'song' | 'latmiya';
  questionId: string;
  youtubeId?: string;
  soundcloudUrl?: string;
  audioStartTime?: number;
  audioDuration?: number;
  title?: string;
  artist?: string;
  snippetName?: string;
  customAudioUrl?: string;
  isCompact?: boolean;
}

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export const AudioPlayerWidget: React.FC<AudioPlayerWidgetProps> = ({
  type,
  questionId,
  youtubeId,
  soundcloudUrl,
  audioStartTime = 0,
  audioDuration = 60,
  title,
  artist,
  snippetName,
  customAudioUrl,
  isCompact = false,
}) => {
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(computeAudioDuration(audioDuration));
  const [audioSource, setAudioSource] = useState<string>('');
  const [isLocalFileSelected, setIsLocalFileSelected] = useState(false);
  const [fileStatus, setFileStatus] = useState<'checking' | 'available' | 'missing' | 'youtube_ready' | 'soundcloud_ready' | 'error'>('checking');
  const [localFileName, setLocalFileName] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioSourceRef = useRef('');
  const localFileSelectedRef = useRef(false);
  const ytPlayerRef = useRef<any>(null);
  const soundCloudPlayerRef = useRef<SoundCloudWidget | null>(null);
  const soundCloudIframeRef = useRef<HTMLIFrameElement | null>(null);
  const ytContainerId = useRef<string>(`yt-player-${questionId.replace(/[^a-zA-Z0-9_-]/g, '_')}-${Math.random().toString(36).substring(2, 7)}`);
  const timerIntervalRef = useRef<any>(null);
  const ytLoadTimeoutRef = useRef<any>(null);

  const maxLimitSeconds = Math.min(audioDuration || 60, 60);
  const soundCloudEmbedUrl = getSoundCloudEmbedUrl(soundcloudUrl);

  // Canonical file path if local mp3
  const expectedPath = customAudioUrl || (
    type === 'song'
      ? `/audio/songs/${questionId}.mp3`
      : `/audio/latmiyat/${questionId}.mp3`
  );

  // Initialize Audio Source and handle YouTube or Local File
  useEffect(() => {
    let isCancelled = false;
    let fallbackStarted = false;
    let youtubeReady = false;
    let youtubeFailed = false;
    const destroyYouTubePlayer = () => {
      if (!ytPlayerRef.current) return;
      const player = ytPlayerRef.current;
      ytPlayerRef.current = null;
      try {
        player.destroy();
      } catch (error) {
        console.warn('Unable to destroy the YouTube player.', error);
      }
    };
    const destroySoundCloudPlayer = () => {
      if (!soundCloudPlayerRef.current) return;
      const player = soundCloudPlayerRef.current;
      soundCloudPlayerRef.current = null;
      try {
        player.pause();
        player.unbind('READY');
        player.unbind('PLAY');
        player.unbind('PAUSE');
        player.unbind('PLAY_PROGRESS');
        player.unbind('FINISH');
        player.unbind('ERROR');
      } catch (error) {
        console.warn('Unable to stop the SoundCloud player.', error);
      }
    };
    const useLocalFallback = (message: string) => {
      if (isCancelled || localFileSelectedRef.current || fallbackStarted) return;
      fallbackStarted = true;

      fetch(expectedPath, { method: 'HEAD' })
        .then(response => {
          if (isCancelled || localFileSelectedRef.current) return;
          if (!response.ok || !isPlayableAudioContentType(response.headers.get('content-type'))) {
            if (youtubeReady && !youtubeFailed) return;
            setFileStatus('missing');
            setErrorMessage(message);
            setIsPlaying(false);
            return;
          }

          destroyYouTubePlayer();
          destroySoundCloudPlayer();

          audioSourceRef.current = expectedPath;
          setAudioSource(expectedPath);
          localFileSelectedRef.current = true;
          setIsLocalFileSelected(true);
          setFileStatus('available');
          setErrorMessage('');
          setDuration(maxLimitSeconds);
        })
        .catch(() => {
          if (!isCancelled && !localFileSelectedRef.current) {
            setFileStatus('missing');
            setErrorMessage(message);
            setIsPlaying(false);
          }
        });
    };

    if (audioSourceRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(audioSourceRef.current);
    }
    audioSourceRef.current = '';
    setCurrentTime(0);
    setIsPlaying(false);
    setAudioSource('');
    audioSourceRef.current = '';
    setLocalFileName('');
    setIsLocalFileSelected(false);
    localFileSelectedRef.current = false;
    setErrorMessage('');
    soundManager.stopMelody();

    const hasValidYt = isValidYoutubeId(youtubeId);

    if (soundcloudUrl) {
      setFileStatus('checking');
      let soundCloudReady = false;
      const timeout = window.setTimeout(() => {
        if (!isCancelled && !soundCloudReady) {
          useLocalFallback('تعذر تهيئة مشغل SoundCloud أو العثور على ملف صوتي محلي مطابق. يمكنك اختيار المقطع من جهازك.');
        }
      }, 15000);

      if (!soundCloudEmbedUrl) {
        clearTimeout(timeout);
        setFileStatus('error');
        setErrorMessage('رابط SoundCloud غير صالح أو غير مدعوم.');
      } else {
        loadSoundCloudWidgetApi()
          .then(() => {
            if (isCancelled || !soundCloudIframeRef.current || !window.SC) return;
            const widget = window.SC.Widget(soundCloudIframeRef.current);
            soundCloudPlayerRef.current = widget;
            const events = window.SC.Events;
            widget.bind(events.READY, () => {
              if (isCancelled || localFileSelectedRef.current) return;
              soundCloudReady = true;
              clearTimeout(timeout);
              widget.seekTo(audioStartTime * 1000);
              setFileStatus('soundcloud_ready');
              setDuration(maxLimitSeconds);
            });
            widget.bind(events.PLAY, () => {
              if (!isCancelled && !localFileSelectedRef.current) setIsPlaying(true);
            });
            widget.bind(events.PAUSE, () => {
              if (!isCancelled && !localFileSelectedRef.current) setIsPlaying(false);
            });
            widget.bind(events.PLAY_PROGRESS, event => {
              if (isCancelled || localFileSelectedRef.current || !event?.currentPosition) return;
              const elapsed = Math.max(0, Math.floor(event.currentPosition / 1000) - audioStartTime);
              if (elapsed >= maxLimitSeconds) {
                widget.pause();
                widget.seekTo((audioStartTime + maxLimitSeconds) * 1000);
                setIsPlaying(false);
                setCurrentTime(maxLimitSeconds);
                return;
              }
              setCurrentTime(elapsed);
            });
            widget.bind(events.FINISH, () => {
              if (!isCancelled && !localFileSelectedRef.current) setIsPlaying(false);
            });
            widget.bind(events.ERROR, () => {
              if (isCancelled || localFileSelectedRef.current) return;
              clearTimeout(timeout);
              destroySoundCloudPlayer();
              useLocalFallback('تعذر تشغيل المقطع من SoundCloud أو العثور على ملف صوتي محلي مطابق. يمكنك اختيار المقطع من جهازك.');
            });
          })
          .catch(error => {
            console.warn('Unable to load the SoundCloud widget API.', error);
            clearTimeout(timeout);
            useLocalFallback('تعذر الاتصال بمشغل SoundCloud ولا يوجد ملف صوتي محلي مطابق. يمكنك اختيار ملف صوتي من جهازك.');
          });
      }

      return () => {
        isCancelled = true;
        clearTimeout(timeout);
        destroySoundCloudPlayer();
        soundManager.stopMelody();
        clearInterval(timerIntervalRef.current);
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.currentTime = 0;
        }
      };
    }

    if (hasValidYt && youtubeId) {
      setFileStatus('checking');

      // Allow slower mobile WebViews to load the iframe API before falling back.
      ytLoadTimeoutRef.current = setTimeout(() => {
        if (!isCancelled && !youtubeReady) {
          useLocalFallback('تعذر تشغيل YouTube أو العثور على ملف صوتي محلي. يمكنك اختيار المقطع من جهازك.');
        }
      }, 12000);

      const initYT = () => {
        if (isCancelled || localFileSelectedRef.current) return;
        const container = document.getElementById(ytContainerId.current);
        if (!container) {
          setTimeout(() => {
            if (!isCancelled) initYT();
          }, 100);
          return;
        }

        if (!window.YT || !window.YT.Player) return;

        try {
          if (ytPlayerRef.current) {
            try { ytPlayerRef.current.destroy(); } catch {}
            ytPlayerRef.current = null;
          }

          ytPlayerRef.current = new window.YT.Player(ytContainerId.current, {
            height: '200',
            width: '200',
            videoId: youtubeId.trim(),
            playerVars: {
              autoplay: 0,
              controls: 0,
              disablekb: 1,
              fs: 0,
              rel: 0,
              modestbranding: 1,
              start: audioStartTime,
              playsinline: 1,
              origin: window.location.origin,
            },
            events: {
              onReady: () => {
                if (!isCancelled && !localFileSelectedRef.current) {
                  youtubeReady = true;
                  clearTimeout(ytLoadTimeoutRef.current);
                  setFileStatus('youtube_ready');
                  setDuration(maxLimitSeconds);
                }
              },
              onStateChange: (event: any) => {
                if (!isCancelled && !localFileSelectedRef.current) {
                  setIsPlaying(event.data === 1);
                  if (event.data === 0) {
                    let elapsed = maxLimitSeconds;
                    try {
                      elapsed = ytPlayerRef.current
                        ? ytPlayerRef.current.getCurrentTime() - audioStartTime
                        : maxLimitSeconds;
                    } catch (error) {
                      console.warn('Unable to read the ended YouTube clip position.', error);
                    }
                    setCurrentTime(Math.min(maxLimitSeconds, Math.max(0, elapsed)));
                  }
                }
              },
              onError: (err: any) => {
                console.warn('YouTube Player API reported error code:', err?.data);
                if (!isCancelled && !localFileSelectedRef.current) {
                  youtubeFailed = true;
                  youtubeReady = false;
                  clearTimeout(ytLoadTimeoutRef.current);
                  destroyYouTubePlayer();
                  useLocalFallback(`${getYouTubePlaybackErrorMessage(err?.data)} لا يوجد ملف محلي مطابق؛ يمكنك اختيار ملف صوتي من جهازك.`);
                }
              },
            },
          });
        } catch (e) {
          console.warn('YouTube player instantiation error:', e);
          if (!isCancelled) {
            clearTimeout(ytLoadTimeoutRef.current);
            useLocalFallback('تعذر تشغيل YouTube أو العثور على ملف صوتي محلي. يمكنك اختيار المقطع من جهازك.');
          }
        }
      };

      loadYouTubeIframeApi()
        .then(() => {
          if (!isCancelled) initYT();
        })
        .catch(error => {
          console.warn('Unable to load the YouTube iframe API.', error);
          clearTimeout(ytLoadTimeoutRef.current);
          useLocalFallback('تعذر الاتصال بخدمة YouTube ولا يوجد ملف صوتي محلي مطابق. يمكنك اختيار ملف صوتي من جهازك.');
        });

      return () => {
        isCancelled = true;
        clearTimeout(ytLoadTimeoutRef.current);
        soundManager.stopMelody();
        clearInterval(timerIntervalRef.current);
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.currentTime = 0;
        }
        if (ytPlayerRef.current) {
          destroyYouTubePlayer();
        }
      };
    }

    // If no valid YouTube ID, check customAudioUrl or local mp3
    if (customAudioUrl) {
      setAudioSource(customAudioUrl);
      audioSourceRef.current = customAudioUrl;
      setFileStatus('available');
      return () => {
        isCancelled = true;
        soundManager.stopMelody();
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.currentTime = 0;
        }
      };
    }

    fetch(expectedPath, { method: 'HEAD' })
      .then(res => {
        if (isCancelled) return;
        if (res.ok && isPlayableAudioContentType(res.headers.get('content-type'))) {
          setAudioSource(expectedPath);
          setFileStatus('available');
        } else {
          setFileStatus('missing');
          setErrorMessage('المقطع الصوتي غير متوفر على الخادم. يمكنك اختيار ملف المقطع من هاتفك.');
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setFileStatus('missing');
          setErrorMessage('المقطع الصوتي غير متوفر محلياً. يمكنك اختيار ملف المقطع من هاتفك.');
        }
      });

    return () => {
      isCancelled = true;
      clearTimeout(ytLoadTimeoutRef.current);
      soundManager.stopMelody();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    };
  }, [questionId, youtubeId, soundcloudUrl, soundCloudEmbedUrl, audioStartTime, customAudioUrl, expectedPath, maxLimitSeconds]);

  useEffect(() => () => {
    if (audioSourceRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(audioSourceRef.current);
      audioSourceRef.current = '';
    }
  }, []);

  // Timer loop for YouTube playback tracking
  useEffect(() => {
    if (fileStatus === 'youtube_ready' && isPlaying) {
      timerIntervalRef.current = setInterval(() => {
        if (!ytPlayerRef.current || typeof ytPlayerRef.current.getCurrentTime !== 'function') return;

        try {
          const currentSec = ytPlayerRef.current.getCurrentTime();
          const elapsed = Math.max(0, currentSec - audioStartTime);
          setCurrentTime(elapsed);

          if (elapsed >= maxLimitSeconds) {
            ytPlayerRef.current.pauseVideo();
            setIsPlaying(false);
            setCurrentTime(maxLimitSeconds);
          }
        } catch {}
      }, 500);
    } else {
      clearInterval(timerIntervalRef.current);
    }

    return () => clearInterval(timerIntervalRef.current);
  }, [fileStatus, isPlaying, isLocalFileSelected, audioStartTime, maxLimitSeconds]);

  // Handle HTML5 audio time updates
  const handleTimeUpdate = () => {
    if (!audioRef.current) return;
    const cur = audioRef.current.currentTime;
    setCurrentTime(cur);

    if (cur >= maxLimitSeconds) {
      audioRef.current.pause();
      setIsPlaying(false);
      audioRef.current.currentTime = maxLimitSeconds;
    }
  };

  const handleLoadedMetadata = () => {
    if (!audioRef.current) return;
    const dur = audioRef.current.duration;
    setDuration(Math.min(dur || maxLimitSeconds, maxLimitSeconds));
  };

  const togglePlayPause = () => {
    if (fileStatus === 'soundcloud_ready' && soundCloudPlayerRef.current) {
      try {
        if (isPlaying) soundCloudPlayerRef.current.pause();
        else soundCloudPlayerRef.current.play();
      } catch (error) {
        console.warn('SoundCloud play toggle error.', error);
        setIsPlaying(false);
        setFileStatus('error');
        setErrorMessage('تعذر بدء تشغيل المقطع على SoundCloud. يمكنك اختيار ملف صوتي من جهازك.');
      }
      return;
    }

    // 1. YouTube mode
    if (fileStatus === 'youtube_ready' && ytPlayerRef.current) {
      try {
        if (isPlaying) {
          ytPlayerRef.current.pauseVideo();
          setIsPlaying(false);
        } else {
          if (currentTime >= maxLimitSeconds) {
            ytPlayerRef.current.seekTo(audioStartTime, true);
            setCurrentTime(0);
          }
          ytPlayerRef.current.playVideo();
        }
      } catch (err) {
        console.warn('YouTube play toggle error', err);
        setIsPlaying(false);
        setFileStatus('error');
        setErrorMessage('تعذر بدء تشغيل المقطع على YouTube. يمكنك اختيار ملف صوتي من جهازك.');
      }
      return;
    }

    // 2. HTML5 Audio mode (Local file from device or server mp3)
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      if (audioRef.current.currentTime >= maxLimitSeconds) {
        audioRef.current.currentTime = 0;
      }
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(err => {
          console.warn('Playback error', err);
          setIsPlaying(false);
          setFileStatus('error');
          setErrorMessage('تعذر تشغيل ملف الصوت. تحقق من الملف أو اختر ملفاً صوتياً آخر.');
        });
    }
  };

  const restartTrack = () => {
    if (fileStatus === 'soundcloud_ready' && soundCloudPlayerRef.current) {
      try {
        soundCloudPlayerRef.current.seekTo(audioStartTime * 1000);
        soundCloudPlayerRef.current.play();
        setCurrentTime(0);
      } catch (error) {
        console.warn('Unable to restart the SoundCloud audio source.', error);
        setIsPlaying(false);
        setFileStatus('error');
        setErrorMessage('تعذر إعادة تشغيل المقطع على SoundCloud. يمكنك اختيار ملف صوتي من جهازك.');
      }
      return;
    }

    if (fileStatus === 'youtube_ready' && ytPlayerRef.current) {
      try {
        ytPlayerRef.current.seekTo(audioStartTime, true);
        setCurrentTime(0);
        ytPlayerRef.current.playVideo();
      } catch (error) {
        console.warn('Unable to restart the YouTube audio source.', error);
        setIsPlaying(false);
        setFileStatus('error');
        setErrorMessage('تعذر إعادة تشغيل المقطع على YouTube. يمكنك اختيار ملف صوتي من جهازك.');
      }
      return;
    }

    if (!audioRef.current) return;
    audioRef.current.currentTime = 0;
    setCurrentTime(0);
    audioRef.current
      .play()
      .then(() => setIsPlaying(true))
      .catch(err => {
        console.warn('Unable to restart the selected audio source.', err);
        setIsPlaying(false);
        setFileStatus('error');
        setErrorMessage('تعذر إعادة تشغيل ملف الصوت. اختر ملفاً صالحاً أو أعد المحاولة.');
      });
  };

  const handleLocalFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Clean up previous blob URL if any
    if (audioSource && audioSource.startsWith('blob:')) {
      try { URL.revokeObjectURL(audioSource); } catch (error) {
        console.warn('Unable to release the previous local audio URL.', error);
      }
      audioSourceRef.current = '';
    }

    // Stop any YouTube playback
    if (ytPlayerRef.current) {
      try {
        ytPlayerRef.current.destroy();
      } catch (error) {
        console.warn('Unable to release the YouTube player after selecting a local file.', error);
      }
      ytPlayerRef.current = null;
    }
    soundManager.stopMelody();

    const objectUrl = URL.createObjectURL(file);
    audioSourceRef.current = objectUrl;
    setAudioSource(objectUrl);
    localFileSelectedRef.current = true;
    setIsLocalFileSelected(true);
    setLocalFileName(file.name);
    setFileStatus('available');
    setCurrentTime(0);
    setIsPlaying(false);
    setErrorMessage('');
  };

  const progressPercent = Math.min(100, (currentTime / (duration || maxLimitSeconds)) * 100);

  const formatSeconds = (sec: number) => {
    const s = Math.floor(sec);
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m < 10 ? '0' : ''}${m}:${rem < 10 ? '0' : ''}${rem}`;
  };

  const hasValidYt = isValidYoutubeId(youtubeId) && !soundcloudUrl;
  const isSourceReady = fileStatus === 'available' || fileStatus === 'youtube_ready' || fileStatus === 'soundcloud_ready';

  const accentGradient = type === 'song'
    ? 'from-purple-950/80 via-slate-900 to-slate-950 border-purple-500/40'
    : 'from-teal-950/80 via-slate-900 to-slate-950 border-teal-500/40';

  const trackGradient = type === 'song'
    ? 'bg-gradient-to-r from-purple-500 to-fuchsia-400'
    : 'bg-gradient-to-r from-teal-500 to-emerald-400';

  return (
    <div className={`rounded-2xl border backdrop-blur-md transition-all ${accentGradient} ${isCompact ? 'p-2 sm:p-2.5' : 'p-3 sm:p-3.5'}`}>
      
      {/* Keep the embedded player visible and at YouTube's minimum supported size. */}
      {hasValidYt && youtubeId && !isLocalFileSelected && (
        <div className="flex justify-center pb-2">
          <div id={ytContainerId.current} className="w-[200px] h-[200px] overflow-hidden rounded-xl" />
        </div>
      )}

      {soundCloudEmbedUrl && !isLocalFileSelected && (
        <div className="flex justify-center pb-2">
          <iframe
            ref={soundCloudIframeRef}
            src={soundCloudEmbedUrl}
            title="SoundCloud audio player"
            className="pointer-events-none w-full max-w-lg overflow-hidden rounded-xl"
            height="166"
            tabIndex={-1}
            allow="autoplay"
          />
        </div>
      )}

      {/* Hidden real HTML5 audio element when file/mp3 */}
      {audioSource && (!hasValidYt || isLocalFileSelected) && (!soundcloudUrl || isLocalFileSelected) && (
        <audio
          ref={audioRef}
          src={audioSource}
          playsInline
          preload="none"
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoadedMetadata}
          onEnded={() => setIsPlaying(false)}
          onError={() => {
            setIsPlaying(false);
            setFileStatus('error');
            setErrorMessage('تعذر تشغيل ملف الصوت. تحقق من الملف أو اختر ملفاً صوتياً آخر.');
          }}
        />
      )}

      {isSourceReady ? (
        isCompact ? (
          /* Sleek Compact Mode (When answer is revealed) */
          <div className="flex items-center gap-3">
            <button
              onClick={togglePlayPause}
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition active:scale-95 cursor-pointer ${
                isPlaying
                  ? 'bg-slate-800 text-white border border-slate-600'
                  : type === 'song' ? 'bg-purple-600 text-white' : 'bg-teal-600 text-white'
              }`}
              title={isPlaying ? 'إيقاف مؤقت' : 'تشغيل المقطع'}
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
            </button>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="font-bold text-slate-300 truncate flex items-center gap-1.5">
                  {fileStatus === 'youtube_ready' ? <Youtube className="w-3.5 h-3.5 text-rose-400 shrink-0" /> : <Music className="w-3 h-3 text-amber-400 shrink-0" />}
                  <span>{localFileName ? `ملف: ${localFileName}` : (type === 'song' ? '🎵 المقطع الصوتي (60 ثانية)' : '🖤 القصيدة الحسينية (60 ثانية)')}</span>
                </span>
                <span className="font-mono text-amber-400 text-[10px] tabular-nums">
                  {formatSeconds(currentTime)} / {formatSeconds(duration || maxLimitSeconds)}
                </span>
              </div>
              <div className="w-full bg-slate-950 h-1.5 rounded-full overflow-hidden border border-slate-800">
                <div className={`h-full transition-all duration-150 ${trackGradient}`} style={{ width: `${progressPercent}%` }} />
              </div>
            </div>

            <button
              onClick={restartTrack}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition active:scale-95 border border-slate-700 cursor-pointer"
              title="إعادة الاستماع"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          /* Standard Mode (During question listening before answer reveal) */
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  type === 'song' ? 'bg-purple-500/20 text-purple-400' : 'bg-teal-500/20 text-teal-400'
                }`}>
                  {fileStatus === 'youtube_ready' ? <Youtube className="w-4 h-4 text-rose-400" /> : <Music className={`w-4 h-4 ${isPlaying ? 'animate-bounce' : ''}`} />}
                </div>
                <div>
                  <p className="text-xs font-black text-slate-200">
                    {localFileName ? `ملف صوتي محلي: ${localFileName}` : (type === 'song' ? 'مقطع صوتي حقيقي من الأغنية العراقية' : 'مقطع صوتي حقيقي من القصيدة الحسينية')}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    مدة الاستماع: 60 ثانية كحد أقصى — خمن اسم العمل أو صاحبه
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 bg-slate-950 px-2 py-0.5 rounded-full border border-slate-800 text-xs font-mono font-bold text-amber-400 tabular-nums">
                <span>{formatSeconds(currentTime)}</span>
                <span className="text-slate-600">/</span>
                <span>{formatSeconds(duration || maxLimitSeconds)}</span>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
              <div className={`h-full transition-all duration-150 ${trackGradient}`} style={{ width: `${progressPercent}%` }} />
            </div>

            {/* Controls */}
            <div className="flex items-center justify-center gap-2 pt-0.5">
              <button
                onClick={togglePlayPause}
                className={`flex items-center gap-2 px-5 py-2 rounded-xl font-black text-xs active:scale-95 transition shadow-md cursor-pointer ${
                  isPlaying
                    ? 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-600'
                    : type === 'song'
                    ? 'bg-purple-600 hover:bg-purple-500 text-white shadow-purple-950/50'
                    : 'bg-teal-600 hover:bg-teal-500 text-white shadow-teal-950/50'
                }`}
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    <span>إيقاف مؤقت</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>تشغيل المقطع الصوتي (60 ثانية)</span>
                  </>
                )}
              </button>

              <button
                onClick={restartTrack}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition active:scale-95 border border-slate-700 cursor-pointer"
                title="إعادة من البداية"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )
      ) : fileStatus === 'missing' || fileStatus === 'error' ? (
        /* Case: Missing or Restricted Audio with device upload option and clear friendly message */
        <div className="p-3 rounded-2xl bg-slate-950/90 border border-amber-500/30 text-slate-300 space-y-2.5">
          <div className="flex items-start gap-2.5 text-xs">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-amber-300 text-xs leading-relaxed">
                {errorMessage || 'المقطع الصوتي غير متاح حالياً على YouTube أو تعذر الاتصال.'}
              </p>
              <p className="text-[11px] text-slate-400">
                يمكنك تشغيل المقطع الصوتي الحقيقي فوراً باختيار ملف الأغنية أو القصيدة (MP3) مباشرة من ذاكرة هاتفك.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-1 border-t border-slate-800">
            <label className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-slate-950 text-xs font-black transition active:scale-95 cursor-pointer shadow-md">
              <Upload className="w-4 h-4" />
              <span>اختيار المقطع من هاتفك (MP3 — حتى 60 ثانية)</span>
              <input
                type="file"
                accept="audio/*"
                onChange={handleLocalFileSelect}
                className="hidden"
              />
            </label>
            {localFileName && (
              <span className="text-[11px] font-mono text-emerald-400 truncate max-w-[200px]">
                تم تحديد: {localFileName}
              </span>
            )}
          </div>
        </div>
      ) : (
        /* Checking */
        <div className="p-2 text-center text-xs text-slate-400 animate-pulse">
          جارٍ فحص وتهيئة المقطع الصوتي...
        </div>
      )}
    </div>
  );
};

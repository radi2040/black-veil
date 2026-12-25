import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, Volume2, VolumeX, FastForward } from 'lucide-react';
import { CinematicIntroRenderer } from '../game/cinematicIntro';
import {
  getChapterStartOffset,
  INTRO_CHAPTERS,
  INTRO_TOTAL_DURATION,
  SubtitleLanguage,
} from '../game/introScript';
import { NoirAudioEngine } from '../game/audio';

interface CinematicIntroProps {
  initialSubtitleLang?: SubtitleLanguage;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  audioEnabled: boolean;
  onSubtitleLangChange?: (lang: SubtitleLanguage) => void;
  onComplete: () => void;
}

export const CinematicIntro: React.FC<CinematicIntroProps> = ({
  initialSubtitleLang = 'en',
  masterVolume,
  musicVolume,
  sfxVolume,
  audioEnabled,
  onSubtitleLangChange,
  onComplete,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<CinematicIntroRenderer | null>(null);
  const scoreRef = useRef<NoirAudioEngine | null>(null);
  const voiceRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef(0);

  const [chapterIdx, setChapterIdx] = useState(0);
  const [chapterElapsed, setChapterElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(!audioEnabled);
  const [subtitleLang, setSubtitleLang] = useState<SubtitleLanguage>(initialSubtitleLang);
  const [fadeOpacity, setFadeOpacity] = useState(1);
  const [showTitleCard, setShowTitleCard] = useState(false);
  const [needsTapToStart, setNeedsTapToStart] = useState(false);

  const pausedRef = useRef(false);
  const mutedRef = useRef(!audioEnabled);
  const chapterIdxRef = useRef(0);
  const chapterElapsedRef = useRef(0);
  const voiceStartedRef = useRef(false);
  const voiceEndedRef = useRef(false);
  const completedRef = useRef(false);
  const lastFrameMsRef = useRef(0);
  const globalTimeRef = useRef(0);
  const tapGateRef = useRef(false);
  const impactPlayedRef = useRef(false);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    mutedRef.current = muted;
    if (voiceRef.current) voiceRef.current.muted = muted;
    if (scoreRef.current) {
      scoreRef.current.setSettings(!muted, masterVolume, musicVolume * 0.55, sfxVolume * 0.5);
    }
  }, [muted, masterVolume, musicVolume, sfxVolume]);

  const finish = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    try {
      voiceRef.current?.pause();
    } catch {
      // ignore
    }
    onComplete();
  }, [onComplete]);

  const playChapterVoice = useCallback(async (idx: number) => {
    const ch = INTRO_CHAPTERS[idx];
    const audio = voiceRef.current;
    if (!audio || !ch) return;
    voiceStartedRef.current = true;
    voiceEndedRef.current = false;
    audio.src = ch.audioSrc;
    audio.currentTime = 0;
    audio.muted = mutedRef.current;
    audio.volume = Math.max(0, Math.min(1, masterVolume));
    try {
      await audio.play();
      setNeedsTapToStart(false);
      tapGateRef.current = false;
    } catch {
      // Browser autoplay restriction: surface minimal tap-to-enable audio control without blocking
      setNeedsTapToStart(true);
      tapGateRef.current = true;
    }
  }, [masterVolume]);

  const enterChapter = useCallback((idx: number) => {
    if (idx >= INTRO_CHAPTERS.length) {
      finish();
      return;
    }
    const ch = INTRO_CHAPTERS[idx];
    chapterIdxRef.current = idx;
    chapterElapsedRef.current = 0;
    voiceStartedRef.current = false;
    voiceEndedRef.current = false;
    impactPlayedRef.current = false;
    setChapterIdx(idx);
    setChapterElapsed(0);
    setShowTitleCard(false);

    rendererRef.current?.setScene(ch.scene);
    if (scoreRef.current) {
      scoreRef.current.setMusicCue(ch.musicCue, ch.musicCue === 'tension' ? 0.65 : 0);
      scoreRef.current.setRainIntensity(ch.rainLevel, ch.rainLevel <= 0);
    }
  }, [finish]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const renderer = new CinematicIntroRenderer(el);
    rendererRef.current = renderer;

    const score = new NoirAudioEngine();
    score.init();
    score.setSettings(!mutedRef.current, masterVolume, musicVolume * 0.55, sfxVolume * 0.5);
    scoreRef.current = score;

    const voice = new Audio();
    voice.preload = 'auto';
    voice.crossOrigin = 'anonymous';
    voice.onended = () => {
      voiceEndedRef.current = true;
    };
    voiceRef.current = voice;

    enterChapter(0);
    lastFrameMsRef.current = performance.now();

    const onVisibility = () => {
      if (document.hidden) {
        pausedRef.current = true;
        setPaused(true);
        voice.pause();
        score.suspend();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        finish();
      } else if (e.code === 'Space') {
        e.preventDefault();
        setPaused((prev) => {
          const next = !prev;
          pausedRef.current = next;
          if (next) {
            voice.pause();
            score.suspend();
          } else {
            score.resume();
            if (voiceStartedRef.current && !voiceEndedRef.current) {
              void voice.play().catch(() => {});
            }
          }
          return next;
        });
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('keydown', onKey);

    const tick = () => {
      if (completedRef.current) return;
      const now = performance.now();
      const dt = Math.min(0.06, Math.max(0.001, (now - lastFrameMsRef.current) / 1000));
      lastFrameMsRef.current = now;

      const idx = chapterIdxRef.current;
      const ch = INTRO_CHAPTERS[idx];

      if (!pausedRef.current && ch) {
        chapterElapsedRef.current += dt;
        globalTimeRef.current += dt;

        const t = chapterElapsedRef.current;
        const total = ch.preRoll + ch.audioDuration + ch.postRoll;

        // Cinematic low impact boom at key scene cuts
        if (ch.impactOnEnter && !impactPlayedRef.current && t > 0.15) {
          impactPlayedRef.current = true;
          score.playTakedown();
        }

        // Start narration cleanly after visual pre-roll
        if (!voiceStartedRef.current && t >= ch.preRoll) {
          void playChapterVoice(idx);
        }

        // Smooth audio ducking: lower music beneath baritone narrator, swell during pauses & silence windows
        const inSilence =
          ch.silenceWindow !== undefined && t >= ch.silenceWindow[0] && t <= ch.silenceWindow[1];
        const speaking = voiceStartedRef.current && !voiceEndedRef.current && !tapGateRef.current;
        const desiredMusicScale = inSilence ? 0.06 : speaking ? ch.musicGain * 0.42 : ch.musicGain;
        score.setSettings(
          !mutedRef.current,
          masterVolume,
          musicVolume * desiredMusicScale,
          sfxVolume * (ch.rainLevel > 0 ? 0.48 : 0.25)
        );
        score.tick(dt);

        // Smooth filmic fade-in / fade-out transitions (zero harsh flashes)
        let blackout = 0;
        if (t < 0.7) blackout = 1 - t / 0.7;
        else if (idx === INTRO_CHAPTERS.length - 1 && t > total - 4.4) {
          blackout = Math.min(1, (t - (total - 4.4)) / 1.15);
          setShowTitleCard(t > total - 3.9);
        } else if (t > total - 0.65) {
          blackout = (t - (total - 0.65)) / 0.65;
        }
        setFadeOpacity(blackout);

        renderer.render(Math.min(1, t / total), globalTimeRef.current, dt);
        setChapterElapsed(t);

        if (t >= total) {
          enterChapter(idx + 1);
        }
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafRef.current);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('keydown', onKey);
      try {
        voice.pause();
        voice.src = '';
      } catch {
        // ignore
      }
      score.dispose();
      renderer.dispose();
    };
  }, [enterChapter, finish, masterVolume, musicVolume, playChapterVoice, sfxVolume]);

  const togglePause = () => {
    const next = !paused;
    setPaused(next);
    pausedRef.current = next;
    if (next) {
      voiceRef.current?.pause();
      scoreRef.current?.suspend();
    } else {
      scoreRef.current?.resume();
      if (voiceStartedRef.current && !voiceEndedRef.current) {
        void voiceRef.current?.play().catch(() => {});
      }
    }
  };

  const handleEnableAudio = () => {
    scoreRef.current?.init();
    scoreRef.current?.resume();
    if (voiceRef.current && voiceStartedRef.current && !voiceEndedRef.current) {
      void voiceRef.current.play().catch(() => {});
    }
    setNeedsTapToStart(false);
    tapGateRef.current = false;
  };

  const cycleSubtitles = () => {
    const next: SubtitleLanguage = subtitleLang === 'en' ? 'off' : 'en';
    setSubtitleLang(next);
    onSubtitleLangChange?.(next);
  };

  const chapter = INTRO_CHAPTERS[chapterIdx] ?? INTRO_CHAPTERS[0];
  const voiceTime = Math.max(0, chapterElapsed - chapter.preRoll);
  const activeSub = chapter.subtitles.find(
    (s) => voiceTime >= s.start && voiceTime <= s.end + 0.25
  );
  const globalElapsed = getChapterStartOffset(chapterIdx) + chapterElapsed;
  const pct = Math.max(0, Math.min(100, (globalElapsed / INTRO_TOTAL_DURATION) * 100));

  return (
    <div className="fixed inset-0 z-50 bg-black overflow-hidden select-none">
      {/* Live animated 3D monochrome film canvas */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Subtle filmic vignette & monochrome grain */}
      <div
        className="absolute inset-0 pointer-events-none noir-grain"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(0,0,0,0.0) 35%, rgba(0,0,0,0.62) 100%)',
        }}
      />

      {/* 2.39:1 widescreen cinematic letterbox bars (safe-area aware for Android cutouts) */}
      <div
        className="fixed top-0 inset-x-0 h-[8.5vh] min-h-[42px] max-h-[72px] bg-black z-20 flex items-center justify-between gap-2"
        style={{
          paddingLeft: 'max(1rem, env(safe-area-inset-left))',
          paddingRight: 'max(1rem, env(safe-area-inset-right))',
          paddingTop: 'env(safe-area-inset-top)',
        }}
      >
        <div className="flex items-center gap-2.5 text-[10px] sm:text-[11px] tracking-[0.2em] text-neutral-300 uppercase min-w-0">
          <span className="font-mono-tabular text-white/80 shrink-0">2049</span>
          <span className="text-neutral-600 shrink-0">·</span>
          <span className="truncate">{chapter.titleEn}</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto shrink-0">
          <button
            type="button"
            onClick={cycleSubtitles}
            className="min-h-[36px] px-2.5 border border-white/30 text-[10px] tracking-[0.14em] uppercase text-neutral-200 active:bg-white active:text-black transition-colors cursor-pointer"
          >
            CC: {subtitleLang === 'en' ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute cinematic audio' : 'Mute cinematic audio'}
            className="min-h-[36px] w-9 border border-white/30 text-neutral-200 active:bg-white active:text-black transition-colors flex items-center justify-center cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={togglePause}
            aria-label={paused ? 'Resume intro' : 'Pause intro'}
            className="min-h-[36px] w-9 border border-white/30 text-neutral-200 active:bg-white active:text-black transition-colors flex items-center justify-center cursor-pointer"
          >
            {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={finish}
            className="min-h-[36px] px-3 border border-white/60 bg-black text-white active:bg-white active:text-black text-[10px] font-semibold tracking-[0.18em] uppercase transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <span>Skip</span>
            <FastForward className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Black fade curtain & closing monumental title reveal */}
      <div
        className="fixed inset-0 bg-black pointer-events-none z-15 transition-opacity duration-300"
        style={{ opacity: fadeOpacity }}
      />

      {showTitleCard && (
        <div className="fixed inset-0 z-25 flex flex-col items-center justify-center pointer-events-none px-6 text-center">
          <div className="w-20 h-px bg-white/60 mb-5" />
          <h1 className="font-display text-6xl sm:text-8xl font-semibold tracking-[0.22em] text-white uppercase">
            Black Veil
          </h1>
          <div className="text-[11px] tracking-[0.34em] text-neutral-400 uppercase mt-4">
            Paris · 2054
          </div>
          <div className="w-20 h-px bg-white/60 mt-5" />
        </div>
      )}

      {/* Autoplay recovery button (only appears if mobile browser blocks unprompted audio) */}
      {needsTapToStart && !showTitleCard && (
        <div className="fixed inset-0 z-30 flex items-center justify-center pointer-events-auto bg-black/45">
          <button
            type="button"
            onClick={handleEnableAudio}
            className="px-7 py-3 bg-white text-black text-xs font-semibold tracking-[0.22em] uppercase cursor-pointer"
          >
            Tap to Enable Narration & Score
          </button>
        </div>
      )}

      {/* Bottom letterbox bar with clean synchronized English subtitles + slim progress line */}
      <div
        className="fixed bottom-0 inset-x-0 min-h-[10.5vh] max-h-[104px] bg-black z-20 flex flex-col justify-center items-center pt-2"
        style={{
          paddingLeft: 'max(1.25rem, env(safe-area-inset-left))',
          paddingRight: 'max(1.25rem, env(safe-area-inset-right))',
          paddingBottom: 'max(0.65rem, env(safe-area-inset-bottom))',
        }}
      >
        {subtitleLang === 'en' && activeSub && !showTitleCard && (
          <p
            className="max-w-3xl text-center leading-relaxed text-white text-xs sm:text-base font-normal tracking-wide transition-opacity duration-200"
            style={{ textShadow: '0 2px 10px rgba(0,0,0,0.95)' }}
          >
            {activeSub.en}
          </p>
        )}

        {/* Thin monochrome film progress indicator */}
        <div className="fixed bottom-0 inset-x-0 h-[2px] bg-white/15">
          <div
            className="h-full bg-white/85 transition-[width] duration-150"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </div>
  );
};

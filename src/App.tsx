import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Film,
  ImagePlus,
  Maximize2,
  Minimize2,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PixelSlicerStage, PixelSlicerStageHandle } from './components/PixelSlicerStage';
import { SequencePanel } from './components/SequencePanel';
import { ThumbnailSeoStudio } from './components/ThumbnailSeoStudio';
import { AspectFormat, JellyFlavorId, SequenceSlide } from './types/studio';
import {
  createDefaultSequence,
  extractPixelGridAndPreview,
  JELLY_FLAVORS,
} from './utils/presets';
import { playToyPop } from './utils/soundFx';
import {
  evaluateSlideTime,
  formatTimestamp,
  SLIDE_DURATION,
  STAGES,
} from './utils/timeline';

type StudioTab = 'studio' | 'sequence' | 'seo';

export default function App() {
  const [slides, setSlides] = useState<SequenceSlide[]>(() => createDefaultSequence());
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<StudioTab>('studio');
  const [format, setFormat] = useState<AspectFormat>('16:9');
  const [channelHandle, setChannelHandle] = useState('@FatiadorKids');
  const [playing, setPlaying] = useState(true);
  const [playAllSequence, setPlayAllSequence] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [globalTime, setGlobalTime] = useState(0);
  const [seekTrigger, setSeekTrigger] = useState(0);
  const [zenMode, setZenMode] = useState(false);
  const [latest3DCapture, setLatest3DCapture] = useState<string | null>(null);

  // WebM Video Recording state
  const [isRecording, setIsRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordRafRef = useRef<number>(0);

  const stageRef = useRef<PixelSlicerStageHandle | null>(null);
  const quickUploadRef = useRef<HTMLInputElement | null>(null);

  const totalDuration = useMemo(
    () => (playAllSequence ? slides.length * SLIDE_DURATION : SLIDE_DURATION),
    [playAllSequence, slides.length]
  );

  const activeSlide = slides[activeSlideIndex] || slides[0];

  const handleSeek = useCallback(
    (newTime: number) => {
      const clamped = Math.max(0, Math.min(totalDuration, newTime));
      setGlobalTime(clamped);
      setSeekTrigger((n) => n + 1);
      if (playAllSequence) {
        const idx = Math.min(slides.length - 1, Math.floor(clamped / SLIDE_DURATION));
        setActiveSlideIndex(idx);
      }
    },
    [playAllSequence, slides.length, totalDuration]
  );

  const handleReplay = useCallback(() => {
    if (soundEnabled) playToyPop();
    if (playAllSequence) {
      setActiveSlideIndex(0);
    }
    setGlobalTime(0);
    setSeekTrigger((n) => n + 1);
    setPlaying(true);
  }, [playAllSequence, soundEnabled]);

  const handleTogglePlay = useCallback(() => {
    if (soundEnabled) playToyPop();
    setPlaying((prev) => {
      if (!prev && globalTime >= totalDuration - 0.05) {
        if (playAllSequence) setActiveSlideIndex(0);
        setGlobalTime(0);
        setSeekTrigger((n) => n + 1);
      }
      return !prev;
    });
  }, [globalTime, playAllSequence, soundEnabled, totalDuration]);

  const handleSelectSlide = useCallback(
    (idx: number) => {
      const safeIdx = Math.max(0, Math.min(slides.length - 1, idx));
      setActiveSlideIndex(safeIdx);
      const targetTime = playAllSequence ? safeIdx * SLIDE_DURATION : 0;
      setGlobalTime(targetTime);
      setSeekTrigger((n) => n + 1);
      setPlaying(true);
    },
    [playAllSequence, slides.length]
  );

  const handleUpdateSlide = useCallback(
    (idx: number, patch: Partial<SequenceSlide>) => {
      setSlides((prev) =>
        prev.map((s, i) => (i === idx ? { ...s, ...patch } : s))
      );
    },
    []
  );

  const handleAddSlides = useCallback((newSlides: SequenceSlide[]) => {
    setSlides((prev) => {
      const next = [...prev, ...newSlides];
      setActiveSlideIndex(prev.length);
      return next;
    });
  }, []);

  const handleMoveSlide = useCallback(
    (idx: number, dir: -1 | 1) => {
      setSlides((prev) => {
        const target = idx + dir;
        if (target < 0 || target >= prev.length) return prev;
        const copy = [...prev];
        const [item] = copy.splice(idx, 1);
        copy.splice(target, 0, item);
        return copy;
      });
      setActiveSlideIndex((cur) => {
        if (cur === idx) return idx + dir;
        if (cur === idx + dir) return idx;
        return cur;
      });
    },
    []
  );

  const handleDuplicateSlide = useCallback((idx: number) => {
    setSlides((prev) => {
      const orig = prev[idx];
      if (!orig) return prev;
      const clone: SequenceSlide = {
        ...orig,
        id: `copy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        revealName: `${orig.revealName} 2`,
      };
      const copy = [...prev];
      copy.splice(idx + 1, 0, clone);
      return copy;
    });
  }, []);

  const handleDeleteSlide = useCallback((idx: number) => {
    setSlides((prev) => {
      if (prev.length <= 1) return prev;
      const copy = prev.filter((_, i) => i !== idx);
      setActiveSlideIndex((cur) => Math.min(cur, copy.length - 1));
      return copy;
    });
  }, []);

  const handleQuickFilesUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const loaded: SequenceSlide[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const url = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = reject;
          im.src = url;
        });
        const { pixelData, previewDataUrl } = extractPixelGridAndPreview(img);
        const cleanName = file.name
          .replace(/\.[^.]+$/, '')
          .replace(/[-_]+/g, ' ')
          .trim()
          .slice(0, 22)
          .toUpperCase();
        const flavorKeys = Object.keys(JELLY_FLAVORS) as JellyFlavorId[];
        const flavor = flavorKeys[(slides.length + i) % flavorKeys.length];
        loaded.push({
          id: `quick-${Date.now()}-${i}`,
          titleIntro: 'ADIVINHA QUEM É?',
          revealName: cleanName || `SURPRESA ${slides.length + i + 1}`,
          flavor,
          previewDataUrl,
          pixelData,
        });
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    if (loaded.length > 0) {
      if (soundEnabled) playToyPop();
      const firstNewIdx = slides.length;
      setSlides((prev) => [...prev, ...loaded]);
      setActiveSlideIndex(firstNewIdx);
      setGlobalTime(playAllSequence ? firstNewIdx * SLIDE_DURATION : 0);
      setSeekTrigger((n) => n + 1);
      setPlaying(true);
    }
    e.target.value = '';
  };

  // Composite WebM Recording (WebGL stage + crisp HUD overlay)
  const stopRecording = useCallback(() => {
    cancelAnimationFrame(recordRafRef.current);
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setIsRecording(false);
  }, []);

  const latestHudValuesRef = useRef({
    globalTime,
    activeSlideIndex,
    slides,
    channelHandle,
    playAllSequence,
  });
  useEffect(() => {
    latestHudValuesRef.current = {
      globalTime,
      activeSlideIndex,
      slides,
      channelHandle,
      playAllSequence,
    };
  }, [globalTime, activeSlideIndex, slides, channelHandle, playAllSequence]);

  const startRecording = useCallback(() => {
    const glCanvas = stageRef.current?.getCanvas();
    if (!glCanvas || typeof MediaRecorder === 'undefined') return;

    const outW = format === '16:9' ? 1280 : 720;
    const outH = format === '16:9' ? 720 : 1280;
    const compCanvas = document.createElement('canvas');
    compCanvas.width = outW;
    compCanvas.height = outH;
    const ctx = compCanvas.getContext('2d');
    if (!ctx) return;

    const chunks: BlobPart[] = [];
    const stream = compCanvas.captureStream(30);
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, { mimeType: mime });
    recorderRef.current = recorder;

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fatiador-kids-${format === '16:9' ? 'horizontal' : 'vertical'}-${Date.now()}.webm`;
      a.click();
      URL.revokeObjectURL(url);
    };

    const drawFrame = () => {
      ctx.drawImage(glCanvas, 0, 0, outW, outH);
      const st = latestHudValuesRef.current;
      const idx = st.playAllSequence
        ? Math.min(st.slides.length - 1, Math.floor(st.globalTime / SLIDE_DURATION))
        : st.activeSlideIndex;
      const localU = st.playAllSequence
        ? st.globalTime - idx * SLIDE_DURATION
        : st.globalTime;
      const s = st.slides[idx] || st.slides[0];
      const ev = evaluateSlideTime(localU);
      const stageInfo = STAGES[ev.kAssign];
      const px = stageInfo.cols * stageInfo.rows;
      const isReveal = ev.r > 0.35;

      // Top headline
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = `700 ${format === '16:9' ? 56 : 52}px Fredoka, sans-serif`;
      ctx.lineWidth = 10;
      ctx.strokeStyle = 'rgba(49, 16, 95, 0.65)';
      const head = isReveal ? `${s.revealName}!` : s.titleIntro;
      ctx.strokeText(head.toUpperCase(), outW / 2, outH * 0.11);
      ctx.fillStyle = isReveal ? '#FDE047' : '#FFFFFF';
      ctx.fillText(head.toUpperCase(), outW / 2, outH * 0.11);

      // Bottom pixel counter
      ctx.font = `700 ${format === '16:9' ? 38 : 34}px Fredoka, sans-serif`;
      const pxText = `${px.toLocaleString('pt-BR')} ${px === 1 ? 'PIXEL' : 'PIXELS'}`;
      ctx.strokeText(pxText, outW / 2, outH * 0.91);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(pxText, outW / 2, outH * 0.91);
      ctx.restore();

      recordRafRef.current = requestAnimationFrame(drawFrame);
    };

    recorder.start();
    setIsRecording(true);
    handleReplay();
    drawFrame();
  }, [format, handleReplay]);

  useEffect(() => {
    if (isRecording && !playing && globalTime >= totalDuration - 0.05) {
      stopRecording();
    }
  }, [isRecording, playing, globalTime, totalDuration, stopRecording]);

  useEffect(() => {
    return () => {
      cancelAnimationFrame(recordRafRef.current);
    };
  }, []);

  const capture3DFrame = useCallback(() => {
    const frame = stageRef.current?.captureFrame() || null;
    if (frame) {
      setLatest3DCapture(frame);
      return frame;
    }
    return latest3DCapture;
  }, [latest3DCapture]);

  const switchTab = useCallback(
    (tab: StudioTab) => {
      if (activeTab === 'studio' && tab !== 'studio') {
        const snap = stageRef.current?.captureFrame();
        if (snap) setLatest3DCapture(snap);
      }
      if (soundEnabled) playToyPop();
      setActiveTab(tab);
    },
    [activeTab, soundEnabled]
  );

  return (
    <div className="min-h-screen bg-[#FFFBF2] text-indigo-950">
      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      {!zenMode && (
        <header className="border-b-2 border-amber-200/80 bg-white">
          <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-8 px-5 py-3.5">
            {/* Zone 1: Brand Title */}
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('studio');
              }}
              className="font-display text-2xl font-bold tracking-tight text-purple-700 whitespace-nowrap shrink-0"
            >
              Fatiador Kids
            </a>

            {/* Zone 2: Clean Single-Line Nav Tabs */}
            <nav className="flex items-center gap-6 overflow-x-auto">
              {(
                [
                  { id: 'studio', label: 'Estúdio 3D' },
                  { id: 'sequence', label: 'Sequência' },
                  { id: 'seo', label: 'Thumbnail & SEO' },
                ] as const
              ).map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => switchTab(tab.id)}
                    className={`border-b-2 py-1 text-base font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'border-pink-500 text-indigo-950'
                        : 'border-transparent text-indigo-900/60 hover:text-indigo-950'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: 1 Primary Action */}
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (soundEnabled) playToyPop();
                  setActiveTab('studio');
                  setZenMode(true);
                }}
                className="toy-btn inline-flex min-h-[44px] items-center gap-2 rounded-2xl border-b-4 border-purple-800 bg-purple-600 px-4 py-2 font-display text-sm font-bold text-white hover:bg-purple-500 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Maximize2 className="h-4 w-4" />
                Tela Cheia
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Main Content */}
      <main
        className={
          zenMode
            ? 'flex min-h-screen flex-col items-center justify-center bg-indigo-950 p-4'
            : 'mx-auto max-w-[1380px] px-4 py-6 sm:px-6'
        }
      >
        {/* Studio 3D Tab (also kept mounted when zenMode is active) */}
        {(activeTab === 'studio' || zenMode) && (
          <div
            className={
              zenMode
                ? 'flex w-full flex-col items-center gap-4'
                : 'grid grid-cols-1 gap-6 lg:grid-cols-12 items-start'
            }
          >
            {/* Stage Column */}
            <div className={zenMode ? 'w-full flex flex-col items-center' : 'lg:col-span-8 flex flex-col gap-4'}>
              {/* Format & Mode Switcher Bar (Hidden in Zen Mode) */}
              {!zenMode && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border-2 border-amber-200 bg-white p-3.5 shadow-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (soundEnabled) playToyPop();
                        setFormat('16:9');
                      }}
                      className={`toy-btn inline-flex min-h-[44px] items-center gap-2 rounded-2xl border-b-4 px-4 py-2 font-display text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                        format === '16:9'
                          ? 'border-sky-700 bg-sky-500 text-white'
                          : 'border-indigo-100 bg-amber-50/70 text-indigo-950 hover:bg-sky-50'
                      }`}
                    >
                      <Monitor className="h-4 w-4" />
                      Horizontal 16:9 (YouTube Kids)
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (soundEnabled) playToyPop();
                        setFormat('9:16');
                      }}
                      className={`toy-btn inline-flex min-h-[44px] items-center gap-2 rounded-2xl border-b-4 px-4 py-2 font-display text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                        format === '9:16'
                          ? 'border-pink-700 bg-pink-500 text-white'
                          : 'border-indigo-100 bg-amber-50/70 text-indigo-950 hover:bg-pink-50'
                      }`}
                    >
                      <Smartphone className="h-4 w-4" />
                      Vertical 9:16 (Shorts)
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (soundEnabled) playToyPop();
                        setPlayAllSequence((p) => !p);
                      }}
                      className={`toy-btn inline-flex min-h-[44px] items-center gap-2 rounded-2xl border-2 px-3.5 py-2 text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                        playAllSequence
                          ? 'border-teal-600 bg-teal-500 text-white'
                          : 'border-indigo-200 bg-white text-indigo-950'
                      }`}
                    >
                      <Sparkles className="h-4 w-4" />
                      {playAllSequence
                        ? `Sequência (${slides.length})`
                        : 'Só Este Slide'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setSoundEnabled((s) => !s)}
                      className={`toy-btn inline-flex min-h-[44px] items-center gap-2 rounded-2xl border-2 px-3.5 py-2 text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                        soundEnabled
                          ? 'border-amber-500 bg-amber-400 text-indigo-950'
                          : 'border-indigo-200 bg-white text-indigo-900/70'
                      }`}
                      title="Efeitos sonoros divertidos"
                    >
                      {soundEnabled ? (
                        <Volume2 className="h-4 w-4" />
                      ) : (
                        <VolumeX className="h-4 w-4" />
                      )}
                      {soundEnabled ? 'Som Ligado' : 'Sem Som'}
                    </button>
                  </div>
                </div>
              )}

              {/* 3D Canvas Stage */}
              <PixelSlicerStage
                ref={stageRef}
                slides={slides}
                activeSlideIndex={activeSlideIndex}
                onActiveSlideChange={setActiveSlideIndex}
                format={format}
                channelHandle={channelHandle}
                playing={playing}
                onPlayingChange={setPlaying}
                playAllSequence={playAllSequence}
                speed={speed}
                soundEnabled={soundEnabled}
                globalTime={globalTime}
                onTimeUpdate={setGlobalTime}
                seekTrigger={seekTrigger}
                zenMode={zenMode}
              />

              {/* Big Tactile Transport Controls */}
              {zenMode ? (
                <div className="flex flex-wrap items-center justify-center gap-3 rounded-3xl bg-white/95 px-5 py-3 shadow-xl">
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    className="toy-btn inline-flex min-h-[48px] items-center gap-2 rounded-2xl border-b-4 border-emerald-700 bg-emerald-500 px-6 py-2.5 font-display text-base font-bold text-white cursor-pointer"
                  >
                    {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
                    {playing ? 'Pausar' : 'Tocar'}
                  </button>
                  <button
                    type="button"
                    onClick={handleReplay}
                    className="toy-btn inline-flex min-h-[48px] items-center gap-2 rounded-2xl border-b-4 border-amber-600 bg-amber-400 px-5 py-2.5 font-display text-base font-bold text-indigo-950 cursor-pointer"
                  >
                    <RotateCcw className="h-5 w-5" />
                    Recomeçar
                  </button>
                  <button
                    type="button"
                    onClick={() => setZenMode(false)}
                    className="toy-btn inline-flex min-h-[48px] items-center gap-2 rounded-2xl border-b-4 border-indigo-900 bg-indigo-700 px-5 py-2.5 font-display text-base font-bold text-white cursor-pointer"
                  >
                    <Minimize2 className="h-5 w-5" />
                    Sair da Tela Cheia
                  </button>
                </div>
              ) : (
                <div className="rounded-3xl border-2 border-purple-200 bg-white p-4 sm:p-5 shadow-sm">
                  {/* Scrubber */}
                  <div className="mb-4 flex items-center gap-3">
                    <span className="font-mono-num text-sm font-bold text-indigo-950">
                      {formatTimestamp(globalTime)}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1000}
                      value={Math.round((globalTime / Math.max(0.1, totalDuration)) * 1000)}
                      onChange={(e) => {
                        setPlaying(false);
                        handleSeek((Number(e.target.value) / 1000) * totalDuration);
                      }}
                      aria-label="Linha do tempo do vídeo"
                      className="kids-slider flex-1"
                    />
                    <span className="font-mono-num text-sm font-bold text-indigo-900/60">
                      {formatTimestamp(totalDuration)}
                    </span>
                  </div>

                  {/* Big Playful Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleTogglePlay}
                        className={`toy-btn inline-flex min-h-[52px] items-center gap-2 rounded-2xl border-b-4 px-6 py-3 font-display text-lg font-bold text-white cursor-pointer ${
                          playing
                            ? 'border-orange-700 bg-orange-500 hover:bg-orange-400'
                            : 'border-emerald-700 bg-emerald-500 hover:bg-emerald-400'
                        }`}
                      >
                        {playing ? (
                          <Pause className="h-5 w-5" />
                        ) : (
                          <Play className="h-5 w-5" />
                        )}
                        {playing ? 'Pausar' : 'Tocar'}
                      </button>

                      <button
                        type="button"
                        onClick={handleReplay}
                        className="toy-btn inline-flex min-h-[52px] items-center gap-2 rounded-2xl border-b-4 border-amber-600 bg-amber-400 px-5 py-3 font-display text-base font-bold text-indigo-950 hover:bg-amber-300 cursor-pointer"
                      >
                        <RotateCcw className="h-5 w-5" />
                        Recomeçar
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={activeSlideIndex === 0}
                          onClick={() => handleSelectSlide(activeSlideIndex - 1)}
                          className="toy-btn inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-2xl border-2 border-indigo-200 bg-white text-indigo-950 hover:bg-indigo-50 disabled:opacity-40 cursor-pointer"
                          title="Desafio Anterior"
                        >
                          <ChevronLeft className="h-6 w-6" />
                        </button>
                        <button
                          type="button"
                          disabled={activeSlideIndex >= slides.length - 1}
                          onClick={() => handleSelectSlide(activeSlideIndex + 1)}
                          className="toy-btn inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-2xl border-2 border-indigo-200 bg-white text-indigo-950 hover:bg-indigo-50 disabled:opacity-40 cursor-pointer"
                          title="Próximo Desafio"
                        >
                          <ChevronRight className="h-6 w-6" />
                        </button>
                      </div>
                    </div>

                    {/* Speed & Record */}
                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="flex items-center gap-1 rounded-2xl border-2 border-indigo-100 bg-amber-50/60 p-1">
                        {[0.7, 1, 1.5, 2].map((spVal) => (
                          <button
                            key={spVal}
                            type="button"
                            onClick={() => setSpeed(spVal)}
                            className={`min-h-[38px] rounded-xl px-3 text-xs font-extrabold cursor-pointer transition-colors ${
                              speed === spVal
                                ? 'bg-purple-600 text-white shadow-sm'
                                : 'text-indigo-950 hover:bg-white'
                            }`}
                          >
                            {spVal}×
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={isRecording ? stopRecording : startRecording}
                        className={`toy-btn inline-flex min-h-[50px] items-center gap-2 rounded-2xl border-b-4 px-4 py-2.5 font-display text-sm font-bold text-white cursor-pointer whitespace-nowrap shrink-0 ${
                          isRecording
                            ? 'border-rose-800 bg-rose-600 hover:bg-rose-500'
                            : 'border-indigo-900 bg-indigo-700 hover:bg-indigo-600'
                        }`}
                      >
                        {isRecording ? (
                          <>
                            <Square className="h-4 w-4 fill-current" />
                            Parar Gravação
                          </>
                        ) : (
                          <>
                            <Film className="h-4 w-4" />
                            Gravar Vídeo
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right Quick Studio Controls Column (Hidden in Zen Mode) */}
            {!zenMode && (
              <aside className="lg:col-span-4 flex flex-col gap-5">
                {/* Quick Sequence Strip */}
                <div className="rounded-3xl border-2 border-pink-200 bg-white p-5 shadow-sm">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h3 className="font-display text-xl font-bold text-indigo-950">
                      Sua Sequência ({slides.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => quickUploadRef.current?.click()}
                      className="toy-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-b-4 border-pink-700 bg-pink-500 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-pink-400 cursor-pointer"
                    >
                      <ImagePlus className="h-4 w-4" />
                      Enviar Fotos
                    </button>
                    <input
                      ref={quickUploadRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleQuickFilesUpload}
                      className="hidden"
                    />
                  </div>

                  <div className="grid grid-cols-4 gap-2.5">
                    {slides.map((s, idx) => {
                      const active = idx === activeSlideIndex;
                      const fl = JELLY_FLAVORS[s.flavor] || JELLY_FLAVORS.uva;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            if (soundEnabled) playToyPop();
                            handleSelectSlide(idx);
                          }}
                          className={`group relative aspect-square overflow-hidden rounded-2xl border-[3px] transition-transform hover:scale-105 cursor-pointer ${
                            active
                              ? 'border-purple-600 ring-2 ring-purple-300'
                              : 'border-amber-100'
                          }`}
                          title={s.revealName}
                        >
                          <img
                            src={s.previewDataUrl}
                            alt={s.revealName}
                            className="h-full w-full object-cover"
                          />
                          <span
                            className="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold text-white shadow"
                            style={{ backgroundColor: fl.swatch }}
                          >
                            {idx + 1}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => switchTab('sequence')}
                    className="mt-3 w-full rounded-xl border-2 border-indigo-100 bg-amber-50/50 py-2.5 text-sm font-bold text-indigo-950 hover:border-purple-300 cursor-pointer"
                  >
                    Organizar Ordem e Sabores →
                  </button>
                </div>

                {/* Quick Edit Current Slide & Channel */}
                {activeSlide && (
                  <div className="rounded-3xl border-2 border-sky-200 bg-white p-5 shadow-sm">
                    <h3 className="mb-3 font-display text-xl font-bold text-indigo-950">
                      Desafio #{activeSlideIndex + 1} no Palco
                    </h3>

                    <div className="flex flex-col gap-3.5">
                      <label className="flex flex-col gap-1 text-xs font-extrabold uppercase tracking-wider text-indigo-900/70">
                        Pergunta Inicial
                        <input
                          type="text"
                          maxLength={36}
                          value={activeSlide.titleIntro}
                          onChange={(e) =>
                            handleUpdateSlide(activeSlideIndex, {
                              titleIntro: e.target.value,
                            })
                          }
                          className="rounded-xl border-2 border-indigo-100 bg-amber-50/40 px-3.5 py-2.5 text-sm font-bold text-indigo-950 focus:border-purple-500 focus:outline-none"
                        />
                      </label>

                      <label className="flex flex-col gap-1 text-xs font-extrabold uppercase tracking-wider text-indigo-900/70">
                        Nome Revelado
                        <input
                          type="text"
                          maxLength={24}
                          value={activeSlide.revealName}
                          onChange={(e) =>
                            handleUpdateSlide(activeSlideIndex, {
                              revealName: e.target.value,
                            })
                          }
                          className="rounded-xl border-2 border-indigo-100 bg-amber-50/40 px-3.5 py-2.5 text-sm font-bold text-indigo-950 focus:border-purple-500 focus:outline-none"
                        />
                      </label>

                      <label className="flex flex-col gap-1 text-xs font-extrabold uppercase tracking-wider text-indigo-900/70">
                        Nome do Canal
                        <input
                          type="text"
                          maxLength={28}
                          value={channelHandle}
                          onChange={(e) => setChannelHandle(e.target.value)}
                          className="rounded-xl border-2 border-indigo-100 bg-amber-50/40 px-3.5 py-2.5 text-sm font-bold text-indigo-950 focus:border-purple-500 focus:outline-none"
                        />
                      </label>

                      <div>
                        <p className="mb-1.5 text-xs font-extrabold uppercase tracking-wider text-indigo-900/70">
                          Sabor da Gelatina
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {Object.values(JELLY_FLAVORS).map((fl) => (
                            <button
                              key={fl.id}
                              type="button"
                              onClick={() => {
                                if (soundEnabled) playToyPop();
                                handleUpdateSlide(activeSlideIndex, {
                                  flavor: fl.id,
                                });
                              }}
                              className={`h-9 w-9 rounded-full border-3 transition-transform hover:scale-110 cursor-pointer ${
                                activeSlide.flavor === fl.id
                                  ? 'border-indigo-950 scale-110 shadow-md'
                                  : 'border-white shadow-sm'
                              }`}
                              style={{ backgroundColor: fl.swatch }}
                              title={fl.label}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Quick Jump to Thumbnail & SEO */}
                <div className="rounded-3xl border-2 border-amber-300 bg-amber-100/70 p-5 shadow-sm">
                  <h3 className="font-display text-xl font-bold text-indigo-950">
                    Pronto para Publicar?
                  </h3>
                  <p className="mt-1 text-sm font-semibold text-indigo-900/80">
                    Crie uma thumbnail chamativa em 1280×720 e copie título, capítulos e tags para YouTube Kids.
                  </p>
                  <button
                    type="button"
                    onClick={() => switchTab('seo')}
                    className="toy-btn mt-3.5 inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border-b-4 border-orange-700 bg-orange-500 px-5 py-3 font-display text-base font-bold text-white hover:bg-orange-400 cursor-pointer"
                  >
                    <Camera className="h-5 w-5" />
                    Criar Thumbnail & SEO
                  </button>
                </div>
              </aside>
            )}
          </div>
        )}

        {/* Sequence Manager Tab */}
        {!zenMode && activeTab === 'sequence' && (
          <SequencePanel
            slides={slides}
            activeSlideIndex={activeSlideIndex}
            onSelectSlide={(idx) => {
              handleSelectSlide(idx);
              setActiveTab('studio');
            }}
            onUpdateSlide={handleUpdateSlide}
            onAddSlides={handleAddSlides}
            onMoveSlide={handleMoveSlide}
            onDuplicateSlide={handleDuplicateSlide}
            onDeleteSlide={handleDeleteSlide}
            soundEnabled={soundEnabled}
          />
        )}

        {/* Thumbnail & SEO Studio Tab */}
        {!zenMode && activeTab === 'seo' && (
          <ThumbnailSeoStudio
            slides={slides}
            activeSlideIndex={activeSlideIndex}
            channelHandle={channelHandle}
            onCapture3DFrame={capture3DFrame}
            initial3DCapture={latest3DCapture}
            soundEnabled={soundEnabled}
          />
        )}
      </main>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Heart, Pause, Play, RotateCcw, Trophy, Volume2, VolumeX } from 'lucide-react';
import { TitleEmblem } from './components/TitleEmblem';
import { CourtyardBallEngine } from './game/engine';
import { formatGameNumber, getKurdishNumberWord } from './game/kurdish';
import type { DigitStyle, GameMode, HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'TITLE',
  mode: 'easy',
  digitStyle: 'latin',
  score: 0,
  bestScore: 0,
  round: 1,
  targetNumber: 1,
  roundTotal: 5,
  combo: 0,
  maxCombo: 0,
  hearts: 3,
  maxHearts: 3,
  timeLeft: 35,
  roundDuration: 35,
  muted: false,
  voiceReady: false,
  voiceError: null,
  lastPraise: '',
  lastPraiseId: 0,
  lastRoundSummary: null,
  totalDestXosh: 0,
  isNewBest: false,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<CourtyardBallEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [voiceLoading, setVoiceLoading] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new CourtyardBallEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleStart = () => {
    engineRef.current?.startNewGame();
  };

  const handleNextRound = () => {
    engineRef.current?.startNextRound();
  };

  const handleModeChange = (mode: GameMode) => {
    engineRef.current?.setMode(mode);
  };

  const handleDigitStyleChange = (style: DigitStyle) => {
    engineRef.current?.setDigitStyle(style);
  };

  const handleToggleMute = () => {
    engineRef.current?.toggleMute();
  };

  const handlePauseToggle = () => {
    if (hud.phase === 'PLAYING') {
      engineRef.current?.pauseGame();
    } else if (hud.phase === 'PAUSED') {
      engineRef.current?.resumeGame();
    }
  };

  const handleReturnTitle = () => {
    engineRef.current?.returnToTitle();
  };

  const handlePreviewVoice = async () => {
    if (voiceLoading) return;
    setVoiceLoading(true);
    try {
      await engineRef.current?.previewDestXoshVoice();
    } finally {
      setVoiceLoading(false);
    }
  };

  const targetFormatted = formatGameNumber(hud.targetNumber, hud.digitStyle);
  const targetWord = getKurdishNumberWord(hud.targetNumber);
  const secondsLeft = Math.max(0, Math.ceil(hud.timeLeft));
  const timerUrgent = hud.phase === 'PLAYING' && secondsLeft <= 7;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0e3f52] select-none">
      {/* Isolated 60fps HTML5 Canvas Layer */}
      <canvas
        ref={canvasRef}
        className="block w-full h-full cursor-pointer touch-none"
        aria-label="Kurdish number ball arcade courtyard"
      />

      {/* TITLE SCREEN OVERLAY */}
      {hud.phase === 'TITLE' && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-between px-4 py-7 sm:py-10">
          {/* Top-right compact sound toggle + best score */}
          <div className="w-full max-w-5xl flex items-center justify-between">
            <div className="flex items-center gap-2 text-[#fff8e6] text-sm font-bold drop-shadow-[0_2px_6px_rgba(11,32,44,0.75)]">
              <Trophy className="w-4 h-4 text-[#f5b700]" />
              <span className="font-display tabular-nums">
                {formatGameNumber(hud.bestScore, hud.digitStyle)}
              </span>
            </div>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="pointer-events-auto game-btn-press min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-[#102633]/88 border border-[#ffd466]/35 text-[#fff8e6] hover:bg-[#173647] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#f5b700]"
            >
              {hud.muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>
          </div>

          {/* Center Lockup & Primary Controls (calm negative space over sky) */}
          <div className="pointer-events-auto flex flex-col items-center gap-5 -mt-6 sm:-mt-8 max-w-md w-full">
            <TitleEmblem />

            {/* Compact Mode & Digit Style Segmented Controls */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <div
                role="group"
                aria-label="Game difficulty"
                className="flex items-center gap-1 p-1 rounded-xl bg-[#102633]/88 border border-[#fff4d4]/25"
              >
                <button
                  type="button"
                  onClick={() => handleModeChange('easy')}
                  className={`game-btn-press px-4 py-1.5 rounded-lg text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                    hud.mode === 'easy'
                      ? 'bg-[#f5b700] text-[#24180e]'
                      : 'text-[#fff7e6]/85 hover:text-white'
                  }`}
                >
                  ئاسان · Easy
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('arcade')}
                  className={`game-btn-press px-4 py-1.5 rounded-lg text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                    hud.mode === 'arcade'
                      ? 'bg-[#f5b700] text-[#24180e]'
                      : 'text-[#fff7e6]/85 hover:text-white'
                  }`}
                >
                  خێرا · Fast
                </button>
              </div>

              <div
                role="group"
                aria-label="Number style"
                className="flex items-center gap-1 p-1 rounded-xl bg-[#102633]/88 border border-[#fff4d4]/25"
              >
                <button
                  type="button"
                  onClick={() => handleDigitStyleChange('latin')}
                  className={`game-btn-press px-3 py-1.5 rounded-lg text-sm font-display font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                    hud.digitStyle === 'latin'
                      ? 'bg-[#fff7e6] text-[#1b1612]'
                      : 'text-[#fff7e6]/85 hover:text-white'
                  }`}
                >
                  1 2 3
                </button>
                <button
                  type="button"
                  onClick={() => handleDigitStyleChange('kurdish')}
                  className={`game-btn-press px-3 py-1.5 rounded-lg text-sm font-kurdish font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                    hud.digitStyle === 'kurdish'
                      ? 'bg-[#fff7e6] text-[#1b1612]'
                      : 'text-[#fff7e6]/85 hover:text-white'
                  }`}
                >
                  ١ ٢ ٣
                </button>
              </div>
            </div>

            {/* Primary Start CTA + Instant "دەست خۆش" Voice Button */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleStart}
                className="game-btn-press min-h-[54px] px-9 py-3 rounded-2xl bg-[#f5b700] hover:bg-[#ffc61a] text-[#24180e] border-2 border-[#24180e] shadow-[0_5px_0_#24180e,0_12px_28px_rgba(11,32,44,0.45)] flex items-center gap-2.5 text-xl font-black cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
              >
                <Play className="w-5 h-5 fill-current" />
                <span dir="rtl" className="whitespace-nowrap">دەست پێبکە</span>
              </button>

              <button
                type="button"
                onClick={handlePreviewVoice}
                disabled={voiceLoading}
                className="game-btn-press min-h-[54px] px-5 py-3 rounded-2xl bg-[#148e5b] hover:bg-[#19a56b] text-[#fffaf0] border-2 border-[#24180e] shadow-[0_5px_0_#24180e,0_10px_22px_rgba(11,32,44,0.35)] flex items-center gap-2 text-base font-bold cursor-pointer disabled:opacity-75 focus-visible:outline-2 focus-visible:outline-[#ffd466]"
              >
                <Volume2 className="w-5 h-5" />
                <span dir="rtl" className="whitespace-nowrap">
                  {voiceLoading ? '...' : 'دەست خۆش'}
                </span>
              </button>
            </div>

            {hud.voiceError && (
              <p className="text-xs text-[#ffe0d6] bg-[#3b1512]/90 border border-[#ef4444]/40 rounded-lg px-3 py-1.5 text-center max-w-xs">
                {hud.voiceError}
              </p>
            )}
          </div>

          {/* Single flat control hint line */}
          <div className="pointer-events-none text-xs sm:text-sm font-bold text-[#fff8e6] drop-shadow-[0_2px_6px_rgba(11,26,36,0.9)] text-center flex items-center gap-2">
            <span dir="rtl">ژمارەکان بە ڕیز بپەڕێنە</span>
            <span aria-hidden="true">·</span>
            <span>Enter Start</span>
            <span aria-hidden="true">·</span>
            <span>Esc Pause</span>
            <span aria-hidden="true">·</span>
            <span>M Sound</span>
          </div>
        </div>
      )}

      {/* ACTIVE PLAYING HUD (low occlusion, pointer-events: none wrapper, NO backdrop-filter) */}
      {hud.phase === 'PLAYING' && (
        <div className="pointer-events-none absolute inset-x-0 top-0 px-3 sm:px-5 pt-3 sm:pt-4 flex items-start justify-between gap-2">
          {/* Left: Hearts + Score + Combo */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-3 px-3.5 py-2 rounded-xl bg-[#102633]/90 border border-[#ffd466]/35">
              <div className="flex items-center gap-1" aria-label={`Hearts: ${hud.hearts} of ${hud.maxHearts}`}>
                {Array.from({ length: hud.maxHearts }).map((_, i) => (
                  <Heart
                    key={i}
                    className={`w-5 h-5 ${
                      i < hud.hearts
                        ? 'text-[#ef4444] fill-[#ef4444]'
                        : 'text-[#fff7e6]/25 fill-transparent'
                    }`}
                  />
                ))}
              </div>
              <span aria-hidden="true" className="text-[#fff7e6]/30">|</span>
              <span className="font-display font-extrabold text-lg sm:text-xl text-[#fff9e6] tabular-nums leading-none">
                {formatGameNumber(hud.score, hud.digitStyle)}
              </span>
            </div>

            {hud.combo >= 2 && (
              <div className="self-start px-2.5 py-0.5 text-xs sm:text-sm font-black text-[#ffe699] drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)] flex items-center gap-1.5">
                <span className="font-display tabular-nums">×{hud.combo}</span>
                <span dir="rtl" className="font-kurdish">دەست خۆش!</span>
              </div>
            )}
          </div>

          {/* Center: Next Target Ball Indicator */}
          <div className="flex items-center gap-3 px-4 py-1.5 rounded-2xl bg-[#102633]/92 border-2 border-[#f5b700]">
            <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#fff9ee] border-2 border-[#24180e] text-[#1b1612] flex items-center justify-center font-display font-extrabold text-2xl tabular-nums shrink-0">
              {targetFormatted}
            </span>
            <div className="flex flex-col leading-tight">
              <span className="text-[11px] font-bold text-[#ffd466] uppercase tracking-wider">
                Next
              </span>
              <span dir="rtl" className="font-kurdish font-black text-base sm:text-lg text-[#fffaf0]">
                {targetWord}
              </span>
            </div>
            <span className="hidden sm:inline text-xs font-display font-bold text-[#fff7e6]/65 tabular-nums pl-1">
              /{formatGameNumber(hud.roundTotal, hud.digitStyle)}
            </span>
          </div>

          {/* Right: Round, Timer, Audio, Pause */}
          <div className="flex items-center gap-2">
            <div className="hidden md:flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[#102633]/90 border border-[#fff4d4]/25 text-[#fff9e6] font-bold text-sm">
              <span dir="rtl" className="text-[#ffd466]">
                قۆناغ {formatGameNumber(hud.round, hud.digitStyle)}
              </span>
              <span aria-hidden="true" className="text-[#fff7e6]/30">·</span>
              <span
                className={`font-display tabular-nums text-base ${
                  timerUrgent ? 'text-[#ff7b7b]' : 'text-[#fff9e6]'
                }`}
              >
                {secondsLeft}s
              </span>
            </div>

            <div
              className={`md:hidden px-2.5 py-2 rounded-xl bg-[#102633]/90 border text-sm font-display font-extrabold tabular-nums ${
                timerUrgent
                  ? 'border-[#ef4444] text-[#ff7b7b]'
                  : 'border-[#fff4d4]/25 text-[#fff9e6]'
              }`}
            >
              {secondsLeft}s
            </div>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="pointer-events-auto game-btn-press min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-[#102633]/90 border border-[#fff4d4]/25 text-[#fff9e6] hover:bg-[#173647] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#f5b700]"
            >
              {hud.muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={handlePauseToggle}
              aria-label="Pause game"
              className="pointer-events-auto game-btn-press min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-[#102633]/90 border border-[#fff4d4]/25 text-[#fff9e6] hover:bg-[#173647] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#f5b700]"
            >
              <Pause className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* PAUSED MODAL */}
      {hud.phase === 'PAUSED' && (
        <div className="absolute inset-0 bg-[#0b202c]/65 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-[#102b3a] border-2 border-[#f5b700] p-7 text-center shadow-[0_18px_50px_rgba(0,0,0,0.5)]">
            <h2 dir="rtl" className="text-3xl font-black text-[#fffaf0]">
              وەستێنرا
            </h2>
            <p className="mt-1 text-sm text-[#ffe699] font-display font-bold">
              Paused · Round {hud.round}
            </p>

            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                onClick={handlePauseToggle}
                className="game-btn-press w-full min-h-[48px] rounded-xl bg-[#f5b700] hover:bg-[#ffc61a] text-[#24180e] border-2 border-[#24180e] font-black text-lg cursor-pointer flex items-center justify-center gap-2"
              >
                <Play className="w-5 h-5 fill-current" />
                <span dir="rtl">بەردەوامبە</span>
              </button>

              <button
                type="button"
                onClick={handleStart}
                className="game-btn-press w-full min-h-[46px] rounded-xl bg-[#193d50] hover:bg-[#215069] text-[#fffaf0] border border-[#fff4d4]/25 font-bold cursor-pointer flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span dir="rtl">دووبارە دەستپێبکە</span>
              </button>

              <button
                type="button"
                onClick={handleReturnTitle}
                className="game-btn-press w-full min-h-[42px] rounded-xl text-[#ffe699]/90 hover:text-white font-bold text-sm cursor-pointer"
              >
                گەڕانەوە بۆ سەرەتا · Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ROUND CLEAR MODAL */}
      {hud.phase === 'ROUND_CLEAR' && hud.lastRoundSummary && (
        <div className="absolute inset-0 bg-[#0b202c]/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#102b3a] border-2 border-[#f5b700] p-7 text-center shadow-[0_20px_54px_rgba(0,0,0,0.5)]">
            <p className="text-sm font-display font-bold text-[#ffd466]">
              Round {hud.lastRoundSummary.round} Complete
            </p>
            <h2 dir="rtl" className="mt-1 text-4xl font-black text-[#fffaf0]">
              دەست خۆش!
            </h2>
            <p dir="rtl" className="mt-1 text-base font-bold text-[#86efac]">
              زۆر نایاب بوو، قۆناغی داهاتوو چاوەڕێتە
            </p>

            <div className="mt-6 grid grid-cols-3 divide-x divide-[#fff4d4]/15 py-3 border-y border-[#fff4d4]/15">
              <div className="px-2">
                <div className="text-xs text-[#fff7e6]/70">خاڵ · Score</div>
                <div className="mt-0.5 text-2xl font-display font-extrabold text-[#fffaf0] tabular-nums">
                  {formatGameNumber(hud.score, hud.digitStyle)}
                </div>
              </div>
              <div className="px-2">
                <div className="text-xs text-[#fff7e6]/70">کات · Bonus</div>
                <div className="mt-0.5 text-2xl font-display font-extrabold text-[#ffd466] tabular-nums">
                  +{formatGameNumber(hud.lastRoundSummary.timeBonus, hud.digitStyle)}
                </div>
              </div>
              <div className="px-2">
                <div className="text-xs text-[#fff7e6]/70">زنجیرە · Combo</div>
                <div className="mt-0.5 text-2xl font-display font-extrabold text-[#86efac] tabular-nums">
                  ×{hud.lastRoundSummary.maxCombo}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleNextRound}
              className="mt-6 game-btn-press w-full min-h-[54px] rounded-2xl bg-[#f5b700] hover:bg-[#ffc61a] text-[#24180e] border-2 border-[#24180e] shadow-[0_4px_0_#24180e] font-black text-xl cursor-pointer flex items-center justify-center gap-2"
            >
              <Play className="w-5 h-5 fill-current" />
              <span dir="rtl">قۆناغی {formatGameNumber(hud.round + 1, hud.digitStyle)}</span>
            </button>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {hud.phase === 'GAME_OVER' && (
        <div className="absolute inset-0 bg-[#0b202c]/72 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#102b3a] border-2 border-[#ef4444]/85 p-7 text-center shadow-[0_20px_54px_rgba(0,0,0,0.55)]">
            <h2 dir="rtl" className="text-3xl font-black text-[#fffaf0]">
              دەست خۆش، یاری باش بوو!
            </h2>
            <p className="mt-1 text-sm font-display font-bold text-[#ffd466]">
              {hud.isNewBest ? 'New Best Score · ژمارەی پێوانەیی نوێ!' : 'Game Over'}
            </p>

            <div className="mt-6 grid grid-cols-3 divide-x divide-[#fff4d4]/15 py-3 border-y border-[#fff4d4]/15">
              <div className="px-2">
                <div className="text-xs text-[#fff7e6]/70">خاڵ · Score</div>
                <div className="mt-0.5 text-2xl font-display font-extrabold text-[#fffaf0] tabular-nums">
                  {formatGameNumber(hud.score, hud.digitStyle)}
                </div>
              </div>
              <div className="px-2">
                <div className="text-xs text-[#fff7e6]/70">باشترین · Best</div>
                <div className="mt-0.5 text-2xl font-display font-extrabold text-[#ffd466] tabular-nums">
                  {formatGameNumber(hud.bestScore, hud.digitStyle)}
                </div>
              </div>
              <div className="px-2">
                <div className="text-xs text-[#fff7e6]/70">دەست خۆش</div>
                <div className="mt-0.5 text-2xl font-display font-extrabold text-[#86efac] tabular-nums">
                  {formatGameNumber(hud.totalDestXosh, hud.digitStyle)}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                onClick={handleStart}
                className="game-btn-press w-full min-h-[54px] rounded-2xl bg-[#f5b700] hover:bg-[#ffc61a] text-[#24180e] border-2 border-[#24180e] shadow-[0_4px_0_#24180e] font-black text-xl cursor-pointer flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-5 h-5" />
                <span dir="rtl">دووبارە یاری بکە</span>
              </button>

              <button
                type="button"
                onClick={handleReturnTitle}
                className="game-btn-press w-full min-h-[42px] rounded-xl text-[#ffe699]/90 hover:text-white font-bold text-sm cursor-pointer"
              >
                گەڕانەوە بۆ سەرەتا · Title
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

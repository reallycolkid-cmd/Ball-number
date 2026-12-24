import { GameAudio } from './audio';
import {
  BALL_PALETTES,
  formatGameNumber,
  pickPraise,
  ROUND_CLEAR_PRAISE,
  WRONG_TRY_CLIP,
} from './kurdish';
import type {
  BallEntity,
  DigitStyle,
  FloatingCallout,
  GameMode,
  GamePhase,
  HudSnapshot,
  Particle,
  RingRipple,
  RoundSummary,
} from './types';

const DAY_BACKDROP_SRC = '/src/assets/images/courtyard_backdrop_1798128708888.jpg';
const SUNSET_BACKDROP_SRC = '/src/assets/images/sunset_backdrop_1798128708979.jpg';
const BEST_SCORE_KEY = 'kurdish_ball_dest_xosh_best_v1';

const MAX_PARTICLES = 180;
const MAX_CALLOUTS = 16;
const MAX_RIPPLES = 12;

export class CourtyardBallEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private audio: GameAudio;
  private onHud: (snapshot: HudSnapshot) => void;

  private rafId = 0;
  private lastTs = 0;
  private width = 1280;
  private height = 720;
  private dpr = 1;

  // Backdrops
  private dayImg: HTMLImageElement;
  private sunsetImg: HTMLImageElement;
  private dayLoaded = false;
  private sunsetLoaded = false;

  // Game state
  private phase: GamePhase = 'TITLE';
  private mode: GameMode = 'easy';
  private digitStyle: DigitStyle = 'latin';
  private score = 0;
  private bestScore = 0;
  private isNewBest = false;
  private round = 1;
  private roundTotal = 5;
  private targetNumber = 1;
  private combo = 0;
  private maxCombo = 0;
  private roundMaxCombo = 0;
  private roundPoints = 0;
  private bonusBallsCaught = 0;
  private tappedInRound = 0;
  private totalDestXosh = 0;
  private hearts = 3;
  private readonly maxHearts = 3;
  private timeLeft = 35;
  private roundDuration = 35;
  private idleTimer = 0;
  private bonusSpawnTimer = 6;
  private lastPraise = '';
  private lastPraiseId = 0;
  private lastRoundSummary: RoundSummary | null = null;

  // Entities & pools
  private nextBallId = 1;
  private balls: BallEntity[] = [];
  private particles: Particle[] = [];
  private callouts: FloatingCallout[] = [];
  private ripples: RingRipple[] = [];

  // Juice
  private hitstopTimer = 0;
  private shakeMag = 0;
  private shakeTime = 0;
  private panTime = 0;
  private lastBounceSoundAt = 0;
  private hudThrottle = 0;
  private lastHudTimeInt = -1;

  constructor(
    canvas: HTMLCanvasElement,
    onHud: (snapshot: HudSnapshot) => void
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D rendering context.');
    }
    this.ctx = context;
    this.onHud = onHud;

    this.audio = new GameAudio(() => {
      this.emitHud();
    });

    this.bestScore = this.readBestScore();

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 6,
        color: '#f5b700',
        alpha: 1,
        life: 0,
        maxLife: 0.6,
        gravity: 400,
        shape: 'circle',
        angle: 0,
        spin: 0,
      });
    }
    for (let i = 0; i < MAX_CALLOUTS; i++) {
      this.callouts.push({
        active: false,
        x: 0,
        y: 0,
        vy: -80,
        text: '',
        subText: '',
        color: '#fff7e6',
        life: 0,
        maxLife: 1.0,
        scale: 1,
        isHero: true,
      });
    }
    for (let i = 0; i < MAX_RIPPLES; i++) {
      this.ripples.push({
        active: false,
        x: 0,
        y: 0,
        radius: 10,
        maxRadius: 80,
        color: '#ffd24c',
        life: 0,
        maxLife: 0.45,
      });
    }

    this.dayImg = new Image();
    this.dayImg.onload = () => {
      this.dayLoaded = true;
    };
    this.dayImg.src = DAY_BACKDROP_SRC;

    this.sunsetImg = new Image();
    this.sunsetImg.onload = () => {
      this.sunsetLoaded = true;
    };
    this.sunsetImg.src = SUNSET_BACKDROP_SRC;

    this.handleResize();
    this.spawnTitleBalls();
    this.bindEvents();
    this.emitHud();

    // Start warming Kurdish "دەست خۆش!" audio immediately so first tap is instant
    this.audio.preloadAll();

    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private readBestScore(): number {
    try {
      const raw = window.localStorage.getItem(BEST_SCORE_KEY);
      const val = raw ? Number(raw) : 0;
      return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
    } catch {
      return 0;
    }
  }

  private writeBestScore(val: number): void {
    try {
      window.localStorage.setItem(BEST_SCORE_KEY, String(Math.floor(val)));
    } catch {
      // Storage disabled
    }
  }

  private getArenaBounds() {
    const padX = this.width >= 900 ? Math.min(this.width * 0.085, 110) : Math.max(14, this.width * 0.03);
    const ceilingY = Math.max(66, this.height * 0.11);
    const floorY = this.height * (this.round >= 3 && this.phase !== 'TITLE' ? 0.84 : 0.82);
    return {
      left: padX,
      right: this.width - padX,
      top: ceilingY,
      bottom: floorY,
    };
  }

  private baseBallRadius(): number {
    const minDim = Math.min(this.width, this.height);
    const raw = minDim * (this.width < 640 ? 0.095 : 0.068);
    return Math.max(30, Math.min(54, raw));
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('blur', this.handleBlur);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('blur', this.handleBlur);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.audio.destroy();
  }

  private handleResize = (): void => {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect?.width ?? window.innerWidth));
    const h = Math.max(320, Math.floor(rect?.height ?? window.innerHeight));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = w;
    this.height = h;
    this.canvas.width = Math.floor(w * this.dpr);
    this.canvas.height = Math.floor(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;

    // Keep balls safely inside new bounds
    const bounds = this.getArenaBounds();
    const targetR = this.baseBallRadius();
    for (const ball of this.balls) {
      ball.radius = ball.kind === 'bonus' ? targetR * 0.92 : targetR;
      ball.x = Math.max(bounds.left + ball.radius, Math.min(bounds.right - ball.radius, ball.x));
      ball.y = Math.max(bounds.top + ball.radius, Math.min(bounds.bottom - ball.radius, ball.y));
    }
  };

  private handleBlur = (): void => {
    if (this.phase === 'PLAYING') {
      this.pauseGame();
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'm' || e.key === 'M') {
      this.toggleMute();
      return;
    }
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      if (this.phase === 'PLAYING') {
        this.pauseGame();
      } else if (this.phase === 'PAUSED') {
        this.resumeGame();
      }
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      if (this.phase === 'TITLE' || this.phase === 'GAME_OVER') {
        e.preventDefault();
        this.startNewGame();
      } else if (this.phase === 'ROUND_CLEAR') {
        e.preventDefault();
        this.startNextRound();
      } else if (this.phase === 'PAUSED') {
        e.preventDefault();
        this.resumeGame();
      }
      return;
    }
    if ((e.key === 'r' || e.key === 'R') && (this.phase === 'PLAYING' || this.phase === 'PAUSED')) {
      this.startNewGame();
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    const rect = this.canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    if (this.phase === 'TITLE') {
      this.handleTitleTap(px, py);
      return;
    }
    if (this.phase !== 'PLAYING') return;

    this.handlePlayTap(px, py);
  };

  private findBallAt(px: number, py: number): BallEntity | null {
    // Prefer topmost/latest balls, with forgiving arcade tap radius
    let best: BallEntity | null = null;
    let bestDist = Infinity;
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      const dx = px - b.x;
      const dy = py - b.y;
      const dist = Math.hypot(dx, dy);
      const hitRadius = b.radius * 1.2;
      if (dist <= hitRadius) {
        // Favor the target ball if two are tightly overlapping
        const adjusted = b.kind === 'number' && b.value === this.targetNumber ? dist * 0.65 : dist;
        if (adjusted < bestDist) {
          bestDist = adjusted;
          best = b;
        }
      }
    }
    return best;
  }

  private handleTitleTap(px: number, py: number): void {
    const ball = this.findBallAt(px, py);
    if (!ball) {
      this.spawnRipple(px, py, 'rgba(255, 224, 120, 0.7)', 48);
      return;
    }

    // Playful bounce boost + Kurdish "دەست خۆش!" burst right on the Title Screen!
    ball.vy = -Math.max(380, Math.abs(ball.vy) * 1.15);
    ball.vx = (ball.x >= px ? 1 : -1) * (160 + Math.random() * 140);
    ball.scaleX = 1.26;
    ball.scaleY = 0.76;
    ball.hitFlash = 0.16;

    this.audio.playCorrectPop(3);
    void this.audio.playVoice('dest_xosh', { minGapMs: 280 });
    this.spawnBurst(ball.x, ball.y, ball.color, 18);
    this.spawnRipple(ball.x, ball.y, '#ffd24c', ball.radius * 2.1);
    this.spawnCallout(ball.x, ball.y - ball.radius * 0.6, 'دەست خۆش!', '', '#fff8e1', true);
    this.lastPraise = 'دەست خۆش!';
    this.lastPraiseId++;
    this.emitHud();
  }

  private handlePlayTap(px: number, py: number): void {
    const ball = this.findBallAt(px, py);
    if (!ball) {
      this.spawnRipple(px, py, 'rgba(255, 255, 255, 0.45)', 32);
      return;
    }

    // Bonus golden sun ball!
    if (ball.kind === 'bonus') {
      this.balls = this.balls.filter((b) => b.id !== ball.id);
      const pts = 50 + this.combo * 5;
      this.score += pts;
      this.roundPoints += pts;
      this.bonusBallsCaught++;
      this.totalDestXosh++;
      this.checkBestScore();

      const praise = pickPraise(this.combo, true);
      this.lastPraise = praise.text;
      this.lastPraiseId++;

      this.audio.playBonusSparkle();
      void this.audio.playVoice(praise.clipId, { minGapMs: 220 });
      this.spawnBurst(ball.x, ball.y, '#f5b700', 30);
      this.spawnRipple(ball.x, ball.y, '#ffe066', ball.radius * 3.0);
      this.spawnCallout(ball.x, ball.y - 10, praise.text, `+${pts}`, '#ffe88a', true);
      this.addShake(7);
      this.hitstopTimer = 0.04;
      this.emitHud();
      return;
    }

    // Hazard trap ball
    if (ball.kind === 'hazard') {
      ball.hitFlash = 0.25;
      ball.vy = -420;
      ball.vx = (Math.random() > 0.5 ? 1 : -1) * 260;
      ball.scaleX = 1.3;
      ball.scaleY = 0.72;
      this.handleMistake(ball.x, ball.y, 'ئاگاداربە! ×');
      return;
    }

    // Correct sequence number!
    if (ball.value === this.targetNumber) {
      this.balls = this.balls.filter((b) => b.id !== ball.id);
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.roundMaxCombo = Math.max(this.roundMaxCombo, this.combo);
      this.tappedInRound++;
      this.totalDestXosh++;
      this.idleTimer = 0;

      const pts = 10 + Math.min(this.combo - 1, 8) * 5;
      this.score += pts;
      this.roundPoints += pts;
      this.checkBestScore();

      const isFinalInRound = this.targetNumber >= this.roundTotal;
      const praise = isFinalInRound ? ROUND_CLEAR_PRAISE : pickPraise(this.combo, false);
      this.lastPraise = praise.text;
      this.lastPraiseId++;

      this.audio.playCorrectPop(this.combo);
      void this.audio.playVoice(praise.clipId, { force: isFinalInRound, minGapMs: 220 });

      this.spawnBurst(ball.x, ball.y, ball.color, 24);
      this.spawnBurst(ball.x, ball.y, '#ffd24c', 10);
      this.spawnRipple(ball.x, ball.y, '#ffd24c', ball.radius * 2.5);
      this.spawnCallout(
        ball.x,
        ball.y - ball.radius * 0.4,
        isFinalInRound ? 'دەست خۆش!' : praise.text,
        this.combo >= 2 ? `+${pts} · ×${this.combo}` : `+${pts}`,
        '#fff9e6',
        true
      );
      this.addShake(this.combo >= 3 ? 6.5 : 3.5);
      if (this.combo % 3 === 0 || isFinalInRound) {
        this.hitstopTimer = 0.036;
      }

      if (isFinalInRound) {
        this.completeRound();
      } else {
        this.targetNumber++;
      }
      this.emitHud();
      return;
    }

    // Wrong number tapped
    ball.hitFlash = 0.22;
    ball.vy = Math.min(ball.vy, -180);
    ball.scaleX = 1.2;
    ball.scaleY = 0.82;
    this.handleMistake(
      ball.x,
      ball.y,
      `ژمارە ${formatGameNumber(this.targetNumber, this.digitStyle)} بدۆزەرەوە`
    );
  }

  private handleMistake(x: number, y: number, hintText: string): void {
    this.combo = 0;
    this.hearts = Math.max(0, this.hearts - 1);
    this.audio.playWrong();
    this.spawnBurst(x, y, '#cf3636', 14);
    this.spawnRipple(x, y, '#ef5350', 64);
    this.spawnCallout(x, y - 18, hintText, '', '#ffd6d6', false);
    this.addShake(9);
    this.hitstopTimer = 0.045;

    if (this.hearts <= 0) {
      this.finishGame();
    } else {
      void this.audio.playVoice(WRONG_TRY_CLIP, { minGapMs: 700 });
    }
    this.emitHud();
  }

  private checkBestScore(): void {
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.isNewBest = true;
      this.writeBestScore(this.bestScore);
    }
  }

  private completeRound(): void {
    const timeBonus = Math.max(0, Math.round(this.timeLeft * 3));
    this.score += timeBonus;
    this.checkBestScore();

    this.lastRoundSummary = {
      round: this.round,
      roundPoints: this.roundPoints,
      maxCombo: this.roundMaxCombo,
      timeBonus,
      bonusBallsCaught: this.bonusBallsCaught,
      tappedCount: this.tappedInRound,
    };

    this.audio.playRoundClear();
    this.balls = [];
    this.phase = 'ROUND_CLEAR';
    // Confetti across upper sky
    for (let i = 0; i < 4; i++) {
      this.spawnBurst(
        this.width * (0.2 + i * 0.2),
        this.height * 0.36,
        ['#f5b700', '#188a55', '#cf3636', '#fff7e6'][i],
        20
      );
    }
  }

  private finishGame(): void {
    this.phase = 'GAME_OVER';
    this.checkBestScore();
    this.emitHud();
  }

  // Public controls for React shell
  public setMode(mode: GameMode): void {
    this.mode = mode;
    this.emitHud();
  }

  public setDigitStyle(style: DigitStyle): void {
    this.digitStyle = style;
    this.emitHud();
  }

  public toggleMute(): void {
    this.audio.toggleMute();
    this.emitHud();
  }

  public async previewDestXoshVoice(): Promise<void> {
    this.audio.unlock();
    this.audio.playCorrectPop(3);
    const played = await this.audio.playVoice('dest_xosh', { force: true });
    if (played) {
      this.lastPraise = 'دەست خۆش!';
      this.lastPraiseId++;
      this.spawnCallout(
        this.width * 0.5,
        this.height * 0.48,
        'دەست خۆش!',
        '',
        '#fff9e6',
        true
      );
      this.spawnBurst(this.width * 0.5, this.height * 0.48, '#f5b700', 22);
    }
    this.emitHud();
  }

  public startNewGame(): void {
    this.audio.unlock();
    this.score = 0;
    this.isNewBest = false;
    this.round = 1;
    this.combo = 0;
    this.maxCombo = 0;
    this.totalDestXosh = 0;
    this.hearts = this.maxHearts;
    this.lastPraise = '';
    this.lastRoundSummary = null;
    this.setupRound(1);
    this.phase = 'PLAYING';
    this.emitHud();
  }

  public startNextRound(): void {
    this.audio.unlock();
    this.round++;
    this.setupRound(this.round);
    this.phase = 'PLAYING';
    this.emitHud();
  }

  public pauseGame(): void {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.emitHud();
    }
  }

  public resumeGame(): void {
    if (this.phase === 'PAUSED') {
      this.lastTs = performance.now();
      this.phase = 'PLAYING';
      this.emitHud();
    }
  }

  public returnToTitle(): void {
    this.phase = 'TITLE';
    this.combo = 0;
    this.lastPraise = '';
    this.spawnTitleBalls();
    this.emitHud();
  }

  private setupRound(roundNum: number): void {
    this.roundTotal = this.mode === 'easy'
      ? Math.min(5 + (roundNum - 1) * 2, 12)
      : Math.min(6 + (roundNum - 1) * 3, 18);
    this.targetNumber = 1;
    this.roundPoints = 0;
    this.roundMaxCombo = 0;
    this.bonusBallsCaught = 0;
    this.tappedInRound = 0;
    this.idleTimer = 0;

    this.roundDuration = this.mode === 'easy'
      ? 28 + this.roundTotal * 3.2
      : 16 + this.roundTotal * 2.1;
    this.timeLeft = this.roundDuration;
    this.lastHudTimeInt = Math.ceil(this.timeLeft);
    this.bonusSpawnTimer = roundNum >= 2 ? 4.5 : 7.5;

    this.balls = [];
    const bounds = this.getArenaBounds();
    const radius = this.baseBallRadius();
    const speedScale = (this.mode === 'arcade' ? 1.32 : 0.85) + (roundNum - 1) * 0.14;

    // Place numbered balls cleanly separated
    const placed: Array<{ x: number; y: number }> = [];
    for (let n = 1; n <= this.roundTotal; n++) {
      const pos = this.findClearSpawn(bounds, radius, placed);
      placed.push(pos);
      const pal = BALL_PALETTES[(n - 1) % BALL_PALETTES.length];
      const dir = n % 2 === 0 ? 1 : -1;
      const vx = dir * (85 + Math.random() * 110) * speedScale;
      const vy = -(180 + Math.random() * 210) * (this.mode === 'arcade' ? 1.05 : 0.9);
      this.balls.push({
        id: this.nextBallId++,
        kind: 'number',
        value: n,
        x: pos.x,
        y: pos.y,
        vx,
        vy,
        radius,
        color: pal.color,
        accent: pal.accent,
        angle: (Math.random() - 0.5) * 0.3,
        vAngle: vx / (radius * 2.6),
        scaleX: 1,
        scaleY: 1,
        squashVel: 0,
        pulsePhase: Math.random() * Math.PI * 2,
        life: 0,
        maxLife: Infinity,
        hitFlash: 0,
        spawnScale: 0.01,
      });
    }

    // Spawn trap hazard balls from Round 2+ (or Round 2 on easy)
    const hazardCount =
      this.mode === 'arcade'
        ? Math.min(3, Math.max(0, roundNum - 1))
        : Math.min(2, Math.max(0, roundNum - 2));

    for (let h = 0; h < hazardCount; h++) {
      const pos = this.findClearSpawn(bounds, radius, placed);
      placed.push(pos);
      const vx = (h % 2 === 0 ? -1 : 1) * (120 + Math.random() * 80) * speedScale;
      this.balls.push({
        id: this.nextBallId++,
        kind: 'hazard',
        value: -1,
        x: pos.x,
        y: pos.y,
        vx,
        vy: -(240 + Math.random() * 160),
        radius: radius * 0.92,
        color: '#2d2624',
        accent: '#ef4444',
        angle: 0,
        vAngle: (h % 2 === 0 ? -1 : 1) * 1.4,
        scaleX: 1,
        scaleY: 1,
        squashVel: 0,
        pulsePhase: Math.random() * Math.PI * 2,
        life: 0,
        maxLife: Infinity,
        hitFlash: 0,
        spawnScale: 0.01,
      });
    }
  }

  private spawnTitleBalls(): void {
    this.balls = [];
    const bounds = this.getArenaBounds();
    const radius = this.baseBallRadius();
    const placed: Array<{ x: number; y: number }> = [];
    for (let n = 1; n <= 6; n++) {
      const pos = this.findClearSpawn(bounds, radius, placed);
      placed.push(pos);
      const pal = BALL_PALETTES[(n - 1) % BALL_PALETTES.length];
      const vx = (n % 2 === 0 ? 1 : -1) * (70 + Math.random() * 75);
      this.balls.push({
        id: this.nextBallId++,
        kind: 'number',
        value: n,
        x: pos.x,
        y: Math.max(bounds.bottom - radius * 2.5 - Math.random() * 160, bounds.top + radius * 1.8),
        vx,
        vy: -(190 + Math.random() * 160),
        radius,
        color: pal.color,
        accent: pal.accent,
        angle: 0,
        vAngle: vx / (radius * 3),
        scaleX: 1,
        scaleY: 1,
        squashVel: 0,
        pulsePhase: Math.random() * Math.PI * 2,
        life: 0,
        maxLife: Infinity,
        hitFlash: 0,
        spawnScale: 1,
      });
    }
  }

  private spawnBonusBall(): void {
    if (this.balls.some((b) => b.kind === 'bonus')) return;
    const bounds = this.getArenaBounds();
    const radius = this.baseBallRadius() * 0.9;
    const fromLeft = Math.random() > 0.5;
    this.balls.push({
      id: this.nextBallId++,
      kind: 'bonus',
      value: 0,
      x: fromLeft ? bounds.left + radius : bounds.right - radius,
      y: bounds.top + radius * 1.8 + Math.random() * ((bounds.bottom - bounds.top) * 0.35),
      vx: (fromLeft ? 1 : -1) * (205 + Math.random() * 55),
      vy: -220,
      radius,
      color: '#f5b700',
      accent: '#fff9e6',
      angle: 0,
      vAngle: fromLeft ? 2.6 : -2.6,
      scaleX: 1,
      scaleY: 1,
      squashVel: 0,
      pulsePhase: 0,
      life: 0,
      maxLife: 6.5,
      hitFlash: 0,
      spawnScale: 0.01,
    });
  }

  private findClearSpawn(
    bounds: { left: number; right: number; top: number; bottom: number },
    radius: number,
    existing: Array<{ x: number; y: number }>
  ): { x: number; y: number } {
    const minX = bounds.left + radius * 1.25;
    const maxX = Math.max(minX + 10, bounds.right - radius * 1.25);
    const minY = bounds.top + radius * 1.5;
    const maxY = Math.max(minY + 10, bounds.bottom - radius * 1.7);

    for (let attempt = 0; attempt < 40; attempt++) {
      const x = minX + Math.random() * (maxX - minX);
      const y = minY + Math.random() * (maxY - minY);
      const clear = existing.every((p) => Math.hypot(p.x - x, p.y - y) >= radius * 2.35);
      if (clear) return { x, y };
    }
    return {
      x: minX + Math.random() * (maxX - minX),
      y: minY + Math.random() * (maxY - minY),
    };
  }

  private addShake(mag: number): void {
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeTime = 0.24;
  }

  private spawnBurst(x: number, y: number, color: string, count: number): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;
      const angle = Math.random() * Math.PI * 2;
      const speed = 110 + Math.random() * 290;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - 110;
      p.size = 5 + Math.random() * 7;
      p.color = spawned % 3 === 0 ? '#fff9e6' : color;
      p.alpha = 1;
      p.life = 0;
      p.maxLife = 0.42 + Math.random() * 0.32;
      p.gravity = 520;
      p.shape = spawned % 2 === 0 ? 'diamond' : 'circle';
      p.angle = Math.random() * Math.PI;
      p.spin = (Math.random() - 0.5) * 9;
      spawned++;
      if (spawned >= count) break;
    }
  }

  private spawnRipple(x: number, y: number, color: string, maxRadius: number): void {
    for (const r of this.ripples) {
      if (r.active) continue;
      r.active = true;
      r.x = x;
      r.y = y;
      r.radius = 12;
      r.maxRadius = maxRadius;
      r.color = color;
      r.life = 0;
      r.maxLife = 0.42;
      break;
    }
  }

  private spawnCallout(
    x: number,
    y: number,
    text: string,
    subText: string,
    color: string,
    isHero: boolean
  ): void {
    for (const c of this.callouts) {
      if (c.active) continue;
      c.active = true;
      c.x = Math.max(90, Math.min(this.width - 90, x));
      c.y = Math.max(90, y);
      c.vy = isHero ? -92 : -60;
      c.text = text;
      c.subText = subText;
      c.color = color;
      c.life = 0;
      c.maxLife = isHero ? 1.12 : 0.85;
      c.scale = isHero ? 0.35 : 0.7;
      c.isHero = isHero;
      break;
    }
  }

  private loop = (ts: number): void => {
    const rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.update(dt);
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    this.panTime += dt;

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeMag = 0;
    }

    if (this.phase === 'PAUSED') return;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateEffects(dt * 0.25);
      return;
    }

    if (this.phase === 'PLAYING') {
      this.idleTimer += dt;
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      const timeInt = Math.ceil(this.timeLeft);
      if (timeInt !== this.lastHudTimeInt) {
        this.lastHudTimeInt = timeInt;
        this.emitHud();
      }
      if (this.timeLeft <= 0) {
        this.audio.playWrong();
        this.finishGame();
        return;
      }

      this.bonusSpawnTimer -= dt;
      if (this.bonusSpawnTimer <= 0) {
        this.spawnBonusBall();
        this.bonusSpawnTimer = this.mode === 'arcade' ? 7.5 : 10;
      }
    }

    if (this.phase === 'TITLE' || this.phase === 'PLAYING') {
      this.updateBalls(dt);
    }

    this.updateEffects(dt);

    this.hudThrottle += dt;
    if (this.hudThrottle > 0.25 && this.phase === 'PLAYING') {
      this.hudThrottle = 0;
    }
  }

  private updateBalls(dt: number): void {
    const bounds = this.getArenaBounds();
    const gravity = this.mode === 'arcade' && this.phase === 'PLAYING' ? 560 : 410;
    const minBounceSpeed = this.mode === 'arcade' && this.phase === 'PLAYING' ? 460 : 385;

    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      b.life += dt;
      b.pulsePhase += dt * 4.5;
      b.spawnScale += (1 - b.spawnScale) * Math.min(1, dt * 11);
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);

      // Remove expired bonus balls cleanly
      if (b.maxLife < Infinity && b.life >= b.maxLife) {
        this.spawnBurst(b.x, b.y, '#f5b700', 10);
        this.balls.splice(i, 1);
        continue;
      }

      // Gravity + motion
      b.vy += gravity * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.vAngle * dt;

      // Recover squash-and-stretch smoothly
      b.scaleX += (1 - b.scaleX) * Math.min(1, dt * 13);
      b.scaleY += (1 - b.scaleY) * Math.min(1, dt * 13);

      // Floor bounce (parapet!)
      if (b.y + b.radius >= bounds.bottom) {
        b.y = bounds.bottom - b.radius;
        const speedIn = Math.abs(b.vy);
        b.vy = -Math.max(minBounceSpeed + Math.random() * 110, speedIn * 0.94);
        b.scaleX = 1.24;
        b.scaleY = 0.78;
        b.vAngle = b.vx / (b.radius * 2.2);
        if (this.phase === 'PLAYING' && speedIn > 150) {
          const now = performance.now();
          if (now - this.lastBounceSoundAt > 90) {
            this.lastBounceSoundAt = now;
            this.audio.playBounce(Math.min(1, speedIn / 550));
          }
        }
      }

      // Ceiling bounce
      if (b.y - b.radius <= bounds.top) {
        b.y = bounds.top + b.radius;
        b.vy = Math.abs(b.vy) * 0.9 + 30;
        b.scaleX = 1.18;
        b.scaleY = 0.84;
      }

      // Side courtyard walls
      if (b.x - b.radius <= bounds.left) {
        b.x = bounds.left + b.radius;
        b.vx = Math.abs(b.vx) * 0.98 + 10;
        b.scaleX = 0.82;
        b.scaleY = 1.18;
        b.vAngle = Math.abs(b.vAngle) * 0.9;
      } else if (b.x + b.radius >= bounds.right) {
        b.x = bounds.right - b.radius;
        b.vx = -Math.abs(b.vx) * 0.98 - 10;
        b.scaleX = 0.82;
        b.scaleY = 1.18;
        b.vAngle = -Math.abs(b.vAngle) * 0.9;
      }
    }

    // Soft elastic ball-to-ball collisions so numbers stay legible & never stack hidden
    for (let i = 0; i < this.balls.length; i++) {
      const a = this.balls[i];
      for (let j = i + 1; j < this.balls.length; j++) {
        const b = this.balls[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.radius + b.radius + 4;
        if (dist > 0.001 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.5;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            const impulse = -vn * 0.88;
            a.vx -= impulse * nx;
            a.vy -= impulse * ny;
            b.vx += impulse * nx;
            b.vy += impulse * ny;
          }
        }
      }
    }
  }

  private updateEffects(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
      p.alpha = 1 - p.life / p.maxLife;
    }

    for (const r of this.ripples) {
      if (!r.active) continue;
      r.life += dt;
      if (r.life >= r.maxLife) {
        r.active = false;
        continue;
      }
      const t = r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - t, 3);
      r.radius = 12 + (r.maxRadius - 12) * eased;
    }

    for (const c of this.callouts) {
      if (!c.active) continue;
      c.life += dt;
      if (c.life >= c.maxLife) {
        c.active = false;
        continue;
      }
      c.y += c.vy * dt;
      c.vy *= Math.pow(0.25, dt);
      // Elastic pop-in
      const t = c.life / c.maxLife;
      if (t < 0.16) {
        const p = t / 0.16;
        c.scale = c.isHero ? 0.35 + Math.sin(p * Math.PI * 0.65) * 0.88 : 0.7 + p * 0.35;
      } else {
        c.scale += (1 - c.scale) * Math.min(1, dt * 10);
      }
    }
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Subtle micro camera shake
    if (this.shakeTime > 0 && this.shakeMag > 0) {
      const decay = this.shakeTime / 0.24;
      const ox = (Math.random() - 0.5) * 2 * this.shakeMag * decay;
      const oy = (Math.random() - 0.5) * 2 * this.shakeMag * decay;
      ctx.translate(ox, oy);
    }

    this.drawBackdrop(ctx);

    const bounds = this.getArenaBounds();
    this.drawShadows(ctx, bounds.bottom);

    // Subtle courtyard rim guide when playing
    if (this.phase === 'PLAYING') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 240, 195, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bounds.left, bounds.bottom);
      ctx.lineTo(bounds.right, bounds.bottom);
      ctx.stroke();
      ctx.restore();
    }

    // Ripples behind balls
    for (const r of this.ripples) {
      if (!r.active) continue;
      const alpha = Math.max(0, 1 - r.life / r.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 4 * alpha + 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Balls (draw non-target first, target last so target stays crystal clear on top!)
    const sorted = [...this.balls].sort((a, b) => {
      const aTarget = a.kind === 'number' && a.value === this.targetNumber ? 1 : 0;
      const bTarget = b.kind === 'number' && b.value === this.targetNumber ? 1 : 0;
      return aTarget - bTarget;
    });

    for (const b of sorted) {
      this.drawBall(ctx, b);
    }

    // Particles
    for (const p of this.particles) {
      if (!p.active) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.color;
      if (p.shape === 'diamond') {
        const s = p.size;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.72, 0);
        ctx.lineTo(0, s);
        ctx.lineTo(-s * 0.72, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Floating Kurdish praise callouts ("دەست خۆش!")
    for (const c of this.callouts) {
      if (!c.active) continue;
      const t = c.life / c.maxLife;
      const alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(c.x, c.y);
      ctx.scale(c.scale, c.scale);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const mainSize = c.isHero ? (this.width < 640 ? 34 : 44) : 22;
      ctx.font = `900 ${mainSize}px "Vazirmatn", system-ui, sans-serif`;
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.lineWidth = c.isHero ? 9 : 6;
      ctx.strokeStyle = c.isHero ? '#2a1a0e' : '#2a0d0d';
      ctx.strokeText(c.text, 0, 0);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, 0, 0);

      if (c.subText) {
        ctx.font = `800 ${this.width < 640 ? 16 : 19}px "Bricolage Grotesque", "Vazirmatn", sans-serif`;
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#1f160c';
        ctx.strokeText(c.subText, 0, mainSize * 0.72);
        ctx.fillStyle = '#ffd24c';
        ctx.fillText(c.subText, 0, mainSize * 0.72);
      }

      ctx.restore();
    }

    ctx.restore();
  }

  private drawBackdrop(ctx: CanvasRenderingContext2D): void {
    const useSunset = this.phase !== 'TITLE' && this.round >= 3;
    const img = useSunset ? this.sunsetImg : this.dayImg;
    const loaded = useSunset ? this.sunsetLoaded : this.dayLoaded;

    if (loaded) {
      const iw = img.naturalWidth || 16;
      const ih = img.naturalHeight || 9;
      const scale = Math.max(this.width / iw, this.height / ih) * (this.phase === 'TITLE' ? 1.04 : 1.01);
      const dw = iw * scale;
      const dh = ih * scale;
      const panOffset = this.phase === 'TITLE' ? Math.sin(this.panTime * 0.25) * 14 : 0;
      const dx = (this.width - dw) * 0.5 + panOffset;
      const dy = (this.height - dh) * 0.5;
      ctx.drawImage(img, dx, dy, dw, dh);
    } else {
      // Rich fallback Zagros daylight gradient
      const grad = ctx.createLinearGradient(0, 0, 0, this.height);
      if (useSunset) {
        grad.addColorStop(0, '#1c2b4a');
        grad.addColorStop(0.55, '#d98a4e');
        grad.addColorStop(1, '#4a3525');
      } else {
        grad.addColorStop(0, '#187c99');
        grad.addColorStop(0.55, '#f4ebd4');
        grad.addColorStop(1, '#c99f6b');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // Soft top vignette purely for clean top-HUD readability
    const topScrim = ctx.createLinearGradient(0, 0, 0, 120);
    topScrim.addColorStop(0, useSunset ? 'rgba(12, 16, 32, 0.52)' : 'rgba(11, 45, 60, 0.36)');
    topScrim.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = topScrim;
    ctx.fillRect(0, 0, this.width, 120);

    // Subtle atmospheric calm overlay on Title Screen only for crisp lockup legibility
    if (this.phase === 'TITLE') {
      const titleScrim = ctx.createRadialGradient(
        this.width * 0.5,
        this.height * 0.34,
        20,
        this.width * 0.5,
        this.height * 0.36,
        Math.max(this.width, this.height) * 0.55
      );
      titleScrim.addColorStop(0, 'rgba(11, 40, 54, 0.38)');
      titleScrim.addColorStop(1, 'rgba(11, 40, 54, 0.12)');
      ctx.fillStyle = titleScrim;
      ctx.fillRect(0, 0, this.width, this.height);
    }
  }

  private drawShadows(ctx: CanvasRenderingContext2D, floorY: number): void {
    for (const b of this.balls) {
      const heightAbove = Math.max(0, floorY - (b.y + b.radius));
      const factor = Math.max(0.24, 1 - heightAbove / (this.height * 0.65));
      const rx = b.radius * (0.85 * factor + 0.25);
      const ry = Math.max(4, b.radius * 0.18 * factor);
      ctx.save();
      ctx.fillStyle = `rgba(38, 22, 10, ${0.34 * factor})`;
      ctx.beginPath();
      ctx.ellipse(b.x, floorY + 2, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawBall(ctx: CanvasRenderingContext2D, b: BallEntity): void {
    const isTarget =
      this.phase === 'PLAYING' && b.kind === 'number' && b.value === this.targetNumber;
    const showHintRing =
      isTarget && (this.mode === 'easy' || this.idleTimer >= 2.0);

    ctx.save();
    ctx.translate(b.x, b.y);

    // Golden breathing halo around next target ball (easy mode or idle hint)
    if (showHintRing) {
      const pulse = 1 + Math.sin(b.pulsePhase * 1.4) * 0.12;
      ctx.save();
      ctx.strokeStyle = '#ffd54f';
      ctx.lineWidth = 5;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius * 1.18 * pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fff9e6';
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius * 1.3 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Bonus golden Kurdish sun rays
    if (b.kind === 'bonus') {
      ctx.save();
      ctx.rotate(b.angle * 0.8);
      ctx.fillStyle = '#ffe066';
      ctx.globalAlpha = 0.72;
      const spikes = 10;
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const rad = i % 2 === 0 ? b.radius * 1.36 : b.radius * 1.04;
        const a = (i * Math.PI) / spikes;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Hazard wobble telegraph
    const hazardWobble = b.kind === 'hazard' ? Math.sin(b.pulsePhase * 2.2) * 0.08 : 0;
    ctx.scale(b.scaleX * b.spawnScale, b.scaleY * b.spawnScale);
    ctx.rotate(hazardWobble);

    // Clip to outer ball circle
    ctx.beginPath();
    ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
    ctx.save();
    ctx.clip();

    // Rich painted ceramic sphere base
    const grad = ctx.createRadialGradient(
      -b.radius * 0.32,
      -b.radius * 0.36,
      b.radius * 0.1,
      0,
      0,
      b.radius * 1.05
    );
    if (b.hitFlash > 0) {
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(1, b.color);
    } else if (b.kind === 'hazard') {
      grad.addColorStop(0, '#5a4d49');
      grad.addColorStop(0.55, '#2f2725');
      grad.addColorStop(1, '#171312');
    } else if (b.kind === 'bonus') {
      grad.addColorStop(0, '#fff7c2');
      grad.addColorStop(0.55, '#f5b700');
      grad.addColorStop(1, '#c97200');
    } else {
      grad.addColorStop(0, this.lightenHex(b.color, 34));
      grad.addColorStop(0.62, b.color);
      grad.addColorStop(1, this.darkenHex(b.color, 36));
    }
    ctx.fillStyle = grad;
    ctx.fillRect(-b.radius, -b.radius, b.radius * 2, b.radius * 2);

    // Decorative rotating equatorial Kurdish diamond band
    if (b.kind === 'number') {
      ctx.save();
      ctx.rotate(b.angle * 0.45);
      ctx.strokeStyle = b.accent;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius * 0.86, 0, Math.PI * 2);
      ctx.stroke();

      // Tiny kilim diamonds along the outer ring
      ctx.fillStyle = b.accent;
      ctx.globalAlpha = 0.72;
      for (let k = 0; k < 8; k++) {
        const ka = (k * Math.PI) / 4;
        const dx = Math.cos(ka) * (b.radius * 0.86);
        const dy = Math.sin(ka) * (b.radius * 0.86);
        ctx.save();
        ctx.translate(dx, dy);
        ctx.rotate(ka);
        ctx.beginPath();
        ctx.moveTo(0, -4);
        ctx.lineTo(3, 0);
        ctx.lineTo(0, 4);
        ctx.lineTo(-3, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    } else if (b.kind === 'hazard') {
      // Jagged crimson cracks
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(-b.radius * 0.8, -b.radius * 0.3);
      ctx.lineTo(-b.radius * 0.2, -b.radius * 0.05);
      ctx.lineTo(b.radius * 0.3, -b.radius * 0.5);
      ctx.lineTo(b.radius * 0.8, -b.radius * 0.2);
      ctx.moveTo(-b.radius * 0.5, b.radius * 0.75);
      ctx.lineTo(b.radius * 0.1, b.radius * 0.25);
      ctx.lineTo(b.radius * 0.7, b.radius * 0.55);
      ctx.stroke();
    }

    // Center high-contrast ivory medallion for billiard-crisp legibility
    if (b.kind === 'number') {
      ctx.fillStyle = '#fff9ee';
      ctx.beginPath();
      ctx.arc(0, 0, b.radius * 0.58, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(30, 20, 12, 0.16)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Specular ceramic sheen
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.beginPath();
    ctx.ellipse(-b.radius * 0.32, -b.radius * 0.42, b.radius * 0.34, b.radius * 0.17, -0.58, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore(); // End clip

    // Crisp outer rim stroke
    ctx.strokeStyle = b.kind === 'hazard' ? '#ef4444' : '#24180e';
    ctx.lineWidth = b.kind === 'hazard' ? 3.5 : 3;
    ctx.beginPath();
    ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp numeral / emblem
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (b.kind === 'number') {
      const label = formatGameNumber(b.value, this.digitStyle);
      const fontSize = Math.floor(b.radius * (label.length >= 2 ? 0.68 : 0.84));
      ctx.font = `900 ${fontSize}px "${this.digitStyle === 'kurdish' ? 'Vazirmatn' : 'Bricolage Grotesque'}", "Vazirmatn", sans-serif`;
      ctx.fillStyle = '#1b1612';
      ctx.fillText(label, 0, this.digitStyle === 'kurdish' ? 2 : 1.5);
    } else if (b.kind === 'hazard') {
      ctx.font = `900 ${Math.floor(b.radius * 0.92)}px "Bricolage Grotesque", sans-serif`;
      ctx.fillStyle = '#ff6b6b';
      ctx.fillText('×', 0, 1);
    } else {
      ctx.font = `900 ${Math.floor(b.radius * 0.88)}px "Vazirmatn", sans-serif`;
      ctx.fillStyle = '#3b2000';
      ctx.fillText('★', 0, 2);
    }

    ctx.restore();
  }

  private lightenHex(hex: string, amt: number): string {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    const r = Math.min(255, ((num >> 16) & 255) + amt);
    const g = Math.min(255, ((num >> 8) & 255) + amt);
    const bl = Math.min(255, (num & 255) + amt);
    return `rgb(${r},${g},${bl})`;
  }

  private darkenHex(hex: string, amt: number): string {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    const r = Math.max(0, ((num >> 16) & 255) - amt);
    const g = Math.max(0, ((num >> 8) & 255) - amt);
    const bl = Math.max(0, (num & 255) - amt);
    return `rgb(${r},${g},${bl})`;
  }

  private emitHud(): void {
    this.onHud({
      phase: this.phase,
      mode: this.mode,
      digitStyle: this.digitStyle,
      score: this.score,
      bestScore: this.bestScore,
      round: this.round,
      targetNumber: this.targetNumber,
      roundTotal: this.roundTotal,
      combo: this.combo,
      maxCombo: this.maxCombo,
      hearts: this.hearts,
      maxHearts: this.maxHearts,
      timeLeft: this.timeLeft,
      roundDuration: this.roundDuration,
      muted: this.audio.isMuted(),
      voiceReady: this.audio.isReady(),
      voiceError: this.audio.getError(),
      lastPraise: this.lastPraise,
      lastPraiseId: this.lastPraiseId,
      lastRoundSummary: this.lastRoundSummary,
      totalDestXosh: this.totalDestXosh,
      isNewBest: this.isNewBest,
    });
  }
}

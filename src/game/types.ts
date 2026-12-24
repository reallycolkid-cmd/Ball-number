export type GamePhase = 'TITLE' | 'PLAYING' | 'PAUSED' | 'ROUND_CLEAR' | 'GAME_OVER';

export type GameMode = 'easy' | 'arcade';

export type DigitStyle = 'latin' | 'kurdish';

export type VoiceClipId =
  | 'dest_xosh'
  | 'dest_xosh_bravo'
  | 'dest_xosh_biji'
  | 'dest_xosh_zor'
  | 'dest_xosh_round'
  | 'wrong_try';

export type BallKind = 'number' | 'hazard' | 'bonus';

export interface BallEntity {
  id: number;
  kind: BallKind;
  value: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  accent: string;
  angle: number;
  vAngle: number;
  scaleX: number;
  scaleY: number;
  squashVel: number;
  pulsePhase: number;
  life: number;
  maxLife: number;
  hitFlash: number;
  spawnScale: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  shape: 'circle' | 'diamond' | 'ring';
  angle: number;
  spin: number;
}

export interface FloatingCallout {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  subText: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
  isHero: boolean;
}

export interface RingRipple {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface RoundSummary {
  round: number;
  roundPoints: number;
  maxCombo: number;
  timeBonus: number;
  bonusBallsCaught: number;
  tappedCount: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  digitStyle: DigitStyle;
  score: number;
  bestScore: number;
  round: number;
  targetNumber: number;
  roundTotal: number;
  combo: number;
  maxCombo: number;
  hearts: number;
  maxHearts: number;
  timeLeft: number;
  roundDuration: number;
  muted: boolean;
  voiceReady: boolean;
  voiceError: string | null;
  lastPraise: string;
  lastPraiseId: number;
  lastRoundSummary: RoundSummary | null;
  totalDestXosh: number;
  isNewBest: boolean;
}

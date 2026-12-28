import type { ItemKind } from "./items";
export type ObstacleKind = "candy" | "mushroom" | "cloud" | "crystal" | "waffle" | "flower" | "toy" | "castle";
export interface BonusStar {
  y: number;
  collected: boolean;
}

export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  baseCenterY: number;
  baseGapHeight: number;
  age: number;
  x: number; // logical-space left edge
  gapCenterY: number;
  gapHeight: number;
  passed: boolean;
  star: BonusStar | null;
  item: { kind: ItemKind; collected: boolean } | null;
  hue: number; // per-obstacle color, so a run of pillars doesn't look monotone
}

export interface PlayerState {
  y: number;
  vy: number;
  rotation: number;
  alive: boolean;
}

export interface UISnapshot {
  practice: ReturnType<import('./practice').FlightPractice['snapshot']> | null;
  status: "playing" | "paused" | "dead" | "won";
  score: number;
  bestScore: number;
  finalScore: number | null;
  stars: number;
  shieldTime: number;
  magnetTime: number;
  doubleTime: number;
  slowTime: number;
  hearts: number;
  stage: number;
  stageCleared: number;
  journeyPhase: import('./stages').JourneyPhase;
  phaseTime: number;
  lastStageScore: number;
  /** Whole seconds left before the flight goes on after a pause; 0 when it is running. */
  resumeIn: number;
  /** True from 계속하기 until the first tap after the countdown: the flight is still held. */
  awaitingTap: boolean;
}

export interface PickupFx { x: number; y: number; text: string; color: string; life: number }

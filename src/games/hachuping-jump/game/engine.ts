import { advanceJourneyPhase, createJourney, finishStage, GATES_PER_STAGE, stageProgress, STAGES, STAGE_BONUS } from "./stages";
import {
  FLAP_IMPULSE,
  GRAVITY,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  MAX_DT,
  MAX_FALL_SPEED,
  PIPE_WIDTH,
  ROTATION_MAX,
  ROTATION_MIN,
  ROTATION_PER_VELOCITY,
  ROTATION_SMOOTHING,
  SPAWN_INTERVAL_DISTANCE,
  UI_PUBLISH_INTERVAL,
} from "./constants";
import { advanceRewards, createRewards, resolveRewards } from "./rewards";
import { FlapInputController } from "./input";
import { advanceObstacles, createObstacle } from "./obstacles";
import { computeLetterboxTransform, renderJump, type LetterboxTransform } from "./renderer";
import { createUIStore } from "./uiStore";
import { FlightPractice } from './practice';
import { GROUND_Y, PLAYER_RADIUS } from './constants';
import type { Obstacle, PlayerState, UISnapshot } from "./types";
import { clamp, lerp } from "../../../utils/math";
import { prefersReducedMotion } from "../../../shared/kit/settings";

const FLAP_FX_DECAY_PER_SEC = 2.5;
/** Seconds the flight stays frozen after "계속하기", so the player is ready before gravity returns. */
export const RESUME_COUNTDOWN = 3;

export class JumpEngine {
  readonly uiStore = createUIStore();

  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private input: FlapInputController;
  private playerImage: HTMLImageElement;
  private worldImage: HTMLImageElement;
  private reducedMotion: boolean;
  private transform: LetterboxTransform = computeLetterboxTransform(1, 1);

  private player: PlayerState = { y: LOGICAL_HEIGHT / 2, vy: 0, rotation: 0, alive: true };
  private obstacles: Obstacle[] = [];
  private rewards = createRewards();
  private spawnSequence = 0;
  private distanceScrolled = 0;
  private journey = createJourney();
  private previousCenter = 320;
  private spawnCounter = 0;
  private flapFx = 0;
  private stageScoreStart = 0;
  private lastStageScore = 0;

  private rafId: number | null = null;
  private lastTime: number | null = null;
  private uiTimer = 0;
  private wasAlive = true;
  private paused = false;
  private resumeTime = 0;
  /** After the countdown the flight still holds until the first tap, so nobody drops before their hand is back. */
  private awaitingTap = false;
  private practice: FlightPractice | null;
  private bestScoreAtStart: number;
  private onDeath: (finalScore: number, cleared: boolean, stage: number) => void;

  constructor(
    canvas: HTMLCanvasElement,
    characterImageUrl: string,
    bestScore: number,
    onDeath: (finalScore: number, cleared: boolean, stage: number) => void,
    practice = false,
    /** Start from a world already reached (0-based), instead of the first one. */
    startStage = 0,
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");
    this.ctx = ctx;

    this.input = new FlapInputController(canvas);
    this.practice = practice ? new FlightPractice() : null;
    this.bestScoreAtStart = bestScore;
    this.onDeath = onDeath;
    const stage = Math.max(0, Math.min(STAGES.length - 1, Math.floor(startStage)));
    this.journey.stage = stage;
    this.rewards.gates = stage * GATES_PER_STAGE; // gates count across the journey

    this.playerImage = new Image();
    this.playerImage.src = characterImageUrl;
    this.worldImage = new Image();
    this.worldImage.src = '/art/jump/floating-islands.jpg';
    this.reducedMotion = prefersReducedMotion();

    if (import.meta.env.DEV) {
      (window as unknown as { __jumpEngine: JumpEngine }).__jumpEngine = this;
    }

    this.uiStore.publish(this.buildSnapshot());
  }

  resize(width: number, height: number, dpr: number): void {
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.transform = computeLetterboxTransform(width, height);
    this.draw();
  }

  start(): void {
    if (this.rafId !== null) return;
    this.lastTime = null;
    const loop = (now: number): void => {
      this.rafId = requestAnimationFrame(loop);
      this.tick(now);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.input.destroy();
    if (import.meta.env.DEV && (window as unknown as { __jumpEngine?: JumpEngine }).__jumpEngine === this) {
      delete (window as unknown as { __jumpEngine?: JumpEngine }).__jumpEngine;
    }
  }

  pause(): void {
    if (this.paused || !this.player.alive || this.journey.completed) return;
    this.paused = true;
    this.input.reset();
    this.uiStore.publish(this.buildSnapshot());
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    // Only mid-flight: the intro and checkpoint cards already hold the flight, and practice has nothing to lose.
    this.awaitingTap = !this.practice && this.journey.phase === 'playing';
    this.resumeTime = this.awaitingTap ? RESUME_COUNTDOWN : 0;
    this.lastTime = null;
    this.input.reset();
    this.uiStore.publish(this.buildSnapshot());
  }

  togglePause(): void {
    if (this.paused) this.resume();
    else this.pause();
  }

  flap(): void { if (!this.paused) this.input.requestFlap(); }

  private tick(now: number): void {
    if (this.lastTime === null) this.lastTime = now;
    let dt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    dt = Math.min(dt, MAX_DT);

    if (this.paused) return;

    if (this.resumeTime > 0) {
      const shown = Math.ceil(this.resumeTime);
      this.resumeTime = Math.max(0, this.resumeTime - dt);
      this.input.reset(); // a tap during the countdown must not fire when it ends
      if (Math.ceil(this.resumeTime) !== shown) this.uiStore.publish(this.buildSnapshot());
      return;
    }
    if (this.awaitingTap) {
      if (!this.input.hasFlap()) return;
      this.awaitingTap = false;
      // The tap only lets go. A full flap here would hit a pillar just above, and the old fall speed one just below.
      this.input.reset();
      this.player.vy = Math.min(this.player.vy, 0);
      this.uiStore.publish(this.buildSnapshot());
    }

    if (this.practice) {
      const flap = this.input.consumeFlap();
      this.practice.update(dt, flap);
      if (this.practice.started) this.stepPhysics(dt, flap);
      if (this.player.y < PLAYER_RADIUS || this.player.y > GROUND_Y - PLAYER_RADIUS) {
        this.player.y = LOGICAL_HEIGHT / 2;
        this.player.vy = 0;
        this.player.rotation = 0;
        this.practice.resetFlight();
      }
      this.flapFx = Math.max(0, this.flapFx - dt * FLAP_FX_DECAY_PER_SEC);
      this.draw();
      this.uiTimer -= dt;
      if (flap || this.uiTimer <= 0) {
        this.uiTimer = UI_PUBLISH_INTERVAL;
        this.uiStore.publish(this.buildSnapshot());
      }
      return;
    }

    if (this.player.alive && !this.journey.completed) {
      if (this.journey.phase === 'playing') {
        advanceRewards(this.rewards, dt);
        this.stepPhysics(dt);
        this.stepWorld(dt);
        this.resolveScoringAndCollisions();
        this.stepStage();
      } else {
        this.stepTransition(dt);
      }
    }

    this.flapFx = Math.max(0, this.flapFx - dt * FLAP_FX_DECAY_PER_SEC);

    if (this.wasAlive && !this.player.alive) {
      this.wasAlive = false;
      this.onDeath(this.rewards.score, false, this.journey.stage);
      this.uiStore.publish(this.buildSnapshot());
    }

    this.draw();

    this.uiTimer -= dt;
    if (this.uiTimer <= 0) {
      this.uiTimer = UI_PUBLISH_INTERVAL;
      this.uiStore.publish(this.buildSnapshot());
    }
  }

  private draw(): void {
    renderJump(
      this.ctx,
      this.transform,
      this.obstacles,
      this.player,
      this.playerImage,
      this.distanceScrolled,
      this.flapFx,
      this.rewards,
      this.journey,
      this.worldImage,
      this.reducedMotion,
    );
  }

  private stepPhysics(dt: number, flapped = this.input.consumeFlap()): void {
    if (flapped) {
      this.player.vy = FLAP_IMPULSE;
      this.player.rotation = ROTATION_MIN;
      this.flapFx = 1;
    } else {
      this.player.vy = Math.min(this.player.vy + GRAVITY * dt, MAX_FALL_SPEED);
      const target = clamp(this.player.vy * ROTATION_PER_VELOCITY, ROTATION_MIN, ROTATION_MAX);
      this.player.rotation = lerp(this.player.rotation, target, 1 - Math.exp(-ROTATION_SMOOTHING * dt));
    }
    this.player.y += this.player.vy * dt;
  }

  private stepWorld(dt: number): void {
    const worldDt = dt * (this.rewards.slowTime > 0 ? 0.6 : 1);
    const stage = STAGES[this.journey.stage];
    const dx = lerp(stage.speedStart, stage.speedEnd, stageProgress(this.journey)) * worldDt;
    this.distanceScrolled += dx;
    this.obstacles = advanceObstacles(this.obstacles, dx, worldDt);

    this.spawnCounter += dx;
    if (this.spawnCounter >= SPAWN_INTERVAL_DISTANCE && this.journey.spawned < GATES_PER_STAGE) {
      this.spawnCounter -= SPAWN_INTERVAL_DISTANCE;
      const gapProgress = this.journey.spawned / Math.max(1, GATES_PER_STAGE - 1);
      const gap = lerp(stage.gapStart, stage.gapEnd, gapProgress);
      const obstacle = createObstacle(LOGICAL_WIDTH + PIPE_WIDTH, gap, ++this.spawnSequence, stage.kinds[this.journey.spawned % stage.kinds.length], this.previousCenter);
      this.previousCenter = obstacle.baseCenterY;
      this.obstacles.push(obstacle);
      this.journey.spawned++;
    }
  }

  private resolveScoringAndCollisions(): void {
    resolveRewards(this.player, this.obstacles, this.rewards);
  }

  private stepStage(): void {
    if (!this.player.alive) return;
    this.journey.cleared = this.rewards.gates - this.journey.stage * GATES_PER_STAGE;
    if (!finishStage(this.journey)) return;
    this.rewards.score += STAGE_BONUS;
    this.lastStageScore = this.rewards.score - this.stageScoreStart;
    this.input.reset();
    this.uiStore.publish(this.buildSnapshot());
  }

  private stepTransition(dt: number): void {
    this.input.reset();
    const transition = advanceJourneyPhase(this.journey, dt);
    if (transition === 'next') {
      this.stageScoreStart = this.rewards.score;
      this.obstacles = [];
      this.spawnCounter = 0;
      this.previousCenter = 320;
      this.player.y = 320;
      this.player.vy = 0;
      this.player.rotation = 0;
      this.rewards.shieldTime = Math.max(this.rewards.shieldTime, 3);
    } else if (transition === 'complete') {
      this.uiStore.publish(this.buildSnapshot());
      this.onDeath(this.rewards.score, true, this.journey.stage);
      return;
    }
    if (transition !== 'none') this.uiStore.publish(this.buildSnapshot());
  }

  private buildSnapshot(): UISnapshot {
    return {
      practice: this.practice?.snapshot() ?? null,
      status: this.journey.completed ? "won" : !this.player.alive ? "dead" : this.paused ? "paused" : "playing",
      score: this.rewards.score,
      stars: this.rewards.stars,
      shieldTime: this.rewards.shieldTime,
      magnetTime: this.rewards.magnetTime,
      doubleTime: this.rewards.doubleTime,
      slowTime: this.rewards.slowTime,
      hearts: this.rewards.hearts,
      stage: this.journey.stage,
      stageCleared: this.journey.cleared,
      journeyPhase: this.journey.phase,
      phaseTime: this.journey.phaseTime,
      lastStageScore: this.lastStageScore,
      resumeIn: Math.ceil(this.resumeTime),
      awaitingTap: this.awaitingTap,
      bestScore: Math.max(this.bestScoreAtStart, this.rewards.score),
      finalScore: this.player.alive && !this.journey.completed ? null : this.rewards.score,
    };
  }
}

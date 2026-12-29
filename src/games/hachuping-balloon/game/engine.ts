import {
  BALLOONS_PER_WAVE_MAX,
  BALLOONS_PER_WAVE_START,
  FREE_BALLOONS_PER_WAVE,
  GAME_DURATION_SECONDS,
  MAX_DT,
  POP_EFFECT_LIFETIME,
  RAMP_INTERVAL_MAX,
  RAMP_INTERVAL_MIN,
  RAMP_TICKS_PER_WAVE_BUMP,
  RISE_SPEED_INCREMENT_MAX,
  RISE_SPEED_INCREMENT_MIN,
  RISE_SPEED_MAX,
  RISE_SPEED_START,
  SPAWN_INTERVAL_JITTER_MAX,
  SPAWN_INTERVAL_JITTER_MIN,
  SPAWN_INTERVAL_MIN,
  SPAWN_INTERVAL_SHRINK_MAX,
  SPAWN_INTERVAL_SHRINK_MIN,
  SPAWN_INTERVAL_START,
  UI_PUBLISH_INTERVAL,
} from "./constants";
import { advanceBalloons, findBalloonsAtPoint, spawnBalloon } from "./balloons";
import { computeLetterboxTransform, renderBalloons, toLogical, type LetterboxTransform } from "./renderer";
import { PopSoundPlayer } from "./sound";
import { createUIStore } from "./uiStore";
import type { Balloon, PopEffect, UISnapshot } from "./types";
import { randInt, randRange } from "../../../utils/math";
import { prefersReducedMotion } from "../../../shared/kit/settings";

export class BalloonEngine {
  readonly uiStore = createUIStore();

  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private mascotImage: HTMLImageElement;
  private popSound = new PopSoundPlayer();
  private transform: LetterboxTransform = computeLetterboxTransform(1, 1);

  private balloons: Balloon[] = [];
  private popEffects: PopEffect[] = [];
  private score = 0;
  private riseSpeed = RISE_SPEED_START;
  private spawnInterval = SPAWN_INTERVAL_START;
  private balloonsPerWave = BALLOONS_PER_WAVE_START;
  private spawnTimer = SPAWN_INTERVAL_START;
  private rampTimer = randRange(RAMP_INTERVAL_MIN, RAMP_INTERVAL_MAX);
  private rampTickCount = 0;
  private decorTime = 0;

  private rafId: number | null = null;
  private active = false;
  private lastTime: number | null = null;
  private uiTimer = 0;
  private paused = false;
  private ended = false;
  private timeRemaining = GAME_DURATION_SECONDS;
  private bestScoreAtStart: number;
  /** 자유 놀이: goes on at the same gentle pace until finish(). */
  private free: boolean;
  private muted = false;
  private keyboardPoint: { x: number; y: number } | null = null;

  constructor(canvas: HTMLCanvasElement, characterImageUrl: string, bestScore: number, free = false) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");
    this.ctx = ctx;

    this.bestScoreAtStart = bestScore;
    this.free = free;
    if (free) this.balloonsPerWave = FREE_BALLOONS_PER_WAVE;

    this.mascotImage = new Image();
    this.mascotImage.src = characterImageUrl;

    if (import.meta.env.DEV) {
      (window as unknown as { __balloonEngine: BalloonEngine }).__balloonEngine = this;
    }

    this.uiStore.publish(this.buildSnapshot());
  }

  resize(width: number, height: number, dpr: number): void {
    const oldWidth = this.transform.viewportWidth / this.transform.scale;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.transform = computeLetterboxTransform(width, height);
    const newWidth = width / this.transform.scale;
    for (const balloon of this.balloons) {
      const padding = balloon.radius + 30;
      balloon.baseX = Math.max(padding, Math.min(newWidth - padding, balloon.baseX / oldWidth * newWidth));
      balloon.x = balloon.baseX;
    }
    if (this.keyboardPoint) {
      this.keyboardPoint.x = Math.min(width, this.keyboardPoint.x);
      this.keyboardPoint.y = Math.min(height, this.keyboardPoint.y);
    }
    // Resizing wipes the canvas, and no frame is coming while the loop rests.
    if (this.paused || this.ended) this.draw();
  }

  start(): void {
    if (this.active) return;
    this.active = true;
    this.lastTime = null;
    this.wake();
  }

  /** Runs the loop again if it was resting. */
  private wake(): void {
    if (this.active && this.rafId === null) this.rafId = requestAnimationFrame(this.loop);
  }

  private loop = (now: number): void => {
    this.rafId = null;
    this.tick(now);
    // Paused, or over with the last pop faded: nothing moves behind the dialog, so stop drawing.
    if (!this.paused && !(this.ended && this.popEffects.length === 0)) this.wake();
  };

  stop(): void {
    this.active = false;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.popSound.destroy();
  }

  pause(): void {
    if (this.paused || this.ended) return;
    this.paused = true;
    this.uiStore.publish(this.buildSnapshot());
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.lastTime = null;
    this.uiStore.publish(this.buildSnapshot());
    this.wake();
  }

  /** 그만 놀기: ends free play, also while paused. A timed round only ends with its clock. */
  finish(): void {
    if (!this.free || this.ended) return;
    this.ended = true;
    this.paused = false;
    this.uiStore.publish(this.buildSnapshot());
    this.wake();
  }

  togglePause(): void {
    if (this.paused) this.resume();
    else this.pause();
  }

  setMuted(muted: boolean): void { this.muted = muted; }

  handleKey(key: string): void {
    if (this.paused || this.ended) return;
    const w = this.transform.viewportWidth, h = this.transform.viewportHeight;
    this.keyboardPoint ??= { x: w / 2, y: h / 2 };
    const p = this.keyboardPoint;
    if (key === "ArrowLeft") p.x = Math.max(0, p.x - 28);
    if (key === "ArrowRight") p.x = Math.min(w, p.x + 28);
    if (key === "ArrowUp") p.y = Math.max(0, p.y - 28);
    if (key === "ArrowDown") p.y = Math.min(h, p.y + 28);
    if (key === " " || key === "Enter") this.handleScreenTap(p.x, p.y);
  }

  /** Pops every balloon under a tap/click, given in canvas CSS-pixel coordinates. */
  handleScreenTap(screenX: number, screenY: number): void {
    if (this.paused || this.ended) return;
    const { x, y } = toLogical(this.transform, screenX, screenY);
    const hit = findBalloonsAtPoint(this.balloons, x, y);
    if (hit.length === 0) return;

    const hitIds = new Set(hit.map((b) => b.id));
    this.balloons = this.balloons.filter((b) => !hitIds.has(b.id));
    for (const b of hit) {
      this.popEffects.push({ x: b.x, y: b.y, hue: b.hue, age: 0 });
      this.score += 1;
    }
    if (!this.muted) this.popSound.playPop(randRange(0.9, 1.15));
    this.uiStore.publish(this.buildSnapshot());
  }

  private tick(now: number): void {
    if (this.lastTime === null) this.lastTime = now;
    let dt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    dt = Math.min(dt, MAX_DT);

    if (this.paused) return;

    this.decorTime += dt;

    if (!this.ended) {
      if (!this.free) this.timeRemaining -= dt;
      if (this.timeRemaining <= 0) {
        this.timeRemaining = 0;
        this.ended = true;
        this.uiStore.publish(this.buildSnapshot());
      } else {
        this.stepWorld(dt);
        if (!this.free) this.stepDifficulty(dt);
      }
    }
    this.advancePopEffects(dt);
    this.draw();

    this.uiTimer -= dt;
    if (this.uiTimer <= 0) {
      this.uiTimer = UI_PUBLISH_INTERVAL;
      this.uiStore.publish(this.buildSnapshot());
    }
  }

  private draw(): void {
    const reducedMotion = prefersReducedMotion();
    renderBalloons(this.ctx, this.transform, this.balloons, this.popEffects, this.mascotImage, reducedMotion ? 0 : this.decorTime, reducedMotion);
    if (this.keyboardPoint) {
      const { x, y } = this.keyboardPoint;
      this.ctx.strokeStyle = "#183b56"; this.ctx.lineWidth = 3;
      this.ctx.beginPath(); this.ctx.arc(x, y, 15, 0, Math.PI * 2); this.ctx.stroke();
      this.ctx.beginPath(); this.ctx.moveTo(x - 22, y); this.ctx.lineTo(x + 22, y);
      this.ctx.moveTo(x, y - 22); this.ctx.lineTo(x, y + 22); this.ctx.stroke();
    }
  }

  private stepWorld(dt: number): void {
    this.balloons = advanceBalloons(this.balloons, dt);

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = this.spawnInterval * randRange(SPAWN_INTERVAL_JITTER_MIN, SPAWN_INTERVAL_JITTER_MAX);
      // The same number of balloons on every screen: a wide desktop spreads them out but never offers
      // more to pop, so scores stay comparable across phones, tablets and rotated screens.
      const count = randInt(1, this.balloonsPerWave);
      for (let i = 0; i < count; i++) this.balloons.push(spawnBalloon(this.riseSpeed, this.transform.viewportWidth / this.transform.scale));
    }
  }

  private advancePopEffects(dt: number): void {
    for (const effect of this.popEffects) effect.age += dt;
    this.popEffects = this.popEffects.filter((effect) => effect.age < POP_EFFECT_LIFETIME);
  }

  private stepDifficulty(dt: number): void {
    this.rampTimer -= dt;
    if (this.rampTimer > 0) return;
    this.rampTimer = randRange(RAMP_INTERVAL_MIN, RAMP_INTERVAL_MAX);
    this.riseSpeed = Math.min(
      RISE_SPEED_MAX,
      this.riseSpeed + randRange(RISE_SPEED_INCREMENT_MIN, RISE_SPEED_INCREMENT_MAX),
    );
    this.spawnInterval = Math.max(
      SPAWN_INTERVAL_MIN,
      this.spawnInterval - randRange(SPAWN_INTERVAL_SHRINK_MIN, SPAWN_INTERVAL_SHRINK_MAX),
    );
    this.rampTickCount += 1;
    if (this.rampTickCount % RAMP_TICKS_PER_WAVE_BUMP === 0) {
      this.balloonsPerWave = Math.min(BALLOONS_PER_WAVE_MAX, this.balloonsPerWave + 1);
    }
  }

  private buildSnapshot(): UISnapshot {
    return {
      status: this.ended ? "gameover" : this.paused ? "paused" : "playing",
      score: this.score,
      bestScore: Math.max(this.bestScoreAtStart, this.score),
      timeRemaining: this.timeRemaining,
      finalScore: this.ended ? this.score : null,
    };
  }
}

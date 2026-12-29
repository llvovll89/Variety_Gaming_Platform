import { Camera } from "./camera";
import {
  BOOST_MIN_SCORE,
  BASE_SPEED,
  BOOST_DRAIN_PER_SEC,
  LEADERBOARD_SIZE,
  MAX_DT,
  MINIMAP_TRAIL_POINTS,
  SUBSTEP_DT_THRESHOLD,
  UI_PUBLISH_INTERVAL,
} from "./constants";
import { InputController } from "./input";
import { renderWorld } from "./renderer";
import { createUIStore } from "./uiStore";
import { World } from "./world";
import type { RunEnd, UISnapshot } from "./types";
import { lerp, sampleEvenly } from "../../../utils/math";
import { chooseUpgrade, pendingUpgrades, statsFor, xpForLevel, type UpgradeKey } from "./progression";

const BOOST_INTENSITY_SMOOTHING = 10;

export class GameEngine {
  readonly world: World;
  readonly camera = new Camera();
  readonly uiStore = createUIStore();

  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private input: InputController;
  private playerImage: HTMLImageElement;

  private rafId: number | null = null;
  private lastTime: number | null = null;
  private uiTimer = 0;
  private wasPlayerAlive = true;
  private paused = false;
  /** A timed run that reached its limit: the world stops, like a death without dying. */
  private ended = false;
  private timeLimit: number | null;
  private boostIntensity = 0;
  private onDeath: (end: RunEnd) => void;

  constructor(
    canvas: HTMLCanvasElement,
    playerName: string,
    characterImageUrl: string,
    onDeath: (end: RunEnd) => void,
    playerBodyPalette: string[] = [],
    timeLimit: number | null = null,
  ) {
    this.timeLimit = timeLimit;
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");
    this.ctx = ctx;

    this.world = new World(playerName, playerBodyPalette);
    this.input = new InputController(canvas, () => !this.paused && !this.ended && this.world.player.alive);
    this.onDeath = onDeath;

    this.playerImage = new Image();
    if (characterImageUrl) this.playerImage.src = characterImageUrl;

    if (import.meta.env.DEV) {
      (window as unknown as { __engine: GameEngine }).__engine = this;
    }

    this.uiStore.publish(this.buildSnapshot());
  }

  /** Where the touch stick is drawn: it lies over the canvas, so React owns the element. */
  onStick(show: InputController["onStick"]): void {
    this.input.onStick = show;
  }

  resize(width: number, height: number, dpr: number): void {
    this.input.releaseStick();
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.camera.setViewport(width, height);
    // Resizing clears a canvas even while paused.
    renderWorld(this.ctx, this.world, this.camera, this.playerImage, this.boostIntensity);
    this.uiStore.publish(this.buildSnapshot());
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
    if (import.meta.env.DEV && (window as unknown as { __engine?: GameEngine }).__engine === this) {
      delete (window as unknown as { __engine?: GameEngine }).__engine;
    }
  }

  isPaused(): boolean {
    return this.paused;
  }

  pause(): void {
    if (this.paused || !this.world.player.alive || this.ended) return;
    this.paused = true;
    this.input.reset();
    this.uiStore.publish(this.buildSnapshot());
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.lastTime = null; // avoid a giant dt from time spent paused
    this.input.reset();
    this.uiStore.publish(this.buildSnapshot());
  }

  togglePause(): void {
    if (this.paused) this.resume();
    else this.pause();
  }

  upgrade(key: UpgradeKey): void {
    if (this.paused || !this.world.player.alive || this.ended || !chooseUpgrade(this.world.player, key)) return;
    this.uiStore.publish(this.buildSnapshot());
  }

  /** Wired to the on-screen mobile boost button (press-and-hold). */
  setBoosting(value: boolean): void {
    this.input.setButtonBoosting(value);
  }

  private tick(now: number): void {
    if (this.lastTime === null) this.lastTime = now;
    let dt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    dt = Math.min(dt, MAX_DT);

    if (this.paused) return;

    if (this.world.player.alive && !this.ended) {
      const inputState = this.input.getState();
      if (dt > SUBSTEP_DT_THRESHOLD) {
        this.world.update(dt / 2, inputState);
        // A timed run that runs out in the first half ends there, not with a crash after the bell.
        if (this.world.player.alive && !(this.timeLimit !== null && this.world.time >= this.timeLimit)) this.world.update(dt / 2, inputState);
      } else {
        this.world.update(dt, inputState);
      }
    }

    const timeUp = this.timeLimit !== null && this.world.time >= this.timeLimit && this.world.player.alive;
    if (this.wasPlayerAlive && (!this.world.player.alive || timeUp)) {
      this.wasPlayerAlive = false;
      this.ended = timeUp;
      this.input.reset();
      const player = this.world.player;
      this.onDeath({ score: Math.floor(player.score), kills: this.world.playerKills, seconds: Math.min(this.world.time, this.timeLimit ?? Infinity), level: player.level, timedOut: timeUp });
      this.uiStore.publish(this.buildSnapshot());
    }

    if (this.world.player.alive && !this.ended) {
      this.camera.follow(
        this.world.player.head,
        this.world.player.radius,
        dt,
        this.world.player.boosting,
      );
    }

    const boostTarget = this.world.player.alive && !this.ended && this.world.player.boosting ? 1 : 0;
    this.boostIntensity = lerp(
      this.boostIntensity,
      boostTarget,
      1 - Math.exp(-BOOST_INTENSITY_SMOOTHING * dt),
    );

    renderWorld(this.ctx, this.world, this.camera, this.playerImage, this.boostIntensity);

    this.uiTimer -= dt;
    if (this.uiTimer <= 0) {
      this.uiTimer = UI_PUBLISH_INTERVAL;
      this.uiStore.publish(this.buildSnapshot());
    }
  }

  private buildSnapshot(): UISnapshot {
    const player = this.world.player;
    const stats = statsFor(player);
    const aliveSorted = [...this.world.getAliveSnakes()].sort((a, b) => b.score - a.score);
    const over = !player.alive || this.ended;
    const rank = player.alive ? aliveSorted.findIndex((s) => s.id === player.id) + 1 : 0;
    const viewRect = this.camera.getViewRect(0);

    return {
      status: over ? "dead" : this.paused ? "paused" : "playing",
      level: player.level,
      xp: player.xp,
      xpNext: xpForLevel(player.level),
      upgrades: { ...player.upgrades },
      pendingUpgrades: pendingUpgrades(player),
      speed: Math.round(BASE_SPEED * stats.speedMultiplier),
      pickupBonus: stats.pickupBonus,
      boostDrain: BOOST_DRAIN_PER_SEC * stats.drainMultiplier,
      score: Math.floor(player.score),
      rank,
      totalAlive: aliveSorted.length,
      boosting: player.boosting,
      canBoost: !over && player.score > BOOST_MIN_SCORE,
      leaderboard: this.world.getLeaderboard(LEADERBOARD_SIZE).map((s) => ({
        id: s.id,
        name: s.name,
        score: Math.floor(s.score),
        isPlayer: s.isPlayer,
      })),
      minimap: {
        worldSize: this.world.worldSize,
        player: player.alive ? { x: player.head.x, y: player.head.y } : null,
        trails: this.world
          .getAliveSnakes()
          .filter((s) => !s.isPlayer)
          .map((s) => [...sampleEvenly(s.pathHistory, MINIMAP_TRAIL_POINTS), s.head]),
        viewport: {
          x: viewRect.minX,
          y: viewRect.minY,
          w: viewRect.maxX - viewRect.minX,
          h: viewRect.maxY - viewRect.minY,
        },
      },
      finalScore: over ? Math.floor(player.score) : null,
      kills: this.world.playerKills,
      timeLeft: this.timeLimit === null ? null : Math.max(0, this.timeLimit - this.world.time),
      death: this.world.playerDeath ? { ...this.world.playerDeath, position: { ...this.world.playerDeath.position } } : null,
    };
  }
}

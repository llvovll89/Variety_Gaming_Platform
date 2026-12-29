import { drag, grab, type Grip } from "../../hachuping-dodge/survivor/stick";
import { keyOf } from "../../../shared/kit/keys";

export interface InputState {
  angle: number;
  boosting: boolean;
}

type Action = "up" | "down" | "left" | "right" | "boost";
const KEYS: Record<string, Action> = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
  w: "up", s: "down", a: "left", d: "right", " ": "boost",
};

/**
 * Turns mouse, touch and keyboard into one heading + boost.
 *
 * Mouse: the head always steers toward the cursor (pointermove fires on hover, no button needed);
 * holding the button down triggers boost.
 * Touch: a stick appears where the finger lands and the push gives the direction, so the hand does not
 * have to cover the worm. Steering never boosts (it used to, and every move drained score); boost comes
 * from an on-screen button via `setButtonBoosting`, independent of the steering finger.
 * Keyboard: arrows or WASD steer, Space boosts. While a direction is held the mouse does not steer.
 * Letting go of anything keeps the last heading.
 */
export class InputController {
  /** Called with the stick to show, or null to hide it. */
  onStick: ((grip: Grip | null) => void) | null = null;

  private element: HTMLElement;
  /** Whether the run is being played: otherwise keys belong to the dialog and touches do nothing. */
  private active: () => boolean;
  private angle = -Math.PI / 2;
  private dragBoosting = false;
  private buttonBoosting = false;
  private grip: Grip | null = null;
  private mouse: { x: number; y: number } | null = null;
  /** Physical key → what it does, so a key is let go even if the keyboard layout changed meanwhile. */
  private held = new Map<string, Action>();
  /** Keys still down when the run paused or ended: their repeats and release must not press the dialog's button. */
  private spent = new Set<string>();

  private letGoOfKeys(): void {
    for (const code of this.held.keys()) this.spent.add(code);
    this.held.clear();
  }

  private setGrip(grip: Grip | null): void {
    this.grip = grip;
    this.onStick?.(grip);
  }

  private at(e: PointerEvent): { x: number; y: number } {
    const rect = this.element.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private keyHeading(): number | null {
    const on = (action: Action) => ([...this.held.values()].includes(action) ? 1 : 0);
    const x = on("right") - on("left"), y = on("down") - on("up");
    return x || y ? Math.atan2(y, x) : null;
  }

  private steerToMouse(e: PointerEvent): void {
    // Browsers also send moves for a mouse that did not move; those must not take over from the keys.
    if (this.mouse?.x === e.clientX && this.mouse.y === e.clientY) return;
    this.mouse = { x: e.clientX, y: e.clientY };
    if (this.keyHeading() !== null) return;
    const { x, y } = this.at(e), rect = this.element.getBoundingClientRect();
    this.angle = Math.atan2(y - rect.height / 2, x - rect.width / 2);
  }

  private onPointerMove = (e: PointerEvent): void => {
    if (e.pointerType === "mouse") { this.steerToMouse(e); return; }
    if (this.grip?.id !== e.pointerId) return;
    const { x, y } = this.at(e), next = drag(this.grip, x, y);
    this.setGrip(next);
    if (next.x || next.y) this.angle = Math.atan2(next.y, next.x);
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === "mouse") {
      this.dragBoosting = true;
      this.mouse = null; // a press always counts, also where the mouse already was
      this.steerToMouse(e);
      this.element.setPointerCapture?.(e.pointerId);
      return;
    }
    // One finger steers; a second one is ignored until the first lets go.
    if (this.grip || !this.active()) return;
    this.element.setPointerCapture?.(e.pointerId);
    const { x, y } = this.at(e);
    this.setGrip(grab(e.pointerId, x, y));
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (e.pointerType === "mouse") this.dragBoosting = false;
    else if (this.grip?.id === e.pointerId) this.setGrip(null);
  };

  /** A long press must not open the browser's menu over the stick. */
  private onContextMenu = (e: Event): void => { if (this.grip) e.preventDefault(); };

  private onKeyDown = (e: KeyboardEvent): void => {
    // macOS sends no keyup for a key released while Cmd is down, so nothing stays held across it.
    if (e.key === "Meta") this.letGoOfKeys();
    const key = keyOf(e), code = e.code || key;
    if (!e.repeat) this.spent.delete(code);
    if (!this.active()) { if (this.spent.has(code)) e.preventDefault(); return; }
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const action = Object.hasOwn(KEYS, key) ? KEYS[key] : undefined;
    if (!action) return;
    if ((e.target as Element | null)?.closest?.("input, textarea, select")) return;
    // Also keeps Space from pressing a button that was clicked before (pause, upgrades); Enter still does.
    e.preventDefault();
    this.spent.delete(code);
    this.held.set(code, action);
    this.angle = this.keyHeading() ?? this.angle;
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    const code = e.code || keyOf(e), wasHeld = this.held.delete(code), wasSpent = this.spent.delete(code);
    if (!wasHeld && !wasSpent) return;
    e.preventDefault(); // some browsers press a focused button on the Space keyup
    this.angle = this.keyHeading() ?? this.angle;
  };

  constructor(element: HTMLElement, active: () => boolean = () => true) {
    this.element = element;
    this.active = active;
    element.addEventListener("pointermove", this.onPointerMove);
    element.addEventListener("pointerdown", this.onPointerDown);
    element.addEventListener("contextmenu", this.onContextMenu);
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", this.onPointerUp);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
  }

  getState(): InputState {
    return { angle: this.angle, boosting: this.dragBoosting || this.buttonBoosting || [...this.held.values()].includes("boost") };
  }

  /** Driven by the on-screen mobile boost button — independent of the steering pointer. */
  setButtonBoosting(value: boolean): void {
    this.buttonBoosting = value;
  }

  /** The screen changed under the finger (rotation, resize): it has to press again. */
  releaseStick(): void {
    if (this.grip) this.setGrip(null);
  }

  /** Clears the held/boost state without forgetting the last steering angle — used when
   * the game is paused so a stuck pointer-down doesn't carry a boost into the pause. */
  reset(): void {
    this.dragBoosting = false;
    this.buttonBoosting = false;
    this.letGoOfKeys();
    this.releaseStick();
  }

  destroy(): void {
    this.element.removeEventListener("pointermove", this.onPointerMove);
    this.element.removeEventListener("pointerdown", this.onPointerDown);
    this.element.removeEventListener("contextmenu", this.onContextMenu);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("pointercancel", this.onPointerUp);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
  }
}

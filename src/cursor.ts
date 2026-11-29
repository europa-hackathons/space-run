import { CONFIG as C } from './config';
import { LEFT_SHOULDER, LEFT_WRIST, RIGHT_SHOULDER, RIGHT_WRIST, type Landmark } from './pose';

export interface Point {
  x: number;
  y: number;
}

export type Hand = 'left' | 'right';

const visible = (p: Landmark | undefined, min: number): p is Landmark => !!p && (p.visibility ?? 1) >= min;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** The player's shoulders: the ruler and anchor for everything the hands do. */
export interface BodyFrame {
  leftShoulderX: number;
  rightShoulderX: number;
  shoulderY: number;
  /** Distance between the shoulders. */
  width: number;
}

export function bodyFrame(landmarks: Landmark[] | undefined | null): BodyFrame | null {
  if (!landmarks) return null;
  const ls = landmarks[LEFT_SHOULDER];
  const rs = landmarks[RIGHT_SHOULDER];
  if (!visible(ls, 0.5) || !visible(rs, 0.5)) return null;
  const width = Math.abs(ls.x - rs.x);
  if (width < 0.03) return null;
  return { leftShoulderX: ls.x, rightShoulderX: rs.x, shoulderY: (ls.y + rs.y) / 2, width };
}

/** The wrist of a hand, if that hand is raised. Arms hanging at the sides do not count. */
export function raisedWrist(landmarks: Landmark[], frame: BodyFrame, hand: Hand): Landmark | null {
  const wrist = landmarks[hand === 'left' ? LEFT_WRIST : RIGHT_WRIST];
  if (!visible(wrist, 0.4)) return null;
  return wrist.y <= frame.shoulderY + C.cursor.raisedBelowShoulder * frame.width ? wrist : null;
}

/**
 * Where a raised hand points, as a screen position from 0 to 1 on both axes.
 * Each hand has its own comfortable reach box, centred a little outside its own shoulder, and movement
 * inside that box maps to the whole screen. So either hand reaches every corner without crossing the body.
 * The image is mirrored: the player's right is the screen's right.
 */
export function pointFor(wrist: Landmark, frame: BodyFrame, hand: Hand): Point {
  const { boxWidth, boxHeight, boxRaise, boxOutward } = C.cursor;
  // In the (unmirrored) camera image the player's right side is at smaller x.
  const shoulderX = hand === 'right' ? frame.rightShoulderX : frame.leftShoulderX;
  const outward = hand === 'right' ? -1 : 1;
  const centerX = shoulderX + outward * boxOutward * frame.width;
  const centerY = frame.shoulderY - boxRaise * frame.width;
  return {
    x: clamp01(0.5 + (centerX - wrist.x) / (boxWidth * frame.width)),
    y: clamp01(0.5 + (wrist.y - centerY) / (boxHeight * frame.width)),
  };
}

/**
 * "One Euro" filter: smooths heavily while the value is nearly still, so a held hand does not shake,
 * and lightly while it moves fast, so the dot does not lag behind a sweep.
 */
export class OneEuro {
  private value: number | null = null;
  private speed = 0;

  constructor(private readonly minCutoff: number, private readonly beta: number, private readonly speedCutoff = 1) {}

  private static alpha(cutoff: number, dt: number): number {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  reset(): void {
    this.value = null;
    this.speed = 0;
  }

  next(raw: number, dt: number): number {
    if (this.value === null || dt <= 0) {
      this.value = raw;
      return raw;
    }
    const rawSpeed = (raw - this.value) / dt;
    this.speed += (rawSpeed - this.speed) * OneEuro.alpha(this.speedCutoff, dt);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.speed);
    this.value += (raw - this.value) * OneEuro.alpha(cutoff, dt);
    return this.value;
  }
}

/**
 * Turns body tracking into a steady menu pointer.
 * - One hand points at a time. Once a hand is in use it stays in use until it is lowered, or the other
 *   hand is clearly higher, so the dot never flips between two raised hands.
 * - The shoulders are smoothed slowly, because the body barely moves while the hand does.
 * - Short tracking drop-outs keep the dot where it was instead of making it vanish.
 */
export class HandPointer {
  /** The hand currently pointing, or null. */
  hand: Hand | null = null;
  private frame: BodyFrame | null = null;
  private readonly fx = new OneEuro(C.cursor.minCutoff, C.cursor.beta);
  private readonly fy = new OneEuro(C.cursor.minCutoff, C.cursor.beta);
  private last: Point | null = null;
  private missing = 0;

  reset(): void {
    this.hand = null;
    this.frame = null;
    this.last = null;
    this.missing = 0;
    this.fx.reset();
    this.fy.reset();
  }

  private pick(landmarks: Landmark[], frame: BodyFrame): { hand: Hand; wrist: Landmark } | null {
    const left = raisedWrist(landmarks, frame, 'left');
    const right = raisedWrist(landmarks, frame, 'right');
    const current = this.hand === 'left' ? left : this.hand === 'right' ? right : null;
    const other = this.hand === 'left' ? right : this.hand === 'right' ? left : null;
    if (current) {
      // Keep the hand in use unless the other one is clearly higher.
      const margin = C.cursor.switchMargin * frame.width;
      if (other && other.y < current.y - margin) return { hand: this.hand === 'left' ? 'right' : 'left', wrist: other };
      return { hand: this.hand!, wrist: current };
    }
    if (left && right) return left.y <= right.y ? { hand: 'left', wrist: left } : { hand: 'right', wrist: right };
    if (left) return { hand: 'left', wrist: left };
    if (right) return { hand: 'right', wrist: right };
    return null;
  }

  /** Call every frame. Returns the smoothed screen position, or null when no hand is raised. */
  update(landmarks: Landmark[] | undefined | null, dt: number): Point | null {
    const seen = bodyFrame(landmarks);
    if (seen) {
      // Follow the shoulders slowly; their jitter would otherwise shake the dot.
      const k = this.frame ? 1 - Math.exp(-dt / C.cursor.bodySmoothing) : 1;
      const f = this.frame ?? seen;
      this.frame = {
        leftShoulderX: f.leftShoulderX + (seen.leftShoulderX - f.leftShoulderX) * k,
        rightShoulderX: f.rightShoulderX + (seen.rightShoulderX - f.rightShoulderX) * k,
        shoulderY: f.shoulderY + (seen.shoulderY - f.shoulderY) * k,
        width: f.width + (seen.width - f.width) * k,
      };
    }
    const choice = seen && this.frame && landmarks ? this.pick(landmarks, this.frame) : null;
    if (!choice) {
      this.missing += dt;
      if (this.missing > C.cursor.dropoutSeconds) this.reset();
      return this.last;
    }
    this.missing = 0;
    if (choice.hand !== this.hand) {
      // A different hand: jump to it instead of sliding across the screen.
      this.hand = choice.hand;
      this.fx.reset();
      this.fy.reset();
    }
    const raw = pointFor(choice.wrist, this.frame!, choice.hand);
    this.last = { x: this.fx.next(raw.x, dt), y: this.fy.next(raw.y, dt) };
    return this.last;
  }
}

/**
 * "Hold to press": staying on the same target for dwellSeconds presses it once.
 * Leaving the target, or switching to another, starts over.
 */
export class Dwell<T> {
  private target: T | null = null;
  private held = 0;
  private fired = false;

  /** 0..1, how far the current hold has got. */
  get progress(): number {
    return this.target === null || this.fired ? 0 : Math.min(1, this.held / C.cursor.dwellSeconds);
  }

  /** Call every frame with what the dot is over. Returns the target on the frame it is pressed, else null. */
  update(target: T | null, dt: number): T | null {
    if (target !== this.target) {
      this.target = target;
      this.held = 0;
      this.fired = false;
      return null;
    }
    if (target === null || this.fired) return null;
    this.held += dt;
    if (this.held >= C.cursor.dwellSeconds) {
      this.fired = true; // must leave and come back to press again
      return target;
    }
    return null;
  }

  reset(): void {
    this.target = null;
    this.held = 0;
    this.fired = false;
  }
}

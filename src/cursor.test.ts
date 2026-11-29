import { describe, expect, it } from 'vitest';
import { CONFIG as C } from './config';
import { Dwell, HandPointer, OneEuro, bodyFrame, pointFor, raisedWrist } from './cursor';
import { LEFT_SHOULDER, LEFT_WRIST, RIGHT_SHOULDER, RIGHT_WRIST, type Landmark } from './pose';

const SW = 0.2;
const SHOULDER_Y = 0.5;
const LEFT_X = 0.5 + SW / 2; // the player's left shoulder is on the right of the unmirrored image
const RIGHT_X = 0.5 - SW / 2;
const DT = 1 / 30;

function body(left?: { x: number; y: number }, right?: { x: number; y: number }): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }));
  lm[LEFT_SHOULDER] = { x: LEFT_X, y: SHOULDER_Y, visibility: 0.9 };
  lm[RIGHT_SHOULDER] = { x: RIGHT_X, y: SHOULDER_Y, visibility: 0.9 };
  if (left) lm[LEFT_WRIST] = { ...left, visibility: 0.9 };
  if (right) lm[RIGHT_WRIST] = { ...right, visibility: 0.9 };
  return lm;
}

const frame = bodyFrame(body())!;
const boxY = SHOULDER_Y - C.cursor.boxRaise * SW;
/** Centre of each hand's reach box in the image. */
const rightBoxX = RIGHT_X - C.cursor.boxOutward * SW;
const leftBoxX = LEFT_X + C.cursor.boxOutward * SW;
const HANGING = SHOULDER_Y + 2 * SW;

describe('bodyFrame', () => {
  it('needs clearly visible shoulders', () => {
    expect(bodyFrame(null)).toBeNull();
    expect(frame.width).toBeCloseTo(SW);
    expect(frame.shoulderY).toBeCloseTo(SHOULDER_Y);
  });
});

describe('raisedWrist', () => {
  it('ignores a hand hanging at the side, so a resting player presses nothing', () => {
    expect(raisedWrist(body({ x: 0.62, y: HANGING }), frame, 'left')).toBeNull();
  });

  it('accepts a hand at chest height or above', () => {
    expect(raisedWrist(body({ x: 0.62, y: SHOULDER_Y + 0.5 * SW }), frame, 'left')).not.toBeNull();
    expect(raisedWrist(body(undefined, { x: 0.4, y: 0.3 }), frame, 'right')).not.toBeNull();
  });
});

describe('pointFor', () => {
  it('puts the dot in the middle when the hand is at the centre of its own reach box', () => {
    const right = pointFor({ x: rightBoxX, y: boxY }, frame, 'right');
    expect(right.x).toBeCloseTo(0.5);
    expect(right.y).toBeCloseTo(0.5);
    const left = pointFor({ x: leftBoxX, y: boxY }, frame, 'left');
    expect(left.x).toBeCloseTo(0.5);
  });

  it('is mirrored: moving a hand to the player\'s right moves the dot right', () => {
    // The player's right is the left of the unmirrored image (smaller x).
    expect(pointFor({ x: rightBoxX - 0.05, y: boxY }, frame, 'right').x).toBeGreaterThan(0.5);
    expect(pointFor({ x: rightBoxX + 0.05, y: boxY }, frame, 'right').x).toBeLessThan(0.5);
  });

  it('moves the dot up when the hand goes up', () => {
    expect(pointFor({ x: rightBoxX, y: boxY - 0.1 }, frame, 'right').y).toBeLessThan(0.5);
  });

  it('reaches every screen edge inside the box and never leaves the screen', () => {
    const halfW = (C.cursor.boxWidth * SW) / 2;
    const halfH = (C.cursor.boxHeight * SW) / 2;
    const corner = pointFor({ x: rightBoxX - halfW, y: boxY + halfH }, frame, 'right');
    expect(corner.x).toBeCloseTo(1);
    expect(corner.y).toBeCloseTo(1);
    const opposite = pointFor({ x: rightBoxX + halfW, y: boxY - halfH }, frame, 'right');
    expect(opposite.x).toBeCloseTo(0);
    expect(opposite.y).toBeCloseTo(0);
    expect(pointFor({ x: -5, y: -5 }, frame, 'right')).toEqual({ x: 1, y: 0 });
  });

  it('lets the right hand reach the left edge without crossing far over the body', () => {
    const halfW = (C.cursor.boxWidth * SW) / 2;
    // The left screen edge for the right hand is no further than the middle of the chest.
    expect(rightBoxX + halfW).toBeLessThanOrEqual(0.5 + 0.02);
  });

  it('the bottom of the screen is reachable with a hand that still counts as raised', () => {
    const boxBottom = boxY + (C.cursor.boxHeight * SW) / 2;
    expect(boxBottom).toBeLessThanOrEqual(SHOULDER_Y + C.cursor.raisedBelowShoulder * SW);
  });
});

describe('OneEuro', () => {
  it('holds a still value steady against jitter', () => {
    const f = new OneEuro(C.cursor.minCutoff, C.cursor.beta);
    let out = 0;
    let spread = 0;
    for (let i = 0; i < 90; i++) {
      const next = f.next(0.5 + (i % 2 ? 0.01 : -0.01), DT);
      if (i > 30) spread = Math.max(spread, Math.abs(next - out));
      out = next;
    }
    expect(spread).toBeLessThan(0.006); // much less than the 0.02 swing going in
  });

  it('keeps up with a fast sweep', () => {
    const f = new OneEuro(C.cursor.minCutoff, C.cursor.beta);
    let out = 0;
    for (let i = 0; i <= 15; i++) out = f.next(i / 15, DT); // across the screen in half a second
    expect(out).toBeGreaterThan(0.8);
  });
});

describe('HandPointer', () => {
  const hold = (p: HandPointer, lm: Landmark[] | null, frames: number) => {
    let out = null;
    for (let i = 0; i < frames; i++) out = p.update(lm, DT);
    return out;
  };

  it('shows nothing while both arms hang down', () => {
    const p = new HandPointer();
    expect(hold(p, body({ x: 0.62, y: HANGING }, { x: 0.38, y: HANGING }), 10)).toBeNull();
  });

  it('points with a single raised hand', () => {
    const p = new HandPointer();
    const at = hold(p, body({ x: 0.62, y: HANGING }, { x: rightBoxX, y: boxY }), 30)!;
    expect(p.hand).toBe('right');
    expect(at.x).toBeCloseTo(0.5, 1);
    expect(at.y).toBeCloseTo(0.5, 1);
  });

  it('stays with the hand in use when the other hand comes up to a similar height', () => {
    const p = new HandPointer();
    hold(p, body(undefined, { x: rightBoxX, y: boxY }), 10);
    hold(p, body({ x: leftBoxX, y: boxY - 0.2 * SW }, { x: rightBoxX, y: boxY }), 20);
    expect(p.hand).toBe('right');
  });

  it('switches when the other hand is clearly higher', () => {
    const p = new HandPointer();
    hold(p, body(undefined, { x: rightBoxX, y: boxY }), 10);
    hold(p, body({ x: leftBoxX, y: boxY - (C.cursor.switchMargin + 0.3) * SW }, { x: rightBoxX, y: boxY }), 5);
    expect(p.hand).toBe('left');
  });

  it('switches to the other hand once the first is lowered', () => {
    const p = new HandPointer();
    hold(p, body(undefined, { x: rightBoxX, y: boxY }), 10);
    hold(p, body({ x: leftBoxX, y: boxY }, { x: 0.38, y: HANGING }), 5);
    expect(p.hand).toBe('left');
  });

  it('keeps the dot through a short tracking drop-out, then hides it', () => {
    const p = new HandPointer();
    const before = hold(p, body(undefined, { x: rightBoxX, y: boxY }), 20)!;
    expect(hold(p, null, 3)).toEqual(before);
    expect(hold(p, null, Math.ceil(C.cursor.dropoutSeconds / DT) + 5)).toBeNull();
  });

  it('is not shaken by jittery shoulders', () => {
    const p = new HandPointer();
    hold(p, body(undefined, { x: rightBoxX, y: boxY }), 30);
    let min = 1;
    let max = 0;
    for (let i = 0; i < 60; i++) {
      const lm = body(undefined, { x: rightBoxX, y: boxY });
      const j = i % 2 ? 0.006 : -0.006;
      lm[LEFT_SHOULDER] = { x: LEFT_X + j, y: SHOULDER_Y + j, visibility: 0.9 };
      lm[RIGHT_SHOULDER] = { x: RIGHT_X - j, y: SHOULDER_Y - j, visibility: 0.9 };
      const at = p.update(lm, DT)!;
      min = Math.min(min, at.x);
      max = Math.max(max, at.x);
    }
    expect(max - min).toBeLessThan(0.01);
  });
});

describe('Dwell', () => {
  const step = 0.1;
  const holdFor = (d: Dwell<string>, target: string | null, seconds: number) => {
    let pressed: string | null = null;
    for (let t = 0; t < seconds; t += step) pressed = d.update(target, step) ?? pressed;
    return pressed;
  };

  it('presses after the dot stays on a target long enough', () => {
    const d = new Dwell<string>();
    expect(holdFor(d, 'buy', C.cursor.dwellSeconds - 0.3)).toBeNull();
    expect(d.progress).toBeGreaterThan(0.5);
    expect(holdFor(d, 'buy', 0.6)).toBe('buy');
  });

  it('presses only once per hold', () => {
    const d = new Dwell<string>();
    holdFor(d, 'buy', C.cursor.dwellSeconds + 0.5);
    expect(holdFor(d, 'buy', C.cursor.dwellSeconds + 0.5)).toBeNull();
  });

  it('starts over when the dot leaves or switches target', () => {
    const d = new Dwell<string>();
    holdFor(d, 'yes', C.cursor.dwellSeconds - 0.3);
    d.update(null, step);
    expect(d.progress).toBe(0);
    expect(holdFor(d, 'no', C.cursor.dwellSeconds - 0.3)).toBeNull();
    expect(holdFor(d, 'no', 0.6)).toBe('no');
  });
});

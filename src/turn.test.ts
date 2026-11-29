import { describe, expect, it } from 'vitest';
import { TURN, TurnDetector } from './turn';

const DT = 1 / 60;
const run = (d: TurnDetector, moveX: number, seconds: number) => {
  let count = 0;
  for (let t = 0; t < seconds; t += DT) if (d.update(moveX, DT)) count++;
  return count;
};

describe('TurnDetector', () => {
  it('fires once when a turn starts, not while it is held', () => {
    const d = new TurnDetector();
    expect(run(d, 1, 2)).toBe(1);
  });

  it('ignores small corrections', () => {
    const d = new TurnDetector();
    expect(run(d, TURN.start - 0.1, 2)).toBe(0);
  });

  it('fires again after straightening out and turning once more', () => {
    const d = new TurnDetector();
    run(d, 1, 0.3);
    run(d, 0, TURN.cooldown);
    expect(run(d, 1, 0.3)).toBe(1);
  });

  it('fires when swinging from one side straight to the other', () => {
    const d = new TurnDetector();
    run(d, -1, TURN.cooldown + 0.1);
    expect(run(d, 1, 0.3)).toBe(1);
  });

  it('limits rapid back-and-forth to the cooldown', () => {
    const d = new TurnDetector();
    let count = 0;
    for (let i = 0; i < 20; i++) count += run(d, i % 2 ? 1 : -1, 0.1); // 2 seconds of wiggling
    expect(count).toBeLessThanOrEqual(Math.ceil(2 / TURN.cooldown));
    expect(count).toBeGreaterThanOrEqual(2);
  });
});

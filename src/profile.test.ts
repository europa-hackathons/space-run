import { describe, expect, it } from 'vitest';
import { CONFIG as C } from './config';
import { addPoints, buy, canBuy, loadoutFor, newProfile, parseProfile, priceOf } from './profile';

describe('profile', () => {
  it('starts empty', () => {
    expect(newProfile()).toEqual({ pilot: null, points: 0, parts: [] });
  });

  it('adds earned points and ignores negative amounts', () => {
    const p = newProfile();
    addPoints(p, 1250.7);
    addPoints(p, -50);
    expect(p.points).toBe(1250);
  });

  it('buys a part when there are enough points', () => {
    const p = newProfile();
    addPoints(p, priceOf('shield') + 100);
    expect(canBuy(p, 'shield')).toBe(true);
    expect(buy(p, 'shield')).toBe('bought');
    expect(p.points).toBe(100);
    expect(p.parts).toEqual(['shield']);
  });

  it('refuses a part that costs too much, and takes no points', () => {
    const p = newProfile();
    addPoints(p, priceOf('extraLife') - 1);
    expect(canBuy(p, 'extraLife')).toBe(false);
    expect(buy(p, 'extraLife')).toBe('tooExpensive');
    expect(p.points).toBe(priceOf('extraLife') - 1);
    expect(p.parts).toEqual([]);
  });

  it('does not sell the same part twice', () => {
    const p = newProfile();
    addPoints(p, 10000);
    buy(p, 'rapidFire');
    const after = p.points;
    expect(buy(p, 'rapidFire')).toBe('owned');
    expect(p.points).toBe(after);
  });

  it('turns owned parts into a loadout', () => {
    const p = newProfile();
    expect(loadoutFor(p)).toEqual({ lives: C.startLives, fireCooldown: C.fireCooldown, twinLasers: false, shield: false });
    p.parts = ['rapidFire', 'shield', 'twinLasers', 'extraLife'];
    expect(loadoutFor(p)).toEqual({
      lives: C.startLives + C.shop.extraLives,
      fireCooldown: C.shop.rapidFireCooldown,
      twinLasers: true,
      shield: true,
    });
  });

  it('reads saved data and ignores anything malformed', () => {
    expect(parseProfile(JSON.stringify({ pilot: 'bolt', points: 420, parts: ['shield', 'bogus'] }))).toEqual({
      pilot: 'bolt', points: 420, parts: ['shield'],
    });
    expect(parseProfile('not json')).toEqual(newProfile());
    expect(parseProfile(null)).toEqual(newProfile());
    expect(parseProfile(JSON.stringify({ pilot: 'hacker', points: -5, parts: 'x' }))).toEqual(newProfile());
  });
});

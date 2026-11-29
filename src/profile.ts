import { CONFIG as C } from './config';
import { defaultLoadout, type Loadout } from './game';

export const PILOTS = ['nova', 'bolt', 'zuri'] as const;
export type PilotId = (typeof PILOTS)[number];

export const PARTS = ['rapidFire', 'shield', 'twinLasers', 'extraLife'] as const;
export type PartId = (typeof PARTS)[number];

/** One player's progress: kept until "New player" is pressed. */
export interface Profile {
  pilot: PilotId | null;
  points: number;
  parts: PartId[];
}

export type BuyResult = 'bought' | 'owned' | 'tooExpensive';

export function newProfile(): Profile {
  return { pilot: null, points: 0, parts: [] };
}

export function priceOf(part: PartId): number {
  return C.shop.prices[part];
}

export function owns(p: Profile, part: PartId): boolean {
  return p.parts.includes(part);
}

export function canBuy(p: Profile, part: PartId): boolean {
  return !owns(p, part) && p.points >= priceOf(part);
}

/** Adds the points earned in a round. */
export function addPoints(p: Profile, earned: number): void {
  p.points += Math.max(0, Math.floor(earned));
}

export function buy(p: Profile, part: PartId): BuyResult {
  if (owns(p, part)) return 'owned';
  if (p.points < priceOf(part)) return 'tooExpensive';
  p.points -= priceOf(part);
  p.parts.push(part);
  return 'bought';
}

/** What the ship starts a round with, given the parts this player owns. */
export function loadoutFor(p: Profile): Loadout {
  const base = defaultLoadout();
  return {
    lives: base.lives + (owns(p, 'extraLife') ? C.shop.extraLives : 0),
    fireCooldown: owns(p, 'rapidFire') ? C.shop.rapidFireCooldown : base.fireCooldown,
    twinLasers: owns(p, 'twinLasers'),
    shield: owns(p, 'shield'),
  };
}

const KEY = 'space-run-profile';

/** Reads a saved profile, ignoring anything malformed. */
export function parseProfile(raw: string | null): Profile {
  try {
    const data = JSON.parse(raw ?? '') as Partial<Profile>;
    return {
      pilot: PILOTS.includes(data.pilot as PilotId) ? (data.pilot as PilotId) : null,
      points: Number.isFinite(data.points) && (data.points as number) > 0 ? Math.floor(data.points as number) : 0,
      parts: PARTS.filter((part) => Array.isArray(data.parts) && data.parts.includes(part)),
    };
  } catch {
    return newProfile();
  }
}

export function loadProfile(): Profile {
  try {
    return parseProfile(localStorage.getItem(KEY));
  } catch {
    return newProfile();
  }
}

export function saveProfile(p: Profile): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // Storage can be unavailable; progress then lasts only until the page is closed.
  }
}

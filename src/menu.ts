import { CONFIG as C } from './config';
import { Dwell, HandPointer } from './cursor';
import { bind, languageListeners, t, type TextKey } from './i18n';
import type { Landmark } from './pose';
import { PARTS, PILOTS, buy, canBuy, owns, priceOf, type PartId, type PilotId, type Profile } from './profile';

export type Screen = 'start' | 'select' | 'results' | 'shop' | 'none';

export interface MenuHost {
  profile: Profile;
  /** A pilot was chosen on the select screen. */
  onPilot(pilot: PilotId): void;
  /** A part was bought; the profile is already updated. */
  onBought(part: PartId): void;
  /** "New player" was confirmed. */
  onNewPlayer(): void;
  /** A purchase was refused because the player cannot afford it. */
  onRefused(): void;
  /** The hand cursor moved onto a button. */
  onHover(): void;
}

const $ = (id: string) => document.getElementById(id)!;
const PART_NAMES: Record<PartId, TextKey> = {
  rapidFire: 'partRapidFire',
  shield: 'partShield',
  twinLasers: 'partTwinLasers',
  extraLife: 'partExtraLife',
};
const SCREEN_IDS: Record<Exclude<Screen, 'none'>, string> = {
  start: 'screen-start',
  select: 'screen-select',
  results: 'screen-results',
  shop: 'screen-shop',
};

/**
 * The menu screens around a round: start, pilot select, results and shop, plus the Yes/No dialog.
 * Every choice is a real button, so mouse, touch, keyboard and the camera hand cursor all work the same way:
 * the hand cursor simply clicks whatever button it rests on.
 */
export class Menu {
  screen: Screen = 'start';
  private onYes: (() => void) | null = null;
  private readonly pointer = new HandPointer();
  /**
   * After a screen or dialog opens, the button that happens to be under the hand is ignored until the
   * hand moves off it. Otherwise a hand resting where "Yes" appears would buy without being asked.
   * `undefined` means "not looked yet".
   */
  private ignored: HTMLElement | null | undefined = null;
  private readonly dwell = new Dwell<HTMLElement>();
  private hovered: HTMLElement | null = null;
  /** Where "Back" leads from the shop and from pilot select: the screen each was opened from. */
  private shopReturn: Screen = 'results';
  private selectReturn: Screen = 'start';
  private readonly cursorEl = $('hand-cursor');

  constructor(private readonly host: MenuHost) {
    document.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (el) this.act(el.dataset.action!);
    });
    window.addEventListener('keydown', (e) => this.onKey(e));
    languageListeners.push(() => this.refresh());
    this.show('start');
  }

  get dialogOpen(): boolean {
    return this.onYes !== null;
  }

  show(screen: Screen): void {
    // Remember where pilot select was opened from, so Back returns there.
    if (screen === 'select' && (this.screen === 'start' || this.screen === 'results')) this.selectReturn = this.screen;
    this.screen = screen;
    this.closeDialog();
    for (const [name, id] of Object.entries(SCREEN_IDS)) $(id).classList.toggle('hidden', name !== screen);
    document.body.dataset.screen = screen;
    this.dwell.reset();
    this.ignored = undefined;
    this.refresh();
    // Give keyboard players a starting point on the screens that are operated with arrow keys.
    // Not in camera mode: there, raising both hands must never press a pre-selected button.
    const camera = document.body.classList.contains('mode-camera');
    if (!camera && (screen === 'select' || screen === 'shop')) this.buttons()[0]?.focus({ preventScroll: true });
    else (document.activeElement as HTMLElement | null)?.blur?.();
  }

  /** Updates everything that depends on the player's profile or the language. */
  refresh(): void {
    const p = this.host.profile;
    const points = p.points.toLocaleString('en-US').replace(/,/g, ' ');
    $('shop-points').textContent = points;
    $('results-points').textContent = points;
    $('btn-new-player').classList.toggle('hidden', p.pilot === null && p.points === 0 && p.parts.length === 0);
    for (const pilot of PILOTS) {
      document.querySelector(`[data-action="pilot:${pilot}"]`)?.classList.toggle('chosen', p.pilot === pilot);
    }
    for (const part of PARTS) {
      const card = document.querySelector<HTMLElement>(`[data-action="part:${part}"]`)!;
      const state = card.querySelector<HTMLElement>('[data-part-state]')!;
      const owned = owns(p, part);
      card.classList.toggle('owned', owned);
      card.classList.toggle('locked', !owned && !canBuy(p, part));
      state.textContent = owned ? t('owned') : `${priceOf(part).toLocaleString('en-US').replace(/,/g, ' ')} ${t('points').toLowerCase()}`;
    }
  }

  private openDialog(text: TextKey, onYes: () => void, item?: TextKey): void {
    this.onYes = onYes;
    bind($('dialog-text'), text, item);
    $('dialog').classList.remove('hidden');
    this.dwell.reset();
    this.ignored = undefined;
    // Default to "No", so an accidental Enter never buys or resets.
    if (!document.body.classList.contains('mode-camera')) {
      document.querySelector<HTMLElement>('#dialog [data-action="no"]')?.focus({ preventScroll: true });
    }
  }

  private closeDialog(): void {
    this.onYes = null;
    $('dialog').classList.add('hidden');
    this.ignored = undefined;
  }

  private act(action: string): void {
    const [kind, arg] = action.split(':');
    if (kind === 'yes') {
      const run = this.onYes;
      this.closeDialog();
      run?.();
      this.refresh();
    } else if (kind === 'no') {
      this.closeDialog();
    } else if (this.dialogOpen) {
      return; // nothing behind the dialog reacts while it is open
    } else if (kind === 'pilot') {
      this.host.onPilot(arg as PilotId);
    } else if (kind === 'shop') {
      if (this.screen !== 'shop') this.shopReturn = this.screen;
      this.show('shop');
    } else if (kind === 'back') {
      this.show(this.screen === 'select' ? this.selectReturn : this.shopReturn);
    } else if (kind === 'changePilot') {
      this.show('select');
    } else if (kind === 'newPlayer') {
      this.openDialog('confirmNewPlayer', () => this.host.onNewPlayer());
    } else if (kind === 'part') {
      const part = arg as PartId;
      const p = this.host.profile;
      if (owns(p, part)) return;
      if (!canBuy(p, part)) {
        this.host.onRefused();
        const card = document.querySelector<HTMLElement>(`[data-action="part:${part}"]`)!;
        card.classList.remove('shake');
        void card.offsetWidth; // restart the animation
        card.classList.add('shake');
        return;
      }
      this.openDialog('confirmBuy', () => {
        if (buy(p, part) === 'bought') this.host.onBought(part);
      }, PART_NAMES[part]);
    }
  }

  /** Where the pilot cards are on screen, as fractions of the window, for lining up the 3D models. */
  pilotFrames(): { left: number; right: number; top: number; bottom: number }[] {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    return PILOTS.map((pilot) => {
      const r = document.querySelector(`[data-action="pilot:${pilot}"]`)!.getBoundingClientRect();
      return { left: r.left / w, right: r.right / w, top: r.top / h, bottom: r.bottom / h };
    });
  }

  /** The buttons that can be used right now: the dialog's when it is open, else the current screen's. */
  private buttons(): HTMLElement[] {
    const root = this.dialogOpen ? $('dialog') : this.screen === 'none' ? null : $(SCREEN_IDS[this.screen]);
    if (!root) return [];
    return [...root.querySelectorAll<HTMLElement>('button')].filter((b) => b.offsetParent !== null);
  }

  private onKey(e: KeyboardEvent): void {
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.code];
    if (!step || this.screen === 'none') return;
    if (!this.dialogOpen && this.screen !== 'select' && this.screen !== 'shop') return;
    const list = this.buttons();
    if (!list.length) return;
    const at = list.indexOf(document.activeElement as HTMLElement);
    list[(at + step + list.length) % list.length].focus({ preventScroll: true });
    e.preventDefault();
  }

  /**
   * Presses the focused button. Returns false when no button of the current screen has focus,
   * so the caller can fall back to the screen's main action.
   */
  activateFocused(): boolean {
    const el = document.activeElement as HTMLElement | null;
    if (el && this.buttons().includes(el)) {
      el.click();
      return true;
    }
    return false;
  }

  /** Moves the camera-mode hand cursor and presses the button it rests on. Pass null to hide it. */
  updateCursor(landmarks: Landmark[] | null, dt: number): void {
    const at = this.screen === 'none' || !landmarks ? null : this.pointer.update(landmarks, dt);
    if (!at) {
      if (!landmarks || this.screen === 'none') this.pointer.reset();
      this.cursorEl.classList.add('hidden');
      this.setHover(null);
      this.dwell.reset();
      return;
    }
    const x = at.x * window.innerWidth;
    const y = at.y * window.innerHeight;
    this.cursorEl.classList.remove('hidden');
    this.cursorEl.style.transform = `translate(${x}px, ${y}px)`;

    let target = this.buttonAt(x, y);
    if (this.ignored === undefined) this.ignored = target;
    if (this.ignored && target === this.ignored) target = null;
    else this.ignored = null;
    this.setHover(target);
    const pressed = this.dwell.update(target, dt);
    this.cursorEl.style.setProperty('--progress', String(this.dwell.progress));
    this.cursorEl.classList.toggle('on-button', target !== null);
    if (pressed) pressed.click();
  }

  /**
   * The button under the dot. A button that already has the dot keeps it until the dot moves clearly
   * outside, so a slightly unsteady hand does not lose its place halfway through holding.
   */
  private buttonAt(x: number, y: number): HTMLElement | null {
    const usable = this.buttons();
    const held = this.hovered;
    if (held && usable.includes(held)) {
      const r = held.getBoundingClientRect();
      const mx = r.width * C.cursor.stickiness;
      const my = r.height * C.cursor.stickiness;
      if (x >= r.left - mx && x <= r.right + mx && y >= r.top - my && y <= r.bottom + my) return held;
    }
    const under = document.elementFromPoint(x, y)?.closest<HTMLElement>('button') ?? null;
    return under && usable.includes(under) ? under : null;
  }

  private setHover(el: HTMLElement | null): void {
    if (el === this.hovered) return;
    this.hovered?.classList.remove('hand-hover');
    el?.classList.add('hand-hover');
    if (el) this.host.onHover();
    this.hovered = el;
  }
}

/** Seconds a hand must rest on a button, exposed for hints and tests. */
export const DWELL_SECONDS = C.cursor.dwellSeconds;

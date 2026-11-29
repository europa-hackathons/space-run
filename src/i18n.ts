/** Interface texts in English and Swedish. Values may contain simple HTML such as <b>. */
const TEXTS = {
  en: {
    tagline: 'Dodge the asteroids. Shoot the aliens. Survive 90 seconds.',
    keysKeyboard: '<b>← →</b> or <b>A D</b> to steer · <b>Space</b> to fire',
    keysTouch: '<b>◀ ▶</b> to steer · <b>FIRE</b> to shoot',
    startKeyboard: 'Press Enter to start',
    startTouch: 'Tap to start',
    playWithCamera: 'Play with camera',
    moveSteer: '<b>Step or lean</b> left and right to steer',
    moveFire: '<b>Hand up</b> to fire',
    movePoint: '<b>One hand up</b> to point at buttons',
    start: 'Start',
    autoFireOn: 'Auto-fire: ON',
    autoFireOff: 'Auto-fire: OFF',
    tooClose: '↔️ Take a couple of steps back from the camera',
    rotatePhone: 'Turn your phone sideways to play',
    useButtons: 'Use buttons instead',
    score: 'SCORE',
    time: 'TIME',
    lives: 'LIVES',
    fire: 'FIRE',
    scoreToBeat: 'SCORE TO BEAT',
    newTopRunner: 'NEW TOP RUNNER!',
    shipDestroyed: 'SHIP DESTROYED',
    roundComplete: 'ROUND COMPLETE',
    againKeyboard: 'Press Enter to play again',
    againTouch: 'Tap to play again',
    pausedTitle: 'WHERE DID YOU GO?',
    pausedHint: 'Step back in front of the camera',
    cameraStarting: 'Starting the camera…',
    cameraBlocked: 'The camera is blocked. Allow camera access for this page, or play with the buttons.',
    cameraFailed: 'The camera could not be started. You can still play with the buttons.',
    choosePilot: 'CHOOSE YOUR PILOT',
    handHint: '☝️ Raise one hand to move the dot. Hold it on a button to choose.',
    playAgain: 'Play again',
    shop: 'Shop',
    back: 'Back',
    changePilot: 'Change pilot',
    newPlayer: '👤 New player',
    points: 'POINTS',
    yes: 'Yes',
    no: 'No',
    confirmBuy: 'Do you want to buy {item}?',
    confirmNewPlayer: 'Is a new player starting? Their points and upgrades start from zero.',
    owned: 'Owned ✓',
    notEnough: 'Not enough points',
    partRapidFire: 'Rapid fire',
    partRapidFireInfo: 'Shoots twice as fast',
    partShield: 'Shield',
    partShieldInfo: 'Blocks the first hit of every round',
    partTwinLasers: 'Twin lasers',
    partTwinLasersInfo: 'Two shots side by side',
    partExtraLife: 'Extra life',
    partExtraLifeInfo: 'Start every round with 4 lives',
    switchLanguage: '🇸🇪 Svenska',
  },
  sv: {
    tagline: 'Undvik asteroiderna. Skjut utomjordingarna. Överlev i 90 sekunder.',
    keysKeyboard: '<b>← →</b> eller <b>A D</b> för att styra · <b>Mellanslag</b> för att skjuta',
    keysTouch: '<b>◀ ▶</b> för att styra · <b>SKJUT</b> för att skjuta',
    startKeyboard: 'Tryck på Enter för att starta',
    startTouch: 'Tryck för att starta',
    playWithCamera: 'Spela med kameran',
    moveSteer: '<b>Kliv eller luta dig</b> åt vänster och höger för att styra',
    moveFire: '<b>Upp med handen</b> för att skjuta',
    movePoint: '<b>Upp med en hand</b> för att peka på knappar',
    start: 'Starta',
    autoFireOn: 'Skjut automatiskt: PÅ',
    autoFireOff: 'Skjut automatiskt: AV',
    tooClose: '↔️ Ta ett par steg bakåt från kameran',
    rotatePhone: 'Vrid telefonen på sidan för att spela',
    useButtons: 'Använd knapparna i stället',
    score: 'POÄNG',
    time: 'TID',
    lives: 'LIV',
    fire: 'SKJUT',
    scoreToBeat: 'POÄNG ATT SLÅ',
    newTopRunner: 'NY LEDARE!',
    shipDestroyed: 'SKEPPET FÖRSTÖRT',
    roundComplete: 'RUNDAN KLAR',
    againKeyboard: 'Tryck på Enter för att spela igen',
    againTouch: 'Tryck för att spela igen',
    pausedTitle: 'VART TOG DU VÄGEN?',
    pausedHint: 'Ställ dig framför kameran igen',
    cameraStarting: 'Startar kameran…',
    cameraBlocked: 'Kameran är blockerad. Tillåt kameraåtkomst för den här sidan, eller spela med knapparna.',
    cameraFailed: 'Kameran kunde inte startas. Du kan fortfarande spela med knapparna.',
    choosePilot: 'VÄLJ DIN PILOT',
    handHint: '☝️ Räck upp en hand för att flytta pricken. Håll den på en knapp för att välja.',
    playAgain: 'Spela igen',
    shop: 'Butik',
    back: 'Tillbaka',
    changePilot: 'Byt pilot',
    newPlayer: '👤 Ny spelare',
    points: 'POÄNG',
    yes: 'Ja',
    no: 'Nej',
    confirmBuy: 'Vill du köpa {item}?',
    confirmNewPlayer: 'Börjar en ny spelare? Poäng och uppgraderingar börjar från noll.',
    owned: 'Köpt ✓',
    notEnough: 'Inte tillräckligt med poäng',
    partRapidFire: 'Snabbeld',
    partRapidFireInfo: 'Skjuter dubbelt så snabbt',
    partShield: 'Sköld',
    partShieldInfo: 'Stoppar första träffen varje runda',
    partTwinLasers: 'Dubbellaser',
    partTwinLasersInfo: 'Två skott sida vid sida',
    partExtraLife: 'Extraliv',
    partExtraLifeInfo: 'Börja varje runda med 4 liv',
    switchLanguage: '🇬🇧 English',
  },
} as const;

export type Language = keyof typeof TEXTS;
export type TextKey = keyof (typeof TEXTS)['en'];

const STORAGE_KEY = 'space-run-language';
let current: Language = 'en';

function initial(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'sv') return saved;
  } catch {
    // Storage can be unavailable; fall back to the browser language.
  }
  return navigator.language.toLowerCase().startsWith('sv') ? 'sv' : 'en';
}

/** Fills every element that has a data-i18n attribute with the text for the current language. */
function apply(): void {
  document.documentElement.lang = current;
  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    render(el);
  }
}

/** Fills one element. `{item}` in a text is replaced by the text of the key in data-i18n-item. */
function render(el: HTMLElement): void {
  const key = el.dataset.i18n as TextKey | '';
  const item = el.dataset.i18nItem as TextKey | undefined;
  el.innerHTML = key ? TEXTS[current][key].replace('{item}', item ? `<b>${TEXTS[current][item]}</b>` : '') : '';
}

/** The text for a key in the current language. */
export function t(key: TextKey): string {
  return TEXTS[current][key];
}

/** Called after the language changes, so screens with computed text can refresh. */
export const languageListeners: (() => void)[] = [];

/**
 * Sets which text an element shows. It keeps following the language. Pass null to clear it.
 * `item` names another text that replaces `{item}`, for example the part in "Do you want to buy {item}?".
 */
export function bind(el: HTMLElement, key: TextKey | null, item?: TextKey): void {
  el.dataset.i18n = key ?? '';
  if (item) el.dataset.i18nItem = item;
  else delete el.dataset.i18nItem;
  render(el);
}

export function setLanguage(lang: Language): void {
  current = lang;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // The choice just will not be remembered.
  }
  apply();
  for (const fn of languageListeners) fn();
}

/** Picks the starting language and wires up the switch button. */
export function initLanguage(): void {
  current = initial();
  apply();
  document.getElementById('btn-language')?.addEventListener('click', () => setLanguage(current === 'en' ? 'sv' : 'en'));
}

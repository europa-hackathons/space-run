import { CameraControl } from './camera';
import { Confetti } from './confetti';
import { CONFIG as C } from './config';
import { createGame, score, setAssist, setLoadout, timeLeft, update } from './game';
import { Hud } from './hud';
import { Menu } from './menu';
import { addPoints, loadProfile, loadoutFor, newProfile, saveProfile } from './profile';
import { bind, initLanguage } from './i18n';
import { Input } from './input';
import { Music } from './music';
import { loadModels } from './render/models';
import { Renderer } from './render/renderer';
import { afterRound, beats, dayOf, loadRecord, saveRecord } from './record';
import { Sfx } from './sfx';
import { TurnDetector } from './turn';

initLanguage();

const input = new Input();
const music = new Music();
const sfx = new Sfx();
sfx.setMuted(music.muted);
music.onMuteChange = (muted) => sfx.setMuted(muted);
document.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('button:not(.touch-btn)')) sfx.play('click');
});
const hud = new Hud(input.isTouch);
const profile = loadProfile();
/** Today's score to beat on this device, shared by every player. */
let record = loadRecord();
const confetti = new Confetti();
const state = createGame(record.score, loadoutFor(profile));
const renderer = new Renderer(document.getElementById('scene') as HTMLCanvasElement, await loadModels());


/** Applies the player's pilot and parts to the ship, the rules and the HUD. */
function applyProfile(): void {
  setLoadout(state, loadoutFor(profile));
  renderer.setPilot(profile.pilot, profile.parts);
  const portrait = document.getElementById('hud-pilot') as HTMLImageElement;
  portrait.classList.toggle('hidden', profile.pilot === null);
  if (profile.pilot) portrait.src = `${import.meta.env.BASE_URL}images/pilot-${profile.pilot}.png`;
  saveProfile(profile);
}

const spaced = (n: number) => n.toLocaleString('en-US').replace(/,/g, ' ');

/** Shows today's score to beat, and who holds it, wherever it appears. Hidden until someone has scored. */
function showRecord(): void {
  for (const line of document.querySelectorAll<HTMLElement>('.record-line')) {
    line.classList.toggle('hidden', record.score <= 0);
    line.querySelector('.record-score')!.textContent = spaced(record.score);
    const face = line.querySelector<HTMLImageElement>('.record-pilot');
    if (face) {
      face.classList.toggle('hidden', record.pilot === null);
      if (record.pilot) face.src = `${import.meta.env.BASE_URL}images/pilot-${record.pilot}.png`;
    }
  }
}
showRecord();

/** The score to beat when the current round began, and whether this round has passed it yet. */
let recordAtStart = record;
let passedRecord = false;
let bannerUntil = 0;
const recordBanner = document.getElementById('record-banner')!;

/** Set when a menu choice should start a round on the next frame. */
let startRequested = false;

const menu = new Menu({
  profile,
  onPilot(pilot) {
    profile.pilot = pilot;
    applyProfile();
    sfx.play('pilot-select');
    startRequested = true;
  },
  onBought() {
    applyProfile();
    sfx.play('purchase');
  },
  onRefused() {
    sfx.play('denied');
  },
  onHover() {
    sfx.play('hover');
  },
  onNewPlayer() {
    Object.assign(profile, newProfile());
    applyProfile();
    // Straight to the pilot line-up: the next thing a new player does is choose who to be.
    // Going via the start screen makes Back from there lead to the start screen, not the old player's results.
    menu.show('start');
    menu.show('select');
  },
});
applyProfile();
menu.refresh();

if (import.meta.env.DEV) Object.assign(window, { game: state, music, sfx, profile, menu });

// Camera mode: the player steers with their body in front of a webcam.
const preview = document.getElementById('cam-preview') as HTMLCanvasElement;
const camera = new CameraControl(preview);
const cameraButton = document.getElementById('btn-camera') as HTMLButtonElement;
const cameraStatus = document.getElementById('camera-status')!;
const autoFireButton = document.getElementById('btn-autofire') as HTMLButtonElement;
const tooCloseBanner = document.getElementById('too-close')!;
const steerBar = document.getElementById('steer-bar')!;
const steerDot = document.getElementById('steer-dot')!;

/** Phones are played sideways. Where the browser allows it, go fullscreen and lock the screen that way. */
function lockLandscape(): void {
  if (!input.isTouch || document.fullscreenElement) return;
  const root = document.documentElement;
  const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
  // Both calls are refused on some phones (iPhones cannot lock at all); the "turn your phone" screen covers those.
  root.requestFullscreen?.({ navigationUI: 'hide' })
    .then(() => orientation.lock?.('landscape'))
    .catch(() => {});
}
document.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('button')) lockLandscape();
});

/** True on a phone held upright: the game waits until it is turned sideways. */
const heldUpright = () => input.isTouch && window.innerHeight > window.innerWidth;
/** Small screens have no room for the camera preview during play. */
const compactScreen = () => Math.min(window.innerWidth, window.innerHeight) < 560;
let autoFire = false;

function useButtons(): void {
  camera.stop();
  input.camera = null;
  input.autoFire = false;
  setAssist(state, 1, 1);
  document.body.classList.remove('mode-camera', 'is-paused');
  preview.classList.add('hidden');
  document.getElementById('paused')!.classList.add('hidden');
}

async function useCamera(): Promise<void> {
  cameraButton.disabled = true;
  bind(cameraStatus, 'cameraStarting');
  try {
    await camera.start();
    input.camera = camera;
    input.autoFire = autoFire;
    setAssist(state, C.bodyControl.speedScale, C.bodyControl.hitScale);
    document.body.classList.add('mode-camera');
    preview.classList.remove('hidden');
    bind(cameraStatus, null);
  } catch (err) {
    const denied = err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
    bind(cameraStatus, denied ? 'cameraBlocked' : 'cameraFailed');
    console.warn('Camera mode failed to start', err);
    useButtons();
  } finally {
    cameraButton.disabled = false;
  }
}

if (CameraControl.supported) cameraButton.addEventListener('click', () => void useCamera());
else cameraButton.classList.add('hidden');
document.getElementById('btn-buttons')!.addEventListener('click', useButtons);
autoFireButton.addEventListener('click', () => {
  autoFire = !autoFire;
  input.autoFire = autoFire;
  bind(autoFireButton, autoFire ? 'autoFireOn' : 'autoFireOff');
  autoFireButton.classList.toggle('on', autoFire);
});

let last = performance.now();
let phase = state.phase;
let resultsAt = 0;
let wasPaused = false;
const turns = new TurnDetector();
let lastSecond = -1;

function frame(now: number): void {
  // Ask for the next frame first, so an unexpected error in one frame can never freeze the game.
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  camera.update(now, dt);
  const inp = input.read();
  // Enter, or a press on a main button (by mouse, touch or the hand pointer). What it does depends on the screen.
  let confirm = inp.confirm;
  inp.confirm = false;
  // Ignore it briefly after a round ends, so a held button or raised hands do not skip the results.
  if (state.phase === 'results' && now - resultsAt < 1000) confirm = false;
  if (confirm && state.phase !== 'playing') {
    if (menu.dialogOpen || menu.screen === 'select' || menu.screen === 'shop') menu.activateFocused();
    else if (menu.screen === 'start' && profile.pilot === null) menu.show('select');
    else startRequested = true;
  }
  if (startRequested && state.phase !== 'playing') {
    startRequested = false;
    inp.confirm = true;
    // Starting a round also sets where "centre" is for this player in camera mode.
    if (camera.active) camera.calibrate();
  }
  menu.updateCursor(camera.active && state.phase !== 'playing' ? camera.body : null, dt);

  // In camera mode, pause while nobody is in view.
  const upright = heldUpright();
  document.body.classList.toggle('held-upright', upright);
  const lost = camera.active && state.phase === 'playing' && !camera.tracked;
  const paused = lost || (upright && state.phase === 'playing');
  document.body.classList.toggle('is-paused', lost);
  document.getElementById('paused')!.classList.toggle('hidden', !lost);
  if (!paused) {
    update(state, dt, inp);
    for (const e of state.events) {
      if (e.type === 'fired') sfx.play('fire');
      else if (e.type === 'alienDestroyed') sfx.explosion();
      else if (e.type === 'shipHit') sfx.play('ship-hit');
      else if (e.type === 'shieldBroken') sfx.play('shield-break');
      else sfx.play('bullet-blocked');
    }
  }
  music.hold(paused);

  // Sounds that follow the state of the game rather than a single event.
  if (state.phase !== 'playing') turns.reset();
  else if (!paused && turns.update(state.moveX, dt)) sfx.turn();
  if (lost && !wasPaused) sfx.play('player-lost');
  wasPaused = lost;
  const tooClose = camera.active && camera.tooClose;
  tooCloseBanner.classList.toggle('hidden', !tooClose);
  // On small screens the camera preview would cover the ship, so during play it gives way to a slim
  // steering bar. The preview comes back whenever the player needs to see themselves.
  const slim = camera.active && compactScreen() && state.phase === 'playing' && !lost && !tooClose;
  document.body.classList.toggle('compact', compactScreen());
  preview.classList.toggle('slimmed', slim);
  steerBar.classList.toggle('hidden', !slim);
  if (slim) {
    steerDot.style.left = `${50 + camera.targetX * 46}%`;
    steerBar.classList.toggle('lost', !camera.tracked);
  }
  const second = Math.ceil(timeLeft(state));
  if (state.phase === 'playing' && second !== lastSecond && second <= 10 && second > 0) sfx.play('countdown');
  lastSecond = second;
  sfx.loop('engine', state.phase === 'playing' && !paused);
  sfx.loop('ambience', state.phase !== 'playing');

  if (state.phase !== phase) {
    phase = state.phase;
    if (phase === 'playing') {
      record = loadRecord(); // also starts a fresh day if the date has changed
      recordAtStart = record;
      passedRecord = false;
      showRecord();
      document.getElementById('results-record')!.classList.add('hidden');
      music.start();
      sfx.play('round-start');
      menu.show('none');
    }
    if (phase === 'results') {
      resultsAt = now;
      music.stop();
      const earned = score(state);
      addPoints(profile, earned);
      saveProfile(profile);
      document.getElementById('results-earned')!.textContent = earned > 0 ? `(+${earned})` : '';
      menu.show('results');
      sfx.play(state.lives <= 0 ? 'ship-destroyed' : 'round-complete');
      // A new score to beat: save it, and celebrate once the end-of-round sound has had its moment.
      const topRunner = beats(earned, recordAtStart);
      record = afterRound(recordAtStart, earned, profile.pilot, dayOf(new Date()));
      saveRecord(record);
      showRecord();
      document.getElementById('results-record')!.classList.toggle('hidden', !topRunner);
      if (topRunner) {
        window.setTimeout(() => {
          sfx.play('record-fanfare');
          confetti.burst();
        }, 1200);
        window.setTimeout(() => confetti.burst(120), 2400);
      }
    }
  }

  // Mid-round: the moment the player passes the score to beat.
  if (state.phase === 'playing' && !passedRecord && recordAtStart.score > 0 && score(state) > recordAtStart.score) {
    passedRecord = true;
    bannerUntil = now + 2800;
    sfx.play('new-best');
    confetti.burst(70);
  }
  recordBanner.classList.toggle('hidden', !(state.phase === 'playing' && now < bannerUntil));
  hud.update(state);
  const selecting = menu.screen === 'select';
  renderer.showcase(selecting, selecting ? menu.pilotFrames() : []);
  renderer.render(state, paused ? 0 : dt);
}

requestAnimationFrame(frame);

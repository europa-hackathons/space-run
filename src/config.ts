/** Every tunable number in one place. Distances are in game units (1 game unit = 1 Three.js unit). */
export const CONFIG = {
  // Round
  roundSeconds: 90,
  startLives: 3,
  invulnSeconds: 1.5,

  // World
  xLimit: 300,
  spawnZ: 2000,
  despawnZ: -260,

  // Ship
  shipSpeed: 400,
  shipRadius: 26,
  shipDepth: 28,

  /** Position steering (camera): how much faster than shipSpeed the ship may chase its target. */
  targetSpeedBoost: 1.6,
  /** Position steering: gap to the target, in game units, at which the ship banks fully. */
  targetBankDistance: 70,

  // Camera mode (body tracking)
  bodyControl: {
    /** Sideways movement, in shoulder widths, that sends the ship to the edge of the playfield. */
    steerRange: 0.9,
    /** Movement around the centre, as a share of steerRange, that is ignored. */
    deadZone: 0.07,
    /** Smoothing time for the steering signal, in seconds. */
    smoothing: 0.08,
    /** How far above the shoulder a wrist must be to count as "hand up", in shoulder widths. */
    handUpMargin: 0.2,
    /**
     * The player is too close when their shoulders are wider than this share of the camera picture.
     * Raised arms need about 3.6 shoulder widths of room, so beyond roughly 0.28 they leave the picture.
     */
    tooCloseWidth: 0.28,
    /** The warning clears once the shoulders are narrower than this. */
    tooCloseClear: 0.24,
    /** Seconds the player must be too close before the warning shows. */
    tooCloseDelay: 0.6,
    /** Seconds without a visible player before the game pauses. */
    lostAfter: 0.6,
    speedScale: 0.85,
    hitScale: 0.8,
  },

  // Bullets
  bulletSpeed: 1500,
  bulletRadius: 6,
  fireCooldown: 0.25,

  // Asteroids
  asteroidRadiusMin: 30,
  asteroidRadiusMax: 70,
  asteroidIntervalStart: 1.2,
  asteroidIntervalEnd: 0.4,
  /** Share of asteroids aimed at the ship's current position, so standing still is not safe. */
  asteroidAimChance: 0.35,

  // Aliens
  alienRadius: 35,
  alienSwayAmplitude: 80,
  alienSwayFrequency: 1.6,
  alienIntervalStart: 2.5,
  alienIntervalEnd: 1.0,

  // Difficulty
  flightSpeedStart: 500,
  flightSpeedEnd: 800,

  // Scoring
  pointsPerAlien: 100,
  pointsPerSecond: 10,

  // Shop (iteration 2). Points earned equal the round score.
  shop: {
    prices: { rapidFire: 1500, shield: 2000, twinLasers: 2500, extraLife: 3000 },
    rapidFireCooldown: 0.13,
    /** Sideways distance of each twin laser shot from the ship's centre. */
    twinLaserOffset: 16,
    extraLives: 1,
  },

  // Hand cursor for menus in camera mode. Distances are in shoulder widths of the player.
  cursor: {
    /** Seconds the dot must stay on a button to press it. */
    dwellSeconds: 1.0,
    /**
     * Each hand's reach box, which maps to the whole screen. It runs from the middle of the chest to
     * about an arm's length outside the shoulder, and from above the head down to the chest.
     */
    boxWidth: 1.8,
    boxHeight: 1.5,
    /** How far above the shoulders the centre of the box sits. */
    boxRaise: 0.25,
    /** How far outside its own shoulder the centre of a hand's box sits. */
    boxOutward: 0.4,
    /**
     * A hand only counts while its wrist is no lower than this far below the shoulders.
     * Arms hanging at the sides are well below it, so a resting player does not press anything.
     */
    raisedBelowShoulder: 0.75,
    /** The other hand takes over only when it is this much higher than the hand in use. */
    switchMargin: 0.5,
    /** Smoothing: lower minCutoff steadies a still hand more, higher beta follows fast moves more closely. */
    minCutoff: 0.8,
    beta: 3,
    /** Smoothing time for the shoulders, in seconds. */
    bodySmoothing: 0.35,
    /** How long the dot stays put when tracking briefly loses the hand, in seconds. */
    dropoutSeconds: 0.35,
    /** A button keeps hold of the dot until it moves this far outside the button, as a share of the button's size. */
    stickiness: 0.18,
  },

  // Rendering
  camera: { fov: 60, height: 95, distance: 175, lookAhead: 420, lookHeight: 12, followX: 0.85, lag: 6 },
  fog: { color: 0x04050d, near: 1100, far: 2000 },
  shipVisualRadius: 34,
  alienVisualScale: 1.2,
  starCount: 1400,

  /**
   * Per pilot: the ship and pilot models, the colours that shop parts take on that ship, the engine flame,
   * and where parts attach. Positions are [x, y, z] in the ship model's own Blender coordinates
   * (nose along -y, up +z, right side +x). Wing lasers and armour are mirrored to the left side.
   * `flip` turns a part upside down: the wing laser is modelled to hang under a wing, and is flipped to sit on top, where the camera can see it.
   */
  ships: {
    nova: {
      ship: 'ship.glb', pilot: 'pilot-nova.glb',
      palette: { body: 0x2a2c34, accent: 0xb81a1a, glow: 0x1a8cff }, flame: 0x4aa8ff,
      engine: { pos: [0.5, 1.33, 0.2], radius: 0.125 },
      mounts: {
        rapidFire: { pos: [0, 0.42, 0.4], flip: false },
        shield: { pos: [0, 1.05, 0.24], flip: false },
        twinLasers: { pos: [0.88, 0.3, 0.022], flip: true },
        extraLife: { pos: [0.27, -0.75, 0.03], flip: false },
      },
    },
    bolt: {
      ship: 'ship-bolt.glb', pilot: 'pilot-bolt.glb',
      palette: { body: 0xe8a013, accent: 0x34343c, glow: 0xff7a1a }, flame: 0xff8a2a,
      engine: { pos: [0.56, 1.45, 0.19], radius: 0.128 },
      mounts: {
        rapidFire: { pos: [0, 0.38, 0.47], flip: false },
        shield: { pos: [0, 1.02, 0.2], flip: false },
        twinLasers: { pos: [0.92, 0.2, 0.049], flip: true },
        extraLife: { pos: [0.39, -0.85, 0.04], flip: false },
      },
    },
    zuri: {
      ship: 'ship-zuri.glb', pilot: 'pilot-zuri.glb',
      palette: { body: 0xe6e9ee, accent: 0x1c9aa6, glow: 0x2fe6ff }, flame: 0x4fe8ff,
      engine: { pos: [0.47, 1.34, 0.13], radius: 0.118 },
      mounts: {
        rapidFire: { pos: [0, 0.66, 0.346], flip: false },
        shield: { pos: [0, 1.08, 0.18], flip: false },
        twinLasers: { pos: [0.9, 0.3, 0.033], flip: true },
        extraLife: { pos: [0.28, -0.8, 0.03], flip: false },
      },
    },
  },
  /** Which model each shop part uses. */
  partModels: {
    rapidFire: 'part-rapid-fire.glb',
    shield: 'part-shield.glb',
    twinLasers: 'part-wing-laser.glb',
    extraLife: 'part-armor.glb',
  },
  /** Pilot select screen: how far the camera stands from the line-up, and the tallest pilot model's height. */
  showcase: { cameraDistance: 300, pilotModelHeight: 2.25 },

  // Model files in public/models. Missing files are skipped.
  models: {
    aliens: ['alien-saucer.glb', 'alien-claw.glb', 'alien-fighter.glb', 'alien-panels.glb', 'alien-pod.glb', 'alien-heavy.glb'],
    asteroids: ['asteroid-1.glb', 'asteroid-2.glb', 'asteroid-3.glb', 'asteroid-4.glb', 'asteroid-5.glb', 'asteroid-6.glb'],
  },
};

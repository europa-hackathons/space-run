/** Tunables for when a sideways move counts as a manoeuvre worth a sound. */
export const TURN = {
  /** How hard the ship must be steering (0..1) for a turn to begin. */
  start: 0.5,
  /** Steering below this ends the turn, so the next push counts as a new one. */
  end: 0.2,
  /** Shortest time between two turn sounds, in seconds. */
  cooldown: 0.55,
};

/**
 * Spots the start of a manoeuvre: the ship beginning to steer hard, or swinging from one side to the other.
 * Small corrections and holding a turn do not count, and turns in quick succession are limited by a cooldown.
 */
export class TurnDetector {
  private direction = 0;
  private sinceLast = Infinity;

  /** Call every frame with the ship's steering (-1 left to 1 right). Returns true when a turn starts. */
  update(moveX: number, dt: number): boolean {
    this.sinceLast += dt;
    const strength = Math.abs(moveX);
    if (strength < TURN.end) {
      this.direction = 0;
      return false;
    }
    if (strength < TURN.start) return false;
    const direction = Math.sign(moveX);
    if (direction === this.direction) return false;
    this.direction = direction;
    if (this.sinceLast < TURN.cooldown) return false;
    this.sinceLast = 0;
    return true;
  }

  reset(): void {
    this.direction = 0;
    this.sinceLast = Infinity;
  }
}

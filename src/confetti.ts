interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  spin: number;
  angle: number;
  color: string;
}

const COLORS = ['#ffd45a', '#7dff6a', '#3aa0ff', '#ff4d5a', '#ffffff', '#ff9d2e', '#2fe6ff'];

/** A short burst of confetti over the whole screen, drawn on its own canvas above everything else. */
export class Confetti {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx = this.canvas.getContext('2d')!;
  private pieces: Piece[] = [];
  private last = 0;
  private running = false;

  constructor() {
    this.canvas.id = 'confetti';
    this.canvas.setAttribute('aria-hidden', 'true');
    document.getElementById('app')!.appendChild(this.canvas);
  }

  /** Throws confetti up from the bottom corners. Calling it again adds more. */
  burst(count = 180): void {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const w = (this.canvas.width = window.innerWidth);
    const h = (this.canvas.height = window.innerHeight);
    for (let i = 0; i < count; i++) {
      const fromLeft = i % 2 === 0;
      const speed = h * (0.9 + Math.random() * 0.9);
      const angle = (fromLeft ? -Math.PI / 3 : (-2 * Math.PI) / 3) + (Math.random() - 0.5) * 0.9;
      this.pieces.push({
        x: fromLeft ? 0 : w,
        y: h,
        vx: Math.cos(angle) * speed * 0.75,
        vy: Math.sin(angle) * speed,
        size: Math.max(6, Math.min(w, h) * (0.008 + Math.random() * 0.012)),
        spin: (Math.random() - 0.5) * 14,
        angle: Math.random() * Math.PI,
        color: COLORS[i % COLORS.length],
      });
    }
    if (!this.running) {
      this.running = true;
      this.last = performance.now();
      requestAnimationFrame((t) => this.frame(t));
    }
  }

  private frame(now: number): void {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const { ctx, canvas } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const gravity = canvas.height * 1.5;
    for (const p of this.pieces) {
      p.vy += gravity * dt;
      p.vx *= 1 - 0.6 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.color;
      // Squash the height with the spin so pieces look like they tumble.
      ctx.fillRect(-p.size / 2, (-p.size / 2) * Math.abs(Math.cos(p.angle * 2)), p.size, p.size * Math.abs(Math.cos(p.angle * 2)) + 1);
      ctx.restore();
    }
    this.pieces = this.pieces.filter((p) => p.y < canvas.height + 40);
    if (this.pieces.length) {
      requestAnimationFrame((t) => this.frame(t));
    } else {
      this.running = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }
}

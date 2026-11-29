import * as THREE from 'three';
import { CONFIG as C } from '../config';
import { flightSpeed, type GameState } from '../game';
import { PARTS, PILOTS, type PartId, type PilotId } from '../profile';
import type { Models } from './models';

interface Flash {
  mesh: THREE.Mesh;
  age: number;
  life: number;
  from: number;
  to: number;
}

const STAR_DEPTH = 2400;

/** A card's place on screen, as fractions of the view: 0 is the left or top edge, 1 the right or bottom. */
export interface CardFrame {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Draws the game state with Three.js. Game x maps to x, game z (distance ahead) maps to -z. */
export class Renderer {
  private readonly gl: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(C.camera.fov, 16 / 9, 1, 4000);
  private readonly ship = new THREE.Group();
  /** Holds the current pilot's ship model and its parts; rebuilt by setPilot(). */
  private readonly hull = new THREE.Group();
  private flames: THREE.Mesh[] = [];
  private readonly shield: THREE.Mesh;
  private readonly show = new THREE.Group();
  private showing = false;
  private sizedFor = '';
  private frames: CardFrame[] = [];
  private readonly partMaterials = new Map<string, THREE.Material>();
  private readonly stars: THREE.Points;
  private readonly asteroids = new Map<number, THREE.Object3D>();
  private readonly aliens = new Map<number, THREE.Object3D>();
  private readonly bullets = new Map<number, THREE.Object3D>();
  private readonly bulletGeo = new THREE.BoxGeometry(3, 3, 46);
  private readonly bulletMat = new THREE.MeshBasicMaterial({ color: 0x8fdcff, fog: false });
  private readonly flashGeo = new THREE.IcosahedronGeometry(1, 1);
  private flashes: Flash[] = [];
  private t = 0;
  private camX = 0;
  private bank = 0;
  private shake = 0;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly models: Models) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;

    this.scene.background = new THREE.Color(C.fog.color);
    this.scene.fog = new THREE.Fog(C.fog.color, C.fog.near, C.fog.far);

    this.scene.add(new THREE.HemisphereLight(0x9fb0ff, 0x14121c, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 3.0);
    key.position.set(-0.5, 1, 0.9); // from above and behind the camera
    const rim = new THREE.DirectionalLight(0x3b6cff, 2.6);
    rim.position.set(0.7, 0.35, -1); // blue light from ahead, for the edge glow on rocks and hulls
    this.scene.add(key, rim);

    this.stars = this.makeStars();
    this.scene.add(this.stars);

    this.hull.rotation.y = Math.PI; // the exported models have their nose along +Z; flight direction is -Z
    this.ship.add(this.hull);
    this.shield = new THREE.Mesh(
      new THREE.IcosahedronGeometry(C.shipVisualRadius * 1.12, 2),
      new THREE.MeshBasicMaterial({ color: 0x4aa8ff, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
    );
    this.shield.scale.set(1, 0.5, 1.1);
    this.ship.add(this.shield);
    this.scene.add(this.ship);
    this.setPilot(null, []);

    this.show.visible = false;
    this.scene.add(this.show);
    this.buildShowcase();

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  private makeStars(): THREE.Points {
    const pos = new Float32Array(C.starCount * 3);
    for (let i = 0; i < C.starCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 3600;
      pos[i * 3 + 1] = (Math.random() - 0.4) * 1800;
      pos[i * 3 + 2] = 250 - Math.random() * STAR_DEPTH;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 1.8, sizeAttenuation: false, fog: false }));
  }

  /** A copy of a ship with the given parts fitted and coloured for that ship. Unit radius, nose along +Z. */
  private buildShip(pilot: PilotId, parts: readonly PartId[]): THREE.Object3D {
    const source = this.models.ships[pilot];
    const ship = source.clone(true);
    const model = ship.children[0]; // the original model, in its own coordinates
    const cfg = C.ships[pilot];
    for (const part of PARTS) {
      const partModel = this.models.parts[part];
      if (!parts.includes(part) || !partModel) continue;
      const mount = cfg.mounts[part];
      const mirrored = part === 'twinLasers' || part === 'extraLife';
      for (const side of mirrored ? [1, -1] : [1]) {
        const piece = partModel.clone(true);
        piece.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (mesh.isMesh) mesh.material = this.partMaterial(pilot, mesh.material as THREE.MeshStandardMaterial);
        });
        const [x, y, z] = mount.pos;
        piece.position.set(side * x, z, -y); // Blender (x, y, z) is glTF (x, z, -y)
        piece.scale.x = side;
        if (mount.flip) piece.rotation.z = Math.PI;
        model.add(piece);
      }
    }
    return ship;
  }

  /** Part materials are shared between ships, so each ship gets its own recoloured copies. */
  private partMaterial(pilot: PilotId, original: THREE.MeshStandardMaterial): THREE.Material {
    const key = `${pilot}:${original.name}`;
    let mat = this.partMaterials.get(key);
    if (!mat) {
      const palette = C.ships[pilot].palette;
      const copy = original.clone();
      if (original.name.startsWith('Part_Body')) copy.color.setHex(palette.body);
      else if (original.name.startsWith('Part_Accent')) copy.color.setHex(palette.accent);
      else if (original.name.startsWith('Part_Glow')) {
        copy.color.setHex(palette.glow);
        copy.emissive.setHex(palette.glow);
      }
      mat = copy;
      this.partMaterials.set(key, mat);
    }
    return mat;
  }

  /** Shows the chosen pilot's ship with the player's parts. With no pilot yet, shows the first ship. */
  setPilot(pilot: PilotId | null, parts: readonly PartId[]): void {
    const id = pilot ?? PILOTS[0];
    const cfg = C.ships[id];
    this.hull.clear();
    const ship = this.buildShip(id, parts);
    ship.scale.setScalar(C.shipVisualRadius);
    this.hull.add(ship);

    // Engine flames: one per engine, mirrored, in the ship's colour.
    for (const flame of this.flames) this.ship.remove(flame);
    const unit = this.models.ships[id].children[0].scale.x * C.shipVisualRadius; // model units to game units
    const [ex, ey, ez] = cfg.engine.pos;
    const geo = new THREE.ConeGeometry(cfg.engine.radius * 0.7, 1.1, 10);
    geo.translate(0, 0.55, 0); // base at the origin so scaling stretches it backwards
    const mat = new THREE.MeshBasicMaterial({
      color: cfg.flame, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    this.flames = [-1, 1].map((side) => {
      const flame = new THREE.Mesh(geo, mat);
      flame.rotation.x = Math.PI / 2; // tip points backwards (+Z)
      // The hull is turned half a circle, so the model's rear (+y in Blender) ends up at +Z here.
      flame.position.set(side * ex * unit, ez * unit, ey * unit);
      flame.userData.unit = unit;
      this.ship.add(flame);
      return flame;
    });
  }

  /** The three pilots with their ships, lined up for the pilot select screen. */
  private buildShowcase(): void {
    PILOTS.forEach((id) => {
      const slot = new THREE.Group();
      const ship = this.buildShip(id, []);
      slot.add(ship);
      const pilot = this.models.pilots[id]?.clone(true);
      if (pilot) {
        slot.add(pilot);
      }
      this.show.add(slot);
    });
  }

  /**
   * Switches between the game view and the pilot select line-up. `frames` says where each pilot's card is
   * on screen (as fractions of the view, left to right), so the 3D pilots and ships sit inside their cards
   * at any window shape.
   */
  showcase(on: boolean, frames: CardFrame[] = []): void {
    this.showing = on;
    this.frames = frames;
  }

  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.sizedFor = `${w}x${h}`;
    this.gl.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // On tall (portrait) screens, widen the vertical field of view so the sides stay visible.
    const minHalfHorizontal = THREE.MathUtils.degToRad(33);
    const halfVertical = Math.max(THREE.MathUtils.degToRad(C.camera.fov / 2), Math.atan(Math.tan(minHalfHorizontal) / aspect));
    this.camera.fov = Math.min(100, THREE.MathUtils.radToDeg(halfVertical * 2));
    this.camera.updateProjectionMatrix();
  }

  private sync<T extends { id: number }>(
    items: T[], pool: Map<number, THREE.Object3D>, create: (item: T) => THREE.Object3D, place: (obj: THREE.Object3D, item: T) => void,
  ): void {
    const seen = new Set<number>();
    for (const item of items) {
      seen.add(item.id);
      let obj = pool.get(item.id);
      if (!obj) {
        obj = create(item);
        pool.set(item.id, obj);
        this.scene.add(obj);
      }
      place(obj, item);
    }
    for (const [id, obj] of pool) {
      if (!seen.has(id)) {
        this.scene.remove(obj);
        pool.delete(id);
      }
    }
  }

  private flash(x: number, z: number, color: number, from: number, to: number, life: number): void {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const mesh = new THREE.Mesh(this.flashGeo, mat);
    mesh.position.set(x, 6, -z);
    this.scene.add(mesh);
    this.flashes.push({ mesh, age: 0, life, from, to });
  }

  render(s: GameState, dt: number): void {
    // Phones can report a rotation before the page has its new shape, so check the real size every frame.
    if (`${this.canvas.clientWidth}x${this.canvas.clientHeight}` !== this.sizedFor) this.resize();
    this.t += dt;
    const playing = s.phase === 'playing';
    const speed = playing ? flightSpeed(s) : C.flightSpeedStart * (s.phase === 'start' ? 0.6 : 0.25);

    // Stars stream towards the camera and wrap around.
    const pos = this.stars.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let z = pos.getZ(i) + speed * dt * 0.8;
      if (z > 250) z -= STAR_DEPTH;
      pos.setZ(i, z);
    }
    pos.needsUpdate = true;
    this.stars.position.x = this.camX * 0.5;

    // Ship
    const k = Math.min(1, dt * 8);
    this.bank += ((playing ? s.moveX : 0) - this.bank) * k;
    this.ship.position.set(s.shipX, Math.sin(this.t * 2.2) * 1.5, 0);
    this.ship.rotation.set(0, -this.bank * 0.12, -this.bank * 0.5);
    const blinkOff = s.invuln > 0 && Math.floor(s.invuln * 12) % 2 === 1;
    this.ship.visible = !this.showing && !(blinkOff || (s.phase === 'results' && s.lives <= 0));
    for (const [i, flame] of this.flames.entries()) {
      const unit = flame.userData.unit as number;
      flame.scale.set(unit, unit * (0.8 + 0.25 * Math.sin(this.t * 40 + i * 2) + 0.15 * Math.random()) * (playing ? 1 : 0.7), unit);
    }
    this.shield.visible = playing && s.shield;
    this.shield.rotation.y = this.t * 0.6;
    (this.shield.material as THREE.MeshBasicMaterial).opacity = 0.06 + 0.025 * Math.sin(this.t * 5);

    this.sync(s.asteroids, this.asteroids,
      (a) => {
        const list = this.models.asteroids;
        const obj = list[Math.floor(a.seed * list.length) % list.length].clone(true);
        obj.scale.setScalar(a.radius);
        obj.rotation.set(a.seed * 20, a.seed * 50, a.seed * 90);
        obj.userData.spin = new THREE.Vector3(Math.sin(a.seed * 31) * 0.8, Math.cos(a.seed * 57) * 0.8, Math.sin(a.seed * 83) * 0.5);
        return obj;
      },
      (obj, a) => {
        obj.position.set(a.x, 0, -a.z);
        const spin = obj.userData.spin as THREE.Vector3;
        obj.rotation.x += spin.x * dt;
        obj.rotation.y += spin.y * dt;
        obj.rotation.z += spin.z * dt;
      });

    this.sync(s.aliens, this.aliens,
      (a) => {
        const list = this.models.aliens;
        const obj = list[Math.floor(a.seed * list.length) % list.length].clone(true);
        obj.scale.setScalar(a.radius * C.alienVisualScale);
        return obj;
      },
      (obj, a) => {
        obj.position.set(a.x, 4 + Math.sin(this.t * 3 + a.swayPhase) * 4, -a.z);
        // The exported models have their nose along +Z, so aliens already face the player.
        obj.rotation.set(0.12, 0, Math.sin(this.t * C.alienSwayFrequency + a.swayPhase) * 0.25);
      });

    this.sync(s.bullets, this.bullets,
      () => new THREE.Mesh(this.bulletGeo, this.bulletMat),
      (obj, b) => obj.position.set(b.x, 3, -b.z));

    for (const e of s.events) {
      if (e.type === 'alienDestroyed') {
        this.flash(e.x, e.z, 0x7dff6a, 25, 110, 0.4);
        this.flash(e.x, e.z, 0xffffff, 10, 55, 0.2);
      } else if (e.type === 'shipHit') {
        this.flash(s.shipX, 0, 0xff5a3c, 30, 120, 0.45);
        this.shake = 0.4;
      } else if (e.type === 'shieldBroken') {
        this.flash(s.shipX, 0, 0x4aa8ff, 40, 150, 0.5);
        this.shake = 0.2;
      } else if (e.type === 'bulletBlocked') {
        this.flash(e.x, e.z, 0xbfe6ff, 6, 26, 0.15);
      }
    }
    this.flashes = this.flashes.filter((f) => {
      f.age += dt;
      const p = f.age / f.life;
      if (p >= 1) {
        this.scene.remove(f.mesh);
        (f.mesh.material as THREE.Material).dispose();
        return false;
      }
      f.mesh.scale.setScalar(f.from + (f.to - f.from) * p);
      (f.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - p;
      return true;
    });

    // Camera follows the ship sideways with a small lag.
    const cam = C.camera;
    this.camX += (s.shipX * cam.followX - this.camX) * Math.min(1, dt * cam.lag);
    this.shake = Math.max(0, this.shake - dt);
    const jitter = this.shake * 14;
    this.camera.position.set(this.camX + (Math.random() - 0.5) * jitter, cam.height + (Math.random() - 0.5) * jitter, cam.distance);
    this.camera.lookAt(this.camX, cam.lookHeight, -cam.lookAhead);

    // Pilot select: hide the round and show the three pilots facing a fixed camera.
    this.show.visible = this.showing;
    for (const pool of [this.asteroids, this.aliens, this.bullets]) for (const obj of pool.values()) obj.visible = !this.showing;
    if (this.showing) {
      const sc = C.showcase;
      // Look straight ahead at the line-up, so screen positions map simply onto the plane the models stand on.
      this.camera.position.set(0, 0, sc.cameraDistance);
      this.camera.lookAt(0, 0, 0);
      const halfHeight = sc.cameraDistance * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
      const halfWidth = halfHeight * this.camera.aspect;
      const toX = (f: number) => (f * 2 - 1) * halfWidth;
      const toY = (f: number) => (1 - f * 2) * halfHeight;
      this.show.children.forEach((slot, i) => {
        // Without card positions (not laid out yet), fall back to three even columns.
        const frame = this.frames[i] ?? { left: i / 3 + 0.02, right: (i + 1) / 3 - 0.02, top: 0.2, bottom: 0.92 };
        const width = toX(frame.right) - toX(frame.left);
        const height = toY(frame.top) - toY(frame.bottom);
        slot.position.x = (toX(frame.left) + toX(frame.right)) / 2;
        slot.scale.setScalar(1);
        // The ship takes the upper part of the card, the pilot stands in the lower part above the name.
        const shipSize = Math.min(width * 0.37, height * 0.2);
        const pilotHeight = Math.min(height * 0.36, width * 0.75);
        const [ship, pilot] = slot.children;
        ship.scale.setScalar(shipSize);
        ship.position.y = toY(frame.top) - height * 0.24;
        ship.rotation.set(0.35, this.t * 0.7 + i, 0);
        if (pilot) {
          pilot.scale.setScalar(pilotHeight / sc.pilotModelHeight);
          pilot.position.y = toY(frame.bottom) + height * 0.2;
          pilot.rotation.y = Math.sin(this.t * 0.9 + i) * 0.5; // pilots look around
        }
      });
    }

    this.gl.render(this.scene, this.camera);
  }
}

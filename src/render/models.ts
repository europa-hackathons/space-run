import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CONFIG as C } from '../config';
import { PARTS, PILOTS, type PartId, type PilotId } from '../profile';

/** Every model is scaled to a radius of 1, so the renderer can scale it to a game radius. */
export interface Models {
  /** One ship per pilot. `userData.model` is the original model, in its own coordinates, for attaching parts. */
  ships: Record<PilotId, THREE.Object3D>;
  /** Pilot characters in their original size (about 2 units tall), feet at the origin. */
  pilots: Partial<Record<PilotId, THREE.Object3D>>;
  /** Shop parts in the same scale as the unscaled ship models. */
  parts: Partial<Record<PartId, THREE.Object3D>>;
  aliens: THREE.Object3D[];
  asteroids: THREE.Object3D[];
}

function unitSize(obj: THREE.Object3D, horizontalOnly: boolean): THREE.Object3D {
  const size = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
  const half = (horizontalOnly ? Math.max(size.x, size.z) : Math.max(size.x, size.y, size.z)) / 2;
  obj.scale.multiplyScalar(1 / (half || 1));
  const group = new THREE.Group();
  group.add(obj);
  group.userData.model = obj;
  return group;
}

/** Optional single file holding every model as base64, used where .glb files cannot be served. */
type ModelPack = Record<string, string>;

async function loadPack(): Promise<ModelPack | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}models.json`);
    return res.ok ? ((await res.json()) as ModelPack) : null;
  } catch {
    return null;
  }
}

function decode(base64: string): ArrayBuffer {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

/** Loads one model. `horizontalOnly` picks how it is scaled to radius 1; null keeps its original size. */
async function load(loader: GLTFLoader, pack: ModelPack | null, file: string, horizontalOnly: boolean | null): Promise<THREE.Object3D | null> {
  try {
    const gltf = pack?.[file]
      ? await loader.parseAsync(decode(pack[file]), '')
      : await loader.loadAsync(`${import.meta.env.BASE_URL}models/${file}`);
    return horizontalOnly === null ? gltf.scene : unitSize(gltf.scene, horizontalOnly);
  } catch {
    console.warn(`Model ${file} is missing or invalid, skipping it.`);
    return null;
  }
}

function fallbackShip(): THREE.Object3D {
  const mesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.55, 1.8, 6),
    new THREE.MeshStandardMaterial({ color: 0x8a90a8, flatShading: true }),
  );
  mesh.rotation.x = -Math.PI / 2; // tip points along -Z, the flight direction
  const group = new THREE.Group().add(mesh);
  group.userData.model = mesh;
  return group;
}

function fallbackAlien(): THREE.Object3D {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0x2c8a3a, emissive: 0x1d6b25, flatShading: true }),
  );
  mesh.scale.y = 0.35;
  return new THREE.Group().add(mesh);
}

function fallbackAsteroid(): THREE.Object3D {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(pos, i);
    // Same displacement for vertices that share a position, so the surface stays closed.
    const n = Math.sin(v.x * 7.1) * Math.cos(v.y * 5.3) * Math.sin(v.z * 6.7);
    v.multiplyScalar(0.85 + 0.2 * n);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return new THREE.Group().add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x55525e, flatShading: true })));
}

export async function loadModels(): Promise<Models> {
  const loader = new GLTFLoader();
  const pack = await loadPack();
  const [ships, pilots, parts, aliens, asteroids] = await Promise.all([
    Promise.all(PILOTS.map((id) => load(loader, pack, C.ships[id].ship, true))),
    Promise.all(PILOTS.map((id) => load(loader, pack, C.ships[id].pilot, null))),
    Promise.all(PARTS.map((id) => load(loader, pack, C.partModels[id], null))),
    Promise.all(C.models.aliens.map((f) => load(loader, pack, f, true))),
    Promise.all(C.models.asteroids.map((f) => load(loader, pack, f, false))),
  ]);
  const found = (list: (THREE.Object3D | null)[]) => list.filter((m): m is THREE.Object3D => m !== null);
  const alienModels = found(aliens);
  const asteroidModels = found(asteroids);
  // A pilot whose ship is missing flies the first ship that did load.
  const anyShip = ships.find((m) => m !== null) ?? fallbackShip();
  const byId = <K extends string, V>(ids: readonly K[], list: (V | null)[]) =>
    Object.fromEntries(ids.map((id, i) => [id, list[i]]).filter(([, m]) => m !== null)) as Partial<Record<K, V>>;
  return {
    ships: Object.fromEntries(PILOTS.map((id, i) => [id, ships[i] ?? anyShip])) as Record<PilotId, THREE.Object3D>,
    pilots: byId(PILOTS, pilots),
    parts: byId(PARTS, parts),
    aliens: alienModels.length ? alienModels : [fallbackAlien()],
    asteroids: asteroidModels.length ? asteroidModels : [fallbackAsteroid()],
  };
}

/**
 * Skin patch and wound bed under the strip, driven by AssayState.wound: redness spreads
 * with inflammation, the bed darkens and bacteria colonise it with bacterial load.
 * Explode slides it toward the viewer, like a dressing lifted off the wound.
 */
import * as THREE from 'three';
import { L, type Component, type Frame } from './ctx';
import { clamp, glowTexture, mulberry32, noiseTexture, slabGeometry, TAU } from './util';

const W = 11;
const D = 5.2;
const T = 0.5;
const CX = L.we.x + 0.5;
const COLONY = 260;

export interface Wound extends Component {
  group: THREE.Group;
  corners(explode: number): THREE.Vector3[];
  floorY(explode: number): number;
}

const offset = (e: number): [number, number] => [-0.012 - 0.9 * e, 2.9 * e];

export function buildWound(root: THREE.Group): Wound {
  const rng = mulberry32(77);
  const group = new THREE.Group();
  group.name = 'wound';
  group.visible = false;
  root.add(group);

  const bump = noiseTexture(91, 128, 40);
  bump.repeat.set(0.4, 0.4);
  const skin = new THREE.Mesh(
    slabGeometry(W, D, T, 0.7, 0.06),
    new THREE.MeshPhysicalMaterial({ color: 0x9a5f42, roughness: 0.62, bumpMap: bump, bumpScale: 0.8, sheen: 0.2, sheenColor: new THREE.Color(0xffb48c) }),
  );
  skin.position.y = -T;
  skin.receiveShadow = true;
  skin.castShadow = true;
  group.add(skin);

  const flat = (w: number, d: number, mat: THREE.Material, y: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(CX, y, 0);
    group.add(m);
    return m;
  };
  const redMat = new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xc8102e, transparent: true, opacity: 0, depthWrite: false });
  const red = flat(1, 1, redMat, 0.004);

  // irregular wound outline
  const shape = new THREE.Shape();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * TAU;
    const r = 1 + 0.07 * Math.sin(3 * a + 1) + 0.05 * Math.sin(5 * a) + 0.03 * Math.sin(9 * a + 2);
    const [x, y] = [1.35 * r * Math.cos(a), 0.85 * r * Math.sin(a)];
    if (i) shape.lineTo(x, y);
    else shape.moveTo(x, y);
  }
  const edge = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: 0xe39a8a, roughness: 0.6 }));
  edge.rotation.x = -Math.PI / 2;
  edge.scale.setScalar(1.12);
  edge.position.set(CX, 0.007, 0);
  edge.receiveShadow = true;
  const bedMat = new THREE.MeshPhysicalMaterial({ color: 0xb23a3a, roughness: 0.5, bumpMap: bump, bumpScale: 2.5, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const bed = new THREE.Mesh(new THREE.ShapeGeometry(shape), bedMat);
  bed.rotation.x = -Math.PI / 2;
  bed.position.set(CX, 0.01, 0);
  bed.receiveShadow = true;
  group.add(edge, bed);

  const rod = new THREE.CapsuleGeometry(0.022, 0.06, 3, 8);
  rod.rotateZ(Math.PI / 2);
  const colony = new THREE.InstancedMesh(rod, new THREE.MeshStandardMaterial({ color: 0xb8d43a, emissive: 0x2b3a00, roughness: 0.5 }), COLONY);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < COLONY; i++) {
    const a = rng() * TAU;
    const r = Math.sqrt(rng()) * 0.9;
    m4.compose(new THREE.Vector3(CX + 1.35 * r * Math.cos(a), 0.03, 0.85 * r * Math.sin(a)), q.setFromAxisAngle(up, rng() * TAU), one);
    colony.setMatrixAt(i, m4);
  }
  colony.count = 0;
  group.add(colony);

  const calm = new THREE.Color(0xc4574f);
  const infected = new THREE.Color(0x6e1626);
  let load = 0;
  let redness = 0;

  return {
    group,
    floorY: (e) => offset(e)[0] - T,
    corners(e) {
      const [y, z] = offset(e);
      const pts: THREE.Vector3[] = [];
      for (const x of [-W / 2, W / 2]) for (const h of [-T, 0]) for (const s of [-D / 2, D / 2]) pts.push(new THREE.Vector3(x, y + h, z + s));
      return pts;
    },
    update(f: Frame) {
      const w = f.state.wound;
      if (!w) return;
      const k = 1 - Math.exp(-f.dt / 0.4);
      load += (clamp(w.load, 0, 1) - load) * k;
      redness += (clamp(w.inflammation, 0, 1) - redness) * k;
      const [y, z] = offset(f.explode);
      group.position.set(0, y, z);
      redMat.opacity = clamp(redness * 2.2, 0, 0.95);
      red.scale.set(6 + 3 * redness, 4.6 + 1.6 * redness, 1);
      bedMat.color.copy(calm).lerp(infected, clamp(load * 1.6, 0, 1));
      bedMat.clearcoat = clamp(w.moisture, 0, 1);
      bedMat.roughness = 0.75 - 0.45 * clamp(w.moisture, 0, 1);
      colony.count = Math.round(COLONY * clamp(load * 1.5, 0, 1));
    },
  };
}

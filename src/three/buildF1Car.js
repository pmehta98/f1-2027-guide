// Procedural 2027-spec Formula 1 car.
//
// Axes: +Z forward (nose), +Y up, ±X lateral. Units: metres. Ground plane at y = 0.
// The midpoint between the axles sits at the origin.
//
// The car is organised into exactly 22 THREE.Groups, one per entry in data/parts.json:
//   group.name             === part id
//   group.userData.partId  === part id
//   group.userData.layer   === 'bodywork' | 'internal' | 'running-gear'
//   group.userData.explodeOffset : THREE.Vector3 — where the whole group travels in the exploded view
//   group.userData.restPosition  : THREE.Vector3 — the assembled position (always the origin here)
//
// Symmetric parts (sidepods, suspension, brakes, rims, tyres) also have child groups (one per side or
// per wheel corner) carrying their own `userData.explodeOffset`, so the left and right sides
// separate in opposite directions. Step 4 should move *any* Object3D that has userData.explodeOffset:
//   obj.position = obj.userData.restPosition + obj.userData.explodeOffset * t
// and raise the whole car by EXPLODE_LIFT * t so floor/plank offsets clear the ground.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import partsData from '../data/parts.json';
import { createMaterials } from './materials.js';
import {
  loftGeometry,
  wingGeometry,
  sidePlateGeometry,
  smoothSidePlateGeometry,
  planPlateGeometry,
  strutMesh,
  tubeMesh,
  revolveX,
} from './geometry.js';

// ---------------------------------------------------------------------------------------------
// 2027 Technical Regulations — key dimensions
// ---------------------------------------------------------------------------------------------
export const CAR = {
  wheelbase: 3.4, // C2.3.3 max wheelbase
  maxWidth: 1.9, // C2.3.1 max overall width
  frontPlankLength: 0.6, // C3.6.2 — front plank section cut from 900 mm to 600 mm for 2027
  tyreRadius: 0.3525, // ~705 mm diameter 18" tyres
  rimRadius: 0.2286, // 18 in rim
  frontTyreWidth: 0.28,
  rearTyreWidth: 0.375,
};
CAR.frontAxleZ = CAR.wheelbase / 2;
CAR.rearAxleZ = -CAR.wheelbase / 2;
CAR.frontWheelX = CAR.maxWidth / 2 - CAR.frontTyreWidth / 2;
CAR.rearWheelX = CAR.maxWidth / 2 - CAR.rearTyreWidth / 2;

/** How far the whole car should rise in the fully exploded view (so downward offsets clear the floor). */
export const EXPLODE_LIFT = 0.8;

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const deg = THREE.MathUtils.degToRad;

// layer + explode vector per part. `sides` = lateral travel for each side/corner child group.
const PART_SPECS = {
  'front-wing': { layer: 'bodywork', explode: [0, 0, 1.1] },
  'nose-cone': { layer: 'bodywork', explode: [0, 0.35, 0.75] },
  sidepods: { layer: 'bodywork', explode: [0, 0.25, 0], sides: 0.7 },
  'engine-cover': { layer: 'bodywork', explode: [0, 1.25, -0.1] },
  'floor-diffuser': { layer: 'bodywork', explode: [0, -0.35, 0] },
  'rear-wing': { layer: 'bodywork', explode: [0, 0.5, -1.25] },
  'survival-cell': { layer: 'internal', explode: [0, 0, 0] },
  halo: { layer: 'internal', explode: [0, 0.6, 0.35] },
  plank: { layer: 'internal', explode: [0, -0.7, 0] },
  'steering-wheel': { layer: 'internal', explode: [0, 0.55, 0.9] },
  'fuel-cell': { layer: 'internal', explode: [0, 0.55, 0] },
  ice: { layer: 'internal', explode: [0, 0.45, 0] },
  turbocharger: { layer: 'internal', explode: [0, 0.65, -0.45] },
  'mgu-k': { layer: 'internal', explode: [-0.7, 0, -0.2] },
  'energy-store': { layer: 'internal', explode: [-1.25, 0, 0] },
  exhaust: { layer: 'internal', explode: [0, 0.35, -0.75] },
  gearbox: { layer: 'internal', explode: [0, 0, -0.9] },
  'front-suspension': { layer: 'running-gear', explode: [0, 0, 0], sides: 0.35 },
  'rear-suspension': { layer: 'running-gear', explode: [0, 0, 0], sides: 0.35 },
  brakes: { layer: 'running-gear', explode: [0, 0, 0], sides: 0.55 },
  'wheel-rims': { layer: 'running-gear', explode: [0, 0, 0], sides: 0.95 },
  tyres: { layer: 'running-gear', explode: [0, 0, 0], sides: 1.45 },
};

// ---------------------------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------------------------
function mesh(geometry, material, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0 } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  return m;
}

const rbox = (w, h, d, r = 0.01, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2));

/** Mirror of a group across the car centreline (x = 0). Geometry and materials are shared. */
function mirrorClone(group) {
  const m = group.clone(true);
  m.scale.x *= -1;
  return m;
}

/** Builds the +X ("left", from the driver's seat) side, mirrors it and tags both with lateral explode offsets. */
function addSides(parent, id, travel, buildLeft) {
  const left = new THREE.Group();
  buildLeft(left);
  const right = mirrorClone(left);
  left.name = `${id}:L`;
  right.name = `${id}:R`;
  left.userData = { side: 'L', explodeOffset: V(travel, 0, 0), restPosition: left.position.clone() };
  right.userData = { side: 'R', explodeOffset: V(-travel, 0, 0), restPosition: right.position.clone() };
  parent.add(left, right);
}

const CORNERS = [
  { id: 'FL', axle: 'front', side: 1 },
  { id: 'FR', axle: 'front', side: -1 },
  { id: 'RL', axle: 'rear', side: 1 },
  { id: 'RR', axle: 'rear', side: -1 },
];

function axleInfo(axle) {
  const front = axle === 'front';
  const W = front ? CAR.frontTyreWidth : CAR.rearTyreWidth;
  const x = front ? CAR.frontWheelX : CAR.rearWheelX;
  return {
    front,
    W,
    x,
    z: front ? CAR.frontAxleZ : CAR.rearAxleZ,
    y: CAR.tyreRadius,
    ux: x - W / 2 + 0.03, // upright centre (inboard side of the rim)
  };
}

/** Builds one group per wheel corner. `build(group, info)` constructs the +X corner of the given axle. */
function addCorners(parent, id, travel, build) {
  const cache = {};
  for (const c of CORNERS) {
    if (!cache[c.axle]) {
      const g = new THREE.Group();
      build(g, axleInfo(c.axle));
      cache[c.axle] = g;
    }
    const corner = c.side > 0 ? cache[c.axle] : mirrorClone(cache[c.axle]);
    corner.name = `${id}:${c.id}`;
    corner.userData = {
      corner: c.id,
      explodeOffset: V(travel * c.side, 0, 0),
      restPosition: corner.position.clone(),
    };
    parent.add(corner);
  }
}

// ---------------------------------------------------------------------------------------------
// BODYWORK
// ---------------------------------------------------------------------------------------------
function buildFrontWing(g, M) {
  const HALF = 0.925;
  const N = 31;
  const xs = Array.from({ length: N }, (_, i) => -HALF + (2 * HALF * i) / (N - 1));
  const elements = [
    // mainplane + three thin, layered flaps in dark satin carbon
    { c: (s) => 0.27 - 0.05 * s, a: (s) => 3 + 3 * s, t: 0.075, m: -0.05, mat: M.wingCarbon },
    { c: (s) => 0.13 - 0.02 * s, a: (s) => 11 + 6 * s, t: 0.06, m: -0.06, mat: M.wingCarbon },
    { c: () => 0.11, a: (s) => 19 + 8 * s, t: 0.055, m: -0.06, mat: M.wingCarbon },
    { c: (s) => 0.095 + 0.02 * s, a: (s) => 27 + 10 * s, t: 0.05, m: -0.06, mat: M.wingCarbon },
  ];
  const all = [];
  elements.forEach((e, k) => {
    const st = xs.map((x, i) => {
      const s = Math.abs(x) / HALF;
      let y;
      let z;
      if (k === 0) {
        z = 2.8 - 0.06 * s * s;
        y = 0.085 - 0.01 * Math.sin(Math.PI * Math.min(s / 0.8, 1)) + 0.03 * s ** 4;
      } else {
        const p = all[k - 1][i];
        const pa = deg(p.a);
        z = p.z - p.c * Math.cos(pa) + 0.02; // slot overlap
        y = p.y + p.c * Math.sin(pa) + 0.008 + 0.015 * s ** 3; // slot gap, flaps sweep up outboard
      }
      return { x, c: e.c(s), a: e.a(s), y, z };
    });
    all.push(st);
    g.add(mesh(wingGeometry(st, { t: e.t, m: e.m }), e.mat));
  });

  // Endplates + footplates
  const tip = all[3][N - 1];
  const topY = tip.y + tip.c * Math.sin(deg(tip.a)) + 0.03;
  const rearZ = tip.z - tip.c * Math.cos(deg(tip.a)) - 0.03;
  addSides(g, 'front-wing-endplate', 0, (side) => {
    const plate = smoothSidePlateGeometry(
      [
        [2.86, 0.055],
        [2.87, 0.16],
        [2.72, 0.235],
        [2.5, topY - 0.05],
        [rearZ + 0.05, topY],
        [rearZ, topY - 0.04],
        [rearZ + 0.01, 0.08],
        [2.45, 0.05],
      ],
      0.012,
    );
    side.add(mesh(plate, M.carbon, { x: HALF }));
    side.add(mesh(rbox(0.06, 0.008, 0.5, 0.003), M.carbon, { x: HALF + 0.025, y: 0.056, z: 2.6, rz: -0.12 }));
    // small endplate canard
    side.add(mesh(rbox(0.05, 0.006, 0.14, 0.003), M.carbon, { x: HALF + 0.03, y: 0.19, z: 2.62, rz: 0.25 }));
  });
  // these endplate side groups move with the wing, not separately
  g.children.filter((c) => c.userData.side).forEach((c) => delete c.userData.explodeOffset);
}

function buildNoseCone(g, M) {
  const nose = loftGeometry(
    [
      { z: 1.93, w: 0.17, yc: 0.41, ht: 0.17, hb: 0.17, n: 2.4 },
      { z: 2.2, w: 0.125, yc: 0.355, ht: 0.12, hb: 0.13, n: 2.4 },
      { z: 2.45, w: 0.09, yc: 0.265, ht: 0.08, hb: 0.1, n: 2.3 },
      { z: 2.62, w: 0.065, yc: 0.2, ht: 0.055, hb: 0.075, n: 2.2 },
      { z: 2.76, w: 0.045, yc: 0.165, ht: 0.03, hb: 0.03, n: 2 },
    ],
    { samples: 10, radial: 40 },
  );
  g.add(mesh(nose, M.livery));
  // FIA camera housings on the nose flanks
  for (const s of [1, -1]) {
    g.add(mesh(rbox(0.03, 0.022, 0.09, 0.008), M.carbon, { x: s * 0.125, y: 0.33, z: 2.18, ry: s * 0.12 }));
  }
}

function buildSidepods(g, M) {
  addSides(g, 'sidepods', PART_SPECS.sidepods.sides, (side) => {
    const pod = loftGeometry(
      [
        { z: 0.42, xc: 0.53, w: 0.16, yc: 0.48, ht: 0.11, hb: 0.3, n: 2.6, ut: 0.7, us: 0.1 },
        { z: 0.3, xc: 0.54, w: 0.18, yc: 0.47, ht: 0.14, hb: 0.36, n: 2.8, ut: 0.72, us: 0.12 },
        { z: 0.0, xc: 0.53, w: 0.19, yc: 0.45, ht: 0.16, hb: 0.38, n: 3, ut: 0.7, us: 0.14 },
        { z: -0.4, xc: 0.48, w: 0.17, yc: 0.4, ht: 0.16, hb: 0.33, n: 3, ut: 0.62, us: 0.12 },
        { z: -0.8, xc: 0.38, w: 0.12, yc: 0.32, ht: 0.13, hb: 0.25, n: 2.8, ut: 0.45, us: 0.07 },
        { z: -1.15, xc: 0.27, w: 0.06, yc: 0.24, ht: 0.07, hb: 0.17, n: 2.5, ut: 0.2, us: 0.02 },
      ],
      { samples: 10, radial: 56 },
    );
    side.add(mesh(pod, M.livery));
    // radiator inlet mouth
    const inlet = new THREE.Mesh(new THREE.CircleGeometry(1, 40), M.opening);
    inlet.scale.set(0.125, 0.062, 1);
    inlet.position.set(0.535, 0.515, 0.424);
    side.add(inlet);
    // inlet lip
    side.add(mesh(rbox(0.27, 0.012, 0.03, 0.005), M.carbon, { x: 0.535, y: 0.452, z: 0.425 }));
    // cooling louvres on the pod top
    for (let i = 0; i < 5; i++) {
      side.add(mesh(rbox(0.12, 0.006, 0.018, 0.003), M.opening, { x: 0.53, y: 0.607 - i * 0.008, z: -0.22 - i * 0.07, rx: 0.12 }));
    }
  });
}

function buildEngineCover(g, M) {
  const cover = loftGeometry(
    [
      { z: -0.16, w: 0.13, yc: 0.84, ht: 0.13, hb: 0.14, n: 2.4 },
      { z: -0.22, w: 0.18, yc: 0.78, ht: 0.19, hb: 0.14, n: 2.4 },
      { z: -0.34, w: 0.3, yc: 0.62, ht: 0.35, hb: 0.42, n: 2.4 },
      { z: -0.62, w: 0.3, yc: 0.53, ht: 0.36, hb: 0.37, n: 2.4 },
      { z: -0.95, w: 0.28, yc: 0.47, ht: 0.3, hb: 0.35, n: 2.5 },
      { z: -1.2, w: 0.25, yc: 0.45, ht: 0.24, hb: 0.33, n: 2.5 },
      { z: -1.42, w: 0.2, yc: 0.44, ht: 0.2, hb: 0.3, n: 2.4 },
      { z: -1.65, w: 0.145, yc: 0.43, ht: 0.16, hb: 0.25, n: 2.3 },
      { z: -1.9, w: 0.105, yc: 0.43, ht: 0.12, hb: 0.19, n: 2.2 },
      { z: -2.12, w: 0.07, yc: 0.44, ht: 0.075, hb: 0.08, n: 2.1 },
    ],
    { samples: 10, radial: 56 },
  );
  g.add(mesh(cover, M.livery));
  // airbox (roll-hoop intake) mouth
  const airbox = new THREE.Mesh(new THREE.CircleGeometry(1, 40), M.opening);
  airbox.scale.set(0.08, 0.07, 1);
  airbox.position.set(0, 0.865, -0.157);
  g.add(airbox);
  // shark fin: thin carbon blade with a crisp, swept trailing point
  const fin = sidePlateGeometry(
    [
      [-0.4, 0.88],
      [-0.48, 0.968],
      [-1.0, 0.962],
      [-1.55, 0.9],
      [-1.98, 0.76],
      [-1.86, 0.6],
      [-1.4, 0.62],
      [-0.7, 0.8],
    ],
    0.004,
    { bevel: 0.0008 },
  );
  g.add(mesh(fin, M.carbon, { x: -0.002 }));
  // engine-cover exit louvres
  for (const s of [1, -1]) {
    for (let i = 0; i < 4; i++) {
      g.add(mesh(rbox(0.006, 0.1, 0.02, 0.002), M.opening, { x: s * (0.215 - i * 0.012), y: 0.6 - i * 0.02, z: -1.05 - i * 0.07, rz: s * 0.5 }));
    }
  }
}

function buildFloorDiffuser(g, M) {
  // plan-view half width along the car (z, halfWidth)
  const edge = new THREE.CatmullRomCurve3(
    [
      [1.05, 0.3],
      [0.92, 0.52],
      [0.72, 0.69],
      [0.35, 0.73],
      [-0.55, 0.72],
      [-1.0, 0.64],
      [-1.32, 0.55],
    ].map(([z, w]) => V(w, 0, z)),
    false,
    'centripetal',
  );
  const side = edge.getPoints(40).map((p) => [p.x, p.z]);
  const outline = [[0, 1.05], ...side, ...side.slice().reverse().map(([x, z]) => [-x, z])];
  g.add(mesh(planPlateGeometry(outline, 0.014), M.carbonFloor, { y: 0.045 }));

  // Diffuser roof (expansion ramp)
  const roof = loftGeometry(
    [
      { z: -2.05, w: 0.46, yc: 0.25, ht: 0.005, hb: 0.005, n: 12 },
      { z: -1.8, w: 0.46, yc: 0.13, ht: 0.005, hb: 0.005, n: 12 },
      { z: -1.55, w: 0.46, yc: 0.075, ht: 0.005, hb: 0.005, n: 12 },
      { z: -1.28, w: 0.46, yc: 0.052, ht: 0.005, hb: 0.005, n: 12 },
    ],
    { samples: 8, radial: 48 },
  );
  g.add(mesh(roof, M.carbonFloor));

  addSides(g, 'floor-side', 0, (s) => {
    // floor-edge wing
    s.add(mesh(rbox(0.05, 0.006, 1.25, 0.003), M.carbonFloor, { x: 0.735, y: 0.078, z: -0.12, rz: 0.5 }));
    // floor edge strip beside the diffuser
    s.add(mesh(rbox(0.09, 0.014, 0.75, 0.004), M.carbonFloor, { x: 0.51, y: 0.052, z: -1.675 }));
    // diffuser side wall
    s.add(
      mesh(
        sidePlateGeometry(
          [
            [-1.28, 0.045],
            [-1.28, 0.06],
            [-1.55, 0.083],
            [-1.8, 0.14],
            [-1.93, 0.19],
            [-2.05, 0.262],
            [-2.05, 0.045],
          ],
          0.01,
        ),
        M.carbonFloor,
        { x: 0.46 },
      ),
    );
    // diffuser strakes
    for (const x of [0.16, 0.32]) {
      s.add(
        mesh(
          sidePlateGeometry(
            [
              [-1.42, 0.05],
              [-1.42, 0.068],
              [-1.8, 0.128],
              [-2.03, 0.245],
              [-2.03, 0.1],
              [-1.7, 0.05],
            ],
            0.006,
          ),
          M.carbonFloor,
          { x: x - 0.003 },
        ),
      );
    }
    // 2027: three floor leading-edge devices per side (down from five)
    const fence = smoothSidePlateGeometry(
      [
        [0.18, 0.055],
        [0.19, 0.2],
        [0.06, 0.225],
        [-0.18, 0.12],
        [-0.18, 0.055],
      ],
      0.008,
    );
    [0.22, 0.31, 0.4].forEach((x) => {
      s.add(mesh(fence, M.carbonFloor, { x, z: 0.8, ry: -0.15 }));
    });
  });
  g.children.filter((c) => c.userData.side).forEach((c) => delete c.userData.explodeOffset);
}

function buildRearWing(g, M) {
  const HALF = 0.5;
  const xs = Array.from({ length: 15 }, (_, i) => -HALF + (2 * HALF * i) / 14);
  // 2027: shallower profile (~20 mm less depth) and no rotation brackets
  const main = xs.map((x) => {
    const s = Math.abs(x) / HALF;
    return { x, c: 0.21, a: 12 - 2 * s, y: 0.735 + 0.012 * s * s, z: -2.2 };
  });
  const flap = main.map((p) => {
    const a = deg(p.a);
    const s = Math.abs(p.x) / HALF;
    return { x: p.x, c: 0.13, a: 32 - 3 * s, y: p.y + p.c * Math.sin(a) + 0.012, z: p.z - p.c * Math.cos(a) + 0.015 };
  });
  g.add(mesh(wingGeometry(main, { t: 0.09, m: -0.06 }), M.wingCarbon));
  g.add(mesh(wingGeometry(flap, { t: 0.08, m: -0.06 }), M.wingCarbon));

  addSides(g, 'rear-wing-endplate', 0, (s) => {
    const plate = smoothSidePlateGeometry(
      [
        [-2.13, 0.47],
        [-2.13, 0.8],
        [-2.2, 0.9],
        [-2.56, 0.905],
        [-2.585, 0.86],
        [-2.58, 0.55],
        [-2.45, 0.47],
        [-2.3, 0.43],
      ],
      0.012,
    );
    s.add(mesh(plate, M.carbon, { x: HALF }));
    // endplate trailing-edge light strip
    s.add(mesh(rbox(0.016, 0.16, 0.012, 0.004), M.rainLight, { x: HALF + 0.006, y: 0.75, z: -2.582 }));
  });
  g.children.filter((c) => c.userData.side).forEach((c) => delete c.userData.explodeOffset);

  // single centre pylon brace from the crash structure to the mainplane
  const pylon = sidePlateGeometry(
    [
      [-2.22, 0.4],
      [-2.24, 0.745],
      [-2.38, 0.76],
      [-2.44, 0.405],
    ],
    0.018,
  );
  g.add(mesh(pylon, M.carbon, { x: -0.009 }));
}

// ---------------------------------------------------------------------------------------------
// INTERNAL
// ---------------------------------------------------------------------------------------------
function buildSurvivalCell(g, M) {
  const tub = loftGeometry(
    [
      { z: -0.6, w: 0.4, yc: 0.39, ht: 0.29, hb: 0.29, n: 3.4 },
      { z: -0.32, w: 0.42, yc: 0.41, ht: 0.31, hb: 0.31, n: 3.4 },
      { z: -0.19, w: 0.42, yc: 0.41, ht: 0.31, hb: 0.31, n: 3.4 },
      { z: -0.13, w: 0.42, yc: 0.3, ht: 0.2, hb: 0.2, n: 3.4 },
      { z: 0.52, w: 0.38, yc: 0.3, ht: 0.2, hb: 0.2, n: 3.4 },
      { z: 0.62, w: 0.34, yc: 0.4, ht: 0.26, hb: 0.28, n: 3 },
      { z: 1.1, w: 0.27, yc: 0.4, ht: 0.24, hb: 0.26, n: 2.8 },
      { z: 1.6, w: 0.21, yc: 0.41, ht: 0.21, hb: 0.22, n: 2.6 },
      { z: 1.95, w: 0.17, yc: 0.41, ht: 0.17, hb: 0.17, n: 2.4 },
    ],
    { samples: 10, radial: 56 },
  );
  g.add(mesh(tub, M.livery));

  // cockpit side walls
  addSides(g, 'cockpit-wall', 0, (s) => {
    const wall = loftGeometry(
      [
        { z: -0.18, xc: 0.35, w: 0.06, yc: 0.6, ht: 0.12, hb: 0.1, n: 3 },
        { z: 0.4, xc: 0.35, w: 0.06, yc: 0.6, ht: 0.1, hb: 0.1, n: 3 },
        { z: 0.6, xc: 0.32, w: 0.05, yc: 0.58, ht: 0.08, hb: 0.08, n: 3 },
      ],
      { samples: 8, radial: 32 },
    );
    s.add(mesh(wall, M.livery));
    // headrest side pad
    s.add(mesh(rbox(0.07, 0.12, 0.26, 0.025), M.foam, { x: 0.255, y: 0.62, z: -0.02 }));
    // rear-view mirror
    s.add(strutMesh(V(0.38, 0.7, 0.33), V(0.47, 0.745, 0.31), M.livery, { rx: 0.008, rz: 0.018 }));
    s.add(mesh(rbox(0.15, 0.055, 0.05, 0.015), M.livery, { x: 0.5, y: 0.75, z: 0.31 }));
    s.add(mesh(rbox(0.13, 0.042, 0.004, 0.002), M.mirror, { x: 0.5, y: 0.75, z: 0.284 }));
  });
  g.children.filter((c) => c.userData.side).forEach((c) => delete c.userData.explodeOffset);

  // cockpit interior
  g.add(mesh(rbox(0.56, 0.004, 0.66, 0.002), M.cockpit, { y: 0.502, z: 0.2 }));
  g.add(mesh(rbox(0.42, 0.16, 0.12, 0.04), M.cockpit, { y: 0.58, z: -0.08 }));
  g.add(mesh(rbox(0.44, 0.13, 0.06, 0.025), M.foam, { y: 0.64, z: -0.15 }));
}

function buildHalo(g, M) {
  const hoop = [
    V(-0.3, 0.68, -0.12),
    V(-0.29, 0.8, 0.02),
    V(-0.245, 0.86, 0.24),
    V(-0.13, 0.877, 0.41),
    V(0, 0.882, 0.46),
    V(0.13, 0.877, 0.41),
    V(0.245, 0.86, 0.24),
    V(0.29, 0.8, 0.02),
    V(0.3, 0.68, -0.12),
  ];
  const tube = tubeMesh(hoop, 0.022, M.titanium, { segments: 120, radial: 16 });
  g.add(tube);
  g.add(tubeMesh([V(0, 0.88, 0.45), V(0, 0.82, 0.55), V(0, 0.7, 0.62), V(0, 0.62, 0.66)], 0.024, M.titanium, { segments: 40, radial: 16 }));
  // mounting feet
  for (const s of [1, -1]) g.add(mesh(rbox(0.06, 0.03, 0.09, 0.01), M.titanium, { x: s * 0.3, y: 0.675, z: -0.12 }));
  g.add(mesh(rbox(0.06, 0.03, 0.08, 0.01), M.titanium, { y: 0.62, z: 0.67 }));
}

function buildPlank(g, M) {
  const L = CAR.frontPlankLength;
  const front = 1.05;
  // 2027: front plank section is 600 mm (was 900 mm)
  g.add(mesh(rbox(0.28, 0.013, L, 0.004), M.plankFront, { y: 0.0385, z: front - L / 2 }));
  const mainLen = front - L - 0.02 - -1.3;
  g.add(mesh(rbox(0.28, 0.013, mainLen, 0.004), M.plank, { y: 0.0385, z: front - L - 0.02 - mainLen / 2 }));
  // titanium skid blocks
  const skid = new THREE.CylinderGeometry(0.024, 0.024, 0.004, 24);
  for (const z of [0.78, 0.18, -0.48, -1.08]) {
    for (const x of [0.075, -0.075]) g.add(mesh(skid, M.titanium, { x, y: 0.0315, z }));
  }
  // wear-measurement holes
  const hole = new THREE.CircleGeometry(0.014, 20);
  for (const z of [0.92, 0.55, 0.0, -0.7, -1.2]) g.add(mesh(hole, M.opening, { y: 0.0315, z, rx: Math.PI / 2 }));
}

function buildSteeringWheel(g, M) {
  const wheel = new THREE.Group();
  wheel.position.set(0, 0.615, 0.44);
  wheel.rotation.x = 0.35;
  g.add(wheel);
  wheel.add(mesh(rbox(0.2, 0.12, 0.03, 0.02), M.carbon));
  for (const s of [1, -1]) {
    wheel.add(mesh(rbox(0.045, 0.17, 0.05, 0.02), M.rubber, { x: s * 0.12 }));
    // shift paddles
    wheel.add(mesh(rbox(0.07, 0.05, 0.004, 0.003), M.carbon, { x: s * 0.07, y: 0.02, z: 0.03 }));
  }
  // display
  wheel.add(mesh(new THREE.PlaneGeometry(0.09, 0.045), M.screen, { y: 0.02, z: -0.0165, ry: Math.PI }));
  // buttons and rotaries
  const btn = new THREE.CylinderGeometry(0.008, 0.008, 0.008, 16);
  const btnMats = [M.buttonRed, M.buttonBlue, M.buttonYellow, M.buttonGreen, M.buttonWhite, M.buttonBlue];
  btnMats.forEach((mat, i) => {
    const side = i < 3 ? -1 : 1;
    const row = i % 3;
    wheel.add(mesh(btn, mat, { x: side * 0.062, y: 0.035 - row * 0.025, z: -0.018, rx: Math.PI / 2 }));
  });
  const rotary = new THREE.CylinderGeometry(0.011, 0.011, 0.012, 20);
  for (const x of [-0.035, 0, 0.035]) wheel.add(mesh(rotary, M.aluminium, { x, y: -0.035, z: -0.019, rx: Math.PI / 2 }));
  // steering column
  g.add(strutMesh(V(0, 0.62, 0.46), V(0, 0.55, 0.72), M.aluminium, { rx: 0.014, rz: 0.014 }));
}

function buildFuelCell(g, M) {
  const cell = loftGeometry(
    [
      { z: -0.6, w: 0.3, yc: 0.45, ht: 0.2, hb: 0.18, n: 5 },
      { z: -0.38, w: 0.32, yc: 0.45, ht: 0.21, hb: 0.19, n: 5 },
      { z: -0.17, w: 0.28, yc: 0.45, ht: 0.19, hb: 0.17, n: 5 },
    ],
    { samples: 6, radial: 48 },
  );
  g.add(mesh(cell, M.fuelBladder));
  for (const z of [-0.3, -0.46]) {
    g.add(
      mesh(
        loftGeometry(
          [
            { z: z - 0.008, w: 0.326, yc: 0.45, ht: 0.215, hb: 0.195, n: 5 },
            { z: z + 0.008, w: 0.326, yc: 0.45, ht: 0.215, hb: 0.195, n: 5 },
          ],
          { samples: 1, radial: 48 },
        ),
        M.fuelSeam,
      ),
    );
  }
  // collector / filler neck
  g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.06, 20), M.aluminium, { x: -0.12, y: 0.67, z: -0.42 }));
}

function buildEnergyStore(g, M) {
  g.add(mesh(rbox(0.5, 0.11, 0.4, 0.015), M.batteryCase, { y: 0.165, z: -0.38 }));
  const cellGeo = rbox(0.07, 0.012, 0.085, 0.004);
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 4; j++) g.add(mesh(cellGeo, M.batteryCell, { x: -0.2 + i * 0.08, y: 0.223, z: -0.24 - j * 0.094 }));
  }
  // HV connectors and coolant ports
  for (const x of [-0.15, -0.09]) g.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.04, 16), M.hvOrange, { x, y: 0.17, z: -0.6, rx: Math.PI / 2 }));
  for (const x of [0.1, 0.16]) g.add(mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.04, 16), M.coolant, { x, y: 0.17, z: -0.6, rx: Math.PI / 2 }));
}

function buildICE(g, M) {
  const zc = -0.92;
  // crankcase + sump
  g.add(mesh(rbox(0.26, 0.15, 0.58, 0.025), M.aluminium, { y: 0.19, z: zc }));
  g.add(mesh(rbox(0.2, 0.05, 0.5, 0.015), M.magnesium, { y: 0.11, z: zc }));
  // timing cover
  g.add(mesh(rbox(0.3, 0.26, 0.03, 0.02), M.magnesium, { y: 0.28, z: -0.625 }));
  // two cylinder banks, 90° V
  for (const s of [1, -1]) {
    const bank = new THREE.Group();
    bank.position.set(0, 0.2, zc);
    bank.rotation.z = -s * (Math.PI / 4);
    bank.add(mesh(rbox(0.13, 0.16, 0.54, 0.015), M.aluminium, { y: 0.15 }));
    bank.add(mesh(rbox(0.135, 0.045, 0.54, 0.02), M.camCover, { y: 0.25 }));
    for (let i = 0; i < 3; i++) {
      bank.add(mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.04, 16), M.anodisedDark, { y: 0.285, z: 0.17 - i * 0.17 }));
    }
    g.add(bank);
  }
  // intake plenum in the V
  const plenum = loftGeometry(
    [
      { z: -1.18, w: 0.06, yc: 0.4, ht: 0.05, hb: 0.05, n: 2.6 },
      { z: -0.92, w: 0.075, yc: 0.41, ht: 0.06, hb: 0.06, n: 2.6 },
      { z: -0.66, w: 0.06, yc: 0.4, ht: 0.05, hb: 0.05, n: 2.6 },
    ],
    { samples: 6, radial: 32 },
  );
  g.add(mesh(plenum, M.carbon));
}

function buildTurbo(g, M) {
  const y = 0.52;
  const axisZ = (geo) => geo.rotateX(Math.PI / 2);
  // compressor (front) — aluminium scroll
  g.add(mesh(new THREE.TorusGeometry(0.06, 0.036, 16, 40), M.aluminium, { y, z: -1.3 }));
  g.add(mesh(axisZ(new THREE.CylinderGeometry(0.05, 0.06, 0.07, 32)), M.aluminium, { y, z: -1.26 }));
  g.add(mesh(new THREE.TorusGeometry(0.046, 0.006, 8, 32), M.anodisedDark, { y, z: -1.225 }));
  // bearing housing / shaft
  g.add(mesh(axisZ(new THREE.CylinderGeometry(0.035, 0.035, 0.1, 24)), M.anodisedDark, { y, z: -1.37 }));
  // turbine (rear) — inconel scroll
  g.add(mesh(new THREE.TorusGeometry(0.055, 0.034, 16, 40), M.inconel, { y, z: -1.44 }));
  g.add(mesh(axisZ(new THREE.CylinderGeometry(0.055, 0.045, 0.06, 32)), M.inconel, { y, z: -1.47 }));
  // compressor delivery to the plenum
  g.add(tubeMesh([V(0.09, y + 0.02, -1.3), V(0.1, 0.5, -1.22), V(0.03, 0.45, -1.17)], 0.024, M.aluminium, { segments: 24 }));
}

function buildMGUK(g, M) {
  const pos = { x: -0.2, y: 0.16, z: -0.78 };
  g.add(mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.22, 32).rotateX(Math.PI / 2), M.anodisedDark, pos));
  for (let i = 0; i < 6; i++) {
    g.add(mesh(new THREE.TorusGeometry(0.076, 0.005, 8, 32), M.magnesium, { ...pos, z: pos.z + 0.08 - i * 0.032 }));
  }
  g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 24).rotateX(Math.PI / 2), M.aluminium, { ...pos, z: pos.z + 0.12 }));
  // drive gear housing into the crankcase
  g.add(mesh(rbox(0.09, 0.08, 0.06, 0.01), M.magnesium, { x: -0.14, y: 0.17, z: -0.9 }));
  // HV cables to the energy store
  g.add(tubeMesh([V(-0.15, 0.17, -0.6), V(-0.17, 0.2, -0.64), V(-0.2, 0.2, -0.67)], 0.011, M.hvOrange, { segments: 16 }));
  g.add(tubeMesh([V(-0.09, 0.17, -0.6), V(-0.13, 0.23, -0.65), V(-0.19, 0.22, -0.68)], 0.011, M.hvOrange, { segments: 16 }));
}

function buildExhaust(g, M) {
  const turbineY = 0.52;
  for (const s of [1, -1]) {
    [-0.75, -0.92, -1.09].forEach((z, i) => {
      const pts = [
        V(s * 0.15, 0.26, z),
        V(s * 0.205, 0.245 - i * 0.012, z - 0.04),
        V(s * 0.21, 0.27 - i * 0.012, -1.2),
        V(s * 0.14, 0.4, -1.36),
        V(s * 0.06, turbineY - 0.01, -1.42),
      ];
      g.add(tubeMesh(pts, 0.017, M.exhaust, { segments: 48, radial: 10 }));
    });
  }
  // tailpipe exits below the rear wing, above the crash structure
  g.add(tubeMesh([V(0, turbineY, -1.5), V(0, 0.47, -1.85), V(0, 0.44, -2.2), V(0, 0.44, -2.34)], 0.045, M.exhaust, { segments: 40, radial: 20 }));
  g.add(mesh(new THREE.TorusGeometry(0.045, 0.006, 8, 32), M.exhaust, { y: 0.44, z: -2.34 }));
  g.add(mesh(new THREE.CircleGeometry(0.04, 24), M.opening, { y: 0.44, z: -2.338, ry: Math.PI }));
  // wastegate pipes
  for (const s of [1, -1]) {
    g.add(tubeMesh([V(s * 0.05, turbineY + 0.01, -1.48), V(s * 0.055, 0.49, -1.9), V(s * 0.06, 0.475, -2.3)], 0.014, M.exhaust, { segments: 30 }));
  }
}

function buildGearbox(g, M) {
  const casing = loftGeometry(
    [
      { z: -1.22, w: 0.17, yc: 0.26, ht: 0.15, hb: 0.14, n: 3 },
      { z: -1.6, w: 0.14, yc: 0.27, ht: 0.15, hb: 0.14, n: 3 },
      { z: -2.0, w: 0.11, yc: 0.3, ht: 0.13, hb: 0.12, n: 3 },
      { z: -2.12, w: 0.09, yc: 0.31, ht: 0.1, hb: 0.09, n: 3 },
    ],
    { samples: 8, radial: 40 },
  );
  g.add(mesh(casing, M.magnesium));
  // rear impact structure + rain light
  const crash = loftGeometry(
    [
      { z: -2.1, w: 0.085, yc: 0.32, ht: 0.09, hb: 0.08, n: 3.5 },
      { z: -2.46, w: 0.055, yc: 0.36, ht: 0.05, hb: 0.04, n: 3.5 },
    ],
    { samples: 6, radial: 32 },
  );
  g.add(mesh(crash, M.carbon));
  g.add(mesh(rbox(0.07, 0.05, 0.015, 0.006), M.rainLight, { y: 0.36, z: -2.466 }));
  // driveshafts with CV joints
  const ax = axleInfo('rear');
  for (const s of [1, -1]) {
    g.add(strutMesh(V(s * 0.13, 0.33, ax.z), V(s * (ax.ux - 0.02), ax.y, ax.z), M.titanium, { rx: 0.018, rz: 0.018 }));
    g.add(mesh(new THREE.SphereGeometry(0.032, 20, 14), M.rubber, { x: s * 0.16, y: 0.333, z: ax.z }));
    g.add(mesh(new THREE.SphereGeometry(0.03, 20, 14), M.rubber, { x: s * (ax.ux - 0.05), y: ax.y - 0.003, z: ax.z }));
  }
}

// ---------------------------------------------------------------------------------------------
// RUNNING GEAR
// ---------------------------------------------------------------------------------------------
function buildSuspension(g, M, axle) {
  const ax = axleInfo(axle);
  const { z, ux, y } = ax;
  const arm = { rx: 0.008, rz: 0.022 };
  addSides(g, `${axle}-suspension`, PART_SPECS[`${axle}-suspension`].sides, (s) => {
    // upright
    s.add(mesh(rbox(0.05, 0.27, 0.1, 0.015), M.anodisedDark, { x: ux, y, z }));
    const top = V(ux, y + 0.13, z);
    const bot = V(ux + 0.01, y - 0.14, z);
    if (ax.front) {
      s.add(strutMesh(V(0.17, 0.55, z + 0.28), top, M.suspension, arm));
      s.add(strutMesh(V(0.17, 0.53, z - 0.22), top, M.suspension, arm));
      s.add(strutMesh(V(0.16, 0.24, z + 0.32), bot, M.suspension, arm));
      s.add(strutMesh(V(0.16, 0.22, z - 0.3), bot, M.suspension, arm));
      // pushrod and track rod
      s.add(strutMesh(V(ux - 0.03, bot.y + 0.02, z - 0.03), V(0.18, 0.57, z - 0.12), M.suspension, { rx: 0.011, rz: 0.011 }));
      s.add(strutMesh(V(0.17, 0.36, z + 0.14), V(ux, 0.34, z + 0.13), M.suspension, { rx: 0.008, rz: 0.014 }));
    } else {
      s.add(strutMesh(V(0.1, 0.46, z + 0.3), top, M.suspension, arm));
      s.add(strutMesh(V(0.1, 0.45, z - 0.1), top, M.suspension, arm));
      s.add(strutMesh(V(0.12, 0.22, z + 0.45), bot, M.suspension, arm));
      s.add(strutMesh(V(0.12, 0.21, z - 0.05), bot, M.suspension, arm));
      // pullrod and toe link
      s.add(strutMesh(V(ux - 0.03, top.y - 0.02, z + 0.02), V(0.13, 0.22, z + 0.22), M.suspension, { rx: 0.011, rz: 0.011 }));
      s.add(strutMesh(V(0.11, 0.3, z - 0.12), V(ux, 0.3, z - 0.12), M.suspension, { rx: 0.008, rz: 0.014 }));
    }
  });
}

function buildBrakes(g, M) {
  addCorners(g, 'brakes', PART_SPECS.brakes.sides, (c, ax) => {
    const rd = ax.front ? 0.165 : 0.14;
    const discX = ax.x - ax.W / 2 + 0.09;
    const disc = revolveX(
      [
        [0.095, -0.016],
        [rd, -0.016],
        [rd, 0.016],
        [0.095, 0.016],
        [0.095, -0.016],
      ],
      64,
    );
    c.add(mesh(disc, M.brakeDisc, { x: discX, y: ax.y, z: ax.z }));
    c.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 32).rotateZ(Math.PI / 2), M.aluminium, { x: discX + 0.025, y: ax.y, z: ax.z }));
    // caliper at the trailing-top of the disc
    const pivot = new THREE.Group();
    pivot.position.set(discX, ax.y, ax.z);
    pivot.rotation.x = -0.75;
    pivot.add(mesh(rbox(0.075, 0.065, 0.17, 0.015), M.caliper, { y: rd - 0.012 }));
    c.add(pivot);
    // brake-cooling duct inlet (inboard)
    c.add(mesh(rbox(0.05, 0.09, 0.11, 0.012), M.carbon, { x: ax.x - ax.W / 2 - 0.035, y: ax.y + 0.07, z: ax.z + 0.1 }));
    c.add(mesh(new THREE.PlaneGeometry(0.035, 0.07), M.opening, { x: ax.x - ax.W / 2 - 0.035, y: ax.y + 0.07, z: ax.z + 0.1555 }));
  });
}

function buildRims(g, M) {
  addCorners(g, 'wheel-rims', PART_SPECS['wheel-rims'].sides, (c, ax) => {
    const rr = CAR.rimRadius;
    const hw = ax.W / 2;
    const wheel = new THREE.Group();
    wheel.position.set(ax.x, ax.y, ax.z);
    c.add(wheel);
    wheel.add(mesh(new THREE.CylinderGeometry(rr - 0.004, rr - 0.004, ax.W - 0.03, 56, 1, true).rotateZ(Math.PI / 2), M.rim));
    const lip = new THREE.TorusGeometry(rr - 0.001, 0.007, 10, 72).rotateY(Math.PI / 2);
    wheel.add(mesh(lip, M.rim, { x: hw - 0.015 }));
    wheel.add(mesh(lip, M.rim, { x: -hw + 0.015 }));
    // 10 spokes, recessed from the outer face
    const spoke = rbox(0.014, 0.17, 0.028, 0.006);
    for (let i = 0; i < 10; i++) {
      const p = new THREE.Group();
      p.rotation.x = (i / 10) * Math.PI * 2;
      p.add(mesh(spoke, M.rim, { x: hw - 0.05, y: 0.135 }));
      wheel.add(p);
    }
    wheel.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.07, 32).rotateZ(Math.PI / 2), M.rim, { x: hw - 0.06 }));
    wheel.add(mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.04, 6).rotateZ(Math.PI / 2), M.wheelNut, { x: hw - 0.015 }));
  });
}

function buildTyres(g, M) {
  addCorners(g, 'tyres', PART_SPECS.tyres.sides, (c, ax) => {
    const R = CAR.tyreRadius;
    const rb = CAR.rimRadius + 0.002;
    const rc = (R + rb) / 2;
    const hr = (R - rb) / 2;
    const ha = ax.W / 2;
    const n = 5; // squareness of the tyre section
    const se = (v) => Math.sign(v) * Math.pow(Math.abs(v), 2 / n);
    const profile = [];
    const steps = 72;
    for (let i = 0; i <= steps; i++) {
      const th = (i / steps) * Math.PI * 2;
      profile.push([rc + hr * se(Math.sin(th)), ha * se(Math.cos(th))]);
    }
    const tyre = mesh(revolveX(profile, 96), M.rubber, { x: ax.x, y: ax.y, z: ax.z });
    c.add(tyre);
    // red Soft-compound sidewall stripe (both sidewalls)
    const band = (r1, r2, sign) => {
      const pts = [];
      for (let i = 0; i <= 10; i++) {
        const r = r1 + ((r2 - r1) * i) / 10;
        const v = (r - rc) / hr;
        const sinT = Math.sign(v) * Math.pow(Math.abs(v), n / 2);
        const cosT = Math.sqrt(Math.max(0, 1 - sinT * sinT));
        pts.push([r, sign * (ha * se(cosT) + 0.0015)]);
      }
      return revolveX(pts, 96, { closed: false });
    };
    for (const sign of [1, -1]) {
      c.add(mesh(band(0.296, 0.309, sign), M.tyreStripe, { x: ax.x, y: ax.y, z: ax.z }));
    }
  });
}

// ---------------------------------------------------------------------------------------------
// assembly
// ---------------------------------------------------------------------------------------------
const BUILDERS = {
  'front-wing': buildFrontWing,
  'nose-cone': buildNoseCone,
  sidepods: buildSidepods,
  'engine-cover': buildEngineCover,
  'floor-diffuser': buildFloorDiffuser,
  'rear-wing': buildRearWing,
  'survival-cell': buildSurvivalCell,
  halo: buildHalo,
  plank: buildPlank,
  'steering-wheel': buildSteeringWheel,
  'fuel-cell': buildFuelCell,
  ice: buildICE,
  turbocharger: buildTurbo,
  'mgu-k': buildMGUK,
  'energy-store': buildEnergyStore,
  exhaust: buildExhaust,
  gearbox: buildGearbox,
  'front-suspension': (g, M) => buildSuspension(g, M, 'front'),
  'rear-suspension': (g, M) => buildSuspension(g, M, 'rear'),
  brakes: buildBrakes,
  'wheel-rims': buildRims,
  tyres: buildTyres,
};

/**
 * Builds the car.
 * @returns {{ root: THREE.Group, parts: Map<string, THREE.Group>, materials: object }}
 */
export function buildF1Car() {
  const M = createMaterials();
  const root = new THREE.Group();
  root.name = 'F1Car2027';
  const parts = new Map();

  for (const part of partsData.parts) {
    const spec = PART_SPECS[part.id];
    const build = BUILDERS[part.id];
    if (!spec || !build) throw new Error(`buildF1Car: no geometry for part "${part.id}"`);
    if (spec.layer !== part.layer) {
      console.warn(`buildF1Car: layer mismatch for ${part.id} (${spec.layer} vs data ${part.layer})`);
    }
    const g = new THREE.Group();
    g.name = part.id;
    build(g, M);
    g.userData = {
      partId: part.id,
      name: part.name,
      category: part.category,
      layer: part.layer,
      explodeOffset: V(...spec.explode),
      restPosition: g.position.clone(),
    };
    g.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.userData.partId = part.id;
      }
    });
    root.add(g);
    parts.set(part.id, g);
  }

  const extra = Object.keys(BUILDERS).filter((id) => !parts.has(id));
  if (extra.length) console.warn('buildF1Car: builders without a parts.json entry:', extra);

  // world-space centre of each part (handy for hover cards / leader lines in Step 4)
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  for (const g of parts.values()) {
    box.setFromObject(g);
    g.userData.center = box.getCenter(new THREE.Vector3());
  }

  return { root, parts, materials: M };
}

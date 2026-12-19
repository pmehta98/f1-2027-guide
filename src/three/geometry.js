// Procedural geometry helpers for the F1 car.
// Coordinate system: +Z = forward (nose), +X = car's right-hand side when viewed from the front of the image
// (i.e. the side the camera sees in the default 3/4 view is -X), +Y = up. Units are metres; ground is y = 0.
import * as THREE from 'three';

const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

const SECTION_DEFAULTS = { xc: 0, yc: 0, w: 0.1, ht: 0.1, hb: 0.1, n: 2, ut: 0, us: 0 };

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

/**
 * Resamples a sparse list of cross-sections into a dense, smooth list.
 * Catmull-Rom interpolation, clamped between neighbouring keys so profiles never overshoot.
 */
export function resampleSections(sections, samples = 8) {
  const S = sections.map((s) => ({ ...SECTION_DEFAULTS, ...s })).sort((a, b) => a.z - b.z);
  const keys = Object.keys(S[0]);
  const out = [];
  for (let i = 0; i < S.length - 1; i++) {
    const s0 = S[Math.max(i - 1, 0)];
    const s1 = S[i];
    const s2 = S[i + 1];
    const s3 = S[Math.min(i + 2, S.length - 1)];
    for (let k = 0; k < samples; k++) {
      const t = k / samples;
      const o = {};
      for (const key of keys) {
        const v = catmullRom(s0[key], s1[key], s2[key], s3[key], t);
        o[key] = clamp(v, Math.min(s1[key], s2[key]), Math.max(s1[key], s2[key]));
      }
      out.push(o);
    }
  }
  out.push({ ...S[S.length - 1] });
  return out;
}

/**
 * A point on a superellipse cross-section.
 *  w: half width, ht/hb: top/bottom half height, n: squareness (2 = ellipse, higher = boxier)
 *  ut: undercut — lower half narrows towards the bottom; us: undercut shift — lower half pulled towards -X
 */
export function sectionPoint(s, theta) {
  const c = Math.cos(theta);
  const sn = Math.sin(theta);
  const ex = 2 / s.n;
  const px = Math.sign(c) * Math.pow(Math.abs(c), ex);
  const py = Math.sign(sn) * Math.pow(Math.abs(sn), ex);
  if (py >= 0) return [s.xc + s.w * px, s.yc + s.ht * py];
  const q = -py;
  return [s.xc + s.w * px * (1 - s.ut * q) - s.us * q * q, s.yc - s.hb * q];
}

/** Flips triangle winding when the enclosed signed volume is negative (closed meshes only). */
export function ensureOutward(geometry) {
  const p = geometry.attributes.position;
  const idx = geometry.index.array;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  let vol = 0;
  for (let i = 0; i < idx.length; i += 3) {
    a.fromBufferAttribute(p, idx[i]);
    b.fromBufferAttribute(p, idx[i + 1]);
    c.fromBufferAttribute(p, idx[i + 2]);
    vol += a.dot(b.cross(c));
  }
  if (vol < 0) {
    for (let i = 0; i < idx.length; i += 3) {
      const t = idx[i + 1];
      idx[i + 1] = idx[i + 2];
      idx[i + 2] = t;
    }
    geometry.index.needsUpdate = true;
  }
  return geometry;
}

function buildIndexed(pos, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  ensureOutward(g);
  g.computeVertexNormals();
  return g;
}

/** Lofts a closed, capped body through superellipse cross-sections placed along Z. */
export function loftGeometry(sections, { samples = 8, radial = 48, capStart = true, capEnd = true } = {}) {
  const rings = resampleSections(sections, samples);
  const R = radial;
  const pos = [];
  const uv = [];
  const idx = [];
  const theta = (j) => -Math.PI / 2 + (j / R) * Math.PI * 2; // seam on the underside

  rings.forEach((s, i) => {
    for (let j = 0; j <= R; j++) {
      const [x, y] = sectionPoint(s, theta(j));
      pos.push(x, y, s.z);
      uv.push(j / R, i / (rings.length - 1));
    }
  });
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < R; j++) {
      const a = i * (R + 1) + j;
      const b = a + 1;
      const c = a + R + 1;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const addCap = (ringIndex, isEnd) => {
    const s = rings[ringIndex];
    const center = pos.length / 3;
    pos.push(s.xc - s.us * 0.3, s.yc + (s.ht - s.hb) * 0.25, s.z);
    uv.push(0.5, 0.5);
    const start = pos.length / 3;
    for (let j = 0; j < R; j++) {
      const th = theta(j);
      const [x, y] = sectionPoint(s, th);
      pos.push(x, y, s.z);
      uv.push(0.5 + 0.5 * Math.cos(th), 0.5 + 0.5 * Math.sin(th));
    }
    for (let j = 0; j < R; j++) {
      const j1 = start + ((j + 1) % R);
      if (isEnd) idx.push(center, start + j, j1);
      else idx.push(center, j1, start + j);
    }
  };
  if (capStart) addCap(0, false);
  if (capEnd) addCap(rings.length - 1, true);
  return buildIndexed(pos, uv, idx);
}

/** Closed 2D airfoil loop (NACA 4-digit style). Negative camber = inverted (downforce) wing. */
export function airfoilLoop(n = 20, t = 0.1, m = -0.05, p = 0.4) {
  const upper = [];
  const lower = [];
  for (let i = 0; i <= n; i++) {
    const x = (1 - Math.cos((Math.PI * i) / n)) / 2;
    const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
    const yc = x < p ? (m / (p * p)) * (2 * p * x - x * x) : (m / (1 - p) ** 2) * (1 - 2 * p + 2 * p * x - x * x);
    upper.push([x, yc + yt]);
    lower.push([x, yc - yt]);
  }
  const loop = [];
  for (let i = n; i >= 0; i--) loop.push(upper[i]);
  for (let i = 1; i < n; i++) loop.push(lower[i]);
  return loop;
}

/**
 * Sweeps an airfoil across span (X). Each station: { x, c (chord), y, z (leading edge), a (deg, trailing edge up) }.
 */
export function wingGeometry(stations, { t = 0.1, m = -0.05, n = 18 } = {}) {
  const loop = airfoilLoop(n, t, m);
  const K = loop.length;
  const S = [...stations].sort((p, q) => p.x - q.x);
  const pos = [];
  const uv = [];
  const idx = [];
  S.forEach((s, i) => {
    const a = THREE.MathUtils.degToRad(s.a);
    const dy = Math.sin(a);
    const dz = -Math.cos(a);
    const ny = Math.cos(a);
    const nz = Math.sin(a);
    for (let k = 0; k <= K; k++) {
      const [u, v] = loop[k % K];
      pos.push(s.x, s.y + s.c * (u * dy + v * ny), s.z + s.c * (u * dz + v * nz));
      uv.push(k / K, i / (S.length - 1));
    }
  });
  for (let i = 0; i < S.length - 1; i++) {
    for (let k = 0; k < K; k++) {
      const a = i * (K + 1) + k;
      const b = a + 1;
      const c = a + K + 1;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const addCap = (i, isEnd) => {
    const base = i * (K + 1);
    let cy = 0;
    let cz = 0;
    for (let k = 0; k < K; k++) {
      cy += pos[(base + k) * 3 + 1];
      cz += pos[(base + k) * 3 + 2];
    }
    const center = pos.length / 3;
    pos.push(S[i].x, cy / K, cz / K);
    uv.push(0.5, 0.5);
    for (let k = 0; k < K; k++) {
      const j0 = base + k;
      const j1 = base + ((k + 1) % K);
      if (isEnd) idx.push(center, j0, j1);
      else idx.push(center, j1, j0);
    }
  };
  addCap(0, false);
  addCap(S.length - 1, true);
  return buildIndexed(pos, uv, idx);
}

/**
 * Thin plate from a 2D profile drawn in the side view (z, y), extruded across X by `thickness`.
 * Returned geometry spans x ∈ [0, thickness].
 */
export function sidePlateGeometry(points, thickness, { bevel = 0.002, curveSegments = 12 } = {}) {
  const shape = new THREE.Shape();
  points.forEach(([z, y], i) => (i === 0 ? shape.moveTo(-z, y) : shape.lineTo(-z, y)));
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(thickness - 2 * bevel, 0.0005),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments,
  });
  g.translate(0, 0, bevel);
  g.rotateY(Math.PI / 2); // shape x (= -z) -> world z, extrusion -> world x
  return g;
}

/** Same as sidePlateGeometry but using a smooth closed curve through the points. */
export function smoothSidePlateGeometry(points, thickness, opts = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(([z, y]) => new THREE.Vector3(z, y, 0)), true, 'centripetal');
  const pts = curve.getPoints(points.length * 10).map((p) => [p.x, p.y]);
  pts.pop();
  return sidePlateGeometry(pts, thickness, { bevel: 0.0015, ...opts });
}

/**
 * Plan-view plate: profile drawn in (x, z), extruded upward by `height` from y = 0.
 */
export function planPlateGeometry(points, height, { bevel = 0 } = {}) {
  const shape = new THREE.Shape();
  points.forEach(([x, z], i) => (i === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z)));
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
  });
  g.rotateX(-Math.PI / 2); // shape y (= -z) -> world z, extrusion -> world +y
  return g;
}

const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();

/**
 * A strut between two points with an elliptical (aero) section: `rx` across, `rz` along the airflow.
 */
export function strutMesh(a, b, material, { rx = 0.01, rz = 0.01, segments = 12 } = {}) {
  _y.subVectors(b, a);
  const len = _y.length();
  _y.normalize();
  _z.set(0, 0, 1);
  if (Math.abs(_y.dot(_z)) > 0.95) _z.set(0, 1, 0);
  _z.addScaledVector(_y, -_z.dot(_y)).normalize();
  _x.crossVectors(_y, _z).normalize();
  const g = new THREE.CylinderGeometry(1, 1, len, segments, 1);
  g.scale(rx, 1, rz);
  const mesh = new THREE.Mesh(g, material);
  _m.makeBasis(_x, _y, _z);
  mesh.quaternion.setFromRotationMatrix(_m);
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  return mesh;
}

/** Tube along a smooth curve through points. */
export function tubeMesh(points, radius, material, { segments = 64, radial = 12, closed = false, tension } = {}) {
  const curve = new THREE.CatmullRomCurve3(points, closed, tension ? 'catmullrom' : 'centripetal', tension);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, radial, closed), material);
}

/** Revolves a closed (r, axial) profile around the X axis. */
export function revolveX(profile, segments = 64, { closed = true } = {}) {
  const g = new THREE.LatheGeometry(
    profile.map(([r, a]) => new THREE.Vector2(r, a)),
    segments,
  );
  g.rotateZ(-Math.PI / 2); // lathe axis Y -> X
  if (closed && g.index) {
    ensureOutward(g);
    g.computeVertexNormals();
  }
  return g;
}

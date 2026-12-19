// "Dimensions" overlay: white technical measurement lines with floating HTML labels (CSS2D).
// Lines draw on top of the car (depthTest off) like a drawing overlay.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import partsData from '../data/parts.json';
import { CAR } from './buildF1Car.js';

export const OVERLAY_LAYER = 1;

const DIM = Object.fromEntries(partsData.dimensions.map((d) => [d.id, d]));

function labelElement(d, extraClass = '') {
  const el = document.createElement('div');
  el.className = `dim-label ${extraClass}`;
  el.innerHTML = `<span class="dim-value">${d.value}</span><span class="dim-text">${d.label}</span><span class="dim-article">${d.article}</span>`;
  return el;
}

export function createDimensions() {
  const group = new THREE.Group();
  group.name = 'dimensions-overlay';
  const pts = [];
  const line = (a, b) => pts.push(...a, ...b);
  // architectural end tick (45° slash in the ground plane)
  const tick = (x, y, z, s = 0.035) => line([x - s, y, z - s], [x + s, y, z + s]);

  const y = 0.012;
  const halfW = CAR.maxWidth / 2;
  const FA = CAR.frontAxleZ;
  const RA = CAR.rearAxleZ;

  // 1900 mm max width — measured across the front tyres, drawn ahead of the front wing
  const zw = 3.05;
  line([-halfW, y, FA], [-halfW, y, zw + 0.08]);
  line([halfW, y, FA], [halfW, y, zw + 0.08]);
  line([-halfW, y, zw], [halfW, y, zw]);
  tick(-halfW, y, zw);
  tick(halfW, y, zw);

  // 3400 mm wheelbase — along the camera-side flank
  const xw = -1.32;
  line([-halfW - 0.02, y, FA], [xw - 0.08, y, FA]);
  line([-halfW - 0.02, y, RA], [xw - 0.08, y, RA]);
  line([xw, y, RA], [xw, y, FA]);
  tick(xw, y, RA);
  tick(xw, y, FA);
  // axle centre markers
  for (const z of [FA, RA]) line([-halfW, CAR.tyreRadius, z], [-halfW - 0.18, CAR.tyreRadius, z]);

  // 600 mm front plank section — outline + dimension line beside it
  const yp = 0.03;
  const pz0 = 1.05;
  const pz1 = pz0 - CAR.frontPlankLength;
  line([-0.14, yp, pz0], [0.14, yp, pz0]);
  line([0.14, yp, pz0], [0.14, yp, pz1]);
  line([0.14, yp, pz1], [-0.14, yp, pz1]);
  line([-0.14, yp, pz1], [-0.14, yp, pz0]);
  const xp = 0.27;
  line([0.16, yp, pz0], [xp + 0.05, yp, pz0]);
  line([0.16, yp, pz1], [xp + 0.05, yp, pz1]);
  line([xp, yp, pz0], [xp, yp, pz1]);
  tick(xp, yp, pz0, 0.025);
  tick(xp, yp, pz1, 0.025);

  // 726 kg min. mass — leader from the label down to the car's centre of mass
  const cg = new THREE.Vector3(0, 0.3, -0.25);
  line([cg.x, cg.y, cg.z], [cg.x, 1.32, cg.z]);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const material = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthTest: false });
  const lines = new THREE.LineSegments(geometry, material);
  lines.renderOrder = 20;
  group.add(lines);

  // centre-of-mass marker
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthTest: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.045, 32), ringMat);
  ring.position.copy(cg);
  ring.renderOrder = 20;
  group.add(ring);

  const labels = [
    [DIM['max-width'], [0, y, zw]],
    [DIM['max-wheelbase'], [xw, y, 0]],
    [DIM['front-plank'], [xp + 0.02, yp, (pz0 + pz1) / 2], 'dim-label--right'],
    [DIM['min-mass'], [0, 1.34, cg.z], 'dim-label--above'],
  ].map(([d, pos, cls]) => {
    const obj = new CSS2DObject(labelElement(d, cls));
    obj.position.set(...pos);
    group.add(obj);
    return obj;
  });

  group.visible = false;
  // overlay lives on its own layer: the main camera enables it, the floor Reflector's camera doesn't,
  // so measurements are never mirrored in the floor
  group.traverse((o) => o.layers.set(OVERLAY_LAYER));

  /** 0 = hidden, 1 = fully shown. Labels are toggled individually (CSS2D ignores parent visibility). */
  function setOpacity(o) {
    const show = o > 0.01;
    group.visible = show;
    material.opacity = 0.85 * o;
    ringMat.opacity = 0.85 * o;
    for (const l of labels) {
      l.visible = show;
      l.element.style.opacity = String(o);
    }
  }
  // CSS2DObject.visible defaults to true; start hidden
  setOpacity(0);

  function dispose() {
    geometry.dispose();
    material.dispose();
    ring.geometry.dispose();
    ringMat.dispose();
    labels.forEach((l) => l.element.remove());
  }

  return { group, setOpacity, dispose };
}

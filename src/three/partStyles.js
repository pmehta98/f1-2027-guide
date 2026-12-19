// Display-material manager: realistic vs. FIA rule colours, X-ray, hover/pin highlight and
// category isolation. Every mesh keeps its realistic material in userData.baseMaterial; the
// variants shown on screen are cached clones, so toggling modes never rebuilds geometry.
import * as THREE from 'three';
import partsData from '../data/parts.json';

export const CATEGORY_COLOR = Object.fromEntries(partsData.categories.map((c) => [c.id, c.color]));

export const XRAY_OPACITY = 0.18;

export function createPartStyler(car) {
  const meshes = [];
  car.root.traverse((o) => {
    if (o.isMesh) {
      o.userData.baseMaterial = o.material;
      meshes.push(o);
    }
  });

  // Rule colours keep real shading: a lit PBR material in the category colour with a faint
  // self-glow so faces turned away from the key light don't go black.
  const ruleMaterials = {};
  const ruleMaterial = (category) =>
    (ruleMaterials[category] ??= new THREE.MeshStandardMaterial({
      color: CATEGORY_COLOR[category],
      emissive: CATEGORY_COLOR[category],
      emissiveIntensity: 0.1,
      roughness: 0.48,
      metalness: 0.12,
    }));

  // Parts outside an isolated category become a faint ghost.
  const ghost = new THREE.MeshStandardMaterial({
    color: '#4b525e',
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
    roughness: 0.9,
  });

  const variants = new Map();
  function variant(base, key, build) {
    const k = `${base.uuid}|${key}`;
    let m = variants.get(k);
    if (!m) {
      m = base.clone();
      build(m);
      variants.set(k, m);
    }
    return m;
  }

  let last = null;

  /**
   * @param {{ ruleColours: boolean, xray: boolean, isolate: string|null, highlight: Set<string> }} s
   */
  function apply(s) {
    last = s;
    for (const mesh of meshes) {
      const { partId, layer, category } = car.parts.get(mesh.userData.partId).userData;
      if (s.isolate && category !== s.isolate) {
        mesh.material = ghost;
        mesh.castShadow = false;
        continue;
      }
      const xray = s.xray && layer === 'bodywork';
      const lit = s.highlight.has(partId);
      mesh.castShadow = !xray;
      const base = s.ruleColours ? ruleMaterial(category) : mesh.userData.baseMaterial;
      if (!xray && !lit) {
        mesh.material = base;
        continue;
      }
      mesh.material = variant(base, `${category}|${xray ? 'x' : ''}${lit ? 'h' : ''}`, (m) => {
        if (xray) {
          m.transparent = true;
          m.opacity = XRAY_OPACITY;
          m.depthWrite = false;
        }
        if (lit && m.emissive) {
          m.emissive = new THREE.Color(CATEGORY_COLOR[category]);
          m.emissiveMap = null;
          m.emissiveIntensity = xray ? 0.9 : s.ruleColours ? 0.45 : 0.32;
        }
      });
    }
  }

  /** Drop cached variants (call after a base material changes, e.g. tyre compound). */
  function invalidate() {
    variants.forEach((m) => m.dispose());
    variants.clear();
    if (last) apply(last);
  }

  function dispose() {
    variants.forEach((m) => m.dispose());
    Object.values(ruleMaterials).forEach((m) => m.dispose());
    ghost.dispose();
    for (const mesh of meshes) mesh.material = mesh.userData.baseMaterial;
  }

  return { apply, invalidate, dispose };
}

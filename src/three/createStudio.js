// Dark studio scene: renderer, environment, lights, reflective floor, controls, camera rig and the car.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { buildF1Car, EXPLODE_LIFT } from './buildF1Car.js';
import { createPartStyler } from './partStyles.js';
import { createDimensions, OVERLAY_LAYER } from './dimensions.js';
import { CAMERA_PRESETS, DEFAULT_PRESET, ABOVE_FLOOR_MAX_POLAR } from './cameraPresets.js';

const BG = new THREE.Color('#07080a');

function radialTexture(stops, size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export const TYRE_COMPOUNDS = {
  soft: { label: 'Soft', color: '#e10600', emissive: '#3a0200' },
  medium: { label: 'Medium', color: '#f5c518', emissive: '#2e2400' },
  hard: { label: 'Hard', color: '#f2f2f2', emissive: '#2a2a2a' },
};

export const DEFAULT_DISPLAY = {
  structure: 'assembled', // 'assembled' | 'nobody' | 'exploded'
  explode: 0.85, // slider amount used while structure === 'exploded'
  ruleColours: false,
  xray: false,
  dimensions: false,
  turntable: false,
  compound: 'soft',
  isolate: null, // category id
  pinned: null, // part id
};

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * @param {HTMLElement} container
 * @param {{ onPresetChange?: Function, onHover?: Function, onPartClick?: Function }} callbacks
 *   onHover({ partId|null, x, y }) — pointer over a part (client coords)
 *   onPartClick({ partId|null, x, y }) — click without drag; partId null = empty space
 */
export function createStudio(container, { onPresetChange, onHover, onPartClick } = {}) {
  const width = () => Math.max(container.clientWidth, 1);
  const height = () => Math.max(container.clientHeight, 1);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  // --- renderer -------------------------------------------------------------------------------
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(dpr);
  renderer.setSize(width(), height());
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.outline = 'none';
  container.appendChild(renderer.domElement);

  // HTML labels for the Dimensions overlay
  const labelRenderer = new CSS2DRenderer();
  labelRenderer.setSize(width(), height());
  Object.assign(labelRenderer.domElement.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
  container.appendChild(labelRenderer.domElement);

  const scene = new THREE.Scene();
  scene.background = BG;

  // RoomEnvironment for believable carbon / metal reflections (not shown as the background).
  // Its walls and props are darkened before baking so only the light panels reflect: a dark studio
  // with softboxes, rather than a grey room that would turn the clear-coat silver at grazing angles.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const darkened = new Set();
  room.traverse((o) => {
    if (!o.isMesh || darkened.has(o.material)) return;
    if (o.material.isMeshStandardMaterial) o.material.color.multiplyScalar(0.08);
    // emitter panels are very hot (20–100); scaled down they read as crisp softbox highlights
    // instead of washing whole surfaces white. The overhead panel is tamed the most.
    else if (o.material.emissiveIntensity !== undefined) {
      o.material.emissiveIntensity *= o.material.emissiveIntensity >= 100 ? 0.12 : 0.22;
    }
    darkened.add(o.material);
  });
  const envTexture = pmrem.fromScene(room, 0.04).texture;
  room.dispose?.();
  scene.environment = envTexture;
  scene.environmentIntensity = 0.55;

  // --- camera + controls ----------------------------------------------------------------------
  const camera = new THREE.PerspectiveCamera(32, width() / height(), 0.05, 120);
  camera.layers.enable(OVERLAY_LAYER);
  const start = CAMERA_PRESETS.find((p) => p.id === DEFAULT_PRESET);
  camera.position.set(...start.position);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...start.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.rotateSpeed = 0.6;
  controls.zoomSpeed = 0.8;
  controls.panSpeed = 0.6;
  controls.screenSpacePanning = true;
  controls.minDistance = 2.2;
  controls.maxDistance = 16;
  controls.maxPolarAngle = ABOVE_FLOOR_MAX_POLAR;
  controls.autoRotateSpeed = 0.8; // ~75 s per revolution
  controls.update();

  // --- lights ---------------------------------------------------------------------------------
  RectAreaLightUniformsLib.init();

  const key = new THREE.DirectionalLight('#ffffff', 2.4);
  key.position.set(-4.5, 7, 4.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -4;
  key.shadow.camera.right = 4;
  key.shadow.camera.top = 4;
  key.shadow.camera.bottom = -4;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 20;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.015;
  key.shadow.radius = 4;
  scene.add(key);

  // Rim light follows the camera: always behind the car from the viewer's side, so it outlines the
  // silhouette from every angle instead of front-lighting the car when the camera moves behind it.
  const rim = new THREE.DirectionalLight('#cfe1ff', 2.0);
  scene.add(rim, rim.target);
  const _viewDir = new THREE.Vector3();
  const _side = new THREE.Vector3();
  const updateRim = () => {
    _viewDir.subVectors(controls.target, camera.position).setY(0);
    if (_viewDir.lengthSq() < 1e-6) _viewDir.set(1, 0, 0); // straight-down top view
    _viewDir.normalize();
    _side.set(-_viewDir.z, 0, _viewDir.x);
    rim.target.position.copy(controls.target);
    rim.position.copy(controls.target).addScaledVector(_viewDir, 6).addScaledVector(_side, 3.2).add(_rimUp);
  };
  // kept low: a high rim mirrors off flat upward surfaces (wing tops) at grazing angles
  const _rimUp = new THREE.Vector3(0, 0.9, 0);

  // The environment turns with the camera (turntable-studio style) so reflections look like the
  // hero 3/4 view from every angle; RoomEnvironment is much brighter on one side otherwise.
  const heroAzimuth = Math.atan2(start.position[0] - start.target[0], start.position[2] - start.target[2]);
  const updateEnvRotation = () => {
    const az = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
    scene.environmentRotation.y = az - heroAzimuth;
  };

  const fill = new THREE.DirectionalLight('#ffe8d2', 0.5);
  fill.position.set(6, 1.8, 3);
  scene.add(fill);

  // faint bounce from the studio floor so the underside reads in the Under view
  const bounce = new THREE.HemisphereLight('#000000', '#5c6573', 1.6);
  scene.add(bounce);
  // inspection light for the Under view (only on while the camera is below the floor)
  const underLight = new THREE.DirectionalLight('#dfe8ff', 2.6);
  underLight.position.set(-2.5, -6, 2);
  underLight.visible = false;
  scene.add(underLight);

  // long overhead softbox: gives the clear-coat its studio highlight streak
  const softbox = new THREE.RectAreaLight('#ffffff', 1.2, 1.4, 6.5);
  softbox.position.set(0, 4.2, 0);
  softbox.lookAt(0, 0, 0);
  scene.add(softbox);

  // --- floor ----------------------------------------------------------------------------------
  const floorRadius = 16;
  const reflector = new Reflector(new THREE.CircleGeometry(floorRadius, 96), {
    clipBias: 0.003,
    textureWidth: width() * dpr,
    textureHeight: height() * dpr,
    color: 0x8a909a,
  });
  reflector.rotation.x = -Math.PI / 2;
  reflector.renderOrder = 0;
  scene.add(reflector);

  const grid = new THREE.GridHelper(20, 40, '#3a414d', '#20252d');
  grid.material.transparent = true;
  grid.material.opacity = 0.55;
  grid.material.depthWrite = false;
  grid.position.y = 0.0006;
  grid.renderOrder = 1;
  scene.add(grid);

  // dark veil over the mirror: lets ~30% reflection through near the car, fades to pure background
  const veil = new THREE.Mesh(
    new THREE.CircleGeometry(floorRadius, 96),
    new THREE.MeshBasicMaterial({
      color: BG,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      alphaMap: radialTexture([
        [0, '#d6d6d6'],
        [0.2, '#dedede'],
        [0.42, '#f4f4f4'],
        [0.6, '#ffffff'],
      ]),
    }),
  );
  veil.rotation.x = -Math.PI / 2;
  veil.position.y = 0.0012;
  veil.renderOrder = 2;
  scene.add(veil);

  // soft contact shadow under the car
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 6.6),
    new THREE.MeshBasicMaterial({
      color: '#000000',
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
      alphaMap: radialTexture([
        [0, '#ffffff'],
        [0.5, '#7a7a7a'],
        [1, '#000000'],
      ]),
    }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.0018;
  contact.renderOrder = 3;
  scene.add(contact);

  const shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: 0.5 }));
  shadowCatcher.rotation.x = -Math.PI / 2;
  shadowCatcher.position.y = 0.0024;
  shadowCatcher.receiveShadow = true;
  shadowCatcher.renderOrder = 4;
  scene.add(shadowCatcher);

  // --- car ------------------------------------------------------------------------------------
  const car = buildF1Car();
  scene.add(car.root);
  const styler = createPartStyler(car);
  const dims = createDimensions();
  car.root.add(dims.group);

  const explodables = [];
  car.root.traverse((o) => {
    if (o.userData.explodeOffset) explodables.push(o);
  });

  // --- display state --------------------------------------------------------------------------
  const display = { ...DEFAULT_DISPLAY };
  let hovered = null;
  let explodeCurrent = 0;
  let dimsCurrent = 0;
  const explodeTarget = () => (display.structure === 'exploded' ? display.explode : 0);

  function restyle() {
    styler.apply({
      ruleColours: display.ruleColours,
      xray: display.xray,
      isolate: display.isolate,
      highlight: new Set([hovered, display.pinned].filter(Boolean)),
    });
  }

  function applyCompound() {
    const c = TYRE_COMPOUNDS[display.compound] ?? TYRE_COMPOUNDS.soft;
    car.materials.tyreStripe.color.set(c.color);
    car.materials.tyreStripe.emissive.set(c.emissive);
    styler.invalidate();
  }

  function applyExplode(t) {
    for (const o of explodables) o.position.copy(o.userData.restPosition).addScaledVector(o.userData.explodeOffset, t);
    car.root.position.y = EXPLODE_LIFT * t;
    contact.material.opacity = 0.75 * (1 - Math.min(t * 1.5, 1));
  }

  function setDisplay(patch) {
    const prev = { ...display };
    Object.assign(display, patch);
    if (display.compound !== prev.compound) applyCompound();
    if (display.structure !== prev.structure) {
      const showBody = display.structure !== 'nobody';
      for (const g of car.parts.values()) if (g.userData.layer === 'bodywork') g.visible = showBody;
      // re-frame when entering/leaving the exploded view
      if ((display.structure === 'exploded') !== (prev.structure === 'exploded')) flyTo(activePreset, { silent: true });
      if (hovered && !isPickable(car.parts.get(hovered))) setHovered(null);
    }
    if (display.isolate !== prev.isolate || display.xray !== prev.xray) {
      if (hovered && !isPickable(car.parts.get(hovered))) setHovered(null);
    }
    controls.autoRotate = display.turntable;
    restyle();
  }

  // --- camera rig (smooth preset transitions) -------------------------------------------------
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let tween = null;
  let activePreset = DEFAULT_PRESET;

  function flyTo(id, { duration = 1.35, silent = false } = {}) {
    const preset = CAMERA_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    activePreset = id;
    if (!silent) onPresetChange?.(id);

    // pull back and lift the aim point when the car is exploded so every part stays in frame
    const ex = explodeTarget();
    const t0 = controls.target.clone();
    const t1 = new THREE.Vector3(...preset.target);
    const offset = new THREE.Vector3(...preset.position).sub(t1).multiplyScalar(1 + 0.5 * ex);
    t1.y += EXPLODE_LIFT * ex * 0.75;
    const s0 = new THREE.Spherical().setFromVector3(camera.position.clone().sub(t0));
    const s1 = new THREE.Spherical().setFromVector3(offset);
    let dTheta = s1.theta - s0.theta;
    dTheta = ((((dTheta + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;

    controls.maxPolarAngle = Math.PI; // free during the move (Under view goes below the floor)
    tween = {
      t0, t1, s0, s1, dTheta,
      start: performance.now(),
      duration: reducedMotion ? 0 : duration * 1000,
      maxPolar: preset.allowUnder ? Math.PI : ABOVE_FLOOR_MAX_POLAR,
    };
  }

  const _sph = new THREE.Spherical();
  function stepTween(now) {
    const k = tween.duration === 0 ? 1 : Math.min((now - tween.start) / tween.duration, 1);
    const e = easeInOutCubic(k);
    controls.target.lerpVectors(tween.t0, tween.t1, e);
    _sph.radius = THREE.MathUtils.lerp(tween.s0.radius, tween.s1.radius, e);
    _sph.phi = THREE.MathUtils.lerp(tween.s0.phi, tween.s1.phi, e);
    _sph.theta = tween.s0.theta + tween.dTheta * e;
    camera.position.setFromSpherical(_sph).add(controls.target);
    camera.lookAt(controls.target);
    if (k >= 1) {
      controls.maxPolarAngle = tween.maxPolar;
      tween = null;
      controls.update();
    }
  }

  // --- hover / click picking ------------------------------------------------------------------
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let pointer = null; // last pointer position over the canvas (client coords)
  let pointerDirty = false;
  let pointerDown = null;

  function isVisibleChain(o) {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  }
  function isPickable(group) {
    if (!group || !group.visible) return false;
    if (display.isolate && group.userData.category !== display.isolate) return false;
    // in X-ray the see-through bodywork lets the pointer reach the internals behind it
    if (display.xray && group.userData.layer === 'bodywork') return false;
    return true;
  }
  function pick(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObject(car.root, true);
    for (const h of hits) {
      const id = h.object.userData.partId;
      if (!id || !isVisibleChain(h.object)) continue;
      if (isPickable(car.parts.get(id))) return id;
    }
    return null;
  }
  function setHovered(id) {
    if (id === hovered) return;
    hovered = id;
    renderer.domElement.style.cursor = id ? 'pointer' : '';
    restyle();
  }

  const canvas = renderer.domElement;
  const onPointerMove = (e) => {
    pointer = { x: e.clientX, y: e.clientY, buttons: e.buttons };
    pointerDirty = true;
  };
  const onPointerLeave = () => {
    pointer = null;
    setHovered(null);
    onHover?.({ partId: null, x: 0, y: 0 });
  };
  const onPointerDown = (e) => {
    pointerDown = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e) => {
    if (!pointerDown) return;
    const moved = Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y);
    pointerDown = null;
    if (moved > 5) return; // that was an orbit drag
    const id = pick(e.clientX, e.clientY);
    onPartClick?.({ partId: id, x: e.clientX, y: e.clientY });
  };
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);

  function updateHover() {
    if (!pointerDirty || !pointer) return;
    pointerDirty = false;
    if (pointer.buttons) {
      // orbiting: no hover feedback
      if (hovered) {
        setHovered(null);
        onHover?.({ partId: null, x: pointer.x, y: pointer.y });
      }
      return;
    }
    const id = pick(pointer.x, pointer.y);
    setHovered(id);
    onHover?.({ partId: id, x: pointer.x, y: pointer.y });
  }

  // any manual orbit cancels an in-flight transition
  const onControlStart = () => {
    if (tween) {
      controls.maxPolarAngle = tween.maxPolar;
      tween = null;
    }
  };
  controls.addEventListener('start', onControlStart);

  // --- resize + loop --------------------------------------------------------------------------
  const resize = () => {
    const w = width();
    const h = height();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    labelRenderer.setSize(w, h);
    reflector.getRenderTarget().setSize(w * dpr, h * dpr);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  let lastFrame = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - lastFrame) / 1000, 0.1);
    lastFrame = now;
    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 5);
    // smooth explode
    const et = explodeTarget();
    if (Math.abs(et - explodeCurrent) > 1e-4) {
      explodeCurrent += (et - explodeCurrent) * k;
      if (Math.abs(et - explodeCurrent) <= 1e-4) explodeCurrent = et;
      applyExplode(explodeCurrent);
      pointerDirty = true; // parts moved under the cursor
    }
    // dimensions fade in/out (and fade away while exploded, where the measurements don't apply)
    const dTarget = display.dimensions ? Math.max(0, 1 - explodeCurrent * 3) : 0;
    if (Math.abs(dTarget - dimsCurrent) > 1e-3) {
      dimsCurrent += (dTarget - dimsCurrent) * Math.min(1, k * 1.6);
      if (Math.abs(dTarget - dimsCurrent) <= 1e-3) dimsCurrent = dTarget;
      dims.setOpacity(dimsCurrent);
    }
    if (tween) stepTween(now);
    else controls.update();
    updateHover();
    updateRim();
    updateEnvRotation();
    // floor dressing is one-sided; hide it when looking up from underneath
    const above = camera.position.y > 0.001;
    reflector.visible = grid.visible = veil.visible = contact.visible = shadowCatcher.visible = above;
    underLight.visible = !above;
    renderer.render(scene, camera);
    labelRenderer.render(scene, camera);
  });

  function dispose() {
    renderer.setAnimationLoop(null);
    ro.disconnect();
    controls.removeEventListener('start', onControlStart);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointerup', onPointerUp);
    controls.dispose();
    styler.dispose(); // restores base materials so they're disposed below
    dims.dispose();
    labelRenderer.domElement.remove();
    const textures = new Set();
    scene.traverse((o) => {
      o.geometry?.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) {
        for (const v of Object.values(m)) if (v?.isTexture) textures.add(v);
        m.dispose();
      }
    });
    textures.forEach((t) => t.dispose());
    reflector.dispose();
    envTexture.dispose();
    pmrem.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  }

  return {
    scene,
    camera,
    controls,
    renderer,
    car,
    flyTo,
    setDisplay,
    getDisplay: () => ({ ...display }),
    getActivePreset: () => activePreset,
    dispose,
  };
}

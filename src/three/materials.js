// Shared PBR materials for the car. Created once per scene so they can be swapped/tinted in Step 4.
import * as THREE from 'three';

function carbonTwillTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cells = 8;
  const c = size / cells;
  for (let i = 0; i < cells; i++) {
    for (let j = 0; j < cells; j++) {
      // 2x2 twill: tows alternate direction on a diagonal shift
      const horizontal = Math.floor((i + j) / 2) % 2 === 0;
      const g = horizontal
        ? ctx.createLinearGradient(i * c, j * c, i * c, (j + 1) * c)
        : ctx.createLinearGradient(i * c, j * c, (i + 1) * c, j * c);
      g.addColorStop(0, '#0d0e10');
      g.addColorStop(0.5, horizontal ? '#2a2d33' : '#23262b');
      g.addColorStop(1, '#0d0e10');
      ctx.fillStyle = g;
      ctx.fillRect(i * c, j * c, c, c);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function steeringDisplayTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#05070a';
  ctx.fillRect(0, 0, 256, 128);
  // rev bar
  for (let i = 0; i < 15; i++) {
    ctx.fillStyle = i < 5 ? '#22c55e' : i < 10 ? '#ef4444' : '#60a5fa';
    ctx.fillRect(10 + i * 16, 8, 12, 10);
  }
  ctx.fillStyle = '#e5e7eb';
  ctx.font = 'bold 64px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('7', 128, 92);
  ctx.font = 'bold 20px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9ca3af';
  ctx.fillText('312', 16, 60);
  ctx.fillText('km/h', 16, 82);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f97316';
  ctx.fillText('ES 84%', 242, 60);
  ctx.fillStyle = '#22c55e';
  ctx.fillText('+0.214', 242, 82);
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(10, 104, 236, 12);
  ctx.fillStyle = '#06b6d4';
  ctx.fillRect(10, 104, 170, 12);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMaterials() {
  const twill = carbonTwillTexture();
  twill.repeat.set(18, 18);

  const M = {
    // Deep satin metallic crimson livery (nose, survival cell, sidepods, engine cover)
    livery: new THREE.MeshPhysicalMaterial({
      color: '#5c0b16',
      metalness: 0.55,
      roughness: 0.36,
      clearcoat: 0.7,
      clearcoatRoughness: 0.22,
    }),
    // Dark satin carbon for the wings
    wingCarbon: new THREE.MeshPhysicalMaterial({
      color: '#3d4149',
      map: twill,
      metalness: 0.1,
      roughness: 0.58,
      clearcoat: 0.25,
      clearcoatRoughness: 0.4,
    }),
    carbon: new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: twill,
      metalness: 0.15,
      roughness: 0.55,
      clearcoat: 0.45,
      clearcoatRoughness: 0.25,
    }),
    carbonMatte: new THREE.MeshStandardMaterial({ color: '#141619', metalness: 0.2, roughness: 0.7 }),
    // floor / diffuser: satin raw carbon, no clear-coat so large flat areas stay dark
    carbonFloor: new THREE.MeshStandardMaterial({ color: '#8a8f98', map: twill, metalness: 0.1, roughness: 0.72 }),
    opening: new THREE.MeshBasicMaterial({ color: '#010102' }),
    cockpit: new THREE.MeshStandardMaterial({ color: '#08090b', roughness: 0.9, metalness: 0 }),
    foam: new THREE.MeshStandardMaterial({ color: '#161b26', roughness: 0.95, metalness: 0 }),
    mirror: new THREE.MeshStandardMaterial({ color: '#c8d0da', metalness: 1, roughness: 0.04 }),

    titanium: new THREE.MeshStandardMaterial({ color: '#868d97', metalness: 1, roughness: 0.3 }),
    aluminium: new THREE.MeshStandardMaterial({ color: '#b8bec7', metalness: 1, roughness: 0.26 }),
    anodisedDark: new THREE.MeshStandardMaterial({ color: '#2b2f36', metalness: 0.85, roughness: 0.34 }),
    camCover: new THREE.MeshStandardMaterial({ color: '#7f1d1d', metalness: 0.7, roughness: 0.32 }),
    exhaust: new THREE.MeshStandardMaterial({ color: '#c08f55', metalness: 1, roughness: 0.28 }),
    inconel: new THREE.MeshStandardMaterial({ color: '#6f5d4c', metalness: 1, roughness: 0.38 }),
    magnesium: new THREE.MeshStandardMaterial({ color: '#4a4f57', metalness: 0.8, roughness: 0.42 }),
    hvOrange: new THREE.MeshStandardMaterial({ color: '#ff6a00', metalness: 0.1, roughness: 0.45 }),
    coolant: new THREE.MeshStandardMaterial({ color: '#1d4ed8', metalness: 0.2, roughness: 0.4 }),
    batteryCase: new THREE.MeshStandardMaterial({ color: '#2f343c', metalness: 0.6, roughness: 0.42 }),
    batteryCell: new THREE.MeshStandardMaterial({ color: '#111318', metalness: 0.4, roughness: 0.5 }),
    fuelBladder: new THREE.MeshStandardMaterial({ color: '#b39652', metalness: 0, roughness: 0.75 }),
    fuelSeam: new THREE.MeshStandardMaterial({ color: '#6e5a2c', metalness: 0, roughness: 0.8 }),

    rubber: new THREE.MeshStandardMaterial({ color: '#141414', metalness: 0, roughness: 0.86 }),
    tread: new THREE.MeshStandardMaterial({ color: '#101010', metalness: 0, roughness: 0.78 }),
    // sidewall compound stripe (colour set by the compound switcher)
    tyreStripe: new THREE.MeshStandardMaterial({
      color: '#e10600',
      emissive: '#3a0200',
      roughness: 0.55,
      side: THREE.DoubleSide,
    }),
    rim: new THREE.MeshStandardMaterial({ color: '#2c3036', metalness: 0.9, roughness: 0.28, side: THREE.DoubleSide }),
    wheelNut: new THREE.MeshStandardMaterial({ color: '#c0262d', metalness: 0.8, roughness: 0.3 }),
    brakeDisc: new THREE.MeshStandardMaterial({ color: '#3b3735', metalness: 0.25, roughness: 0.72 }),
    caliper: new THREE.MeshStandardMaterial({ color: '#c79a35', metalness: 0.85, roughness: 0.3 }),
    suspension: new THREE.MeshPhysicalMaterial({
      color: '#1a1c20',
      metalness: 0.4,
      roughness: 0.35,
      clearcoat: 0.8,
      clearcoatRoughness: 0.15,
    }),

    plank: new THREE.MeshStandardMaterial({ color: '#6b4f36', metalness: 0, roughness: 0.82 }),
    plankFront: new THREE.MeshStandardMaterial({ color: '#7d5d3f', metalness: 0, roughness: 0.8 }),

    screen: new THREE.MeshBasicMaterial({ map: steeringDisplayTexture(), toneMapped: false }),
    rainLight: new THREE.MeshStandardMaterial({
      color: '#ff0000',
      emissive: '#ff0000',
      emissiveIntensity: 1.1,
      toneMapped: false,
      roughness: 0.4,
    }),
    buttonRed: new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 }),
    buttonBlue: new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.4 }),
    buttonYellow: new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.4 }),
    buttonGreen: new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.4 }),
    buttonWhite: new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.4 }),
  };
  return M;
}

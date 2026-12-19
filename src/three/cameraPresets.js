// Camera presets. The car's nose points to +Z; the camera-facing flank in Side/3/4 is -X.
export const CAMERA_PRESETS = [
  { id: 'threeQuarter', label: '3/4', position: [-5.0, 2.05, 5.3], target: [0, 0.32, 0.15] },
  { id: 'side', label: 'Side', position: [-8.3, 0.85, 0], target: [0, 0.38, 0] },
  { id: 'top', label: 'Top', position: [-0.001, 10.6, 0], target: [0, 0, 0] },
  { id: 'front', label: 'Front', position: [0, 0.95, 7.4], target: [0, 0.4, 0] },
  { id: 'rear', label: 'Rear', position: [0, 1.2, -7.4], target: [0, 0.42, 0] },
  { id: 'under', label: 'Under', position: [-5.3, -5.9, 3.5], target: [0, 0.1, -0.15], allowUnder: true },
];

export const DEFAULT_PRESET = 'threeQuarter';

/** Max polar angle while orbiting normally (keeps the camera above the studio floor). */
export const ABOVE_FLOOR_MAX_POLAR = Math.PI * 0.49;

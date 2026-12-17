/**
 * Beginner's Tee V3 – Milestone 2: Anatomical 3D Grip Studio.
 *
 *   import '@/studio/grip/grip-studio.css';
 *   import { mountGripStudio } from '@/studio/grip';
 *   await mountGripStudio(el, { modelUrl: withBase('/models/hands.glb'), family: 'full' });
 *
 * or drive the scene yourself with `new GripStudio({ canvas, modelUrl })` + `await studio.load()`.
 */
export { GripStudio, CAMERA_PRESETS } from './grip-studio';
export type { CameraPreset, GripReadout, GripStudioOptions, Handedness } from './grip-studio';
export { mountGripStudio } from './ui';
export type { MountOptions, MountedGripStudio } from './ui';
export { GRIPS, ALL_GRIPS, FULL_STYLES, PUTTER_STYLES } from './grips';
export type { GripId, GripInfo, Finger, PressureMap } from './grips';
export * as strength from './strength';
export { HAND_DATA } from './hand-data';
export type { HandData, GripPoseData, GripKind } from './types';

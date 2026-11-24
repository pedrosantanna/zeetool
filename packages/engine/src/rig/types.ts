// Shared Phase 3 types used by rig modules before the v3 object schema (Task 3.1) lands.
// Task 3.1 re-exports these from schema/object.ts; do not redeclare them elsewhere.
export const HUMANOID_BONES = [
  'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
  'leftShoulder', 'leftUpperArm', 'leftLowerArm', 'leftHand',
  'rightShoulder', 'rightUpperArm', 'rightLowerArm', 'rightHand',
  'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'leftToes',
  'rightUpperLeg', 'rightLowerLeg', 'rightFoot', 'rightToes',
] as const
export type HumanoidBone = (typeof HUMANOID_BONES)[number]

export const LOOP_IDS = ['idle', 'walk', 'run', 'jump', 'wave', 'dance'] as const
export type LoopId = (typeof LOOP_IDS)[number]

/** Whole-object motion presets (clips live in motions.ts; the ids are here so the schema stays three-free). */
export const MOTION_IDS = ['spin', 'float', 'bounce', 'sway', 'pulse'] as const
export type MotionId = (typeof MOTION_IDS)[number]

export const CHARACTER_STYLES = ['stylized', 'realistic', 'videogame'] as const
export type CharacterStyle = (typeof CHARACTER_STYLES)[number]

/** All values 0..1 except genderPresentation, which is a continuous -1..1 axis (never a binary switch). */
export interface CharacterParams {
  height: number
  build: number
  genderPresentation: number
  headScale: number
  legLength: number
  shoulderWidth: number
}

/** Bend and twist `angle` are in degrees (as in object files). */
export type DeformerSpec =
  | { kind: 'bend'; axis: 'x' | 'y' | 'z'; angle: number; center: number; extent: number }
  | { kind: 'twist'; axis: 'x' | 'y' | 'z'; angle: number; extent: number }
  | { kind: 'taper'; axis: 'x' | 'y' | 'z'; amount: number; extent: number }
  | { kind: 'lattice'; resolution: [number, number, number]; offsets: [number, number, number][] }

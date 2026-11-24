import { z } from 'zod'

// Building blocks shared by the object, material and mesh-op schemas. Not re-exported from the
// package root as a whole (object.ts re-exports `Vec3`) to avoid duplicate `export *` names.

export type Vec3 = [number, number, number]
export type Vec2 = [number, number]

export const vec3Schema = z.tuple([z.number(), z.number(), z.number()])
export const vec2Schema = z.tuple([z.number(), z.number()])

/** kebab-case identifier used for object ids and material ids. */
export const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/

export const PRIMITIVE_KINDS = ['box', 'sphere', 'cylinder', 'plane', 'torus'] as const
export type PrimitiveKind = (typeof PRIMITIVE_KINDS)[number]

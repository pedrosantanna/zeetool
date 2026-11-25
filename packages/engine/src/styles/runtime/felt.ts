// `felt`: needle-felted wool. Every mesh keeps its own colours (maps, vertex colours) under a wool surface and grows
// instanced fibre shells (felt/shells.ts) that follow skinning, morphs and deformers; a warm soft key, a cool fill,
// a back rim the fuzz catches and a warm sky; a soft shadow-map ground; a red gradient; AO, slight DOF, grain.
import { Box3, Color, type Material, type Mesh, Sphere, Vector3 } from 'three'
import { uniform } from 'three/tsl'
import { FELT_SHELLS } from '../catalog/felt.js'
import { StyleBackground } from './shared/background.js'
import { GroundShadow } from './shared/groundShadow.js'
import { sourceKey, StyleMaterialCache } from './shared/material.js'
import { StyleLightRig } from './shared/softLight.js'
import { StyleUniforms } from './shared/uniforms.js'
import { buildFeltShell, buildFeltSurface, FeltObjectScales, type FeltUniforms } from './felt/material.js'
import { buildFeltPost, feltPostFlags, type FeltPostFlags, FeltPostState } from './felt/post.js'
import { FELT_SHELL_NAME, FeltShells } from './felt/shells.js'
import { registerStyle } from './registry.js'
import type { StyleEnv, StyleFactory, StyleQuality, StyleSource } from './types.js'

/** Shells per mesh for the quality, or the `material.shells` override when it is above 0. */
export function feltShellCount(values: Record<string, unknown>, quality: StyleQuality): number {
  const o = values['material.shells']
  return typeof o === 'number' && o > 0 ? Math.round(o) : FELT_SHELLS[quality]
}

/** Shell stack extent in fibre lengths: the flyaway length when flyaways are on. */
const extentOf = (values: Record<string, unknown>) =>
  (values['material.flyaway'] as number) > 0 ? Math.max(1, values['material.flyawayLength'] as number) : 1

export const createFeltStyle: StyleFactory = (ctx) => {
  let params = ctx.params
  let quality = ctx.quality
  const u = new StyleUniforms(ctx.def.params, params)
  const felt: FeltUniforms = {
    u,
    shellCount: uniform(feltShellCount(params, quality)),
    extent: uniform(extentOf(params)),
    time: ctx.frame.time,
    scales: new FeltObjectScales(),
  }
  const rig = new StyleLightRig(ctx.def.lights ?? [], params, quality)
  const ground = new GroundShadow()
  const background = new StyleBackground()
  const surfaces = new StyleMaterialCache((src) => buildFeltSurface(src, felt))
  const surfaceSet = new Set<Material>()
  const shellMaterials = new Map<string, Material>()
  const sources = new WeakMap<Mesh, StyleSource[]>()
  const shellMaterial = (src: StyleSource) => {
    const key = sourceKey(src)
    let m = shellMaterials.get(key)
    if (!m) {
      m = buildFeltShell(src, felt)
      shellMaterials.set(key, m)
    }
    return m
  }
  const shells = new FeltShells(felt.scales, shellMaterial, (m) => sources.get(m), (m) => surfaceSet.has(m))
  const postState = new FeltPostState()
  let flags: FeltPostFlags = feltPostFlags(params, quality)
  const content = { center: new Vector3(), radius: 1, rootRadius: 1 }

  const apply = (next: typeof params, env: StyleEnv) => {
    params = next
    u.write(next)
    rig.update(next)
    background.update(next)
    felt.shellCount.value = feltShellCount(next, quality)
    felt.extent.value = extentOf(next)
    shells.set({ length: next['material.length'] as number, partCap: next['material.partCap'] as number, count: feltShellCount(next, quality) })
    const shadow = env.effective.shadow === 'flat' ? 'contact' : env.effective.shadow
    ground.setMode(shadow)
    const dark = new Color(next['background.dark'] as string)
    ground.setTones([dark.r, dark.g, dark.b], [dark.r, dark.g, dark.b], env.effective.shadowStrength)
    const nextFlags = feltPostFlags(next, quality)
    if (nextFlags.ao !== flags.ao || nextFlags.dof !== flags.dof || nextFlags.bloom !== flags.bloom) {
      flags = nextFlags
      ctx.invalidatePost()
    }
    postState.aoRadius.value = (next['post:ao.radius'] as number) * content.rootRadius
  }
  apply(params, ctx.env)

  return {
    materialFor: (src) => {
      if (src.mesh.name === FELT_SHELL_NAME) return null
      const list = sources.get(src.mesh) ?? []
      list[src.slot] = src
      sources.set(src.mesh, list)
      const m = surfaces.get(src)
      surfaceSet.add(m)
      return m
    },
    lights: rig.objects,
    ground: ground.object,
    backgroundNode: background.node,
    post: (input) => buildFeltPost(input, u, flags, postState, quality),
    update: (next, _look, env) => apply(next, env),
    setTime: () => {},
    setQuality: (q) => {
      if (q === quality) return
      quality = q
      rig.setQuality(q)
      felt.shellCount.value = feltShellCount(params, q)
      shells.set({ count: feltShellCount(params, q) })
      flags = feltPostFlags(params, q)
      ctx.invalidatePost()
    },
    attach: (c) => {
      rig.fit(c)
      ground.setContent(c)
      shells.attach(c)
      const s = c.bounds.isEmpty() ? new Sphere(new Vector3(), 1) : c.bounds.getBoundingSphere(new Sphere())
      content.center.copy(s.center)
      content.radius = Math.max(s.radius, 1e-3)
      const radii = c.roots.map((r) => {
        const b = new Box3().setFromObject(r)
        return b.isEmpty() ? 0 : b.getBoundingSphere(new Sphere()).radius
      }).filter((r) => r > 0)
      content.rootRadius = radii.length ? radii.reduce((a, b) => a + b, 0) / radii.length : content.radius
      postState.aoRadius.value = (params['post:ao.radius'] as number) * content.rootRadius
    },
    frame: (f) => {
      rig.frame(f)
      ground.update()
      shells.frame()
      const cam = f.camera
      const forward = new Vector3()
      cam.getWorldDirection(forward)
      const camPos = new Vector3().setFromMatrixPosition(cam.matrixWorld)
      const dist = content.center.clone().sub(camPos).dot(forward)
      postState.focus.value = Math.max(0.01, dist + (params['post:dof.focus'] as number) * content.rootRadius)
      postState.range.value = (params['post:dof.range'] as number) * content.rootRadius
    },
    dispose: () => {
      shells.clear()
      surfaces.clear()
      surfaceSet.clear()
      for (const m of shellMaterials.values()) m.dispose()
      shellMaterials.clear()
      rig.dispose()
      ground.dispose()
    },
  }
}

registerStyle('felt', createFeltStyle)

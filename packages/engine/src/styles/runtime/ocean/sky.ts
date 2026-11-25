// Preetham daylight sky as a pure function of a view direction, adapted from three.js `SkyMesh` (MIT, three.js
// authors; Preetham/Shirley/Smits model via Simon Wallner and Martin Upitis). Unlike SkyMesh it is not a mesh: it is
// evaluated per pixel for the background node and again for the water's sky reflection, below the horizon it holds
// the horizon colour (so the far edge of the water plane blends into it), and the clouds drift with the stage time.
import { acos, clamp, cos, dot, exp, float, floor, fract, Fn, max, min, mix, normalize, pow, smoothstep, vec2, vec3 } from 'three/tsl'
import type { AnyNode } from '../types.js'

type N = AnyNode

export interface SkyUniforms {
  /** World unit vector toward the sun. */
  sun: N
  turbidity: N
  rayleigh: N
  mieCoefficient: N
  mieG: N
  /** 0..1 */
  cloudCoverage: N
  cloudDensity: N
  cloudElevation: N
  /** Cloud drift in units per second (scaled internally). */
  cloudSpeed: N
  /** Multiplier of the whole sky. */
  brightness: N
  /** 0/1 */
  sunDisc: N
  /** Stage time in seconds. */
  time: N
}

const gradient = Fn(([i]: [N]) => {
  const p = fract(vec3(i.x, i.y, i.x).mul(vec3(0.1031, 0.103, 0.0973))).toVar()
  p.addAssign(dot(p, p.yzx.add(33.33)))
  return fract(p.xx.add(p.yz).mul(p.zy)).mul(2).sub(1)
}) as N

const gnoise = Fn(([p]: [N]) => {
  const i = floor(p)
  const f: N = fract(p)
  const u = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10))
  const a = dot(gradient(i), f)
  const b = dot(gradient(i.add(vec2(1, 0))), f.sub(vec2(1, 0)))
  const c = dot(gradient(i.add(vec2(0, 1))), f.sub(vec2(0, 1)))
  const d = dot(gradient(i.add(vec2(1, 1))), f.sub(vec2(1, 1)))
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y).mul(1.6)
}) as N

const cloudFbm = Fn(([p0, drift]: [N, N]) => {
  const p = vec2(p0).toVar()
  const r = float(0).toVar()
  let amp = 1
  for (let i = 0; i < 4; i++) {
    r.addAssign(gnoise(p).mul(amp))
    amp *= 0.5
    p.assign(p.mul(2).add(drift))
  }
  return r
}) as N

/** Linear sky radiance (before exposure) toward world direction `dirIn`. */
export function skyColor(dirIn: N, s: SkyUniforms): N {
  return Fn(() => {
    const dir: N = normalize(dirIn)
    const sun: N = normalize(s.sun)
    const e = float(2.718281828459045)
    const totalRayleigh = vec3(5.804542996261093e-6, 1.3562911419845635e-5, 3.0265902468824876e-5)
    const mieConst = vec3(1.8399918514433978e14, 2.7798023919660528e14, 4.0790479543861094e14)
    const sunE = float(1000).mul(max(0, float(1).sub(pow(e, float(1.6110731556870734).sub(acos(clamp(sun.y, -1, 1))).div(1.5).negate()))))
    // `SkyMesh` places the sun 450000 units out; its fade is ~1 above the horizon.
    const sunfade = float(1).sub(clamp(float(1).sub(exp(sun.y.mul(450000).div(450000))), 0, 1))
    const betaR = totalRayleigh.mul(s.rayleigh.sub(float(1).sub(sunfade)))
    const betaM = float(0.434).mul(float(0.2).mul(s.turbidity).mul(10e-18)).mul(mieConst).mul(s.mieCoefficient)
    const pi = float(3.141592653589793)
    const zenith = acos(max(0, dir.y))
    const inverse = float(1).div(cos(zenith).add(float(0.15).mul(pow(float(93.885).sub(zenith.mul(180).div(pi)), -1.253))))
    const fex = exp(betaR.mul(float(8.4e3).mul(inverse)).add(betaM.mul(float(1.25e3).mul(inverse))).negate())
    const cosTheta = dot(dir, sun)
    const rPhase = float(0.05968310365946075).mul(float(1).add(pow(cosTheta.mul(0.5).add(0.5), 2)))
    const g2 = s.mieG.mul(s.mieG)
    const mPhase = float(0.07957747154594767).mul(float(1).sub(g2)).mul(float(1).div(pow(float(1).sub(float(2).mul(s.mieG).mul(cosTheta)).add(g2), 1.5)))
    const ratio = betaR.mul(rPhase).add(betaM.mul(mPhase)).div(betaR.add(betaM))
    const lin0 = pow(sunE.mul(ratio).mul(float(1).sub(fex)), vec3(1.5))
    const lin = lin0.mul(mix(vec3(1), pow(sunE.mul(ratio).mul(fex), vec3(0.5)), clamp(pow(float(1).sub(sun.y), 5), 0, 1)))
    const l0 = vec3(0.1).mul(fex)
    const disc = clamp(cosTheta.sub(0.99995).mul(20000), 0, 1).mul(s.sunDisc).mul(smoothstep(-0.02, 0.01, dir.y))
    const discColor = min(sunE.mul(fex), 80).mul(760).mul(disc)
    const col = lin.add(l0).mul(0.04).add(discColor).add(vec3(0, 0.0003, 0.00075)).toVar()
    // Clouds on a plane above, drifting with the stage time.
    const up = smoothstep(0, float(0.03).add(s.cloudElevation.mul(0.06)), dir.y).mul(s.cloudCoverage.greaterThan(0).select(1, 0))
    const height = mix(1, 0.1, s.cloudElevation)
    const uv = dir.xz.div(dir.y.max(0.02).mul(height)).mul(0.2).add(s.time.mul(s.cloudSpeed).mul(0.02))
    const evolve = s.time.mul(s.cloudSpeed).mul(0.006)
    const density = clamp(cloudFbm(uv, vec2(evolve)).mul(0.7).add(0.5), 0, 1)
    const region = gnoise(uv.mul(0.3)).mul(0.37).add(0.5)
    const cov = clamp(s.cloudCoverage.add(region.sub(0.5).mul(0.6)), 0, 1)
    const threshold = float(1).sub(cov)
    const depth = max(0, density.sub(threshold))
    const beer = exp(depth.mul(-4))
    const shade = mix(0.45, 1, clamp(beer.mul(float(1).sub(beer.mul(beer))).mul(2.6), 0, 1))
    const day = smoothstep(-0.08, 0.3, sun.y).max(0.03)
    const sunCol = sunE.mul(fex).mul(0.22 * 0.04)
    const silver = clamp(float(0.51).div(pow(float(1.49).sub(cosTheta.mul(1.4)), 1.5)), 0, 3)
    const mask = smoothstep(threshold, threshold.add(0.3), density).mul(up)
    const cloud = lin.mul(0.04).add(vec3(0, 0.0003, 0.00075)).add(sunCol.mul(shade)).add(sunCol.mul(silver).mul(mask.mul(float(1).sub(mask)).mul(2.4))).mul(day)
    const alpha = float(1).sub(exp(depth.mul(s.cloudDensity).mul(-12))).mul(up)
    col.subAssign(discColor.mul(alpha))
    col.assign(mix(col, mix(col, cloud, fex), alpha))
    return col.mul(s.brightness)
  })()
}

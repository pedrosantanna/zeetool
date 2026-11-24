// `source`: the file as authored (materials, scene lights, scene post); the look adds its ground shadow, outline and
// background, exactly as before the style system.
import { GroundShadow } from './shared/groundShadow.js'
import { applyBackgroundGroundTones } from './shared/tones.js'
import { registerStyle } from './registry.js'
import type { StyleFactory } from './types.js'

export const createSourceStyle: StyleFactory = (ctx) => {
  const ground = new GroundShadow()
  const apply = (env = ctx.env) => {
    ground.setMode(env.effective.shadow === 'soft' ? 'contact' : env.effective.shadow)
    applyBackgroundGroundTones(ground, env)
  }
  apply()
  return {
    materialFor: () => null,
    lights: [],
    ground: ground.object,
    update: (_params, _look, env) => apply(env),
    setTime: () => {},
    setQuality: () => {},
    attach: (content) => ground.setContent(content),
    frame: (f) => {
      ground.setLight(f.keyDirection)
      ground.update()
    },
    dispose: () => ground.dispose(),
  }
}

registerStyle('source', createSourceStyle)

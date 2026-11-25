// Depth of field on three's `DepthOfFieldNode` (addon, MIT) sized from the renderer's drawing buffer.
// The addon sizes its internal targets from its input texture's `image` in `updateBefore`, which is 1×1 on the first
// frame of a one-shot render (the scene pass is not sized yet) and wrong for a converted render-to-texture input; either
// collapses the whole frame to one colour. `sizedDof` overrides `setSize` so the targets follow the drawing buffer.
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js'
import type { AnyNode, PostInput } from '../types.js'

/** Drawing buffer size in device px, read when the effect updates. */
export type DrawingBufferSize = () => { width: number; height: number }

/**
 * `dof(color, viewZ, focus, range, amount)` whose targets are sized from `size()` (instead of the input texture), falling
 * back to what the addon asks for while `size()` is not a real size yet (≤ 1 px). Dispose it like any node.
 */
export function sizedDof(color: AnyNode, viewZ: AnyNode, focus: AnyNode, range: AnyNode, amount: AnyNode, size: DrawingBufferSize): AnyNode {
  const node: AnyNode = dof(color, viewZ, focus, range, amount)
  const setSize = node.setSize.bind(node) as (w: number, h: number) => void
  node.setSize = (w: number, h: number) => {
    const s = size()
    if (s.width > 1 && s.height > 1) setSize(s.width, s.height)
    else setSize(w, h)
  }
  return node
}

/** `sizedDof` over a post input: scene colour and view depth of the scene pass, sized from the frame resolution uniform. */
export function postDof(input: PostInput, focus: AnyNode, range: AnyNode, amount: AnyNode): AnyNode {
  const res = input.frame.resolution.value as { x: number; y: number }
  return sizedDof(input.color, input.scenePass.getViewZNode(), focus, range, amount, () => ({ width: res.x, height: res.y }))
}

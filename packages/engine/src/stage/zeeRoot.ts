// The motion root: every loaded object lives in `outer` (file transform) > `zeeRoot` > mesh, so motion clips
// (tracks on `zeeRoot.*`, see rig/motions.ts) are offsets that compose with the file transform. Three core only.
import { Group, type Object3D } from 'three'
import { ZEE_ROOT_NAME } from '../rig/motions.js'

/**
 * Wraps `content` in `outer > zeeRoot > content` and returns `outer`. The GLB clips (`userData.zeeClips`) move
 * to `outer`, where the Stage and `buildPlayer` read them. A loaded GLB that already has a `zeeRoot` node
 * (an earlier export) is reused: its node stays the one the motion clips bind to, no second one is added.
 */
export function wrapInZeeRoot(content: Object3D): Group {
  const outer = new Group()
  outer.name = '__zee_object'
  const existing = content.name === ZEE_ROOT_NAME ? content : content.getObjectByName(ZEE_ROOT_NAME)
  if (existing) {
    outer.add(content)
  } else {
    const root = new Group()
    root.name = ZEE_ROOT_NAME
    root.add(content)
    outer.add(root)
  }
  if (content.userData.zeeClips !== undefined) {
    outer.userData.zeeClips = content.userData.zeeClips
    delete content.userData.zeeClips
  }
  return outer
}

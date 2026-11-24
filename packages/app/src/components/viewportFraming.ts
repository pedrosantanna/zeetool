import type { SetObjectOptions } from '@zee-tool/engine/stage'

/** `setObject` options for a tab: the camera stays put when the previous object in the tab had the same id. */
export function setObjectOptions(previousId: string | null, nextId: string): SetObjectOptions {
  return { keepCamera: previousId !== null && previousId === nextId }
}

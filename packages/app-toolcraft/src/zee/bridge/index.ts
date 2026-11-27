import { objectDocument } from './objectDocument'
import { sceneDocument } from './sceneDocument'
import type { BridgeContext, StyleCatalog, ToolcraftDocument, ZeeDocument } from './types'

export * from './types'
export { encodeTarget, decodeTarget, getLeaf, setLeaf } from './targets'
export { applyToolcraftEdit } from './applyEdit'
export { groupSectionId } from './lookControls'
export { materialMode } from './objectDocument'

/** Builds the Toolcraft schema, values and target -> leaf map of a document. Pure and synchronous. */
export function documentToToolcraft(doc: ZeeDocument, catalog: StyleCatalog, context: BridgeContext): ToolcraftDocument {
  switch (doc.kind) {
    case 'object':
      return objectDocument(doc.path, doc.file, catalog, context)
    case 'scene':
      return sceneDocument(doc.path, doc.file, catalog, context)
  }
}

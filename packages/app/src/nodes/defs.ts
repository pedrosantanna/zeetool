// The node table (ports, params) of the shader graph. It lives in a types-only engine module that is
// re-exported from `@zee-tool/engine/stage`; every node-view file imports it from here, so switching
// to the package root later is a one-line change.
export {
  GRAPH_NODES,
  inputParamDef,
  nodeParamDefs,
  type GraphInputDef,
  type GraphNodeCategory,
  type GraphNodeDef,
  type GraphOutputDef,
  type GraphValueType,
} from '@zee-tool/engine/stage'

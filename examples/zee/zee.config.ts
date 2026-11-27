// Zee Tool workspace configuration. Everything is optional; a file that throws or has the wrong
// shape shows a `zee.config.ts: <message>` banner in the app and the defaults stay in use.
//
// import { defineZeeConfig } from '@zee-tool/engine'
// export default defineZeeConfig({
//   presets: {
//     // Appear in the Material preset bar after the built-ins (base: pbr | toon | pixel | matcap | clay | glass).
//     materials: [{ id: 'red-clay', label: 'Red clay', base: 'clay', params: { color: '#c0392b' } }],
//     // Appear under "Workspace" in the Render dialog (video: presets.video, same shape as the built-in video presets).
//     render: [
//       { id: 'banner', label: 'Banner', group: 'social', width: 1500, height: 500, format: 'png', transparent: false, supersample: 2 },
//     ],
//   },
//   // Defaults for `zee-tool validate`; --max-tris and --max-texture override them.
//   budgets: { maxTriangles: 200_000, maxTexture: 2048 },
// })
//
// Planned, not available yet: lighting presets and drawer panels.
export default {}

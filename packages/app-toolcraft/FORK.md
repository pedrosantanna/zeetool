# Fork ledger

Upstream: `@pixel-point/toolcraft` starter 0.0.26, generated 2026-11-24 with `npx @pixel-point/toolcraft create` (integrity manifest v3).
Licence: MIT, `LICENSE.md` kept verbatim, Pixel Point attribution in `NOTICE.md`.
Rule: nothing comes from upstream any more; every edit is ours and is listed here. An edit gets an id `E<n>`, a row below and a `zee-fork: E<n>` marker at each edited place (checked by `test/fork-ledger.test.ts`).

Source of this copy: the spike fork in the session scratchpad (`toolcraft-fork/`, E1 to E9 already applied there); it was present, so the regenerate path was not taken.

## Deleted

Rows starting with `starter:` name starter-root tooling that never entered this package (not checked). Every other path is relative to the package and must not exist.

| Path | What it was |
| --- | --- |
| `starter:scripts/` | integrity checker, delivery/feature/perf gates, receipts, renderer-provider tooling (483 files) |
| `starter:e2e/ (starter)` | Playwright suites of the starter |
| `starter:docs/, AGENTS.md` | Toolcraft docs and agent contract |
| `starter:playwright.config.ts, tsconfig.module-cutover.json (starter)` | starter test and cutover config |
| `starter:.toolcraft/` | server-port file |
| `starter:toolcraft/renderer-providers/, src/toolcraft/renderer-providers/, src/toolcraft/integrations/` | VGPU provider, definitions and integration |
| `starter:zee-plugin/, src/app/zee/` | leftovers of the 11-24 spike |
| `starter:src/toolcraft/.toolcraft-manifest.json` | signed integrity manifest |
| `starter:src/toolcraft/app-defaults-validation.ts, app-defaults-authoring.ts` | defaults authoring through the signed host |
| `starter:src/app/` | acceptance suite, app composition, 103 test files |
| `starter:src/desktop-access.ts, .css` | 1024px/touch gate |
| `starter:src/routes/, src/router.tsx, @tanstack/react-router` | one route; the app mounts directly |
| `src/toolcraft/runtime/composition/artifact-action-catalog.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/contracts/decision-contracts.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/contracts/index.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/contracts/performance-request-classifier-descriptions.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/contracts/performance-request-classifier-rules.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/contracts/performance-request-classifier-types.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/contracts/performance-request-classifier.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/contracts/performance-request-evidence-policy.d.mts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/contracts/performance-request-evidence-policy.mjs` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/contracts/performance-verification-policy.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/artifact-download.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/artifact-export-image.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/artifact-export-owner.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/artifact-export-request.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/artifact-export-resources.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/artifact-export-snapshot.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/artifact-export-yield.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/artifact-frame-renderer.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/artifact-frame-state.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/artifact-scene-frame.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/export-renderer-coverage.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/export-sizing.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/image-artifact-export.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/index.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/shared-artifact-request.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/still-artifact-content-frame.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/svg-artifact-export.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/svg-document.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/svg-policy.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/video-artifact-export.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/video-encoding-backend.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/video-encoding-policy.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/export/video-frame-schedule.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/index.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-appearance-data-uri.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-appearance-image.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-appearance-input-snapshot.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-appearance-resource.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-appearance-validation.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-codec-appearance-metadata.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-codec-envelope.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-codec-error.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-codec-format.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-codec-layout.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-codec-metadata-preflight.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-codec-metadata-reader.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-codec-metadata.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-codec-payload.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-codec.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-digest.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-input-reader.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-input-snapshot.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-limits.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-safe-typed-array.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-validation-geometry.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-validation-helpers.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-validation-hierarchy.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-validation-provenance.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-validation-result.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-validation.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/canonical/model-document-worker-memory.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/fbx-binary-preflight-reader.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/fbx-binary-preflight.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/fbx-binary-test-fixture-builder.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/fbx-model-format-adapter.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/fbx-model-format-preflight.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/fbx-static-appearance.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-accessor-preflight.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-attribute-encoding.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-buffer-preflight.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-canonical-appearance.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-canonical-geometry.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-canonical-hierarchy.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-canonical-metadata.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-decode-safety.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-decoded-count-validation.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-document-canonicalizer.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-document-sanitizer.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-extension-policy.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-glb-document.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-json-inspection.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-json-preflight.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-missing-appearance.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-model-format-adapter.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-node-preflight.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-primitive-preflight.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-source-document.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-source-snapshot.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/gltf-texture-resource.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/index.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/obj-material-library.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/obj-model-format-adapter.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/ply-model-format-adapter.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/production-model-format-worker-registry.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/stl-model-format-adapter.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/three-static-appearance-canonicalizer.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/three-static-geometry-canonicalizer.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/three-static-geometry-primitives.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/three-static-source-bundle.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/formats/vendor/` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/index.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-analysis-summary.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-package-path.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-package-types.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-package-zip-preflight.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-package-zip.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-persistence-hydration-resources.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-persistence-hydration.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-source-asset-handler-appearance-resources.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-source-asset-handler-repair-controller.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-source-asset-handler-repair.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-source-asset-handler-resources.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-source-asset-handler.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-source-bundle-codec.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-source-bundle-descriptor-fields.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-source-bundle-descriptor-validation.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-source-bundle-error.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-source-bundle-limits.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-source-bundle.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-source-bytes.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-source-data-uri.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-source-digest.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-source-gltf.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-source-json-preflight.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-source-lookup.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/model-source-path.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/topology/` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/model-import/worker/` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/modules/built-ins/image-export/` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/modules/built-ins/model-3d/` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/modules/built-ins/svg-export/` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/modules/built-ins/video-export/` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/performance/` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/app-shell/compose-toolcraft-app.tsx` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/app-shell/product-scene-requirement.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/app-shell/toolcraft-app-port-validation.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/app-shell/toolcraft-app-ports.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/app-shell/toolcraft-app.tsx` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/app-shell/toolcraft-export-context.tsx` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/canvas-handles/` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/canvas/` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/controls-panel/actions/export-action-runner.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/controls-panel/actions/export-action-session.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/layers/` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/model-rendering/lazy-three-model-render-binding.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/model-rendering/model-canvas-layer.tsx` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/model-rendering/model-export-world-context.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/model-rendering/model-export.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/model-rendering/model-presentation-resource-manager.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/model-rendering/model-render-host.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/model-rendering/model-render-provider.tsx` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/model-rendering/three-canonical-geometry.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/model-rendering/three-canonical-model.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/model-rendering/three-model-appearance.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/model-rendering/three-model-prewarm.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/react/model-rendering/three-model-render-adapter.ts` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |
| `src/toolcraft/runtime/testing/` | pruned in 8B.1 (model import, export pipeline, model-3d module, layers, canvas, contract prose, performance) |

## Kept because (prune later)

| Path | Kept because |
| --- | --- |
| `src/toolcraft/runtime/model-import/` (10 files: `model-import-types`, `model-import-limits(-values)`, `model-asset-metadata`, `default-model-source-assets`, `canonical/model-document`, `canonical/sha256`, `formats/*`) | type and constant imports of `state/types.ts`, `state/media-*`, `state/persistence-*`, `schema/control-schema-normalization.ts`, `source-assets/*` |
| `src/toolcraft/runtime/state/media-*`, `persistence-reader-media.ts`, `src/toolcraft/runtime/source-assets/`, `react/source-assets/`, `react/app-shell/toolcraft-media-presentation.tsx`, `toolcraft-source-asset-*.ts(x)` | `ToolcraftRoot`, the state types and persistence import them; removing them is a long chain of edits (kept, prune later) |
| `src/toolcraft/runtime/react/model-rendering/` (binding, presentation mode, consumer, registry, state, display-fit, feedback) | `ToolcraftRoot`, the source-asset context and the barrels import their types (kept, prune later) |
| `src/toolcraft/runtime/export/` (8 files: `export-action-request`, `export-error`, `export-frame`, `artifact-export-settings`, `still-export-actions`, `product-export-renderer`, `product-export-bounds`, `product-svg-export-renderer`) | the controls-panel action renderer and schema ownership checks use their types and constants |
| `src/toolcraft/runtime/modules/built-ins/{layers,masks,media-source,canvas-editing,spatial-view,timeline}` | module catalog, state types and persistence codecs import them |
| `src/toolcraft/runtime/contracts/component-contracts*.ts` | registries import `ToolcraftComponentContract` |
| `src/toolcraft/runtime/react/orientation-gizmo/` | imported by `model-render-binding` and the spatial-view module |

## Edits

| Id | File | Change | Reason | Task |
| --- | --- | --- | --- | --- |
| E1 | `runtime/react/timeline/timeline-keyframe-row.tsx` | `style={... as never}` | motion 11 `MotionStyle` versus csstype of `@types/react` 19.3 | 8B.1 |
| E2 | `runtime/react/timeline/timeline-panel.tsx` | same cast | same | 8B.1 |
| E3 | `runtime/react/app-shell/toolcraft-root.tsx` | optional `historyPort` prop used by the toolbar and shortcuts | host history | 8B.1 |
| E4 | `runtime/state/types.ts` | `"library"` panel id in `ToolcraftPanelId`, `ToolcraftPanelsState`, `ToolcraftInitialState.panels` | Library panel | 8B.1 |
| E5 | `runtime/state/create-template-state.ts` | default and merged state for `panels.library` | same | 8B.1 |
| E6 | `runtime/react/panel-host/panel-host-config.ts` | `library` entry (handle drag, left/right snap, `top-12 left-2.5`) | placement | 8B.1 |
| E7 | `runtime/react/app-shell/toolcraft-browser-zoom-boundary.tsx` | `[data-zee-stage]` exempt from the capture `stopPropagation` | trackpad pinch reaches OrbitControls | 8B.1 |
| E8 | `runtime/schema/panels-schema-normalization.ts` | drop an empty Setup section; Defaults section only with settings transfer | no empty "SETTINGS" header | 8B.1 |
| E9 | `runtime/schema/runtime-setup-section.ts` | `enabled: Boolean(controls) && mode !== false` | `settingsTransfer: false` was ignored | 8B.1 |
| E101 | `runtime/composition/module-declaration-catalog.ts` | validators for model-3d and the three export modules removed; map typed `Partial` | modules pruned | 8B.1 |
| E102 | `runtime/composition/product-module-policies.ts` | model-3d product policy removed | module pruned | 8B.1 |
| E103 | `runtime/modules/built-in-catalog.ts` | model-3d and export modules removed from the catalog | modules pruned | 8B.1 |
| E104 | `runtime/composition/source-asset-coordinator.ts` | model binding and import worker removed; model repair always rejected | model import pruned | 8B.1 |
| E105 | `runtime/source-assets/settings-media.ts` | model assets are never restored from settings | model import pruned | 8B.1 |
| E106 | `runtime/react/app-shell/toolcraft-root.tsx` | `ToolcraftExportProvider` removed | export owner pruned | 8B.1 |
| E107 | `runtime/react/controls-panel/actions/controls-panel-actions.ts` | export owner and session removed; runtime export actions report "not available" | export pipeline pruned | 8B.1 |
| E108 | `runtime/react/app-shell/toolcraft-source-asset-context.tsx` | `ToolcraftModelRenderProvider` wrapper removed | model rendering pruned | 8B.1 |
| E109 | `runtime/react/composition/react-module-catalog.tsx` | layers panel adapter removed; `satisfies Partial` | layers UI pruned | 8B.1 |
| E110 | `runtime/contracts/component-contracts.runtime.ts` | decision rule id inlined, two performance prose entries dropped | contract prose pruned | 8B.1 |
| E111 | `runtime/index.ts`, `runtime/react/index.ts`, `runtime/modules/public.ts` | re-exports of pruned modules removed | pruned modules | 8B.1 |
| E10 | `ui/components/controls/control-types.ts`, `ui/components/controls/slider/slider-control.tsx`, `ui/components/controls/range-slider/range-slider-control.tsx`, `ui/components/controls/color/color-value-control.tsx`, `ui/components/controls/color/palette-control-controller.ts`, `ui/components/controls/vector/vector-pad-field.tsx`, `ui/components/controls/text-input/text-input-control.tsx`, `ui/components/controls/code-textarea/code-textarea-control.tsx`, `ui/components/controls/curves/curves-control.tsx`, `ui/components/controls/gradient/gradient-stops-controller.ts`, `runtime/react/controls-panel/controls-panel.tsx`, `runtime/react/app-shell/toolcraft-root.tsx`, `runtime/react/app-shell/toolcraft-control-edit-context.ts` (new) | `ControlChangeMeta.phase` (`live`, `end`, `cancel`) plus `endControlHistoryGroup` / `cancelControlHistoryGroup` helpers; every control that opens a live history group closes it with one `end` (Escape or pointercancel on slider, range slider, vector pad, code textarea and hex field send `cancel` with the start value; curves, gradient and palette send `end` only). `ControlsPanel.setControlValue` maps the phase (none and no merge group = `discrete`) to `ToolcraftControlEdit`; `ToolcraftRoot` gets `onControlEdit`, delivered through a context. Font picker opens no live group, untouched | proper gesture end for the host | 8B.2 |
| E11 | `runtime/react/controls-panel/layout/use-controls-panel-scroll.ts`, `runtime/react/controls-panel/controls-panel.tsx` | `ControlsPanel` `scrollMemory` prop (`{ initialTop, onScroll }`) replaces the store-backed scroll position. Section collapse needed no new field: `ToolcraftInitialState.panels.controls.collapsedSections` already exists, so `state/types.ts` is unchanged | keep scroll and collapse across remounts | 8B.2 |
| E12 | `runtime/schema/control-schema-common.ts`, `runtime/schema/types.ts`, `runtime/schema/control-schema-normalization.ts`, `runtime/react/controls-panel/layout/controls-panel-control-group.tsx`, `runtime/react/controls-panel/layout/controls-panel-section.tsx`, `runtime/react/controls-panel/controls-panel.tsx`, `runtime/react/controls-panel/layout/controls-panel-field-status.tsx` (new), `runtime/react/controls-panel/layout/controls-panel-host-actions-context.ts` (new) | optional `status` and `fieldActions` on every control (`ToolcraftControlSchemaBase`), `actions` on sections, validated in normalization; a dot marker before the label, an overflow menu and a context menu on the field, buttons in the section header; `onFieldAction` and `onSectionAction` props reach them through a context | look override markers and resets | 8B.2 |
| E13 | `runtime/react/controls-panel/controls-panel.tsx`, `ui/components/panel/panel.tsx` | `header` slot rendered under the panel title (`Panel` gets the prop, `ControlsPanel` forwards it) | Model, Visual, Export tabs | 8B.2 |
| E14 | `runtime/react/app-shell/toolbar-panel.tsx` | `start` and `end` slots; `ToolbarIconButton` exported | Zee toolbar items | 8B.2 |
| E15 | `runtime/react/app-shell/toolcraft-root.tsx`, `runtime/composition/public-state.ts` | with a `historyPort`, the store is created with `recordHistory: false` (a reducer wrapper in `createToolcraftExternalStore` keeps `state.history` untouched; `state/toolcraft-external-store.ts` itself needed no edit) and the root registers no undo shortcut unless `historyShortcuts` is true | no dormant runtime history; one shortcut owner | 8B.2 |

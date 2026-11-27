import { validateContribution as masks } from "../modules/built-ins/masks/declaration";
import { validateContribution as canvas_editing } from "../modules/built-ins/canvas-editing/declaration";
import { validateContribution as spatial_view } from "../modules/built-ins/spatial-view/declaration";
import { validateContribution as layers } from "../modules/built-ins/layers/declaration";
import { validateContribution as media_source } from "../modules/built-ins/media-source/declaration";
import { validateContribution as timeline } from "../modules/built-ins/timeline/declaration";
import type { ToolcraftProductModuleId } from "../modules/contract/capability";
import type { ToolcraftProductModuleContribution } from "../modules/contract/contribution";
import type { ToolcraftContributionValidator } from "../modules/contract/validate-module-contribution";

// zee-fork: E101 pruned modules (model-3d, image/svg/video-export) are not registered
const validators: Partial<Record<ToolcraftProductModuleId, ToolcraftContributionValidator>> = Object.freeze({
  masks,
  "canvas-editing": canvas_editing,
  "spatial-view": spatial_view,
  "layers": layers,
  "media-source": media_source,
  "timeline": timeline,
});

export function validateBuiltInModuleContribution(contribution: ToolcraftProductModuleContribution): ToolcraftProductModuleContribution {
  const validate = validators[contribution.moduleId];
  if (!validate) throw new Error(`Unknown Toolcraft module contribution id "${contribution.id}".`);
  return validate(contribution);
}

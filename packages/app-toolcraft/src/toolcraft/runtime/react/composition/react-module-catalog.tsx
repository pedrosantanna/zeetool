"use client";
import * as React from "react";
import { TimelineSurface } from "../../modules/built-ins/timeline/react/timeline-surface";
import type { ResolvedToolcraftAppSchema } from "../../schema/resolved-app-schema";
import { resolveToolcraftModuleBindings } from "../../modules/contract/module-bindings";
import type { ToolcraftProductModuleContribution } from "../../modules/contract/contribution";

type ModulePanelId = Extract<ToolcraftProductModuleContribution, { kind: "panel-surface"; }>["surface"];
type ModulePanelAdapter = Readonly<{
  slot: "before-controls" | "after-controls";
  render: () => React.JSX.Element;
}>;

const panelAdapters = Object.freeze({
  // zee-fork: E109 the layers panel is pruned (Zee has no layers)
  timeline: Object.freeze({ slot: "after-controls", render: () => <TimelineSurface /> }),
} as const satisfies Partial<Record<ModulePanelId, ModulePanelAdapter>>);
const panelIds = Object.keys(panelAdapters) as (keyof typeof panelAdapters)[];

export function resolveToolcraftModulePanels(surfaces: ResolvedToolcraftAppSchema["assembly"]["surfaces"]) {
  return resolveToolcraftModuleBindings(
    panelIds.filter(id => surfaces.panels[id]?.enabled).map(id => ({ id })), panelAdapters,
  );
}

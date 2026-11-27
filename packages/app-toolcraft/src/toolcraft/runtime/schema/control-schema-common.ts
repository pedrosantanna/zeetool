import type {
  ToolcraftControlApplicabilitySchema,
  ToolcraftControlDisabledConditionSchema,
  ToolcraftControlOrderRole,
  ToolcraftControlPerformanceRole,
} from "./types";

/** zee-fork: E12 a menu entry a host handles through `onFieldAction` / `onSectionAction`. */
export type ToolcraftHostAction = Readonly<{ id: string; label: string }>;

/** zee-fork: E12 a marker before the label; the label is its accessible name and tooltip. */
export type ToolcraftControlStatus = Readonly<{ tone: "override"; label: string }>;

/** Shared authoring semantics, not a bag of built-in component props. */
export type ToolcraftControlSchemaBase = {
  applicability: ToolcraftControlApplicabilitySchema;
  description?: string;
  disabled?: boolean;
  disabledWhen?: ToolcraftControlDisabledConditionSchema;
  /** zee-fork: E12 in the label row's overflow menu and the control's context menu. */
  fieldActions?: readonly ToolcraftHostAction[];
  /** zee-fork: E12 */
  status?: ToolcraftControlStatus;
  keyframeable?: boolean;
  label?: boolean | string;
  orderRole?: ToolcraftControlOrderRole;
  performanceReason?: string;
  performanceRole?: ToolcraftControlPerformanceRole;
  semanticGroup?: string;
  target: string;
  visibleWhen?: never;
};

type UnionKeys<T> = T extends unknown ? keyof T : never;
/** Reject other branches' fields even when they arrive through a variable/spread. */
export type StrictControlUnion<T, All = T> = T extends unknown
  ? T & Partial<Record<Exclude<UnionKeys<All>, keyof T>, never>>
  : never;

export type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

"use client";

export type ControlOption = {
  label: string;
  value: string;
};

export type ControlChangeHistoryMode = "merge" | "record" | "skip";

// zee-fork: E10 gesture phases: 'live' inside a gesture, then one 'end' (or 'cancel' with the start value).
export type ControlChangePhase = "live" | "end" | "cancel";

export type ControlChangeMeta = {
  history?: ControlChangeHistoryMode;
  historyGroup?: string;
  phase?: ControlChangePhase;
};

export type ControlValueChangeHandler<Value> = (
  value: Value,
  meta?: ControlChangeMeta,
) => void;

export type CurveChannel = "RGB" | "R" | "G" | "B";

export type { CurvePoint } from "../../lib/curve";

export type GradientType = "linear" | "radial" | "angular" | "diamond";

export type GradientStop = {
  color: string;
  opacity?: number;
  position: string;
};

export type MixerChannel = "R" | "G" | "B";

let controlHistoryGroupIndex = 0;

export function createControlHistoryGroupId(scope: string): string {
  controlHistoryGroupIndex += 1;

  return `${scope}:${controlHistoryGroupIndex}`;
}

type ControlHistoryGroupRef = { current: string | null };

// zee-fork: E10 closes a live group with one more change carrying the current value.
export function endControlHistoryGroup<Value>(
  groupRef: ControlHistoryGroupRef,
  value: Value,
  onValueChange: ControlValueChangeHandler<Value> | undefined,
): void {
  const historyGroup = groupRef.current;

  groupRef.current = null;

  if (historyGroup) {
    onValueChange?.(value, { history: "merge", historyGroup, phase: "end" });
  }
}

// zee-fork: E10 abandons a live group; the value is the one the group started from.
export function cancelControlHistoryGroup<Value>(
  groupRef: ControlHistoryGroupRef,
  startValue: Value,
  onValueChange: ControlValueChangeHandler<Value> | undefined,
): void {
  const historyGroup = groupRef.current;

  groupRef.current = null;

  if (historyGroup) {
    onValueChange?.(startValue, { history: "merge", historyGroup, phase: "cancel" });
  }
}

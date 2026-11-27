"use client";

import * as React from "react";
import { parseSliderEditValue } from "../slider/slider-edit-value";

import {
  EditableSliderValueLabel,
  Field,
  FieldError,
  Slider,
} from "../../primitives";
import { ControlFieldLabel } from "../../control-layout";
import {
  formatRangeSliderValue,
  parseRangeSliderDraft,
} from "./range-slider-value";
import { applySliderValueLabelUnit } from "../slider/slider-value";
import {
  cancelControlHistoryGroup,
  createControlHistoryGroupId,
  endControlHistoryGroup,
  type ControlChangeMeta,
  type ControlValueChangeHandler,
} from "../control-types";

export type RangeSliderControlProps = {
  baseValue?: readonly [number, number] | readonly number[];
  disabled?: boolean;
  markerCount?: number;
  max?: number;
  min?: number;
  name: string;
  /** Optional numeric commit policy; return an error to retain the current value. */
  onValueEdit?: (value: readonly number[], reason?: "reset") => string | undefined;
  onValueChange?: ControlValueChangeHandler<readonly number[]>;
  step?: number;
  unit?: string;
  value: readonly [number, number] | readonly number[];
  valueLabel?: string;
  variant?: "continuous" | "discrete";
};

export function RangeSliderControl({
  baseValue,
  disabled = false,
  markerCount,
  max = 100,
  min = 0,
  name,
  onValueChange,
  onValueEdit,
  step = 0.1,
  unit,
  value,
  valueLabel,
  variant = "continuous",
}: RangeSliderControlProps): React.JSX.Element {
  const [rangeValue, setRangeValue] = React.useState<readonly number[]>(value);
  const [editError, setEditError] = React.useState<string>();
  const liveHistoryGroupRef = React.useRef<string | null>(null);
  // zee-fork: E10 start and latest values of the open group; cancelled drags ignore further moves.
  const groupStartValueRef = React.useRef<readonly number[]>(value);
  const latestValueRef = React.useRef<readonly number[]>(value);
  const cancelledRef = React.useRef(false);
  const resolvedValueLabel = valueLabel
    ? applySliderValueLabelUnit(valueLabel, unit)
    : formatRangeSliderValue(rangeValue, step, unit);

  React.useEffect(() => {
    setRangeValue(value);
  }, [value]);

  function getLiveHistoryMeta(): ControlChangeMeta {
    if (liveHistoryGroupRef.current === null) {
      groupStartValueRef.current = rangeValue; // zee-fork: E10
    }
    liveHistoryGroupRef.current ??= createControlHistoryGroupId(`range-slider:${name}`);

    return {
      history: "merge",
      historyGroup: liveHistoryGroupRef.current,
      phase: "live", // zee-fork: E10
    };
  }

  function finishLiveHistoryGroup(): void {
    cancelledRef.current = false; // zee-fork: E10
    endControlHistoryGroup(liveHistoryGroupRef, latestValueRef.current, onValueChange); // zee-fork: E10
  }

  // zee-fork: E10 Escape or pointercancel restores the start value and sends one 'cancel'.
  function cancelLiveHistoryGroup(): void {
    if (liveHistoryGroupRef.current === null) return;
    cancelledRef.current = true;
    latestValueRef.current = groupStartValueRef.current;
    setRangeValue(groupStartValueRef.current);
    cancelControlHistoryGroup(liveHistoryGroupRef, groupStartValueRef.current, onValueChange);
  }

  function updateValue(
    nextValue: number | readonly number[],
    meta?: ControlChangeMeta,
  ): void {
    const resolvedValue =
      typeof nextValue === "number" ? [nextValue, nextValue] : [...nextValue];

    setEditError(undefined);
    setRangeValue(resolvedValue);
    latestValueRef.current = resolvedValue; // zee-fork: E10
    onValueChange?.(resolvedValue, meta);
  }

  function commitValueLabel(nextValueLabel: string): void {
    if (onValueEdit) {
      finishLiveHistoryGroup();
      const parsed = parseSliderEditValue(nextValueLabel, true, unit);
      setEditError(parsed ? onValueEdit(parsed) : "Enter two valid numbers.");
      return;
    }
    const nextValue = parseRangeSliderDraft(nextValueLabel, { max, min, step });

    if (!nextValue) {
      return;
    }

    setRangeValue(nextValue);
    onValueChange?.(nextValue);
  }

  return (
    <Field
      className="min-w-0 gap-1!"
      data-disabled={disabled}
      data-invalid={Boolean(editError)}
      onKeyDown={(event: React.KeyboardEvent) => { if (event.key === "Escape") cancelLiveHistoryGroup(); }} // zee-fork: E10
      onPointerCancel={cancelLiveHistoryGroup} // zee-fork: E10
    >
      <div className="flex w-full min-w-0 items-center justify-between gap-3">
        <ControlFieldLabel>{name}</ControlFieldLabel>
        <EditableSliderValueLabel
          ariaLabel={`${name} value`}
          disabled={disabled}
          onCommit={commitValueLabel}
          valueLabel={resolvedValueLabel}
        />
      </div>
      <Slider
        className="w-full"
        markerCount={markerCount}
        max={max}
        min={min}
        disabled={disabled}
        onValueChange={(nextValue) => {
          if (cancelledRef.current) return; // zee-fork: E10
          updateValue(nextValue, getLiveHistoryMeta());
        }}
        onValueCommitted={finishLiveHistoryGroup}
        onValueReset={onValueEdit ? nextValue => {
          setEditError(onValueEdit(nextValue, "reset"));
          finishLiveHistoryGroup();
        } : undefined}
        resetValue={baseValue ?? value}
        step={step}
        value={rangeValue}
        variant={variant}
      />
      {editError ? <FieldError>{editError}</FieldError> : null}
    </Field>
  );
}

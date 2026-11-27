"use client";

import * as React from "react";

import {
  ButtonGroup,
  Input,
} from "../../primitives";
import { cn } from "../../../lib/utils";
import { ColorPickerPopover } from "./color-picker-popover";
import {
  getCommittedHexColor,
  getHexDraftValue,
  getNativeColorPickerValue,
  getSanitizedHexDraft,
  getSwatchColorValue,
} from "./color-value-utils";
import {
  cancelControlHistoryGroup,
  createControlHistoryGroupId,
  endControlHistoryGroup,
  type ControlChangeMeta,
  type ControlValueChangeHandler,
} from "../control-types";

type ColorValueControlProps = {
  children?: React.ReactNode;
  className?: string;
  color: string;
  inputName?: string;
  label: string;
  nativeInputName?: string;
  onColorChange: ControlValueChangeHandler<string>;
  showHash?: boolean;
  size?: "default" | "sm";
};

const colorValueButtonGroupClassName =
  "w-full has-[[data-slot=button][aria-expanded=true]]:[&>input]:!border-l-[color:color-mix(in_oklab,var(--border)_30%,transparent)] has-[[data-slot=button][data-open]]:[&>input]:!border-l-[color:color-mix(in_oklab,var(--border)_30%,transparent)] has-[[data-slot=button][data-popup-open]]:[&>input]:!border-l-[color:color-mix(in_oklab,var(--border)_30%,transparent)] has-[[data-slot=button][data-state=open]]:[&>input]:!border-l-[color:color-mix(in_oklab,var(--border)_30%,transparent)]";

export function ColorValueControl({
  children,
  className,
  color,
  inputName,
  label,
  nativeInputName,
  onColorChange,
  showHash = true,
  size = "default",
}: ColorValueControlProps): React.JSX.Element {
  const [draftColor, setDraftColor] = React.useState(() =>
    getHexDraftValue(color, showHash),
  );
  const [previewColor, setPreviewColor] = React.useState(color);
  const liveHistoryGroupRef = React.useRef<string | null>(null);
  // zee-fork: E10 color at the start and now of the open group.
  const groupStartColorRef = React.useRef(color);
  const latestColorRef = React.useRef(color);

  React.useEffect(() => {
    setDraftColor(getHexDraftValue(color, showHash));
    setPreviewColor(color);
  }, [color, showHash]);

  function getLiveHistoryMeta(): ControlChangeMeta {
    if (liveHistoryGroupRef.current === null) {
      groupStartColorRef.current = color; // zee-fork: E10
    }
    liveHistoryGroupRef.current ??= createControlHistoryGroupId(`color:${label}`);

    return {
      history: "merge",
      historyGroup: liveHistoryGroupRef.current,
      phase: "live", // zee-fork: E10
    };
  }

  function finishLiveHistoryGroup(): void {
    endControlHistoryGroup(liveHistoryGroupRef, latestColorRef.current, onColorChange); // zee-fork: E10
  }

  // zee-fork: E10 Escape in the hex field restores the color the group started from.
  function cancelLiveHistoryGroup(): void {
    if (liveHistoryGroupRef.current === null) return;
    const start = groupStartColorRef.current;
    setPreviewColor(start);
    setDraftColor(getHexDraftValue(start, showHash));
    latestColorRef.current = start;
    cancelControlHistoryGroup(liveHistoryGroupRef, start, onColorChange);
  }

  function commitColor(nextColor: string, meta?: ControlChangeMeta): void {
    const normalizedColor = nextColor.toUpperCase();
    setPreviewColor(normalizedColor);
    setDraftColor(getHexDraftValue(normalizedColor, showHash));
    latestColorRef.current = normalizedColor; // zee-fork: E10
    onColorChange(normalizedColor, meta);
  }

  function updateDraft(nextValue: string): void {
    const nextDraft = getSanitizedHexDraft(nextValue, showHash);

    setDraftColor(nextDraft);

    const committedColor = getCommittedHexColor(nextDraft);
    if (committedColor) {
      setPreviewColor(committedColor);
    }
  }

  function handleDraftBlur(): void {
    const committedColor = getCommittedHexColor(draftColor);

    if (committedColor) {
      commitColor(
        committedColor,
        liveHistoryGroupRef.current ? getLiveHistoryMeta() : undefined,
      );
      finishLiveHistoryGroup();
      return;
    }

    setDraftColor(getHexDraftValue(color, showHash));
    setPreviewColor(color);
    finishLiveHistoryGroup();
  }

  return (
    <>
      <ButtonGroup
        adjacentBorderTone="subtle"
        className={cn(colorValueButtonGroupClassName, className)}
      >
        <ColorPickerPopover
          label={label}
          pickerValue={getNativeColorPickerValue(previewColor)}
          showOpacity={Boolean(children)}
          size={size}
          swatchColor={getSwatchColorValue(previewColor)}
          onColorChange={(nextColor) => commitColor(nextColor, getLiveHistoryMeta())}
          onCommit={handleDraftBlur}
        />
        <Input
          aria-label={`${label} hex`}
          autoComplete="off"
          className="font-mono"
          name={inputName}
          onBlur={handleDraftBlur}
          onChange={(event) => updateDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              handleDraftBlur();
              event.currentTarget.blur();
              return;
            }

            if (event.key === "Escape") {
              event.preventDefault();
              setDraftColor(getHexDraftValue(color, showHash));
              setPreviewColor(color);
              cancelLiveHistoryGroup(); // zee-fork: E10
              event.currentTarget.blur();
            }
          }}
          size={size}
          spellCheck={false}
          type="text"
          value={draftColor}
        />
        {children}
      </ButtonGroup>
      {nativeInputName ? (
        <input data-slot="color-value-native-input" name={nativeInputName} type="hidden" value={previewColor} />
      ) : null}
    </>
  );
}

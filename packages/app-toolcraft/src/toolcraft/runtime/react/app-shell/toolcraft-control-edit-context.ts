"use client";

import * as React from "react";

// zee-fork: E10 a host observes every control edit with its gesture phase.
export interface ToolcraftControlEdit {
  target: string;
  value: unknown;
  /** 'live' inside a gesture, 'end' or 'cancel' closing it, 'discrete' for a change outside any gesture. */
  phase: "live" | "end" | "cancel" | "discrete";
  group: string | null;
}

export const ToolcraftControlEditContext = React.createContext<
  ((edit: ToolcraftControlEdit) => void) | null
>(null);

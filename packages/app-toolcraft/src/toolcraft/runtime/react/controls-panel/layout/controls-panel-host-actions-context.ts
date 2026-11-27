"use client";

import * as React from "react";

// zee-fork: E12 host handlers for field actions (override reset, apply) and section header actions.
export type ControlsPanelHostActions = {
  onFieldAction?: (target: string, actionId: string) => void;
  onSectionAction?: (sectionId: string, actionId: string) => void;
};

export const ControlsPanelHostActionsContext = React.createContext<ControlsPanelHostActions>({});

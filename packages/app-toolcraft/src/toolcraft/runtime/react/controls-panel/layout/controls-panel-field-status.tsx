"use client";

import * as React from "react";
import { DotsThreeIcon } from "@phosphor-icons/react";
import {
  Button,
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/toolcraft/ui";

import type { ToolcraftControlSchema } from "../../../schema/types";
import { ControlsPanelHostActionsContext } from "./controls-panel-host-actions-context";

// zee-fork: E12 a field's status marker (a dot before the label) and its host actions.
export function withControlFieldStatus({
  children,
  control,
}: {
  children: React.ReactNode;
  control: ToolcraftControlSchema;
}): React.ReactNode {
  const { fieldActions, status } = control;

  if (!status && !fieldActions?.length) {
    return children;
  }

  return (
    <ControlFieldStatus control={control}>{children}</ControlFieldStatus>
  );
}

function ControlFieldStatus({
  children,
  control,
}: {
  children: React.ReactNode;
  control: ToolcraftControlSchema;
}): React.JSX.Element {
  const { onFieldAction } = React.useContext(ControlsPanelHostActionsContext);
  const { fieldActions = [], status } = control;
  const actionLabel = typeof control.label === "string" ? control.label : control.target;
  const wrapper = (
    <div
      className="group/field-status relative min-w-0"
      data-toolcraft-field-status={status?.tone}
    >
      {status ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <span
                aria-label={status.label}
                className="absolute top-[7px] -left-2.5 size-1.5 rounded-full bg-[color:var(--primary,currentColor)]"
                data-toolcraft-field-status-marker={status.tone}
                role="img"
              />
            }
          />
          <TooltipContent side="top">{status.label}</TooltipContent>
        </Tooltip>
      ) : null}
      {children}
      {fieldActions.length > 0 ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                aria-label={`Actions for ${actionLabel}`}
                className="absolute -top-0.5 -right-1 opacity-0 group-hover/field-status:opacity-100 focus-visible:opacity-100 data-[popup-open]:opacity-100"
                data-toolcraft-field-actions-trigger=""
                size="icon-sm"
                type="button"
                variant="ghost"
              />
            }
          >
            <DotsThreeIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {fieldActions.map((action) => (
              <DropdownMenuItem
                key={action.id}
                onClick={() => onFieldAction?.(control.target, action.id)}
              >
                {action.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );

  if (fieldActions.length === 0) {
    return wrapper;
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger render={wrapper} />
      <ContextMenuContent>
        {fieldActions.map((action) => (
          <ContextMenuItem
            key={action.id}
            onClick={() => onFieldAction?.(control.target, action.id)}
          >
            {action.label}
          </ContextMenuItem>
        ))}
      </ContextMenuContent>
    </ContextMenu>
  );
}

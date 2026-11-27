import { useLayoutEffect, useState } from "react";

import { useToolcraftStore } from "../../app-shell/toolcraft-store-context";
import { registerToolcraftPersistenceFlushPreparation } from "../../app-shell/persistence-flush-preparation";
import { createControlsPanelScrollController } from "./controls-panel-scroll";

// zee-fork: E11 a host keeps scroll across remounts: it supplies the initial offset and receives changes.
export type ToolcraftScrollMemory = { initialTop: number; onScroll(top: number): void };

export function useControlsPanelScroll(scrollMemory?: ToolcraftScrollMemory) {
  const store = useToolcraftStore();
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!viewport) return;
    const controller = createControlsPanelScrollController({
      viewport,
      initialScrollTop: scrollMemory
        ? scrollMemory.initialTop
        : (store.getCommittedState().panels.controls.scrollTop ?? 0),
      onScrollTopChange: (scrollTop) =>
        scrollMemory
          ? scrollMemory.onScroll(scrollTop)
          : store.dispatch({
              type: "panels.update",
              panelId: "controls",
              patch: { scrollTop },
            }),
    });
    const unregister = registerToolcraftPersistenceFlushPreparation(store, controller.flush);
    return () => {
      unregister();
      controller.dispose();
    };
  }, [store, viewport]); // zee-fork: E11 scrollMemory is read once at mount

  return setViewport;
}

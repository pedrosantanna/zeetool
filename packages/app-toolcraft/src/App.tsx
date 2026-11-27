// Placeholder shell: an empty controls schema, the toolbar and a label. Later tasks replace it.
import { useMemo } from 'react'
import { defineToolcraft, type ToolcraftProductDefinition } from '@/toolcraft/runtime'
import { ToolbarPanel, ToolcraftRoot } from '@/toolcraft/runtime/react'

const definition = {
  base: {
    canvas: { enabled: false },
    identity: { id: 'zee-tool', title: 'Zee Tool' },
    panels: { controls: { title: 'Zee Tool', sections: [] } },
    persistence: { storage: 'none' },
    settingsTransfer: false,
    toolbar: { history: true },
  },
  modules: [],
} as unknown as ToolcraftProductDefinition

export function App() {
  const schema = useMemo(() => defineToolcraft(definition), [])
  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[color:var(--background)]" data-zee-app="">
      <ToolcraftRoot persistenceAuthority="external" schema={schema}>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-[color:var(--muted-foreground)]">Zee Tool</div>
        <ToolbarPanel panelPlacement="floating" />
      </ToolcraftRoot>
    </div>
  )
}

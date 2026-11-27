import * as React from 'react'
import { defineToolcraft, defineToolcraftCustomControlType, type ToolcraftProductDefinition } from '@/toolcraft/runtime'
import { ControlsPanel, ToolcraftRoot, type ToolcraftControlEdit, type ToolcraftRootProps } from '@/toolcraft/runtime/react'

export const customType = defineToolcraftCustomControlType('zee.gesture')

const always = { mode: 'always' } as const

export function makeSchema(rawControls: Record<string, unknown>, section: Record<string, unknown> = {}, toolbar: Record<string, unknown> = { history: true }) {
  const controls = Object.fromEntries(
    Object.entries(rawControls).map(([id, control]) => [id, { applicability: always, ...(control as object) }]),
  )
  return defineToolcraft({
    base: {
      canvas: { enabled: false },
      identity: { id: 'zee-test', title: 'Zee Test' },
      panels: { controls: { title: 'Zee', sections: [{ id: 'main', title: 'Main', controls, ...section }] } },
      persistence: { storage: 'none' },
      settingsTransfer: false,
      toolbar,
    },
    modules: [],
  } as unknown as ToolcraftProductDefinition)
}

export const baseControls = {
  amount: { type: 'slider', target: 'zee.amount', label: 'Amount', min: 0, max: 100, step: 1, defaultValue: 10 },
  mode: { type: 'select', target: 'zee.mode', label: 'Mode', options: [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }], defaultValue: 'a' },
  on: { type: 'switch', target: 'zee.on', label: 'On', defaultValue: false },
  note: { type: 'text', target: 'zee.note', label: 'Note', defaultValue: 'x' },
}

export function Harness({
  schema,
  panel,
  ...root
}: { schema: ReturnType<typeof makeSchema>; panel?: Partial<React.ComponentProps<typeof ControlsPanel>> } & Omit<Partial<ToolcraftRootProps>, 'schema' | 'children'>) {
  return (
    <ToolcraftRoot persistenceAuthority="external" schema={schema} {...root}>
      <ControlsPanel panelPlacement="surface" {...panel} />
    </ToolcraftRoot>
  )
}

export function collector() {
  const edits: ToolcraftControlEdit[] = []
  return { edits, onControlEdit: (e: ToolcraftControlEdit) => edits.push(e), phases: () => edits.map((e) => e.phase) }
}

export function installDomShims() {
  Element.prototype.setPointerCapture ??= () => {}
  Element.prototype.releasePointerCapture ??= () => {}
  Element.prototype.hasPointerCapture ??= () => false
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never
  globalThis.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never
}

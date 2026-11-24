import type { ObjectFile } from '@zee-tool/engine'
import { Button, Chip, IconReset, NumberField, PanelSection, Row } from '../../ui'
import { Note, SwitchRow, useEdit } from './controls'
import { MOTION_LABELS, activeMotion, activeSpeed, applyMotion, applyPartMotion, applySpeed, motionChoices, withOptional } from './lookModel'

export interface MotionSectionProps {
  file: ObjectFile
  externalChange: number
  onCommit(next: ObjectFile, label: string): void
  onReload(pending: ObjectFile, label: string): void
  onGestureChange?(active: boolean): void
  /** Plays the entry again (Stage.replayEntry); absent while the viewport is not ready. */
  onReplay?(): void
}

/**
 * Motion of an object: entry (parts drop in) with Replay, idle, and one whole-object motion preset or, for
 * characters, a loop, with its speed.
 */
export function MotionSection({ file, externalChange, onCommit, onReload, onGestureChange, onReplay }: MotionSectionProps) {
  const current = activeMotion(file)
  const speed = useEdit<number>({
    value: activeSpeed(file),
    externalChange,
    live: () => {},
    commit: (s) => onCommit({ ...file, animations: applySpeed(file, s) }, 'Motion speed'),
    reload: (s) => onReload({ ...file, animations: applySpeed(file, s) }, 'Motion speed'),
    onGestureChange,
  })
  const entry = file.motion?.entry ?? false
  const idle = file.motion?.idle ?? false
  const setPart = (key: 'entry' | 'idle', on: boolean) =>
    onCommit(withOptional(file, { motion: applyPartMotion(file.motion, key, on) }), key === 'entry' ? 'Entry motion' : 'Idle motion')

  return (
    <PanelSection title="Motion" storageKey="inspector.model.motion">
      <SwitchRow label="Entry" testId="motion-entry" checked={entry} onChange={(on) => setPart('entry', on)}>
        <Button variant="ghost" size="sm" data-testid="motion-replay" icon={<IconReset size={14} />} disabled={!entry || !onReplay} onClick={() => onReplay?.()}>
          Replay
        </Button>
      </SwitchRow>
      <SwitchRow label="Idle" testId="motion-idle" checked={idle} onChange={(on) => setPart('idle', on)} />
      <Note>Entry drops the parts in when the object appears; idle keeps them gently moving.</Note>
      <Row label="Animation" stacked>
        <div role="radiogroup" aria-label="Animation" className="flex flex-wrap gap-1.5">
          {motionChoices(file).map((choice) => (
            <Chip
              key={choice}
              role="radio"
              aria-checked={current === choice}
              aria-pressed={undefined}
              data-testid={`motion-preset-${choice}`}
              selected={current === choice}
              onClick={() => current !== choice && onCommit({ ...file, ...applyMotion(file, choice) }, `Motion: ${MOTION_LABELS[choice]}`)}
            >
              {MOTION_LABELS[choice]}
            </Chip>
          ))}
        </div>
      </Row>
      {current === 'custom' && <Note>A clip from the model plays. Manage clips under Advanced.</Note>}
      <Row label="Speed">
        <NumberField
          label="Speed"
          testId="motion-speed"
          value={speed.shown}
          min={0.1}
          max={4}
          step={0.05}
          unit="×"
          disabled={current === 'none'}
          onChange={(s) => speed.update(() => s)}
          onCommit={() => speed.end('commit')}
          className="w-full"
        />
      </Row>
    </PanelSection>
  )
}

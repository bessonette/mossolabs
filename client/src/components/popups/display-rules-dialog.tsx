import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import type { PopupRules } from '@/lib/api-client/types'
import {
  POPUP_DEVICES,
  POPUP_DEVICES_LABELS,
  POPUP_FREQUENCIES,
  POPUP_FREQUENCY_LABELS,
  POPUP_PAGES,
  POPUP_PAGES_LABELS,
  POPUP_TRIGGERS,
  POPUP_TRIGGER_LABELS,
  toOptions,
} from '@/lib/constants'
import { fromLocalInput, parsePaths, toLocalInput } from '@/lib/popups/publishing'

const clamp = (value: string, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(value))
  return Number.isFinite(n) && value !== '' ? Math.min(max, Math.max(min, n)) : fallback
}

export interface DisplayRulesDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  rules: PopupRules
  /** The edited rules, when "Apply" is pressed: they join the draft, saved with Save. */
  onApply: (rules: PopupRules) => void
}

/** When, where, to whom and how often a published pop-up appears (the embed script applies it). */
export function DisplayRulesDialog({ open, onOpenChange, rules, onApply }: DisplayRulesDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Display rules</DialogTitle>
          <DialogDescription>When the pop-up appears on the client’s site. Changes go live when you publish.</DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so it starts from the draft's rules each time. */}
        {open && <RulesForm rules={rules} onCancel={() => onOpenChange(false)} onApply={onApply} />}
      </DialogContent>
    </Dialog>
  )
}

function RulesForm({ rules, onApply, onCancel }: { rules: PopupRules; onApply: (r: PopupRules) => void; onCancel: () => void }) {
  const [r, setR] = useState(rules)
  const [paths, setPaths] = useState(rules.paths.join('\n'))
  const set = <K extends keyof PopupRules>(key: K, value: PopupRules[K]) => setR((prev) => ({ ...prev, [key]: value }))
  const ends = r.starts_at && r.ends_at && new Date(r.ends_at) <= new Date(r.starts_at) ? 'End after the start.' : undefined

  const apply = () => {
    if (ends) return
    onApply({ ...r, paths: parsePaths(paths) })
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        apply()
      }}
    >
      <Row label="Show it" htmlFor="rule-trigger">
        <div className="flex items-center gap-2">
          <NativeSelect id="rule-trigger" className="flex-1" value={r.trigger} onChange={(e) => set('trigger', e.target.value as PopupRules['trigger'])} options={toOptions(POPUP_TRIGGERS, POPUP_TRIGGER_LABELS)} />
          {r.trigger === 'delay' && (
            <Unit label="seconds">
              <Input aria-label="Delay in seconds" type="number" min={0} max={300} className="w-20" value={r.delay} onChange={(e) => set('delay', clamp(e.target.value, 0, 300, r.delay))} />
            </Unit>
          )}
          {r.trigger === 'scroll' && (
            <Unit label="% of the page">
              <Input aria-label="Scroll percent" type="number" min={1} max={100} className="w-20" value={r.scroll} onChange={(e) => set('scroll', clamp(e.target.value, 1, 100, r.scroll))} />
            </Unit>
          )}
        </div>
        {r.trigger === 'exit' && <p className="text-sm text-muted-foreground">When the pointer leaves the window. Phones have none: there it shows after 20 seconds.</p>}
      </Row>

      <Row label="On" htmlFor="rule-pages">
        <NativeSelect id="rule-pages" value={r.pages} onChange={(e) => set('pages', e.target.value as PopupRules['pages'])} options={toOptions(POPUP_PAGES, POPUP_PAGES_LABELS)} />
        {r.pages !== 'all' && (
          <>
            <Textarea aria-label="Paths" rows={3} spellCheck={false} className="font-mono text-sm" placeholder={'/shop\n/blog/*'} value={paths} onChange={(e) => setPaths(e.target.value)} />
            <p className="text-sm text-muted-foreground">One path per line. * matches anything: /blog/* is every post.</p>
          </>
        )}
      </Row>

      <Row label="Devices" htmlFor="rule-devices">
        <NativeSelect id="rule-devices" value={r.devices} onChange={(e) => set('devices', e.target.value as PopupRules['devices'])} options={toOptions(POPUP_DEVICES, POPUP_DEVICES_LABELS)} />
      </Row>

      <Row label="How often" htmlFor="rule-frequency">
        <div className="flex items-center gap-2">
          <NativeSelect id="rule-frequency" className="flex-1" value={r.frequency} onChange={(e) => set('frequency', e.target.value as PopupRules['frequency'])} options={toOptions(POPUP_FREQUENCIES, POPUP_FREQUENCY_LABELS)} />
          {r.frequency === 'days' && (
            <Unit label="days">
              <Input aria-label="Days between showings" type="number" min={1} max={365} className="w-20" value={r.frequency_days} onChange={(e) => set('frequency_days', clamp(e.target.value, 1, 365, r.frequency_days))} />
            </Unit>
          )}
        </div>
        <p className="text-sm text-muted-foreground">Counted per browser, from the time it was shown.</p>
      </Row>

      <div className="grid gap-4 sm:grid-cols-2">
        <Row label="Starts" htmlFor="rule-starts">
          <Input id="rule-starts" type="datetime-local" value={toLocalInput(r.starts_at)} onChange={(e) => set('starts_at', fromLocalInput(e.target.value))} />
        </Row>
        <Row label="Ends" htmlFor="rule-ends">
          <Input id="rule-ends" type="datetime-local" aria-invalid={!!ends} value={toLocalInput(r.ends_at)} onChange={(e) => set('ends_at', fromLocalInput(e.target.value))} />
          {ends && <p className="text-sm text-destructive">{ends}</p>}
        </Row>
      </div>
      <p className="-mt-3 text-sm text-muted-foreground">Optional. In your time zone ({Intl.DateTimeFormat().resolvedOptions().timeZone}).</p>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit">Apply</Button>
      </DialogFooter>
    </form>
  )
}

function Row({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  )
}

function Unit({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2 text-sm whitespace-nowrap text-muted-foreground">
      {children}
      {label}
    </span>
  )
}

import { useState, type ReactNode } from 'react'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { NativeSelect } from '../../components/ui/native-select'
import { Modal } from '../../components/ui/modal'
import { ScrollTable } from '../../components/ScrollTable'
import type { Actor, Round, Source, State, Subject, Target } from './model'
import type { Command } from './workflow'
import { X } from 'lucide-react'
export type Context = {
  r: Round
  st: State
  src: Source
  a: Actor
  all: Target[]
  rows: Subject[]
  ids: string[]
  commit: (c: Command, after?: () => void) => Promise<void>
  send: (c: Command, after?: () => void) => void
  action: (fun: () => Promise<void>, msg?: string) => void
  reload: () => Promise<void>
  go: (page: string) => void
  appoint: (id: string, day: string) => void
  deliver: (id: string) => void
  hr: boolean
  committee: boolean
  selection: ReturnType<typeof useSelection>
}
export function useSelection() {
  const [ids, set] = useState<string[]>([])
  const toggle = (keys: string[], on: boolean) =>
    set((prev) => (on ? [...new Set([...prev, ...keys])] : prev.filter((id) => !keys.includes(id))))
  return { ids, set, toggle }
}
export function useDraft<T>(initial: T) {
  const [d, set] = useState(() => structuredClone(initial))
  const change = (fn: (copy: T) => void) =>
    set((old) => {
      const next = structuredClone(old)
      fn(next)
      return next
    })
  return { d, set, change }
}
export function Btn({
  children,
  onClick,
  disabled,
  primary,
  tip,
}: {
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  primary?: boolean
  tip?: string
}) {
  return (
    <Button
      type="button"
      disabled={disabled}
      title={tip}
      size="sm"
      variant={primary ? 'default' : 'outline'}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}
export function Field({
  name,
  value,
  on,
  options,
  type,
  width,
  required = false,
  disabled = false,
  hint,
}: {
  name: string
  value: string | number | null
  on: (v: string) => void
  options?: readonly (string | [string, string])[]
  type?: string
  width?: number
  required?: boolean
  disabled?: boolean
  hint?: string
}) {
  const props = {
    'aria-label': name,
    disabled,
    required,
    value: value ?? '',
    onChange: (e: { target: { value: string } }) => on(e.target.value),
  }
  return (
    <label className="ev-field" style={{ flexBasis: width ?? 146 }}>
      <span>
        {name}
        {required && <b> *</b>}
      </span>
      {options ? (
        <NativeSelect {...props}>
          {options.map((x, i) =>
            Array.isArray(x) ? (
              <option value={x[0]} key={i}>
                {x[1]}
              </option>
            ) : (
              <option key={i}>{x}</option>
            ),
          )}
        </NativeSelect>
      ) : type === 'area' ? (
        <textarea rows={2} {...props} />
      ) : (
        <Input
          {...props}
          type={type ?? 'text'}
          placeholder={hint}
          step={type === 'number' ? 'any' : undefined}
        />
      )}
    </label>
  )
}
export function Num({
  name,
  n,
  on,
  width = 95,
  disabled,
}: {
  name: string
  n: number
  on: (v: number) => void
  width?: number
  disabled?: boolean
}) {
  return (
    <Field
      width={width}
      name={name}
      value={Number.isNaN(n) ? '' : n}
      on={(v) => on(v === '' ? NaN : Number(v))}
      type="number"
      disabled={disabled}
    />
  )
}
export function Tick({
  value,
  on,
  title,
  disabled,
}: {
  value: boolean
  on: (x: boolean) => void
  title: string
  disabled?: boolean
}) {
  return (
    <input
      type="checkbox"
      aria-label={title}
      checked={value}
      disabled={disabled}
      onChange={(e) => on(e.target.checked)}
    />
  )
}
export function Panel({
  title,
  close,
  children,
  footer,
}: {
  title: string
  close: () => void
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <Modal className="modalBackdrop" onClose={close}>
      <div className="ev ev-dialog" aria-label={title}>
        <header>
          <h3>{title}</h3>
          <Button variant="ghost" onClick={close} size="icon" aria-label="닫기">
            <X />
          </Button>
        </header>
        <div className="ev-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </Modal>
  )
}
export function Table({ heads, children }: { heads: ReactNode[]; children: ReactNode }) {
  return (
    <div className="ev-table">
      <ScrollTable>
        <table>
          <thead>
            <tr>
              {heads.map((h, i) => (
                <th key={i}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </ScrollTable>
    </div>
  )
}
export const money = (n: number) => n.toLocaleString('ko-KR')
export const opts = (xs: string[], first = '선택'): [[string, string], ...string[]] => [
  ['', first],
  ...new Set(xs),
]
export const choices = (xs: { id: string; name: string }[], first = '선택'): [string, string][] => [
  ['', first],
  ...xs.map((x) => [x.id, x.name] as [string, string]),
]
export function Stat({ entries }: { entries: [string, ReactNode][] }) {
  return (
    <div className="ev-stat">
      {entries.map(([label, value]) => (
        <div key={label}>
          <small>{label}</small>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  )
}

import * as React from 'react'
import { cn } from '../../lib/utils'

export interface CurrencyFormatOptions {
  allowNegative?: boolean
}

export interface CurrencyParseOptions {
  nullable?: boolean
  allowNegative?: boolean
}

export function formatCurrencyInput(
  value: number | string | null | undefined,
  options: CurrencyFormatOptions = {},
): string {
  const { allowNegative = false } = options
  if (value === null || value === undefined || value === '') return ''
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return ''
    const rounded = Math.round(value)
    if (!allowNegative && rounded < 0) return Math.abs(rounded).toLocaleString('ko-KR')
    return rounded.toLocaleString('ko-KR')
  }
  const cleaned = String(value).replace(/,/g, '').replace(/원/g, '').replace(/\s+/g, '').trim()
  if (!cleaned) return ''
  if (allowNegative && cleaned === '-') return '-'
  const num = Number(cleaned)
  if (!Number.isFinite(num)) return ''
  const rounded = Math.round(num)
  if (!allowNegative && rounded < 0) return Math.abs(rounded).toLocaleString('ko-KR')
  return rounded.toLocaleString('ko-KR')
}

export function parseCurrencyInput(
  raw: string,
  options: CurrencyParseOptions = {},
): number | null {
  const { nullable = false, allowNegative = false } = options
  const stripped = String(raw ?? '').replace(/,/g, '').replace(/원/g, '').replace(/\s+/g, '').trim()
  if (!stripped) return nullable ? null : 0
  if (allowNegative && stripped === '-') return nullable ? null : 0
  const isNeg = allowNegative && stripped.startsWith('-')
  const digits = stripped.replace(/[^\d]/g, '')
  if (!digits) return nullable ? null : 0
  const num = Math.round(Number(digits))
  if (!Number.isFinite(num)) return nullable ? null : 0
  const signed = isNeg && num !== 0 ? -num : num
  return signed
}

export interface CurrencyInputProps
  extends Omit<React.ComponentProps<'input'>, 'value' | 'onChange' | 'type'> {
  value: number | string | null | undefined
  onValueChange: (value: number | null) => void
  nullable?: boolean
  allowNegative?: boolean
  variant?: 'box' | 'cell'
}

export const CurrencyInput = React.forwardRef<HTMLInputElement, CurrencyInputProps>(
  (
    {
      value,
      onValueChange,
      nullable = false,
      allowNegative = false,
      variant = 'box',
      className,
      onFocus,
      onBlur,
      onKeyDown,
      ...props
    },
    ref,
  ) => {
    const [pendingMinus, setPendingMinus] = React.useState(false)
    const snapshotRef = React.useRef<number | null>(null)
    const revertedRef = React.useRef(false)

    const displayValue = pendingMinus
      ? '-'
      : formatCurrencyInput(value, { allowNegative })

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value
      const cleaned = raw.replace(/,/g, '').replace(/원/g, '').replace(/\s+/g, '').trim()
      if (allowNegative && cleaned === '-') {
        setPendingMinus(true)
        onValueChange(nullable ? null : 0)
        return
      }
      setPendingMinus(false)
      onValueChange(parseCurrencyInput(raw, { nullable, allowNegative }))
    }

    const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
      revertedRef.current = false
      const currentRaw =
        value === null || value === undefined || value === ''
          ? ''
          : String(value)
      snapshotRef.current =
        currentRaw === ''
          ? nullable
            ? null
            : 0
          : parseCurrencyInput(currentRaw, { nullable, allowNegative })
      const inputEl = e.currentTarget
      // Select text on focus for spreadsheet-style rapid overwrite
      inputEl.select()
      onFocus?.(e)
    }

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      if (pendingMinus) {
        setPendingMinus(false)
        onValueChange(nullable ? null : 0)
      }
      revertedRef.current = false
      onBlur?.(e)
    }

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Escape') {
        revertedRef.current = true
        setPendingMinus(false)
        onValueChange(snapshotRef.current)
        e.currentTarget.blur()
      } else if (e.key === 'Enter') {
        e.currentTarget.blur()
      }
      onKeyDown?.(e)
    }

    return (
      <input
        data-slot="input"
        type="text"
        inputMode={allowNegative ? 'text' : 'numeric'}
        autoComplete="off"
        className={cn(
          variant === 'cell'
            ? 'currencyCellInput'
            : 'flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 md:text-sm currencyBoxInput',
          className,
        )}
        value={displayValue}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        ref={ref}
        {...props}
      />
    )
  },
)
CurrencyInput.displayName = 'CurrencyInput'

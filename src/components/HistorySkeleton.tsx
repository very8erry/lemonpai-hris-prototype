import { cn } from '../lib/utils'

export type HistorySkeletonVariant = 'dashboardAnnual' | 'chartAndTable' | 'panel' | 'inlineCount'

export function HistorySkeleton({
  variant = 'panel',
  label = '과거 이력과 전체 집계를 계산하고 있습니다…',
  className,
}: {
  variant?: HistorySkeletonVariant
  label?: string
  className?: string
}) {
  if (variant === 'inlineCount') {
    return (
      <span
        className={cn('historySkeletonInline', className)}
        role="status"
        aria-live="polite"
        aria-label={label}
      >
        <span className="historySkelBlock historySkelInlineBar" aria-hidden="true" />
        <span className="sr-only">{label}</span>
      </span>
    )
  }

  return (
    <div
      className={cn('historySkeleton', `historySkeleton-${variant}`, className)}
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <div className="historySkeletonMeta">
        <span className="historySkeletonDot" aria-hidden="true" />
        <span>{label}</span>
      </div>

      {variant === 'dashboardAnnual' && (
        <>
          <div className="historySkelCharts">
            <div className="historySkelBlock historySkelChart" />
            <div className="historySkelBlock historySkelChart" />
          </div>
          <div className="historySkelTable">
            <div className="historySkelBlock historySkelHead" />
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="historySkelBlock historySkelRow" />
            ))}
          </div>
        </>
      )}

      {variant === 'chartAndTable' && (
        <>
          <div className="historySkelBlock historySkelChartWide" />
          <div className="historySkelTable">
            <div className="historySkelBlock historySkelHead" />
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="historySkelBlock historySkelRow" />
            ))}
          </div>
        </>
      )}

      {variant === 'panel' && (
        <>
          <div className="historySkelKpis">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="historySkelBlock historySkelKpi" />
            ))}
          </div>
          <div className="historySkelTable">
            <div className="historySkelBlock historySkelHead" />
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="historySkelBlock historySkelRow" />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

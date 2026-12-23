import { useState } from 'react'
import { Download, Highlighter, Minus, Plus, Printer } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { renderText, won, type Letter } from './model'
import { createPortal } from 'react-dom'

function printFile(l: Letter, text: string) {
  const doc = document.implementation.createHTMLDocument(l.terms.title)
  const charset = doc.createElement('meta')
  charset.setAttribute('charset', 'utf-8')
  const csp = doc.createElement('meta')
  csp.httpEquiv = 'Content-Security-Policy'
  csp.content = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'"
  doc.head.prepend(charset, csp)
  const style = doc.createElement('style')
  style.textContent =
    'body{max-width:700px;margin:3rem auto;padding:0 2rem;font:15px/1.8 system-ui;color:#182338;white-space:pre-wrap;overflow-wrap:anywhere}h1{text-align:center;font-size:23px}p{break-inside:avoid} @page{size:A4;margin:17mm}@media print{body{margin:0;padding:0;font-size:10pt}}'
  doc.head.appendChild(style)
  text.split('\n\n').forEach((para, i) => {
    const row = doc.createElement(i ? 'p' : 'h1')
    row.textContent = para
    doc.body.appendChild(row)
  })
  const url = URL.createObjectURL(
    new Blob(['<!doctype html>', doc.documentElement.outerHTML], { type: 'text/html;charset=utf-8' }),
  )
  const a = document.createElement('a')
  a.download = '근로계약서_' + l.source.number + '_' + l.terms.start + '.html'
  a.href = url
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
function highlight(text: string, l: Letter) {
  const values = [
    l.source.worker,
    l.source.employer,
    l.terms.job,
    l.terms.location,
    l.terms.start,
    won(l.terms.basic),
  ].filter(Boolean)
  const re = new RegExp(
    '(' + values.map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')',
    'g',
  )
  return text.split(re).map((v, i) => (i % 2 ? <mark key={i}>{v}</mark> : v))
}
export function Paper({ letter: l, compact = false }: { letter: Letter; compact?: boolean }) {
  const [size, zoom] = useState(14),
    [marked, mark] = useState(compact)
  const text = l.text ?? renderText(l),
    locked = l.phase !== '초안'
  function sheet(print: boolean) {
    return (
      <article className="studioPaper" style={{ fontSize: print ? '10pt' : size }}>
        {!locked && <div>검토용 초안</div>}
        {text.split('\n\n').map((v, i) => {
          if (i === 0) return <h3 key={i}>{v}</h3>
          const heading = v.match(/^제\d+조 \(.+?\)\n/)
          const body = v.slice(heading?.[0].length ?? 0)
          return (
            <p key={i}>
              {heading && <b>{heading[0]}</b>}
              {!print && marked ? highlight(body, l) : body}
            </p>
          )
        })}
      </article>
    )
  }
  return (
    <div className={'studioReader' + (compact ? ' compact' : '')}>
      <div className="studioTools">
        <button
          title="글자 작게"
          aria-label="글자 작게"
          disabled={size <= 11}
          onClick={() => zoom(size - 1)}
        >
          <Minus size={15} />
        </button>
        {size}px
        <button
          title="글자 크게"
          aria-label="글자 크게"
          disabled={size >= 21}
          onClick={() => zoom(size + 1)}
        >
          <Plus size={15} />
        </button>
        <button aria-pressed={marked} onClick={() => mark(!marked)}>
          <Highlighter size={15} />
          연동값
        </button>
        {!compact && locked && (
          <>
            <Button size="sm" variant="outline" onClick={() => window.print()}>
              <Printer />
              인쇄·PDF
            </Button>
            <Button size="sm" variant="outline" onClick={() => printFile(l, text)}>
              <Download />
              계약서 다운로드
            </Button>
          </>
        )}
      </div>
      {sheet(false)}
      {!compact &&
        locked &&
        createPortal(<div className="contractPrint">{sheet(true)}</div>, document.body)}
    </div>
  )
}

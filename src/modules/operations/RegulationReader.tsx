import { useMemo, useRef, useState } from 'react'
import { BookOpenText, ChevronLeft, ChevronRight, List } from 'lucide-react'

const chapterPattern = /^((?:제\s*\d+\s*장|부\s*칙|별표\s*\d+)\.?)(?:\s+(.*))?$/u
const articlePattern =
  /^(?:(법정·기본|300인\+ IT|회사보호)\s+)?((?:부칙\s*)?제\s*\d+\s*조(?:의\d+)?)(?:\s*(\([^)]+\)))?(?:\s+(.*))?$/u

// Rendering is derived from the saved text. Never rewrite the document or its evidence.
export function splitRegulation(contents: string) {
  const lines = contents
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  const toc = lines.indexOf('목차')
  const first = toc >= 0 ? lines[toc + 1] : undefined
  const repeated = first && chapterPattern.test(first) ? lines.indexOf(first, toc + 2) : -1
  const start = repeated >= 0 ? repeated : lines.findIndex((line) => chapterPattern.test(line))
  const sections: { number: string; title: string; lines: string[] }[] = []
  if (start < 0) return { intro: [], sections, lines }
  for (const line of lines.slice(start)) {
    const match = line.match(chapterPattern)
    if (match) sections.push({ number: match[1], title: match[2] ?? '', lines: [] })
    else sections[sections.length - 1].lines.push(line)
  }
  return { intro: lines.slice(0, start), sections, lines }
}

function Prose({ lines }: { lines: string[] }) {
  return (
    <div className="policyProse">
      {lines.map((line, i) => {
        const match = line.match(articlePattern)
        if (match)
          return (
            <div className="regArticle" key={i}>
              <h5>
                <span>{match[2]}</span>
                {match[3] && ' ' + match[3]}
                {match[1] && <small>{match[1]}</small>}
              </h5>
              {match[4] && <p>{match[4]}</p>}
            </div>
          )
        const point = line.match(/^([①-⑳])\s*(.+)$/u)
        if (point)
          return (
            <p key={i} className="regPoint">
              <span>{point[1]}</span>
              <span>{point[2]}</span>
            </p>
          )
        return <p key={i}>{line}</p>
      })}
    </div>
  )
}
function Chapter({ part }: { part: ReturnType<typeof splitRegulation>['sections'][number] }) {
  const { lines } = part
  const schedule =
    part.number.startsWith('별표') &&
    lines.length >= 12 &&
    lines.slice(0, 6).join('|') === '구분|소정근로일|시업|종업|휴게|비고'
  return (
    <section className="regChapter">
      <h4>
        <span>{part.number}</span>
        {part.title && ' ' + part.title}
      </h4>
      {schedule && (
        <dl className="regAnnex">
          {lines.slice(0, 6).map((title, i) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd>{lines[i + 6]}</dd>
            </div>
          ))}
        </dl>
      )}
      <Prose lines={schedule ? lines.slice(12) : lines} />
    </section>
  )
}

export function RegulationReader({ contents }: { contents: string }) {
  const { intro, sections, lines } = useMemo(() => splitRegulation(contents), [contents])
  const [index, choose] = useState(0)
  const top = useRef<HTMLDivElement>(null)
  if (!sections.length) return <Prose lines={lines} />
  const selected = sections[index]
  function open(i: number) {
    choose(i)
    if ((top.current?.getBoundingClientRect().top ?? 0) < 0) top.current?.scrollIntoView({ block: 'start' })
  }
  return (
    <div className="regReader" ref={top}>
      <nav className="regIndex" aria-label="규정 목차">
        <div className="regIndexTop">
          <List size={15} />
          목차
        </div>
        <select aria-label="장 선택" value={index} onChange={(e) => open(Number(e.target.value))}>
          {sections.map((part, i) => (
            <option key={i} value={i}>
              {part.number} {part.title}
            </option>
          ))}
          <option value={-1}>전문 보기</option>
        </select>
        <div className="regChapters">
          {sections.map((part, i) => (
            <button
              type="button"
              aria-current={i === index ? 'location' : undefined}
              key={i}
              onClick={() => open(i)}
            >
              <span>{part.number}</span>
              <span>{part.title}</span>
            </button>
          ))}
          <button
            className="regAll"
            type="button"
            aria-current={index === -1 ? 'location' : undefined}
            onClick={() => open(-1)}
          >
            <BookOpenText size={15} />
            전문 보기
          </button>
        </div>
      </nav>
      <div className="regPage">
        {intro.length > 0 && (
          <details className="regIntro">
            <summary>원문 표지·검토사항 및 목차</summary>
            <Prose lines={intro} />
          </details>
        )}
        {selected ? (
          <Chapter part={selected} />
        ) : (
          sections.map((part, i) => <Chapter key={i} part={part} />)
        )}
        {selected && (
          <div className="regPaging">
            <button type="button" disabled={index === 0} onClick={() => open(index - 1)}>
              <ChevronLeft size={15} />
              이전
            </button>
            <span>
              {index + 1} / {sections.length}
            </span>
            <button type="button" disabled={index === sections.length - 1} onClick={() => open(index + 1)}>
              다음
              <ChevronRight size={15} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

import { Plus, Trash2 } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { Textarea } from '../../components/ui/textarea'
import { NativeSelect } from '../../components/ui/native-select'
import { fields, hours, kor, won, workWeek, type Terms, type Letter, type Extra } from './model'
import { Paper } from './Paper'

export function TermsEditor({
  letter,
  set,
  reload,
  loading,
  contact,
}: {
  letter: Letter
  set: (patch: Partial<Terms>) => void
  reload: () => void
  contact: () => void
  loading: boolean
}) {
  const t = letter.terms,
    s = letter.source,
    h = hours(t)
  function line(k: keyof Terms, label: string, type = 'text') {
    const value = t[k] as string | number
    return (
      <label>
        {label}
        <Input
          type={type}
          value={value}
          onChange={(e) => set({ [k]: type === 'number' ? Number(e.target.value) : e.target.value })}
        />
      </label>
    )
  }
  function area(k: keyof Terms, label: string) {
    return (
      <label>
        {label}
        <Textarea value={String(t[k])} rows={3} onChange={(e) => set({ [k]: e.target.value })} />
      </label>
    )
  }
  function edit(i: number, patch: Partial<Extra>) {
    set({ additional: t.additional.map((x, n) => (n === i ? { ...x, ...patch } : x)) })
  }
  return (
    <div className="studioSplit editor">
      <div className="studioStack">
        <div className="studioPerson">
          <div>
            <strong>
              {s.worker} · {s.number}
            </strong>
            <p>
              {s.employer} · {s.asOf} 기준
            </p>
          </div>
          <Button variant="outline" disabled={loading} onClick={reload}>
            원천 다시 불러오기
          </Button>
        </div>
        <div className="studioPair">
          {line('title', '문서명')}
          {line('date', '계약 체결일', 'date')}
        </div>
        <div className="studioPair">
          <label>
            계약기간
            <NativeSelect
              value={t.fixed ? 'fixed' : 'open'}
              onChange={(e) => set({ fixed: e.target.value === 'fixed', end: '' })}
            >
              <option value="open">기간의 정함 없음</option>
              <option value="fixed">기간제</option>
            </NativeSelect>
          </label>
          <label>
            근로형태
            <NativeSelect
              value={t.part ? 'part' : 'full'}
              onChange={(e) => set({ part: e.target.value === 'part' })}
            >
              <option value="full">통상 근로</option>
              <option value="part">단시간 근로</option>
            </NativeSelect>
          </label>
          {line('start', '근로 시작일', 'date')}
          {t.fixed && line('end', '계약 종료일', 'date')}
        </div>
        {t.start !== s.asOf && (
          <p className="studioWarn">시작일이 달라졌습니다. 새 날짜의 원천을 다시 불러오세요.</p>
        )}
        <div className="studioPair">
          {line('location', '근무장소')}
          {line('job', '담당 업무')}
        </div>
        <details className="studioSection">
          <summary>근로자 주소·연락처 (선택)</summary>
          <div className="studioStack">
            <Button variant="outline" onClick={contact} disabled={loading}>
              직원 주소·연락처 가져오기
            </Button>
            {area('contact', '계약서에 표시할 주소·연락처')}
          </div>
        </details>
        <details className="studioSection" open>
          <summary>
            근로시간·휴일{' '}
            <small>
              주 {Number.isFinite(h.weeklyHours) ? Number(h.weeklyHours.toFixed(2)) : '—'}시간
            </small>
          </summary>
          <div className="studioStack">
            <fieldset className="studioChoice days">
              <legend>근무요일 · 요일별 동일 시간</legend>
              {workWeek.map((d) => (
                <button
                  key={d}
                  aria-pressed={t.days.includes(d)}
                  onClick={() =>
                    set({
                      days: workWeek.filter((v) => (d === v ? !t.days.includes(v) : t.days.includes(v))),
                    })
                  }
                >
                  {kor(d)}
                </button>
              ))}
            </fieldset>
            <div className="studioPair">
              {line('begin', '시업', 'time')}
              {line('finish', '종업', 'time')}
              {line('pause', '휴게 시작', 'time')}
              {line('minutes', '휴게시간 (분)', 'number')}
              <label>
                주휴일
                <NativeSelect value={t.rest} onChange={(e) => set({ rest: e.target.value })}>
                  <option value="">선택</option>
                  {workWeek.map((d) => (
                    <option key={d} value={d}>
                      {kor(d)}요일
                    </option>
                  ))}
                </NativeSelect>
              </label>
            </div>
            {line('holiday', '휴일')}
            {line('annual', '연차 유급휴가')}
          </div>
        </details>
        <details className="studioSection" open>
          <summary>
            임금·지급 조건{' '}
            <small>
              {t.unit} {won(t.basic)}
            </small>
          </summary>
          <div className="studioStack">
            <p>
              연봉 {won(s.annualSalary)} ÷ 12 기준 초안입니다. 기본급과 별도 수당의 약정액을 확인하세요.
            </p>
            <div className="studioPair">
              <label>
                급여 형태
                <NativeSelect
                  value={t.unit}
                  onChange={(e) => set({ unit: e.target.value as Terms['unit'], basic: 0, formula: '' })}
                >
                  {['월급', '시급', '일급'].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </NativeSelect>
              </label>
              {line('basic', '기본급 (원)', 'number')}
            </div>
            {line('extras', '수당별 금액·산출 조건')}
            {line('bonus', '상여금·지급 조건')}
            {area('formula', '계산방법')}
            <div className="studioPair">
              {line('period', '급여 산정기간')}
              {line('payday', '매월 지급일', 'number')}
            </div>
            {line('method', '지급방법')}
            {line('insurance', '사회보험')}
          </div>
        </details>
        <details className="studioSection">
          <summary>
            선택 특약·변수 <small>{t.additional.filter((v) => v.on).length}개 적용</small>
          </summary>
          <div className="studioStack">
            {t.additional.map((a, i) => (
              <div className="studioExtra" key={i}>
                <div className="studioTools">
                  <label className="studioTick">
                    <input type="checkbox" checked={a.on} onChange={() => edit(i, { on: !a.on })} />
                    {a.name || '새 특약'}
                  </label>
                  <Button
                    size="icon"
                    aria-label={(a.name || '특약') + ' 삭제'}
                    variant="ghost"
                    onClick={() => set({ additional: t.additional.filter((_, n) => n !== i) })}
                  >
                    <Trash2 />
                  </Button>
                </div>
                {a.on && (
                  <>
                    <Input
                      aria-label="특약명"
                      value={a.name}
                      onChange={(e) => edit(i, { name: e.target.value })}
                    />
                    <Textarea
                      aria-label="특약 본문"
                      rows={3}
                      value={a.body}
                      onChange={(e) => edit(i, { body: e.target.value })}
                    />
                    <div className="studioVariables">
                      {fields.map((v) => (
                        <button key={v} onClick={() => edit(i, { body: a.body + '{{' + v + '}}' })}>
                          + {v}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ))}
            <Button
              variant="outline"
              onClick={() => set({ additional: [...t.additional, { name: '', body: '', on: true }] })}
            >
              <Plus />
              특약 추가
            </Button>
          </div>
        </details>
      </div>
      <Paper compact letter={letter} />
    </div>
  )
}

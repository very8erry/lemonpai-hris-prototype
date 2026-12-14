import { useEffect, useState } from 'react'
import type { AnnualLeaveLedger, EmployeeView } from '../../domain/types'
import type { PayrollService } from '../payroll/payrollService'
import { Button } from '../../components/ui/button'
import { Modal } from '../../components/ui/modal'
import { ScrollTable } from '../../components/ScrollTable'
import { DownloadActions } from '../../components/DownloadActions'
import { seoulDate } from '../payroll/companyInfo'
import {
  blankNotice,
  classify,
  annual,
  available,
  balance,
  round,
  check,
  validateNotice,
  type Notice,
} from '../entitlements/model'
import { WorkDetail } from '../operations/WorkDetail'
import { useWorkSchedule } from '../operations/useWorkSchedule'
import type { CalendarEvent } from '../operations/operations'
import { useBook } from '../entitlements/OfficePanel'
import { readTable } from './attendanceFiles'
const keys = [
  'first',
  'receipt',
  'reply',
  'planned',
  'days',
  'second',
  'designated',
  'delivered',
  'proof',
] as const
const labels = [
  '1차 통보',
  '1차 수령',
  '회신일',
  '사용예정일',
  '회신일수',
  '2차 통보',
  '지정일',
  '2차 수령',
  '증빙 번호',
]
const headers = [
  '발생ID',
  '사번',
  '성명',
  '조직',
  '회사 이메일',
  '발생일',
  '만료일',
  '잔여일',
  '단계',
  '분류 사유',
  '1차 시작',
  '1차 마감',
  '회신기한',
  '2차 마감',
  ...labels,
  '담당자',
  '처리 사유',
]
export function AnnualPromotion({
  rows,
  employees,
  service,
  onClose,
}: {
  rows: AnnualLeaveLedger[]
  employees: EmployeeView[]
  service: PayrollService
  onClose: () => void
}) {
  const today = seoulDate(),
    data = useWorkSchedule(service, rows[0]?.year ?? +today.slice(0, 4))
  const { o, save, act, msg, owner, actor, refresh } = useBook(service)
  const [ids, pick] = useState<string[]>([]),
    [filter, show] = useState(''),
    [draft, set] = useState<Notice>({ ...blankNotice }),
    [edit, open] = useState<CalendarEvent>(),
    [order, sort] = useState(1)
  useEffect(() => {
    void refresh()
  }, [data.events])
  const all = o.grants
    .flatMap((g) => {
      const l = rows.find((r) => r.id === g.ledger),
        emp = employees.find((e) => e.employmentId === g.employee)
      if (!annual(g) || !l || !emp) return []
      const ev = data.events.find((x) => x.work?.grantId === g.id && x.work.annual)
      const n = ev?.work?.notice ?? blankNotice,
        s = classify(g, ev, emp, data.sources?.leaves ?? [], today)
      const cells = [
        g.id,
        emp.employeeNumber,
        emp.name,
        emp.organizationName,
        emp.email || '미등록',
        g.date,
        g.expiry,
        available(g),
        s.label,
        s.reason,
        s.first?.startDate,
        s.first?.endDate,
        s.deadline,
        s.last?.endDate,
        ...keys.map((k) => n[k]),
        n.owner,
        n.reason,
      ]
      return [{ g, emp, ev, n, s, cells }]
    })
    .sort((a, b) => order * (balance(a.g) - balance(b.g)))
  const unallocated = rows.flatMap((l) => {
    const emp = employees.find((e) => e.employmentId === l.employmentId)
    const residual = round(
      l.remainingDays - o.grants.filter((g) => g.ledger === l.id).reduce((s, g) => s + balance(g), 0),
    )
    if (!emp || !residual || (filter && filter !== '검토 필요')) return []
    return [
      [
        '',
        emp.employeeNumber,
        emp.name,
        emp.organizationName,
        emp.email || '미등록',
        '',
        '',
        residual,
        '검토 필요',
        l.confirmedAt ? '기존 확정 원장 · 별도 정정 검토' : '기존 원장 발생일·기한 배분 필요',
        ...headers.slice(10).map(() => ''),
      ],
    ]
  })
  const view = all.filter(
    (x) =>
      !filter ||
      filter === x.s.label ||
      (filter === '일부 미회신' && x.n.days && x.s.unresolved) ||
      (filter === '미회신' && x.n.receipt && !x.n.reply),
  )
  const select = (list: string[]) => {
    pick(list)
    set(list.length === 1 ? { ...all.find((x) => x.g.id === list[0])!.n, reason: '' } : { ...blankNotice })
  }
  const apply = async (step: '1차' | '2차' | '정정' | '파일', file?: File) => {
    const imports = file ? await readTable(file) : []
    const relevant = imports.filter((r) => r['발생ID'])
    const selected = file ? relevant.map((r) => String(r['발생ID'])) : ids
    check(selected.length && new Set(selected).size === selected.length, '선택 또는 중복 행 확인')
    const excluded: string[] = []
    const batch = selected.flatMap((id, i) => {
      const x = view.find((x) => x.g.id === id)
      if (!x?.ev?.work || !x.s.first || ['검토 필요', '비대상', '정산 검토'].includes(x.s.label)) {
        excluded.push(x?.emp.employeeNumber ?? '조회 외')
        return []
      }
      const n = { ...x.n, owner, reason: draft.reason, balance: x.n.balance ?? balance(x.g) }
      for (const [j, k] of keys.entries()) {
        const v = file ? relevant[i][labels[j]] : draft[k]
        if ((step === '1차' && j >= 5 && j <= 7) || (step === '2차' && j < 5)) continue
        if (v || file || step === '정정')
          Object.assign(n, { [k]: k === 'days' ? Number(v || 0) : String(v ?? '') })
      }
      if (step === '2차') check(x.n.first && x.n.receipt && n.second, '1차 수령·2차 통보 필요')
      if (step === '1차' && x.n.first && x.n.first !== n.first)
        throw Error('기존 통보일 변경은 정정을 사용하세요.')
      if (file) check(String(relevant[i]['사번']) === x.emp.employeeNumber, '사번과 발생분 불일치')
      validateNotice(x.g, x.ev, n, today)
      return [{ id, notice: n, revision: x.ev.work.revision }]
    })
    check(batch.length, '대상 없음 · ' + excluded.join(', '))
    const names = new Set(view.filter((x) => selected.includes(x.g.id)).map((x) => x.g.employee))
    const dates = batch
      .slice(0, 5)
      .map((r) =>
        [r.notice.first, r.notice.receipt, r.notice.reply, r.notice.second, r.notice.delivered]
          .filter(Boolean)
          .join(' / '),
      )
      .join('\n')
    check(
      confirm(
        step +
          ' · 선택 ' +
          names.size +
          '명 / ' +
          selected.length +
          '건 · 적용 ' +
          batch.length +
          '건 · 제외 ' +
          excluded.length +
          '건 ' +
          excluded.join(', ') +
          '\n' +
          dates +
          '\n' +
          draft.reason +
          '\n처리내역을 저장하시겠습니까?',
      ),
      '취소',
    )
    await save({ type: 'notice', rows: batch }, draft.reason)
    select([])
    await data.reload()
  }
  const letter = (x: (typeof all)[number]) => {
    const { emp, g, s } = x
    const text = [
      emp.name + ' 님 · ' + emp.employeeNumber,
      '연차 사용 안내',
      g.date + ' 발생 / ' + g.expiry + '까지 · 잔여 ' + balance(g) + '일',
      s.label === '2차 대상'
        ? '지정 대상 ' +
          s.unresolved +
          '일 · 사용 지정일 ' +
          ((ids.length === 1 && ids.includes(g.id) && draft.designated) || x.n.designated || '미지정')
        : '서면 수령일부터 10일 이내에 사용 시기를 회신해 주세요.',
      '담당자 ' + owner,
    ].join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['\ufeff', text], { type: 'text/plain;charset=utf-8' }))
    a.download = '연차안내_' + emp.employeeNumber + '_' + g.date + '.txt'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <Modal onClose={onClose} className="modalBackdrop">
      <section role="dialog" className="modal wideModal timeBox">
        <div className="modalHead">
          <h3>연차촉진 · {view.length + unallocated.length}건</h3>
          <Button onClick={onClose}>닫기</Button>
        </div>
        <div className="timeLine">
          <select
            aria-label="촉진 구분"
            value={filter}
            onChange={(e) => {
              show(e.target.value)
              select([])
            }}
          >
            <option value="">전체 명단</option>
            {[
              ...new Set([
                '1차 대상',
                '2차 대상',
                '비대상',
                '미수령',
                '미회신',
                '일부 미회신',
                '검토 필요',
                ...all.map((x) => x.s.label),
              ]),
            ].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <Button onClick={() => sort(-order)}>잔여일 {order > 0 ? '↑' : '↓'}</Button>
          <DownloadActions
            name="연차촉진"
            label="명단 다운로드"
            headers={headers}
            rows={[...view.map((x) => x.cells), ...unallocated]}
          />
          <label className="timeUpload">
            처리내역 업로드
            <input
              type="file"
              accept=".csv,.xlsx,.json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void act(() => apply('파일', f))
                e.target.value = ''
              }}
            />
          </label>
        </div>
        <div className="timeForm">
          {keys.map((k, i) => (
            <label key={k}>
              {labels[i]}
              <input
                type={k === 'days' ? 'number' : k === 'proof' ? 'text' : 'date'}
                value={draft[k]}
                onChange={(e) => set({ ...draft, [k]: k === 'days' ? +e.target.value : e.target.value })}
              />
            </label>
          ))}
          <label>
            담당자
            <input value={owner} onChange={(e) => actor(e.target.value)} />
          </label>
          <label>
            처리·정정 사유
            <input value={draft.reason} onChange={(e) => set({ ...draft, reason: e.target.value })} />
          </label>
        </div>
        <div className="timeLine">
          {(['1차', '2차', '정정'] as const).map((k) => (
            <Button
              disabled={!ids.length || (k === '정정' && ids.length !== 1)}
              key={k}
              onClick={() => void act(() => apply(k))}
            >
              {k} 기록
            </Button>
          ))}
          <span role="status">{msg || data.error}</span>
        </div>
        {unallocated.length}개 원장 발생일·기한 배분 필요
        <ScrollTable>
          <table>
            <thead>
              <tr>
                <th>
                  <input
                    aria-label="조회 전체 선택"
                    type="checkbox"
                    checked={!!ids.length && ids.length === view.length}
                    onChange={(e) => select(e.target.checked ? view.map((x) => x.g.id) : [])}
                  />
                </th>
                <th>안내·증빙</th>
                {headers.slice(1).map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {view.map((x) => (
                <tr key={x.g.id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={ids.includes(x.g.id)}
                      onChange={(e) =>
                        select(e.target.checked ? [...ids, x.g.id] : ids.filter((id) => id !== x.g.id))
                      }
                    />
                  </td>
                  <td>
                    <Button
                      disabled={
                        !x.ev || !available(x.g) || ['검토 필요', '정산 검토', '비대상'].includes(x.s.label)
                      }
                      onClick={() => letter(x)}
                    >
                      개인 안내문
                    </Button>
                    <Button disabled={!x.ev} onClick={() => open(x.ev)}>
                      증빙
                    </Button>
                  </td>
                  {x.cells.slice(1).map((v, i) => (
                    <td key={i}>{v || v === 0 ? v : '—'}</td>
                  ))}
                </tr>
              ))}
              {unallocated.map((cells, i) => (
                <tr key={'review' + i}>
                  <td>—</td>
                  <td>원장 대조</td>
                  {cells.slice(1).map((v, j) => (
                    <td key={j}>{v || '—'}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollTable>
        {edit && data.info && data.sources && (
          <WorkDetail
            event={edit}
            service={service}
            employees={employees}
            info={data.info}
            runs={data.sources.runs}
            events={data.events}
            onClose={() => open(undefined)}
            onSaved={() => {
              open(undefined)
              void data.reload()
            }}
          />
        )}
      </section>
    </Modal>
  )
}

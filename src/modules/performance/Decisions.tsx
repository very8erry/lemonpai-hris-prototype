import { useState } from 'react'
import { Btn, Field, Num, Table, Panel, Tick, Stat, money, opts, useDraft, type Context } from './ui'
import { sum, label, finalScore } from './model'
import { eligibility } from '../compensation/decisions'
import { seoulDate } from '../payroll/companyInfo'
export function Promotions(ctx: Context) {
  const { r, st, hr, rows, send, src, committee } = ctx
  const { d, change } = useDraft(r.promotion)
  const [id, set] = useState(''),
    [reason, note] = useState(''),
    [qualified, ok] = useState(false),
    [day, date] = useState(seoulDate()),
    [org, pick] = useState(rows[0]?.person.org || '')
  const s = rows.find((x) => x.person.id === id),
    q = s && eligibility(st, r, s, qualified),
    step = r.candidates[id]?.step
  const action = !step ? '추천' : step === '추천' ? '검토' : step === '검토' ? '승인' : '발령'
  const stats = rows.map((x) => eligibility(st, r, x, true))
  const skillNames = new Map(r.catalog.skills.map((sk) => [sk.code, sk.name]))
  const formatReason = (text: string) =>
    text.replace(/\b(CORE|LEAD|JOB-\d+)\b/g, (code) => skillNames.get(code) ?? code)
  return (
    <>
      {hr && (
        <details>
          <summary>승진 기준 설정</summary>
          <fieldset disabled={Object.keys(r.candidates).length > 0}>
            <div className="ev-line">
              <Num name="최근 회차 수" n={d.rounds} on={(v) => change((x) => (x.rounds = v))} />
              <Num name="회차별 최소점" n={d.min} on={(v) => change((x) => (x.min = v))} />
              <Num name="최소 체류 (개월)" n={d.months} on={(v) => change((x) => (x.months = v))} />
              <Field
                name="필수 직무 경험"
                options={opts(
                  st.catalog.jobs.map((j) => j.job),
                  '없음',
                )}
                value={d.experience}
                on={(v) => change((x) => (x.experience = v))}
              />
            </div>
            <div className="ev-line">
              <Field
                name="직급 순서"
                value={d.grades.join(',')}
                on={(v) => change((x) => (x.grades = v.split(',').map((t) => t.trim())))}
              />
              <Field
                name="추가 자격요건"
                value={d.condition}
                on={(v) => change((x) => (x.condition = v))}
              />
            </div>
            <div className="ev-line">
              <Num name="조직별 기본 정원" n={d.limit} on={(v) => change((x) => (x.limit = v))} />
              <Field name="개별 조직" options={Object.entries(src.organs)} value={org} on={pick} />
              <Num
                name="별도 정원"
                n={d.limits[org] ?? d.limit}
                on={(v) => change((x) => (x.limits[org] = v))}
              />
              <Btn onClick={() => send({ kind: '승진 기준 저장', policy: d })}>기준 저장</Btn>
            </div>
          </fieldset>
        </details>
      )}
      <Stat
        entries={[
          ['심사 대상', rows.length],
          ['정량요건 충족', stats.filter((x) => !x.reasons.length).length],
          ['요건 미충족', stats.filter((x) => x.reasons.length).length],
          [
            '승인·발령',
            Object.values(r.candidates).filter((x) => ['승인', '발령'].includes(x.step)).length,
          ],
        ]}
      />
      <Table
        heads={[
          '사번 · 성명',
          '직급',
          '차상위',
          '최근 점수',
          '체류',
          '조직 승인/정원',
          '심사 단계',
          '판단 근거',
        ]}
      >
        {rows.map((x, i) => {
          const z = stats[i],
            p = r.candidates[x.person.id],
            e = src.events.find((t) => t.id === p?.event)
          return (
            <tr key={x.person.id}>
              <td>
                <button
                  className="ev-link"
                  onClick={() => {
                    set(x.person.id)
                    ok(p?.qualified ?? false)
                    note('')
                  }}
                >
                  {label(x.person)}
                </button>
              </td>
              <td>{x.person.grade}</td>
              <td>{z.next || '—'}</td>
              <td>{z.scores.join(' / ')}</td>
              <td>{z.months}개월</td>
              <td>
                {z.count + (p && ['승인', '발령'].includes(p.step) ? 1 : 0)} / {z.quota}
              </td>
              <td>
                {e
                  ? e.reviewReason
                    ? '발령 보류'
                    : e.status === 'APPLIED'
                      ? '발령 적용'
                      : '발령 예약'
                  : (p?.step ?? (z.reasons.length ? '미충족' : '검토 대상'))}
              </td>
              <td>
                {e?.reviewReason ||
                  z.reasons.map(formatReason).join(' · ') ||
                  p?.reason ||
                  r.promotion.condition ||
                  '요건 충족'}
              </td>
            </tr>
          )
        })}
      </Table>
      {s && q && (
        <Panel title={label(s.person) + ' · ' + action} close={() => set('')}>
          <h4>
            {s.person.grade} → {q.next || '상위 직급 없음'}
          </h4>
          <p>{q.reasons.map(formatReason).join(' · ') || '요건 충족'}</p>
          {r.promotion.condition && (
            <label>
              <Tick title="추가 요건 확인" value={qualified} on={ok} /> {r.promotion.condition}
            </label>
          )}
          {step && (
            <p>
              {step} · {r.candidates[id].reason}
            </p>
          )}
          {action === '발령' ? (
            step === '승인' &&
            hr && (
              <div className="ev-line">
                <Field type="date" name="발령 효력일" value={day} on={date} />
                <Btn
                  primary
                  onClick={() => {
                    if (confirm(label(s.person) + ' 승진 발령을 등록하시겠습니까?')) ctx.appoint(id, day)
                  }}
                >
                  인사발령 등록
                </Btn>
              </div>
            )
          ) : (
            <div className="ev-line">
              <Field required name="판단 근거" value={reason} on={note} />
              <Btn
                primary
                disabled={
                  !!q.reasons.length ||
                  (action === '승인' ? !committee : action === '추천' ? !hr : false)
                }
                onClick={() => send({ kind: action, id, reason, qualified }, () => set(''))}
              >
                {action}
              </Btn>
            </div>
          )}
        </Panel>
      )}
    </>
  )
}
export function Rewards(ctx: Context) {
  const { r, hr, committee, rows, ids, selection, send, src } = ctx
  const { d, change } = useDraft({ p: r.reward, overrides: r.overrides })
  const [title, name] = useState('조정안 ' + (r.scenarios.length + 1)),
    [org, pick] = useState(rows[0]?.person.org ?? ''),
    [chosen, show] = useState(''),
    [employee, edit] = useState('')
  const item = rows.find((s) => s.person.id === employee),
    exception = d.overrides[employee] ?? { rate: null, bonus: null, reason: '' }
  const p = d.p,
    save = () => send({ kind: '보상정책 저장', policy: p, overrides: d.overrides }, () => edit(''))
  const plan = r.scenarios.find((x) => x.id === chosen)
  const changed = JSON.stringify(d) !== JSON.stringify({ p: r.reward, overrides: r.overrides })
  return (
    <>
      {hr && (
        <details>
          <summary>보상 기준 · 인상률 및 예산 설정</summary>
          <div className="ev-line">
            <Field
              name="적용월"
              type="month"
              value={p.date.slice(0, 7)}
              on={(v) => change((x) => (x.p.date = v + '-01'))}
            />
            <Num
              name="연간 증액 예산 (원)"
              n={p.budget}
              width={155}
              on={(v) => change((x) => (x.p.budget = v))}
            />
            <Num name="최소 인상률 %" n={p.min} on={(v) => change((x) => (x.p.min = v))} />
            <Num name="최대 인상률 %" n={p.max} on={(v) => change((x) => (x.p.max = v))} />
          </div>
          <div className="ev-line">
            {(['individual', 'org', 'company', 'companyIndex'] as const).map((k, i) => (
              <Num
                key={k}
                name={['개인 %', '조직 %', '전사 %', '전사 실적지수'][i]}
                n={p[k]}
                on={(v) => change((x) => (x.p[k] = v))}
              />
            ))}
          </div>
          <div className="ev-line">
            <Field name="조직" options={Object.entries(src.organs)} value={org} on={pick} />
            <Num
              name="조직 실적지수"
              n={p.orgIndex[org] ?? 100}
              on={(v) => change((x) => (x.p.orgIndex[org] = v))}
            />
            <Num name="연봉 하한" n={p.floor} on={(v) => change((x) => (x.p.floor = v))} />
            <Num name="연봉 상한" n={p.ceiling} on={(v) => change((x) => (x.p.ceiling = v))} />
          </div>
          <div className="ev-grid">
            {p.ranks.map((g, i) => (
              <div className="ev-line" key={g.name}>
                <b>{g.name}</b>
                <Num name="인상률 %" n={g.raise} on={(v) => change((x) => (x.p.ranks[i].raise = v))} />
                <Num name="성과급률 %" n={g.bonus} on={(v) => change((x) => (x.p.ranks[i].bonus = v))} />
              </div>
            ))}
          </div>
          {p.bands.map((b, i) => (
            <div className="ev-line" key={i}>
              <Field
                name="직무"
                value={b.job}
                options={opts(
                  r.catalog.jobs.map((x) => x.job),
                  '모든 직무',
                )}
                on={(v) => change((x) => (x.p.bands[i].job = v))}
              />
              <Field
                name="직급"
                value={b.grade}
                options={opts(r.promotion.grades, '모든 직급')}
                on={(v) => change((x) => (x.p.bands[i].grade = v))}
              />
              {(['floor', 'ceiling', 'extra'] as const).map((k, m) => (
                <Num
                  key={k}
                  name={['하한', '상한', '추가 %p'][m]}
                  n={b[k]}
                  on={(v) => change((x) => (x.p.bands[i][k] = v))}
                />
              ))}
              <Btn onClick={() => change((x) => x.p.bands.splice(i, 1))}>행 빼기</Btn>
            </div>
          ))}
          <div className="ev-line">
            <Btn
              onClick={() =>
                change((x) =>
                  x.p.bands.push({ job: '', grade: '', floor: p.floor, ceiling: p.ceiling, extra: 0 }),
                )
              }
            >
              + 직무·직급 기준
            </Btn>
            <Btn primary onClick={save}>
              보상 기준 저장
            </Btn>
          </div>
        </details>
      )}
      {(r.reward.date < '2025-01-01' || r.reward.date > '2026-12-01') && (
        <p className="ev-warn">
          적용월 보험요율 미지원 · 급여 초안까지 전달할 수 있습니다. 급여 계산은 2025~2026년 귀속분에
          한합니다.
        </p>
      )}
      {hr && (
        <>
          <div className="ev-line">
            <Field name="시나리오명" value={title} on={name} />
            <span>
              {ids.length}명 · {r.reward.date.slice(0, 7)} · 예산 {money(r.reward.budget)}원
            </span>
            <Btn
              primary
              disabled={changed || !ids.length || r.phase < 6}
              onClick={() => send({ kind: '모의 산출', title, ids })}
            >
              {changed ? '변경 기준 먼저 저장' : '선택 대상 모의 산출'}
            </Btn>
          </div>
          <div className="ev-short">
            <Table
              heads={[
                <Tick
                  title="보상 대상 전체 선택"
                  value={!!rows.length && rows.length === ids.length}
                  on={(v) =>
                    selection.toggle(
                      rows.map((s) => s.person.id),
                      v,
                    )
                  }
                />,
                '사번 · 성명',
                '직급',
                '직무',
                '종합',
                '기준연봉',
                '개별 예외',
              ]}
            >
              {rows.map((s) => {
                const id = s.person.id,
                  v = d.overrides[id]
                return (
                  <tr key={id}>
                    <td>
                      <Tick
                        title={s.person.number}
                        value={ids.includes(id)}
                        on={(v) => selection.toggle([id], v)}
                      />
                    </td>
                    <td>{label(s.person)}</td>
                    <td>{s.person.grade}</td>
                    <td>{s.person.job}</td>
                    <td>{finalScore(s)?.grade || '—'}</td>
                    <td>{money(s.person.salary)}</td>
                    <td>
                      <Btn onClick={() => edit(id)}>{v?.reason ? '예외 확인' : '개별 조정'}</Btn>
                    </td>
                  </tr>
                )
              })}
            </Table>
          </div>
        </>
      )}
      <h4>시나리오 비교 · 원</h4>
      <Table
        heads={[
          '시나리오',
          '적용월',
          '상태',
          '인원',
          '기존 연봉 합계',
          '조정 후 연봉',
          '성과급',
          '총 증액',
          '잔여 예산',
        ]}
      >
        {r.scenarios.map((x) => (
          <tr key={x.id}>
            <td>
              <button className="ev-link" onClick={() => show(x.id)}>
                {x.title}
              </button>
            </td>
            <td>{x.rule.date.slice(0, 7)}</td>
            <td>{x.state}</td>
            <td>{x.offers.length}</td>
            <td>{money(sum(x.offers.map((o) => o.old)))}</td>
            <td>{money(sum(x.offers.map((o) => o.salary)))}</td>
            <td>{money(sum(x.offers.map((o) => o.bonus)))}</td>
            <td>{money(x.cost)}</td>
            <td className={x.cost > x.rule.budget ? 'ev-warn' : ''}>{money(x.rule.budget - x.cost)}</td>
          </tr>
        ))}
      </Table>
      {item && (
        <Panel
          title={label(item.person) + ' · 예외 조정'}
          close={() => edit('')}
          footer={
            <Btn primary onClick={save}>
              예외 저장
            </Btn>
          }
        >
          <div className="ev-line">
            {(['rate', 'bonus'] as const).map((k, i) => (
              <Field
                key={k}
                type="number"
                name={i ? '지급액 (원)' : '인상률 (%)'}
                hint="기준 적용"
                value={exception[k]}
                on={(v) =>
                  change((x) => (x.overrides[employee] = { ...exception, [k]: v === '' ? null : +v }))
                }
              />
            ))}
          </div>
          <Field
            name="예외 사유"
            value={exception.reason}
            on={(v) => change((x) => (x.overrides[employee] = { ...exception, reason: v }))}
          />
        </Panel>
      )}
      {plan && (
        <Panel
          title={plan.title + ' · ' + plan.state}
          close={() => show('')}
          footer={
            <>
              {committee && plan.state === '모의' && (
                <Btn primary onClick={() => send({ kind: '보상 승인', scenario: plan.id })}>
                  보상 승인
                </Btn>
              )}
              {hr && plan.state === '승인' && (
                <Btn primary onClick={() => send({ kind: '보상 확정', scenario: plan.id })}>
                  보상 확정
                </Btn>
              )}
              {hr && plan.state === '확정' && (
                <Btn
                  primary
                  onClick={() => {
                    if (
                      confirm(
                        plan.rule.date.slice(0, 7) +
                          ' 미계산 급여에 ' +
                          plan.offers.length +
                          '명 연봉과 일회성 성과급을 반영하시겠습니까?',
                      )
                    )
                      ctx.deliver(plan.id)
                  }}
                >
                  급여 전달
                </Btn>
              )}
            </>
          }
        >
          <Stat
            entries={[
              ['예산', money(plan.rule.budget)],
              ['예상 증액', money(plan.cost)],
              ['잔액', money(plan.rule.budget - plan.cost)],
            ]}
          />
          <p>
            {plan.rule.date} · 개인 {plan.rule.individual}% · 조직 {plan.rule.org}% · 전사{' '}
            {plan.rule.company}% {plan.run}
          </p>
          <Table heads={['대상', '등급', '인상률', '조정 연봉', '성과급', '예외 근거']}>
            {plan.offers.map((o) => (
              <tr key={o.id}>
                <td>{r.subjects.find((s) => s.person.id === o.id)?.person.number}</td>
                <td>{o.grade}</td>
                <td>{o.rate}%</td>
                <td>{money(o.salary)}</td>
                <td>{money(o.bonus)}</td>
                <td>{o.reason || '—'}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      )}
    </>
  )
}

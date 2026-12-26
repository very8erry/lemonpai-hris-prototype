import { useState } from 'react'
import { Btn, Field, Num, Table, Panel, Tick, Stat, money, type Context } from './ui'
import { label, finalScore, mean, round, sum, type Subject } from './model'
import { Gap } from './ReviewForms'
import { pending } from './workflow'
import { anomalies, distribution, grade as resolveGrade, previous, recommendations, reviewerScore } from './scoring'
import { results, download } from './workbook'
import { FileDown } from 'lucide-react'

function ReviewDetail({ ctx, s, close }: { ctx: Context; s: Subject; close: () => void }) {
  const { r, hr, a, committee, send } = ctx
  const sc = finalScore(s)!,
    id = s.person.id,
    p = pending(s)
  const [score, set] = useState(sc.total),
    [rank, setRank] = useState(sc.grade),
    [reason, note] = useState('')
  const own = a.role === '직원',
    appeal = s.appeals.some((x) => !x.reply)
  return (
    <Panel title={label(s.person) + ' · ' + r.name} close={close}>
      <Stat
        entries={
          own && r.policy.release === '종합만'
            ? [
                ['종합', sc.total],
                ['등급', sc.grade],
              ]
            : [
                ['성과', sc.performance],
                ['역량', sc.competency],
                ['종합', sc.total],
                ['등급', sc.grade],
              ]
        }
      />
      {!own && (
        <>
          <p>
            원점수 {s.original?.total} · {s.original?.grade}　검토 의견 {s.reviewed || '대기'}
          </p>
          {s.changes.map((x, i) => (
            <p key={i}>
              {x.kind} · {x.before} {x.oldGrade} → {x.score} {x.grade} · {x.author} · {x.reason} ·{' '}
              {x.approvedBy ? '승인 ' + x.approvedBy : x.resolution ? '반려' : '승인 대기'}{' '}
              {x.resolution}
            </p>
          ))}
          {r.phase >= 5 && (
            <section>
              <h4>{r.phase === 5 ? '조정' : '확정 후 정정'}</h4>
              <div className="ev-line">
                {hr && !p && (
                  <>
                    <Num
                      name="변경 점수"
                      n={score}
                      on={(nextScore) => {
                        set(nextScore)
                        if (Number.isFinite(nextScore) && nextScore >= 0 && nextScore <= 100) {
                          try {
                            setRank(resolveGrade(r.policy, nextScore))
                          } catch {}
                        }
                      }}
                    />
                    <Field
                      name="등급"
                      value={rank}
                      options={r.policy.ranks.map((x) => x.name)}
                      on={setRank}
                    />
                  </>
                )}
                <Field name="변경·승인 사유" value={reason} on={note} required />
                {hr && !p && (
                  <Btn
                    onClick={() =>
                      send(
                        {
                          kind: r.phase === 5 ? '조정 요청' : '정정 요청',
                          id,
                          score,
                          grade: rank,
                          reason,
                        },
                        close,
                      )
                    }
                  >
                    위원회 승인 요청
                  </Btn>
                )}
                {p && committee && (
                  <>
                    <Btn onClick={() => send({ kind: '요청 반려', id, reason }, close)}>반려</Btn>
                    <Btn
                      primary
                      onClick={() =>
                        send({ kind: p.kind === '조정' ? '조정 승인' : '정정 승인', id, reason }, close)
                      }
                    >
                      {p.kind} 승인
                    </Btn>
                  </>
                )}
              </div>
            </section>
          )}
        </>
      )}
      {r.phase === 7 && (
        <section>
          <h4>이의신청</h4>
          {s.appeals.map((x, i) => (
            <p key={i}>
              {x.date.slice(0, 10)} · {x.request} → {x.reply || '접수'}
            </p>
          ))}
          {(own ? !appeal : appeal) && <AppealBox ctx={ctx} s={s} close={close} />}
        </section>
      )}
      {(!own || r.policy.release === '상세') && <Gap ctx={ctx} s={s} />}
      {!own && (
        <>
          <h4>개인별 평가 추이</h4>
          <p>
            {previous(ctx.st, r, id)
              .reverse()
              .map((x) => x.r.name + ' ' + x.score.total)
              .concat(r.name + ' ' + sc.total)
              .join(' → ')}
          </p>
          <Table heads={['단계', '평가자', '반영', '성과', '역량', '종합']}>
            {s.reviews.map((v, i) => {
              const x = reviewerScore(r, s, v)
              return (
                <tr key={v.by}>
                  <td>{v.role}</td>
                  <td>{ctx.all.find((t) => t.id === v.by)?.name}</td>
                  <td>
                    {r.policy.reviewers[i].reference ? '참고' : r.policy.reviewers[i].weight + '%'}
                  </td>
                  <td>{round(x.performance)}</td>
                  <td>{round(x.competency)}</td>
                  <td>{x.total}</td>
                </tr>
              )
            })}
          </Table>
        </>
      )}
    </Panel>
  )
}
function AppealBox({ ctx, s, close }: { ctx: Context; s: Subject; close: () => void }) {
  const [reason, note] = useState(''),
    own = ctx.a.role === '직원'
  return (
    <div className="ev-line">
      <Field type="area" name={own ? '이의 내용' : '처리 의견'} required value={reason} on={note} />
      <Btn
        onClick={() =>
          ctx.send({ kind: own ? '이의신청' : '이의 처리', reason, id: s.person.id }, close)
        }
      >
        {own ? '신청' : '답변 등록'}
      </Btn>
    </div>
  )
}
export function Results(ctx: Context) {
  const { r, st, rows, selection, ids, a, action, send } = ctx
  const [id, open] = useState(''),
    [reason, note] = useState('')
  const rec = recommendations(r),
    chosen = rows.find((x) => x.person.id === id)
  const own = a.role === '직원'
  if (r.phase < 4 || (own && r.phase < 7))
    return (
      <p>{own ? '공개된 평가 결과가 없습니다.' : '전체 제출 후 점수를 산출하면 검증할 수 있습니다.'}</p>
    )
  return (
    <>
      {own ? (
        rows.map((s) => (
          <div className="ev-line" key={s.person.id}>
            <strong>{label(s.person)}</strong>
            <span>
              {finalScore(s)?.total}점 · {finalScore(s)?.grade}등급
            </span>
            <Btn onClick={() => open(s.person.id)}>내 결과 및 이의신청</Btn>
          </div>
        ))
      ) : (
        <>
          <div className="ev-line">
            {r.phase === 5 && (
              <>
                <Field name="선택 대상 검토 의견" required value={reason} on={note} />
                <Btn
                  primary
                  disabled={!ids.length}
                  onClick={() => send({ kind: '검토 완료', ids, reason })}
                >
                  검토 완료
                </Btn>
              </>
            )}
            <Btn onClick={() => action(async () => download(await results(r, a), '평가결과_' + r.name))}>
              <FileDown />
              회차 결과 다운로드
            </Btn>
          </div>
          <Table
            heads={[
              <Tick
                title="검토 전체 선택"
                value={rows.length === ids.length && !!rows.length}
                on={(v) =>
                  selection.toggle(
                    rows.map((s) => s.person.id),
                    v,
                  )
                }
              />,
              '사번 · 성명',
              '성과',
              '역량',
              '원점수',
              '원등급',
              '배분 제안',
              '검토 점수',
              '검토 등급',
              '점검',
              '상태',
            ]}
          >
            {rows.map((s) => {
              const sc = finalScore(s)!,
                o = s.original!,
                id = s.person.id
              return (
                <tr key={id}>
                  <td>
                    <Tick
                      title={s.person.number}
                      value={ids.includes(id)}
                      on={(v) => selection.toggle([id], v)}
                    />
                  </td>
                  <td>
                    <button className="ev-link" onClick={() => open(id)}>
                      {label(s.person)}
                    </button>
                  </td>
                  <td>{o.performance}</td>
                  <td>{o.competency}</td>
                  <td>{o.total}</td>
                  <td>{o.grade}</td>
                  <td>{r.policy.mode === '상대' ? rec.get(id) : '—'}</td>
                  <td>{sc.total}</td>
                  <td>
                    <b>{sc.grade}</b>
                  </td>
                  <td className="ev-warn">{anomalies(st, r, s).join(' · ') || '—'}</td>
                  <td>
                    {pending(s)
                      ? '승인 대기'
                      : s.appeals.some((x) => !x.reply)
                        ? '이의 접수'
                        : s.reviewed
                          ? '검토 완료'
                          : '대기'}
                  </td>
                </tr>
              )
            })}
          </Table>
        </>
      )}
      {chosen && <ReviewDetail ctx={ctx} s={chosen} close={() => open('')} />}
    </>
  )
}
function count(values: string[]) {
  return [...new Set(values)]
    .sort()
    .map((x) => x + ' ' + values.filter((y) => x === y).length)
    .join(' · ')
}
export function Analysis(ctx: Context) {
  const { rows, r } = ctx,
    [group, set] = useState('조직')
  const [trial, setTrial] = useState(r.policy.performance)
  const complete = rows.filter((s) => s.original)
  const scores = complete.map((s) => finalScore(s)!)
  const grouping = (s: Subject) =>
    group === '조직' ? s.person.orgName : group === '직급' ? s.person.grade : s.person.job
  const kinds = [...new Set(complete.map(grouping))]
  const reviewers = rows.flatMap((s) =>
    s.reviews
      .filter((v) => v.submitted)
      .map((v) => ({ id: v.by, role: v.role, score: reviewerScore(r, s, v).total })),
  )
  const x = mean(scores.map((s) => s.performance)) ?? 0,
    y = mean(scores.map((s) => s.competency)) ?? 0
  const cross = sum(scores.map((s) => (s.performance - x) * (s.competency - y)))
  const denom = Math.sqrt(
    sum(scores.map((s) => (s.performance - x) ** 2)) * sum(scores.map((s) => (s.competency - y) ** 2)),
  )
  const plan = r.scenarios.at(-1)
  return (
    <>
      <Stat
        entries={[
          ['성과 평균', mean(scores.map((s) => s.performance)) ?? '—'],
          ['역량 평균', mean(scores.map((s) => s.competency)) ?? '—'],
          ['상관계수 r', denom && scores.length >= 3 ? round(cross / denom) : '—'],
          ['산출 인원', scores.length],
        ]}
      />
      {!!complete.length && r.policy.performance > 0 && r.policy.competency > 0 && (
        <details>
          <summary>성과·역량 가중치 비교</summary>
          <div className="ev-line">
            <Field
              type="number"
              name="가상 성과 비율 (%)"
              value={trial}
              on={(v) => setTrial(Math.max(0, Math.min(100, +v)))}
            />
            <strong>역량 {100 - trial}%</strong>
          </div>
          <Table heads={['사번 · 성명', '성과', '역량', '원점수', '가상 종합', '차이']}>
            {complete.map((x) => {
              const s = x.original!,
                score = round(
                  Math.min(100, (s.performance * trial + s.competency * (100 - trial)) / 100),
                )
              return (
                <tr key={x.person.id}>
                  <td>{label(x.person)}</td>
                  <td>{s.performance}</td>
                  <td>{s.competency}</td>
                  <td>{s.total}</td>
                  <td>{score}</td>
                  <td>{round(score - s.total)}</td>
                </tr>
              )
            })}
          </Table>
        </details>
      )}
      <div className="ev-line">
        <Field name="집계 기준" value={group} options={['조직', '직무', '직급']} on={set} />
        <small>성과와 역량의 상관계수는 동반 변화만 보여 줍니다.</small>
      </div>
      <Table heads={[group, '인원', '평균', '표준편차', '원등급', '조정 후', '요구 미달 항목']}>
        {kinds.map((k) => {
          const list = complete.filter((s) => grouping(s) === k),
            all = list.map((x) => finalScore(x)!),
            d = distribution(all.map((v) => v.total))
          return (
            <tr key={k}>
              <td>{k}</td>
              <td>{all.length}</td>
              <td>{d.avg}</td>
              <td>{d.sd}</td>
              <td>{count(list.map((x) => x.original!.grade))}</td>
              <td>{count(all.map((x) => x.grade))}</td>
              <td>
                {sum(
                  list.map(
                    (s) => s.checks.filter((q) => finalScore(s)!.levels[q.code] < q.level).length,
                  ),
                )}
              </td>
            </tr>
          )
        })}
      </Table>
      <h4>평가자별 분포 · 제출 기준</h4>
      <Table
        heads={[
          '평가자',
          '건수',
          '평균',
          '표준편차',
          '최저',
          '최고',
          '90 이상',
          '80~90 미만',
          '80 미만',
        ]}
      >
        {[...new Set(reviewers.map((v) => v.id))].map((id) => {
          const nums = reviewers.filter((v) => v.id === id).map((x) => x.score),
            d = distribution(nums)
          return (
            <tr key={id}>
              <td>
                {ctx.all.find((p) => p.id === id)?.name} · {ctx.all.find((p) => p.id === id)?.number}
              </td>
              <td>{nums.length}</td>
              <td>{d.avg}</td>
              <td>{d.sd}</td>
              <td>{Math.min(...nums)}</td>
              <td>{Math.max(...nums)}</td>
              <td>{nums.filter((x) => x >= 90).length}</td>
              <td>{nums.filter((x) => x >= 80 && x < 90).length}</td>
              <td>{nums.filter((x) => x < 80).length}</td>
            </tr>
          )
        })}
      </Table>
      {plan && (
        <>
          <h4>
            등급별 보상 · {plan.title} ({plan.state})
          </h4>
          <Table heads={['등급', '인원', '평균 인상률', '연봉 증분', '성과급']}>
            {r.policy.ranks.map((g) => {
              const offers = plan.offers.filter(
                (o) => o.grade === g.name && rows.some((s) => s.person.id === o.id),
              )
              return (
                <tr key={g.name}>
                  <td>{g.name}</td>
                  <td>{offers.length}</td>
                  <td>{mean(offers.map((o) => o.rate)) ?? '—'}</td>
                  <td>{money(sum(offers.map((o) => o.salary - o.old)))}</td>
                  <td>{money(sum(offers.map((o) => o.bonus)))}</td>
                </tr>
              )
            })}
          </Table>
        </>
      )}
    </>
  )
}
export function HistoryView({ st, r }: Context) {
  const [show, set] = useState(-1)
  const list = st.log.filter((x) => x.round === r.id || !x.round)
  return (
    <>
      <Table heads={['일시', '처리자', '사번', '구분', '사유·내용', '전후 비교']}>
        {list.map((x, i) => (
          <tr key={i}>
            <td>{new Date(x.time).toLocaleString('ko-KR')}</td>
            <td>{x.actor}</td>
            <td>{r.subjects.find((s) => s.person.id === x.subject)?.person.number || '—'}</td>
            <td>{x.action}</td>
            <td>{x.note.slice(0, 52)}</td>
            <td>
              <Btn onClick={() => set(i)}>상세</Btn>
            </td>
          </tr>
        ))}
      </Table>
      {show >= 0 && (
        <Panel title={list[show].action} close={() => set(-1)}>
          <p>{list[show].note}</p>
          <h4>변경 전</h4>
          <pre>{JSON.stringify(list[show].before ?? '—', null, 2)}</pre>
          <h4>변경 후</h4>
          <pre>{JSON.stringify(list[show].after ?? '—', null, 2)}</pre>
        </Panel>
      )}
    </>
  )
}

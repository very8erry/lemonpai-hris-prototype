import { useState, useEffect } from 'react'
import type { EmployeeView } from '../../domain/types'
import { Button } from '../../components/ui/button'
import type { LetterRepository } from './repository'
import type { Letter } from './model'
import { employeeFile, retention } from './register'

export function EmployeeLetters({
  repo,
  employee,
  companyId,
  open,
}: {
  repo: LetterRepository
  employee: EmployeeView
  companyId: string
  open: (id?: string) => void
}) {
  const [letters, set] = useState<Letter[]>()
  const [error, fail] = useState('')
  useEffect(() => {
    let live = true
    void repo
      .list()
      .then((docs) => {
        if (live) set(employeeFile(docs, employee, companyId))
      })
      .catch(() => {
        if (live) fail('계약서 이력을 불러오지 못했습니다.')
      })
    return () => {
      live = false
    }
  }, [repo, employee, companyId])
  return (
    <section className="panel employeeLetters">
      <div className="sectionHead">
        <h3>근로계약서 {letters?.length ?? 0}건</h3>
        <Button variant="outline" onClick={() => open()}>
          근로계약서 작성·이력
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!!letters?.length && (
        <div className="tableWrap">
          <table aria-label="직원 근로계약서">
            <thead>
              <tr>
                <th>근로 시작일</th>
                <th>계약서</th>
                <th>서명일</th>
                <th>교부일 · 방법</th>
                <th>보존 기한</th>
                <th>조회</th>
              </tr>
            </thead>
            <tbody>
              {letters.map((d) => (
                <tr key={d.id}>
                  <td>{d.terms.start}</td>
                  <td>
                    {d.terms.title}
                    {d.previous ? ' · 변경' : ''}
                  </td>
                  <td>{d.signedOn ?? '미서명'}</td>
                  <td>{d.issuedOn ? d.issuedOn + ' · ' + d.via : '미교부'}</td>
                  <td>{retention(employee.terminationDate)}</td>
                  <td>
                    <Button variant="outline" onClick={() => open(d.id)}>
                      {d.hasSignedCopy ? '원문·서명본 조회' : '원문 조회'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

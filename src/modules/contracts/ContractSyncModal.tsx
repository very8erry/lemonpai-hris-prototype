import { useEffect, useState } from 'react'
import { CheckCircle2, ShieldAlert } from 'lucide-react'
import { Modal } from '../../components/ui/modal'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { ScrollTable } from '../../components/ScrollTable'
import type { Letter } from './model'
import type { LetterRepository } from './repository'
import type {
  ContractSyncApprovalRecord,
  ContractSyncKey,
  ContractSyncPreview,
} from './contractSync'

export function ContractSyncModal({
  letter,
  repo,
  onClose,
  onApproved,
}: {
  letter: Letter
  repo: LetterRepository
  onClose: () => void
  onApproved: (record: ContractSyncApprovalRecord, message: string) => Promise<void> | void
}) {
  const [preview, setPreview] = useState<ContractSyncPreview | null>(null)
  const [selected, setSelected] = useState<ContractSyncKey[]>([])
  const [note, setNote] = useState(letter.terms.reason || '근로계약서 변경사항 검토·승인 반영')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    setError('')
    void repo
      .previewMasterSync(letter.id)
      .then((res) => {
        if (!live) return
        setPreview(res)
        setSelected(res.items.map((i) => i.key))
      })
      .catch((e) => {
        if (live) setError(e instanceof Error ? e.message : String(e))
      })
    return () => {
      live = false
    }
  }, [repo, letter.id, letter.rev])

  const allChecked = !!preview?.items.length && selected.length === preview.items.length

  const toggle = (key: ContractSyncKey, on: boolean) => {
    setSelected((prev) => (on ? [...new Set([...prev, key])] : prev.filter((k) => k !== key)))
  }

  const handleApprove = async () => {
    if (!preview || !selected.length || busy) return
    setBusy(true)
    setError('')
    try {
      const record = await repo.approveMasterSync({
        letterId: letter.id,
        keys: selected,
        note,
      })
      const paidNote = record.protectedPaidPeriods.length
        ? ` (기지급 급여 ${record.protectedPaidPeriods.join(', ')} 변경 제외)`
        : ''
      const msg = `${preview.employeeName}의 근로계약 변경사항 ${record.approvedKeys.length}건을 적용일(${record.effectiveDate}) 기준으로 직원관리·근태·급여에 반영했습니다.${paidNote}`
      await onApproved(record, msg)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal onClose={onClose} className="modalBackdrop">
      <div
        className="modal wideModal"
        role="dialog"
        aria-modal="true"
        aria-label="근로계약 변경사항 비교 및 승인"
      >
        <div className="modalHead">
          <div>
            <h3>근로계약 변경사항 비교 · 선택 · 승인</h3>
            {preview && (
              <p>
                {preview.employeeName} ({preview.employeeNumber}) · 적용일{' '}
                <strong>{preview.effectiveDate}</strong>
                {preview.effectiveTo ? ` ~ ${preview.effectiveTo}` : ' ~ 기간의 정함 없음'}
              </p>
            )}
          </div>
          <Button type="button" onClick={onClose}>
            ×
          </Button>
        </div>

        {!preview && !error && <p>원장 및 급여·근태 반영 범위를 대조하는 중입니다…</p>}
        {error && (
          <p role="alert" className="formError">
            {error}
          </p>
        )}

        {preview && (
          <div className="stack">
            <div className="panel" style={{ background: 'var(--secondary)' }}>
              <p style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShieldAlert size={16} />
                <strong>기지급 급여 보호 원칙:</strong>{' '}
                {preview.allPaidPeriodsCount > 0
                  ? `이미 지급 완료(PAID)된 급여 ${preview.allPaidPeriodsCount}개 귀속월${
                      preview.paidProtectedPeriods.length
                        ? ` (적용일 이후 ${preview.paidProtectedPeriods.join(', ')} 포함)`
                        : ''
                    }은 절대 변경하지 않습니다.`
                  : '현재 지급 완료(PAID) 상태인 급여월이 없으며, 향후 지급 완료된 급여는 보호됩니다.'}
              </p>
              <p style={{ margin: '6px 0 0', fontSize: 13 }}>
                반영 대상 미지급 급여월:{' '}
                <strong>
                  {preview.updatablePayrollPeriods.length
                    ? preview.updatablePayrollPeriods.join(', ')
                    : '생성된 미지급 급여월 없음 (이후 급여월 생성 시 적용일 기준으로 자동 반영)'}
                </strong>{' '}
                · 반영 대상 근태월:{' '}
                <strong>
                  {preview.updatableAttendancePeriods.length
                    ? preview.updatableAttendancePeriods.slice(0, 6).join(', ') +
                      (preview.updatableAttendancePeriods.length > 6
                        ? ` 외 ${preview.updatableAttendancePeriods.length - 6}개월`
                        : '')
                    : '신규 근태 생성 시 자동 반영'}
                </strong>
              </p>
            </div>

            {preview.items.length === 0 ? (
              <div className="panel">
                <p style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
                  <CheckCircle2 size={18} />
                  <strong>
                    적용일({preview.effectiveDate}) 기준 직원관리·근태·급여 원장과 근로계약서 내용이
                    모두 일치합니다.
                  </strong>
                </p>
                {preview.lastApproval && (
                  <p className="sectionNote" style={{ marginTop: 8 }}>
                    최근 승인 이력: {preview.lastApproval.approvedAt.slice(0, 16).replace('T', ' ')}{' '}
                    · 승인 항목 {preview.lastApproval.approvedKeys.length}건 · 사유:{' '}
                    {preview.lastApproval.note}
                  </p>
                )}
              </div>
            ) : (
              <>
                <div className="toolbar" style={{ justifyContent: 'space-between' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input
                      type="checkbox"
                      checked={allChecked}
                      onChange={(e) =>
                        setSelected(e.target.checked ? preview.items.map((i) => i.key) : [])
                      }
                    />
                    <strong>전체 상이 항목 선택 ({selected.length}/{preview.items.length}건)</strong>
                  </label>
                  <small>승인할 항목만 체크한 뒤 [승인 및 반영]을 누르세요.</small>
                </div>

                <ScrollTable>
                  <table>
                    <thead>
                      <tr>
                        <th>선택</th>
                        <th>비교 항목</th>
                        <th>기존 직원정보 (원장)</th>
                        <th>변경 근로계약서</th>
                        <th>반영 대상</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.items.map((item) => {
                        const checked = selected.includes(item.key)
                        return (
                          <tr
                            key={item.key}
                            onClick={() => toggle(item.key, !checked)}
                            style={{ cursor: 'pointer' }}
                          >
                            <td onClick={(e) => e.stopPropagation()}>
                              <input
                                aria-label={`${item.label} 반영 선택`}
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => toggle(item.key, e.target.checked)}
                              />
                            </td>
                            <td>
                              <strong>{item.label}</strong>
                            </td>
                            <td>{item.beforeDisplay}</td>
                            <td>
                              <strong>{item.afterDisplay}</strong>
                            </td>
                            <td>{item.targets}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </ScrollTable>

                <label>
                  승인 메모 · 반영 사유
                  <Input
                    required
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="예: 2026년 하반기 근로조건 변경 합의 및 계약 승인 반영"
                  />
                </label>
              </>
            )}
          </div>
        )}

        <div className="modalActions">
          <Button type="button" onClick={onClose}>
            닫기
          </Button>
          {!!preview?.items.length && (
            <Button
              type="button"
              className="primary"
              disabled={busy || selected.length === 0 || !note.trim()}
              onClick={() => void handleApprove()}
            >
              선택 {selected.length}건 승인 및 반영
            </Button>
          )}
        </div>
      </div>
    </Modal>
  )
}

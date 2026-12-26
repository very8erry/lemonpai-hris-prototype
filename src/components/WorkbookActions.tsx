import {useEffect, useRef, useState, type ReactNode} from 'react'
import {Upload} from 'lucide-react'
import {DownloadActions} from './DownloadActions'
import {readTable} from '../modules/attendance/attendanceFiles'

type WorkbookProps = {
  name: string
  headers: string[]
  rows: unknown[][]
  sampleRows?: unknown[][]
  onImport: (rows: Record<string, unknown>[]) => Promise<void>
  label?: string
  uploadDisabled?: boolean
  onImportBusy?: (busy: boolean) => void
  children?: ReactNode
}

export function WorkbookActions({name, headers, rows, sampleRows, onImport, label='목록 다운로드', uploadDisabled, onImportBusy, children}: WorkbookProps) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const generation = useRef(0)
  // 잠금 또는 화면 이동 전에 읽기 시작한 파일로 새 편집 세션을 덮어쓰지 않는다.
  useEffect(() => () => {
    if (uploadDisabled !== undefined) generation.current++
  }, [uploadDisabled])

  async function upload(file: File) {
    if (busy || uploadDisabled) return
    const started = generation.current
    setBusy(true)
    onImportBusy?.(true)
    setMessage('')
    try {
      const data = await readTable(file)
      if (generation.current !== started) return
      await onImport(data)
      setMessage('파일을 반영했습니다.')
    } catch (error) {
      setMessage((error as Error).message)
    } finally {
      setBusy(false)
      onImportBusy?.(false)
    }
  }

  return <>
    <div className="workbookActions">
      <DownloadActions name={name} headers={headers} rows={rows} label={label} sampleRows={sampleRows}/>
      <label className="fileButton" aria-disabled={uploadDisabled || busy || undefined}>
        <Upload size={15}/>파일 업로드
        <input aria-label={name+' 파일 업로드'} type="file" disabled={busy || uploadDisabled} accept=".xlsx,.xls,.csv,.json"
          onChange={e => {
            const file = e.target.files?.[0]
            e.currentTarget.value = ''
            if (file) void upload(file)
          }}/>
      </label>
      {children}
    </div>
    {message && <p role="status">{message}</p>}
  </>
}

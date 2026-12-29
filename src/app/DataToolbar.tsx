import {backupRows,parseBackupRows} from './backupTable'
import { NativeSelect } from '../components/ui/native-select'
import { Modal } from '../components/ui/modal'
import { Button } from '../components/ui/button'
import { useRef, useState } from 'react'
import type { EmployeeView, DatabaseExport } from '../domain/types'
import type { HrService } from '../modules/core-hr/hrService'
import type { PayrollService } from '../modules/payroll/payrollService'
import { columns, attendanceRows, exportTable, parseAttendance, readTable, downloadBlob, type FileFormat } from '../modules/attendance/attendanceFiles'
export function DataToolbar({attendance,historyReady=true,employees,hr,payroll,onImported,onNotice,onReset}:{attendance:boolean;historyReady?:boolean;employees:EmployeeView[];hr:HrService;payroll:PayrollService;onImported:()=>Promise<void>;onNotice:(s:string)=>void;onReset:()=>Promise<void>}){
  const [format,setFormat]=useState<FileFormat>('xlsx');const [open,setOpen]=useState(false);const [sample,setSample]=useState(false);const [busy,setBusy]=useState(false);const ref=useRef<HTMLInputElement>(null)
  const act=async(fn:()=>Promise<void>)=>{setBusy(true);try{await fn()}catch(e){onNotice((e as Error).message)}finally{setBusy(false)}}
  const output=async(format:FileFormat)=>{
    if(attendance){const rows=await payroll.attendance();let data=attendanceRows(rows,employees);if(sample)data=data.slice(0,3);await exportTable(sample?'근태_입력_샘플':'근태_내보내기',columns,data,format)}
    else {const db=await hr.exportDatabase();if(format==='json')downloadBlob(new Blob([JSON.stringify(db,null,2)],{type:'application/json'}),'인사_전체백업.json');else{const records=backupRows(db);await exportTable('인사_전체백업',['자료종류','번호','자료JSON'],records,format)}}
    setOpen(false);setSample(false);onNotice('파일을 다운로드했습니다.')
  }
  const input=async(file:File)=>{
    if(attendance){const existing=await payroll.attendance();const data=parseAttendance(await readTable(file),employees,existing);if(!window.confirm(`${data.length}건의 근태를 가져오시겠습니까? 해당 월 급여 계산·검증을 다시 진행해야 합니다.`))return;await payroll.saveAttendanceBatch(data,[],data.map(r=>r.editReason).filter(Boolean).join('; ')||'파일 가져오기')}
    else{
      const payload:DatabaseExport=file.name.toLowerCase().endsWith('.json')
        ? JSON.parse(await file.text()) : parseBackupRows(await readTable(file))
      const scope=payload.browserData===undefined
        ? '이전 백업입니다. 연계형 채용과 업무 변동 추적은 현재 자료를 유지합니다.'
        : '연계형 채용과 업무 변동 추적도 교체됩니다. 외부 연결 주소는 복원하지 않으며 로컬 모드로 전환합니다.'
      if(!window.confirm(scope+'\n전체 백업으로 현재 실습 데이터를 교체하시겠습니까?'))return
      await hr.importDatabase(payload)
    }
    await onImported();onNotice('데이터 가져오기를 완료했습니다.')
  }
  const exportDisabled=busy||(!attendance&&!historyReady)
  return <div className="toolbar">{!attendance&&<Button disabled={exportDisabled} title={!historyReady?'과거 이력 동기화가 완료된 뒤 전체 백업을 내보낼 수 있습니다.':undefined} onClick={()=>{setSample(false);setOpen(true)}}>전체 백업 내보내기</Button>}<Button disabled={busy} onClick={()=>ref.current?.click()}>{attendance?'근태 업로드':'전체 백업 가져오기'}</Button>{attendance&&<Button disabled={busy} onClick={()=>{setSample(true);setOpen(true)}}>샘플데이터 다운받기</Button>}<Button className="dangerGhost" onClick={()=>void act(onReset)}>교육환경 초기화</Button><input ref={ref} hidden type="file" accept=".csv,.xlsx,.json" onChange={e=>{const f=e.target.files?.[0];if(f)void act(()=>input(f));e.currentTarget.value=''}}/>{open&&<Modal onClose={()=>setOpen(false)} className="modalBackdrop"><div className="modal" aria-label={sample?'근태 입력 샘플':'내보내기 형식 선택'}><div className="modalHead"><h3>{sample?'근태 입력 샘플':'내보내기 형식 선택'}</h3><Button onClick={()=>setOpen(false)}>×</Button></div><p>{attendance?'같은 한글 열 양식으로 값을 수정해 다시 가져올 수 있습니다.':'인사·급여, 로컬 및 연계형 채용, 업무 변동 추적 자료를 포함합니다. 추적용 외부 연결 주소와 접속 설정은 제외합니다. 대용량 자료는 JSON을 권장합니다.'}</p><label>파일 형식<NativeSelect value={format} onChange={e=>setFormat(e.target.value as FileFormat)}><option value="xlsx">엑셀 (.xlsx)</option><option value="csv">CSV (.csv)</option><option value="json">JSON (.json)</option></NativeSelect></label><div className="modalActions"><Button disabled={busy} onClick={()=>void act(()=>output(format))}>다운로드</Button></div></div></Modal>}</div>
}

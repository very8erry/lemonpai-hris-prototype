import {useState} from 'react'
import {Paperclip,FileCheck2} from 'lucide-react'
import {Modal} from '../../components/ui/modal'
import {Button} from '../../components/ui/button'
import {storeFile} from '../../domain/attachments'
import type {RetirementSettlement} from '../../domain/types'
import {documentType,type Resignation} from './resignation'

import {nextCalendarDay} from './filingWorksheet'
export function ResignationCell({row,person,file,save}:{row:Pick<RetirementSettlement,'employmentId'|'terminationDate'>;person:string;
 file?:Resignation['file'];save:(record:Resignation)=>Promise<void>}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const [selected,select]=useState<File>()
 function close(){if(!busy){setOpen(false);select(undefined);setError('')}}
 async function submit(){
  if(!selected||busy)return
  setBusy(true);setError('')
  try{
   if(!selected.size||selected.size>10*1024*1024)throw new Error('비어 있지 않은 10MB 이하 파일을 선택하세요.')
   const type=documentType(selected.name)
   const stored=await storeFile(new File([selected],selected.name,{type}))
   await save({employmentId:row.employmentId,terminationDate:row.terminationDate,file:stored})
   select(undefined);setOpen(false)
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 return <div onClick={e=>e.stopPropagation()}>
  <Button variant="outline" aria-label={person+(file?' 사직서 확인':' 사직서 첨부')} onClick={()=>setOpen(true)}>
   {file?<FileCheck2/>:<Paperclip/>}{file?'확인':'첨부'}
  </Button>
  {open&&<Modal className="modalBackdrop" onClose={close}>
   <div role="dialog" aria-label="사직서" aria-modal="true" className="modal resignationDialog">
    <h3>사직서</h3>
    <p>{person} · 마지막 근무일 {row.terminationDate} · 사직일 {nextCalendarDay(row.terminationDate)}</p>
    {file?<section>
     <strong>{file.name}</strong>
     <p>{new Date(file.uploadedAt).toLocaleString('ko-KR')} 등록 · <a href={file.dataUrl} download={file.name}>원본 다운로드</a></p>
     {file.type.startsWith('image/')?<img src={file.dataUrl} alt="사직서 미리보기"/>:
      file.type==='application/pdf'?<iframe title="사직서 미리보기" src={file.dataUrl}/>:null}
    </section>:<p>등록된 사직서가 없습니다.</p>}
    <label>{file?'교체할 사직서':'사직서 첨부'} · 최대 10MB
     <input type="file" accept=".pdf,.jpg,.jpeg,.png,.hwp,.hwpx,.doc,.docx" disabled={busy}
      onChange={e=>{select(e.target.files?.[0]);setError('')}}/>
     <small>PDF · JPG · PNG · HWP · HWPX · DOC · DOCX</small>
    </label>
    {file&&selected&&<p>교체하면 이전 파일은 보관되지 않습니다.</p>}
    {error&&<p role="alert">{error}</p>}
    <div className="toolbar"><Button disabled={busy} onClick={close}>닫기</Button>
     <Button disabled={busy||!selected} onClick={()=>void submit()}>{file?'사직서 교체':'사직서 저장'}</Button></div>
   </div>
  </Modal>}
 </div>
}

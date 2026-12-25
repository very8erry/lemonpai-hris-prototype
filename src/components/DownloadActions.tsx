import {Download,FileDown} from 'lucide-react'
import { NativeSelect } from './ui/native-select'
import { Modal } from './ui/modal'
import { Button } from './ui/button'
import {useState} from 'react'
import {exportTable,type FileFormat} from '../modules/attendance/attendanceFiles'
export function DownloadActions({name,headers,rows,label='목록 다운로드',disabled=false,hideSample=false}:{name:string;headers:string[];rows:unknown[][];label?:string;disabled?:boolean;hideSample?:boolean}){
 const [open,setOpen]=useState(false),[sample,setSample]=useState(false),[format,setFormat]=useState<FileFormat>('xlsx'),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 return <><Button type="button" disabled={disabled} onClick={()=>{setSample(false);setOpen(true)}}><Download size={15}/>{label}</Button>{!hideSample&&<Button type="button" disabled={disabled} onClick={()=>{setSample(true);setOpen(true)}}><FileDown size={15}/>샘플 다운로드</Button>}{open&&<Modal onClose={()=>setOpen(false)} className="modalBackdrop"><div className="modal" role="dialog" aria-modal="true" aria-label="다운로드 형식 선택"><div className="modalHead"><h3>{sample?'샘플':'목록'} 다운로드</h3><Button type="button" onClick={()=>setOpen(false)}>×</Button></div><label>파일 형식<NativeSelect value={format} onChange={e=>setFormat(e.target.value as FileFormat)}><option value="xlsx">엑셀 (.xlsx)</option><option value="csv">CSV (.csv)</option><option value="json">JSON (.json)</option></NativeSelect></label>{sample&&<p>현재 목록의 첫 3건을 같은 양식으로 내려받습니다.</p>}{error&&<p role="alert">{error}</p>}<div className="modalActions"><Button type="button" onClick={()=>setOpen(false)}>취소</Button><Button type="button" className="primary" disabled={busy} onClick={()=>{setBusy(true);setError('');void exportTable(sample?name+'_샘플':name,headers,sample?rows.slice(0,3):rows,format).then(()=>setOpen(false)).catch(e=>setError(e.message)).finally(()=>setBusy(false))}}>다운로드</Button></div></div></Modal>}</>
}

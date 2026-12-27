import type {StoredFile} from '../../domain/attachments'
import type {Employment} from '../../domain/types'

export type Resignation={reason?:string;employmentId:string;terminationDate:string;file:StoredFile}
export const resignationPrefix='resignation/'
export const resignationKey=(r:Pick<Resignation,'employmentId'|'terminationDate'>)=>
 resignationPrefix+encodeURIComponent(r.employmentId)+'/'+r.terminationDate
export const documentTypes:Record<string,string>={
 pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',
 hwp:'application/octet-stream',hwpx:'application/octet-stream',doc:'application/octet-stream',docx:'application/octet-stream'
}
export function documentType(name:string){
 const ext=name.split('.').pop()?.toLowerCase()??''
 if(!name.includes('.')||!Object.hasOwn(documentTypes,ext))throw new Error('PDF, PNG, JPG, HWP, HWPX, DOC, DOCX 파일을 선택하세요.')
 return documentTypes[ext]
}
export function validateResignation(r:Resignation,employment?:Employment,restore=false){
 if(!employment||employment.id!==r.employmentId||!/^\d{4}-\d{2}-\d{2}$/.test(r.terminationDate)||
    (!restore&&employment.terminationDate!==r.terminationDate))
  throw new Error('직원과 퇴직일이 일치하지 않습니다. 퇴직정산을 다시 열어 주세요.')
 const f=r.file
 if(typeof f.id!=='string'||!f.id||!Number.isFinite(Date.parse(f.uploadedAt))||!f.size||f.size>10*1024*1024||f.type!==documentType(f.name)||!f.dataUrl.startsWith('data:'+f.type+';base64,'))
  throw new Error('사직서 형식이나 용량을 확인하세요.')
 const data=atob(f.dataUrl.slice(f.dataUrl.indexOf(',')+1))
 if(data.length!==f.size||f.type==='application/pdf'&&!data.startsWith('%PDF-')||
   f.type==='image/png'&&!data.startsWith('\x89PNG\r\n\x1a\n')||
   f.type==='image/jpeg'&&!data.startsWith('\xff\xd8\xff'))throw new Error('사직서 파일 내용과 확장자를 확인하세요.')
}

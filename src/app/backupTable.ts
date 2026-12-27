import type {DatabaseExport} from '../domain/types'

// Split large JSON strings below Excel's cell limit. Each chunk is JSON-quoted for CSV too.
const limit=14000
export function backupRows(db:DatabaseExport):unknown[][] {
  const records:unknown[][]=[['백업정보','metadata',JSON.stringify({
    emptyLists:Object.entries(db.data).filter(([,v])=>Array.isArray(v)&&!v.length).map(([k])=>k),
    schemaVersion:db.schemaVersion,exportedAt:db.exportedAt,browserDataVersion:db.browserData?.version,
  })]]
  function append(key:string,id:string,value:unknown) {
    const json=JSON.stringify(value)
    if(json.length<=30000) {
      records.push([key,id,json])
      return
    }
    const parts=Math.ceil(json.length/limit)
    for(let i=0;i<parts;i++) {
      records.push(['분할자료',i,JSON.stringify({key,parts,chunk:json.slice(i*limit,(i+1)*limit)})])
    }
  }
  if(db.browserData)append('브라우저자료','browserData',db.browserData)
  for(const [key,values] of Object.entries(db.data)){
    for(const row of Array.isArray(values)?values:[values])append(key,row.id,row)
  }
  return records
}

export function parseBackupRows(rows:Record<string,unknown>[]):DatabaseExport {
  const meta=rows.find(r=>r['자료종류']==='백업정보')
  if(!meta)throw new Error('전체 백업 형식이 아닙니다. 근태 파일은 근태 화면에서 가져오세요.')
  const {schemaVersion,exportedAt,browserDataVersion,emptyLists=[]}=JSON.parse(String(meta['자료JSON']))
  const data:Record<string,unknown>=Object.create(null)
  let browserData:DatabaseExport['browserData']
  let pending:{key:string;parts:number;chunks:string[]}|undefined
  const broken=()=>new Error('분할 백업 자료가 누락되었거나 순서가 다릅니다.')
  for(const r of rows){
    let key=String(r['자료종류'])
    if(key==='백업정보')continue
    let item=JSON.parse(String(r['자료JSON']))
    if(key==='분할자료'){
      const part=Number(r['번호'])
      pending??={key:item.key,parts:item.parts,chunks:[]}
      if(!Number.isInteger(item.parts)||item.parts<1||typeof item.chunk!=='string'||
        typeof item.key!=='string'||pending.key!==item.key||pending.parts!==item.parts||
        pending.chunks.length!==part)throw broken()
      pending.chunks.push(item.chunk)
      if(pending.chunks.length<pending.parts)continue
      key=pending.key
      item=JSON.parse(pending.chunks.join(''))
      pending=undefined
    }else if(pending)throw broken()
    if(key==='브라우저자료'){
      if(browserData!==undefined)throw broken()
      browserData=item
    }else if(key==='company'||key==='employmentLetters')data[key]=item
    else {
      const list=data[key]??=[]
      if(!Array.isArray(list))throw broken()
      list.push(item)
    }
  }
  if(!Array.isArray(emptyLists))throw broken()
  for(const key of emptyLists){
    if(typeof key!=='string'||key in data||key==='company'||key==='employmentLetters')throw broken()
    data[key]=[]
  }
  if(pending || browserDataVersion!==browserData?.version)throw broken()
  return {schemaVersion,exportedAt,data,browserData} as unknown as DatabaseExport
}

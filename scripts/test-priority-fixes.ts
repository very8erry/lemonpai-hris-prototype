import assert from 'node:assert/strict'
import ExcelJS from 'exceljs'
import {payrollSummary,summaryTotal} from '../src/modules/payroll/UnifiedPayroll'
import {captureBrowserBackup,restoreBrowserBackup} from '../src/modules/core-hr/browserBackup'
import {backupRows,parseBackupRows} from '../src/app/backupTable'
import {csvEncode,readTable} from '../src/modules/attendance/attendanceFiles'
import {TRACKER_STORAGE_KEY} from '../src/modules/operations/regulatoryTracker'
import {ATS_STORAGE_KEY} from '../src/modules/recruiting/enterpriseAtsData'
import {HrService} from '../src/modules/core-hr/hrService'

const daily={dailyWorkerId:'D',workDate:'2026-12-02',grossPay:250000,netPay:244780,incomeTax:2700,localIncomeTax:270,employmentInsurance:2250}
const records=[daily,{...daily,workDate:'2026-11-08'}]
const before=JSON.stringify(records)
const rows=await payrollSummary({
  runs:async()=>['a','b'].map(id=>({period:'2026-11',id})),
  results:async(id:string)=>[{employmentId:id,grossPay:10000,employmentInsurance:90,totalDeductions:90,netPay:9910}],
  dailyWorkRecords:async()=>records,
} as any)
assert.deepEqual(rows.map(r=>[r.period,r.daily,r.employment,r.ded,r.net]),[
  ['2026-11',250000,2430,5400,264600],['2026-12',250000,2250,5220,244780],
])
assert.equal(summaryTotal(rows).employment,4680)
assert.equal(JSON.stringify(records),before)
console.log('PASS daily-only and mixed months, insurance, deductions and unchanged input')

const values=new Map<string,string>()
const storage={
  getItem:(k:string)=>values.get(k)??null,
  setItem:(k:string,v:string)=>values.set(k,v),
  removeItem:(k:string)=>values.delete(k),
} as unknown as Storage
const snap=captureBrowserBackup(storage)
snap.enterpriseAts.candidates[0].name='ATS test'
snap.tracker.notices[0].reviewNote='가, "test"'.repeat(6000)
storage.setItem(ATS_STORAGE_KEY,JSON.stringify(snap.enterpriseAts))
storage.setItem(TRACKER_STORAGE_KEY,JSON.stringify({...snap.tracker,config:{...snap.tracker.config,bridgeUrl:'device-only'}}))
const db={schemaVersion:1,exportedAt:'2026-12-27',browserData:captureBrowserBackup(storage),
  data:{company:{id:'t'},employmentLetters:{letters:[]},welfareCases:[],persons:[{id:'1',note:'가'.repeat(50000)}]}}
assert.ok(!JSON.stringify(db).includes('device-only'))
const matrix=[['자료종류','번호','자료JSON'],...backupRows(db as any)]
const book=new ExcelJS.Workbook()
book.addWorksheet('test').addRows(matrix)
for(const file of [new File([csvEncode(matrix)],'test.csv'),new File([await book.xlsx.writeBuffer() as BlobPart],'test.xlsx')]){
  const parsed=await readTable(file)
  assert.deepEqual(JSON.parse(JSON.stringify(parseBackupRows(parsed))),JSON.parse(JSON.stringify(db)))
  parsed.splice(2,1)
  assert.throws(()=>parseBackupRows(parsed))
}
console.log('PASS CSV/XLSX long records, device exclusions and missing chunk detection')
const original=[...values]
const fail=async()=>{throw Error('db failure')}
await assert.rejects(restoreBrowserBackup(storage,snap,fail),/db failure/)
assert.deepEqual([...values],original)
await assert.rejects(restoreBrowserBackup(storage,{...snap,version:3} as any,fail),/형식/)
assert.deepEqual([...values],original)
values.clear()
const broken={...storage,setItem:(k:string,v:string)=>{
  if(k===TRACKER_STORAGE_KEY)throw Error('quota')
  storage.setItem(k,v)
}} as Storage
await assert.rejects(restoreBrowserBackup(broken,snap,fail),/quota/)
assert.equal(values.size,0)
await restoreBrowserBackup(storage,JSON.parse(JSON.stringify(snap)),async()=>{})
assert.deepEqual(captureBrowserBackup(storage),snap)
let imported=false
await new HrService({importDatabase:async()=>{imported=true}} as any).importDatabase({data:db.data} as any)
assert.ok(imported)
console.log('PASS JSON restore, legacy DB path, validation, quota and database failure rollback')

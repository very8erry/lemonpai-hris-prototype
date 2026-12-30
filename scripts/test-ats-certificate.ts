import assert from 'node:assert/strict'
import { parseQualification } from '../src/modules/recruiting/certificate'

assert.deepEqual(parseQualification('자격증명 : 데이터 실무\n발급 기관: 가상교육원\n자격증 번호: DEMO-123\n취득일: 2026년 10월 7일'), {
  name: '데이터 실무', issuer: '가상교육원', number: 'DEMO-123', acquired: '2026-10-07',
})
assert.deepEqual(parseQualification('시험등록번호: ABC-123\n등록번호: 1234\n발급일: 2026.10.07\n취득일: 2026.2.30'), {
  name: '', issuer: '', number: '', acquired: '',
})
assert.throws(() => parseQualification('자격번호: ABC123\n자격번호: DEF456'), /서로 다른 값/)
assert.equal(parseQualification('Certificate No.: AB-123').number, 'AB-123')

/// <reference types="vite/client" />
export interface Qualification {
  name: string
  issuer: string
  number: string
  acquired: string
}
export interface Certificate extends Qualification {
  id: string
  review?: { result: '일치' | '불일치'; at: string }
}
export const blank: Qualification = { name: '', issuer: '', number: '', acquired: '' }

const labels = {
  name: ['자격증명', '자격종목', '자격명', '종목및등급', '종목명', '종목', 'qualification', 'certificatename'],
  issuer: ['발급기관명', '발급기관', '시행기관', '발행기관', '발급처', 'issuer', 'issuedby'],
  number: ['자격증등록번호', '자격등록번호', '자격증번호', '자격번호', 'certificatenumber', 'certificateno.'],
  acquired: ['자격취득일자', '자격취득일', '취득일자', '취득일', '합격연월일', 'dateobtained'],
}

// Deliberately exclude application numbers, generic registration IDs and issue dates.
export function parseQualification(text: string): Qualification {
  const result = { ...blank }
  for (const field of Object.keys(labels) as (keyof Qualification)[]) {
    const values = new Set<string>()
    for (const line of text.normalize('NFKC').split(/\r?\n/)) {
      const match = line.trim().match(/^([^:：\t]+?)\s*[:：\t]\s*(.+)$/) ??
        line.trim().match(/^(\S+)\s+(.+)$/)
      if (!match || !labels[field].includes(match[1].replace(/\s/g, '').toLowerCase())) continue
      const value = match[2].trim()
      if (value.length > 100 || /[:：\t]|[0-9]{6}\s*-?\s*[1-8][0-9]{6}/.test(value)) continue
      values.add(value)
    }
    if (values.size > 1) throw new Error('서로 다른 값이 있습니다. 자격증 한 건씩 입력해 주세요.')
    const value = [...values][0]
    if (!value) continue
    if (field === 'acquired') {
      const date = value.match(/^(\d{4})\s*[년./-]\s*(\d{1,2})\s*[월./-]\s*(\d{1,2})\s*[일.]?$/)
      if (date) {
        const iso = [date[1],date[2].padStart(2,'0'),date[3].padStart(2,'0')].join('-')
        if (Number.isFinite(Date.parse(iso)) && new Date(iso).toISOString().startsWith(iso)) result.acquired = iso
      }
    } else if (field === 'number') {
      if (/^[\w./-]{3,60}$/.test(value)) result.number = value
    } else result[field] = value
  }
  return result
}

export async function readQualification(file: File) {
  if (file.size > 10 * 1024 * 1024) throw new Error('10MB 이하의 PDF를 선택해 주세요.')
  const data = new Uint8Array(await file.arrayBuffer())
  if (String.fromCharCode(...data.slice(0,5)) !== '%PDF-') throw new Error('PDF 형식을 확인해 주세요.')
  const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs')
  pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default
  const task = pdf.getDocument({ data, useWorkerFetch: false })
  try {
    const doc = await task.promise
    if (doc.numPages > 5) throw new Error('5쪽 이하의 자격증 한 건만 선택해 주세요.')
    const lines: string[] = []
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n)
      const { items } = await page.getTextContent()
      let line = '', y = NaN
      for (const item of items) {
        if (!('str' in item)) continue
        if (Math.abs(item.transform[5] - y) > 3) { lines.push(line); line = '' }
        y = item.transform[5]
        line += item.str
        if (item.hasEOL) { lines.push(line); line = '' }
      }
      lines.push(line)
    }
    return parseQualification(lines.join('\n'))
  } finally { await task.destroy() }
}

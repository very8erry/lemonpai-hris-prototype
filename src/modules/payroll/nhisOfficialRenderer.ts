import templateBundle from './nhisOfficialTemplates.json'
import type { CompanyInfo } from './companyInfo'
import type { EdiRow } from './ediFiling'
import type { NhisFormDraftState } from './nhisWebForms'

export type OfficialTemplateKey = keyof typeof templateBundle.templates

function escAttr(v: unknown): string {
  return String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function fmtDateDot(v: unknown): string {
  const s = String(v ?? '').replace(/[^\d]/g, '')
  if (s.length === 8) return `${s.slice(0, 4)}.${s.slice(4, 6)}.${s.slice(6, 8)}`
  return String(v ?? '')
}

function fmtComma(v: unknown): string {
  const raw = String(v ?? '').replace(/[^\d-]/g, '')
  if (!raw || Number.isNaN(Number(raw))) return String(v ?? '')
  return Number(raw).toLocaleString('ko-KR')
}

function setInputById(html: string, id: string, value: string): string {
  if (!value) return html
  const re = new RegExp(`(<input\\b[^>]*\\bid="${id}"[^>]*?)(/?>)`, 'i')
  return html.replace(re, (_m, head: string, tail: string) => {
    const cleaned = head.replace(/\s+value="[^"]*"/i, '')
    return `${cleaned} value="${escAttr(value)}"${tail}`
  })
}

function setCheckedById(html: string, id: string, checked: boolean): string {
  if (!checked) return html
  const re = new RegExp(`(<input\\b[^>]*\\bid="${id}"[^>]*?)(/?>)`, 'i')
  return html.replace(re, (_m, head: string, tail: string) => {
    if (/\bchecked\b/i.test(head)) return `${head}${tail}`
    return `${head} checked${tail}`
  })
}

function setNthInputByClass(html: string, cls: string, index: number, value: string): string {
  if (!value) return html
  let count = 0
  const re = new RegExp(`<input\\b[^>]*\\bclass="[^"]*\\b${cls}\\b[^"]*"[^>]*?/?>`, 'gi')
  return html.replace(re, (tag) => {
    if (count++ !== index) return tag
    if (/\btype="(?:checkbox|radio)"/i.test(tag)) {
      if (/\bchecked\b/i.test(tag)) return tag
      return tag.replace(/(\/?>)$/, ' checked$1')
    }
    const cleaned = tag.replace(/\s+value="[^"]*"/i, '')
    return cleaned.replace(/(\/?>)$/, ` value="${escAttr(value)}"$1`)
  })
}

function setNthSelectByClass(html: string, cls: string, index: number, value: string): string {
  if (!value) return html
  const code = value.trim().split(/[\s(-]/)[0]
  let count = 0
  // Match optional preceding <a class="sel_result..."></a> + <select ... class="... cls ...">...</select>
  const re = new RegExp(
    `((?:<a\\b[^>]*class="[^"]*sel_result[^"]*"[^>]*>)[\\s\\S]*?<\\/a>\\s*)?(<select\\b[^>]*class="[^"]*\\b${cls}\\b[^"]*"[^>]*>[\\s\\S]*?<\\/select>)`,
    'gi',
  )
  return html.replace(re, (full, anchor: string | undefined, selectHtml: string) => {
    if (count++ !== index) return full
    let matchedCode = ''
    const updatedSelect = selectHtml.replace(
      /<option\b([^>]*)>([\s\S]*?)<\/option>/gi,
      (optFull, attrs: string, label: string) => {
        const valM = attrs.match(/value="([^"]*)"/i)
        const optVal = valM ? valM[1].trim() : ''
        const isHit =
          (optVal && (optVal === code || optVal === value.trim())) ||
          label.trim().includes(value.trim())
        if (isHit && !matchedCode) {
          matchedCode = optVal || code
          if (/\bselected\b/i.test(attrs)) return optFull
          return `<option${attrs} selected>${label}</option>`
        }
        return optFull
      },
    )
    const displayVal = matchedCode || code
    const updatedAnchor = anchor
      ? anchor.replace(/(<a\b[^>]*>)[\s\S]*?(<\/a>)/i, `$1${escAttr(displayVal)}$2`)
      : ''
    return `${updatedAnchor}${updatedSelect}`
  })
}

function chunkArray<T>(items: T[], size: number): T[][] {
  if (!items.length) return [[]]
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

function scopePageIds(html: string, pageIndex: number): string {
  if (pageIndex === 0) return html
  const prefix = `p${pageIndex + 1}_`
  return html
    .replace(/\bid="([^"]+)"/gi, (_m, id: string) => `id="${prefix}${id}"`)
    .replace(/\bfor="([^"]+)"/gi, (_m, id: string) => `for="${prefix}${id}"`)
}

function wrapOfficialDocument(input: {
  key: OfficialTemplateKey
  filledFormHtml?: string
  pages?: string[]
  totalRowCount?: number
  includeToolbar?: boolean
  noteText?: string
}): string {
  const tpl = templateBundle.templates[input.key]
  const orient = tpl.orientation
  const isWide = orient === 'landscape'
  const pages = input.pages && input.pages.length > 0 ? input.pages : [input.filledFormHtml ?? '']
  const multiPage = pages.length > 1
  const summarySuffix = multiPage
    ? ` · 총 ${input.totalRowCount ?? 0}건 (${pages.length}페이지 자동 분할 · 인쇄 시 별지 분리)`
    : ''
  const toolbarHtml =
    input.includeToolbar !== false
      ? `<div class="nhis-toolbar no-print">
  <div class="nhis-toolbar-info">
    <strong>${escAttr(tpl.title)}</strong>
    <span>공단 공식 서식 원본 레이아웃 · 각 입력란을 클릭해 직접 수정·보완 후 인쇄(PDF 저장)할 수 있습니다.${escAttr(summarySuffix)}</span>
  </div>
  <div class="nhis-toolbar-actions">
    <button type="button" class="nhis-btn primary" onclick="window.print()">인쇄 / PDF 저장</button>
    <button type="button" class="nhis-btn" onclick="if(confirm('입력 내용을 모두 지우시겠습니까?')){document.getElementById('officialForm').reset();document.querySelectorAll('.sel_result,.sel_result2,.sel_result3,.sel_result4').forEach(a=>a.textContent='');}">입력 초기화</button>
  </div>
</div>`
      : ''

  const pagesHtml = pages
    .map(
      (pageHtml, idx) =>
        `<div class="nhis-sheet nhis-sheet-page" data-page="${idx + 1}">${
          multiPage
            ? `<div class="nhis-page-badge">별지 ${idx + 1} / ${pages.length}쪽</div>`
            : ''
        }${pageHtml}</div>`,
    )
    .join('\n')

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escAttr(tpl.title)}</title>
<style>
${templateBundle.commonCss}
${tpl.css}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: #f1f5f9;
  color: #111;
  font-family: "Malgun Gothic", "맑은 고딕", "Apple SD Gothic Neo", sans-serif;
  width: auto !important;
  height: auto !important;
}
.nhis-toolbar {
  position: sticky;
  top: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 18px;
  background: #0f172a;
  color: #f8fafc;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.15);
}
.nhis-toolbar-info { display: flex; flex-direction: column; gap: 2px; }
.nhis-toolbar-info strong { font-size: 13.5px; }
.nhis-toolbar-info span { font-size: 11.5px; color: #cbd5e1; }
.nhis-toolbar-actions { display: flex; gap: 8px; }
.nhis-btn {
  border: 1px solid #475569;
  background: #1e293b;
  color: #f8fafc;
  border-radius: 6px;
  padding: 6px 13px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.nhis-btn.primary { background: #2563eb; border-color: #2563eb; }
.nhis-btn:hover { filter: brightness(1.08); }
.nhis-sheet-wrap {
  padding: 14px;
  overflow-x: auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.nhis-sheet {
  position: relative;
  background: #fff;
  margin: 0 auto;
  padding: 18px 20px 24px;
  width: ${isWide ? '1144px' : '1140px'};
  max-width: none;
  box-shadow: 0 2px 12px rgba(15, 23, 42, 0.08);
  border: 1px solid #cbd5e1;
}
.nhis-page-badge {
  display: inline-block;
  margin-bottom: 8px;
  padding: 2px 8px;
  border-radius: 999px;
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  color: #1d4ed8;
  font-size: 11px;
  font-weight: 700;
}
.nhis-sheet input[type="text"],
.nhis-sheet input[type="date"],
.nhis-sheet input[type="number"],
.nhis-sheet select {
  font-family: inherit;
  font-size: 9pt;
  color: #0f172a;
}
.nhis-sheet input[type="text"]:hover,
.nhis-sheet select:hover {
  background: rgba(37, 99, 235, 0.06);
}
.nhis-sheet input[type="text"]:focus,
.nhis-sheet select:focus {
  outline: 1.5px solid #2563eb;
  background: #eff6ff;
}
.nhis-sheet a.sel_result,
.nhis-sheet a.sel_result2,
.nhis-sheet a.sel_result3,
.nhis-sheet a.sel_result4 {
  color: #111;
  font-weight: 600;
  text-decoration: none;
}
@page {
  size: A4 ${orient};
  margin: 7mm;
}
@media print {
  .no-print { display: none !important; }
  html, body { background: #fff !important; }
  .nhis-sheet-wrap { padding: 0 !important; overflow: visible !important; display: block !important; }
  .nhis-sheet {
    box-shadow: none !important;
    border: none !important;
    padding: 0 !important;
    width: 100% !important;
    zoom: ${isWide ? '0.92' : '0.67'};
  }
  .nhis-sheet-page + .nhis-sheet-page {
    break-before: page;
    page-break-before: always;
  }
  .nhis-page-badge {
    background: transparent !important;
    border: none !important;
    color: #475569 !important;
    padding: 0 !important;
    margin-bottom: 4px !important;
  }
  .nhis-sheet table { width: 1100px !important; }
  .nhis-sheet select.select_box,
  .nhis-sheet select.select_box2,
  .nhis-sheet select.select_box3 {
    display: none !important;
  }
  .nhis-sheet input[type="text"] {
    background: transparent !important;
    outline: none !important;
  }
}
</style>
</head>
<body>
${toolbarHtml}
<div class="nhis-sheet-wrap">
  <form id="officialForm" autocomplete="off">
    ${pagesHtml}
  </form>
</div>
<script>
(function () {
  function syncSelect(sel) {
    var td = sel.closest('td, th');
    if (!td) return;
    var anchor = td.querySelector('a.sel_result, a.sel_result2, a.sel_result3, a.sel_result4');
    if (anchor) anchor.textContent = sel.value || '';
  }
  document.querySelectorAll('select').forEach(function (sel) {
    if (sel.value) syncSelect(sel);
    sel.addEventListener('change', function () { syncSelect(sel); });
  });
})();
</script>
</body>
</html>`
}

export function renderOfficialEdiHtml(input: {
  kind: 'ACQUISITION' | 'LOSS'
  companyInfo: CompanyInfo
  ediRows: EdiRow[]
  today: string
  includeToolbar?: boolean
}): string {
  const { kind, companyInfo, ediRows, today, includeToolbar } = input
  const [y = '2026', m = '12', d = '26'] = today.split('-')
  const postal = companyInfo.address?.match(/\b(\d{5})\b/)?.[1] ?? ''
  const activeRows = ediRows.filter((r) => String(r.c1 ?? '').trim())
  const rowChunks = chunkArray(activeRows, 4)
  const pages = rowChunks.map((chunk, pageIndex) => {
    let html = templateBundle.templates[kind].html
    const flags = String(chunk[0]?.c0 || activeRows[0]?.c0 || 'YYYY')

    if (kind === 'ACQUISITION') {
      html = setCheckedById(html, 'a01', flags[0] !== 'N')
      html = setCheckedById(html, 'a02', flags[1] !== 'N')
      html = setCheckedById(html, 'a03', flags[2] !== 'N')
      html = setCheckedById(html, 'a04', flags[3] !== 'N')
      html = setInputById(html, 'b03', companyInfo.managementNumber)
      html = setInputById(html, 'b04', companyInfo.name)
      html = setInputById(html, 'b05', companyInfo.name)
      html = setInputById(html, 'b07', companyInfo.address)
      html = setInputById(html, 'b08', postal)
      html = setInputById(html, 'b09', companyInfo.telephone)

      chunk.forEach((r, idx) => {
        const f = String(r.c0 || 'YYYY')
        const num = idx + 1
        const pad = String(num).padStart(2, '0')
        html = setNthInputByClass(html, 'put01', idx, String(r.c1 ?? ''))
        html = setNthInputByClass(html, 'put02', idx, String(r.c2 ?? ''))
        html = setNthInputByClass(html, 'put03', idx, String(r.c3 ?? ''))
        html = setNthInputByClass(html, 'put04', idx, String(r.c4 ?? ''))
        const repRadioId = r.c5 === '1' ? `put05_0${idx * 2 + 1}` : `put05_0${idx * 2 + 2}`
        html = setCheckedById(html, repRadioId, true)
        html = setNthInputByClass(html, 'put07', idx, fmtComma(r.c14 || r.c6 || r.c26 || ''))
        html = setNthInputByClass(html, 'put08', idx, fmtDateDot(r.c9 || r.c16 || r.c21 || ''))
        if (f[0] !== 'N') html = setCheckedById(html, `put09_${pad}`, true)
        if (String(r.c7) === '1') html = setCheckedById(html, `put10_${pad}`, true)
        html = setNthSelectByClass(html, 'put11', idx, String(r.c8 || '01'))
        html = setNthInputByClass(html, 'put12', idx, String(r.c10 ?? ''))
        html = setNthInputByClass(html, 'put13', idx, String(r.c11 ?? ''))
        if (f[1] !== 'N') html = setCheckedById(html, idx === 0 ? 'put14_1' : `put14_${pad}`, true)
        html = setNthSelectByClass(html, 'put15', idx, String(r.c15 || '00'))
        html = setNthInputByClass(html, 'put18', idx, String(r.c17 ?? ''))
        html = setNthInputByClass(html, 'put19', idx, String(r.c19 ?? ''))
        html = setNthInputByClass(html, 'put20', idx, String(r.c20 ?? ''))
        if (f[2] !== 'N') html = setCheckedById(html, idx === 1 ? 'put21_2' : `put21_${pad}`, true)
        if (f[3] !== 'N') {
          const iaiId = idx === 0 ? 'put22_02' : idx === 1 ? 'put22_2' : `put22_${pad}`
          html = setCheckedById(html, iaiId, true)
        }
        const contractRadioId = String(r.c24) === '1' ? `put23_0${idx * 2 + 1}` : `put23_0${idx * 2 + 2}`
        html = setCheckedById(html, contractRadioId, true)
        html = setNthSelectByClass(html, 'put24', idx, String(r.c22 ?? ''))
        html = setNthInputByClass(html, 'put25', idx, String(r.c23 ?? ''))
        html = setNthInputByClass(html, 'put26', idx, String(r.c25 ?? ''))
        html = setNthInputByClass(html, 'put27', idx, String(r.c28 ?? ''))
        html = setNthInputByClass(html, 'put28', idx, String(r.c29 ?? ''))
      })

      html = setInputById(html, 'b15', y)
      html = setInputById(html, 'b16', m)
      html = setInputById(html, 'b17', d)
      html = setInputById(html, 'b19', companyInfo.representative)
    } else {
      html = setCheckedById(html, 'a01', flags[0] !== 'N')
      html = setCheckedById(html, 'a02', flags[1] !== 'N')
      html = setCheckedById(html, 'a03', flags[2] !== 'N')
      html = setCheckedById(html, 'a04', flags[3] !== 'N')
      html = setCheckedById(html, 'b18', flags[2] !== 'N')
      html = setCheckedById(html, 'b19', flags[3] !== 'N')
      html = setInputById(html, 'b03', companyInfo.managementNumber)
      html = setInputById(html, 'b04', companyInfo.name)
      html = setInputById(html, 'b05', companyInfo.telephone)
      html = setInputById(html, 'b07', companyInfo.address)
      html = setInputById(html, 'b08', postal)

      chunk.forEach((r, idx) => {
        const globalNo = pageIndex * 4 + idx + 1
        html = setNthInputByClass(html, 'put01', idx, String(globalNo))
        html = setNthInputByClass(html, 'put02', idx, String(r.c1 ?? ''))
        html = setNthInputByClass(html, 'put03', idx, String(r.c2 ?? ''))
        html = setNthInputByClass(html, 'put04', idx, String(r.c3 ?? ''))
        html = setNthInputByClass(html, 'put05', idx, fmtDateDot(r.c4 || r.c7 || r.c16 || ''))
        html = setNthSelectByClass(html, 'put06', idx, String(r.c5 || '03'))
        if (String(r.c6) === '1') html = setNthInputByClass(html, 'put17', idx, '1')
        html = setNthSelectByClass(html, 'put08', idx, String(r.c8 || '01'))
        html = setNthInputByClass(html, 'put09', idx, fmtComma(r.c9 ?? ''))
        html = setNthInputByClass(html, 'put10', idx, String(r.c10 ?? ''))
        html = setNthInputByClass(html, 'put11', idx, fmtComma(r.c12 ?? ''))
        html = setNthInputByClass(html, 'put12', idx, String(r.c13 ?? ''))
        html = setNthInputByClass(html, 'put14', idx, String(r.c15 ?? ''))
        html = setNthSelectByClass(html, 'put15', idx, String(r.c14 ?? ''))
        html = setNthInputByClass(html, 'put20', idx, fmtComma(r.c17 ?? ''))
        html = setNthInputByClass(html, 'put21', idx, fmtComma(r.c18 ?? ''))
        html = setNthInputByClass(html, 'put22', idx, fmtComma(r.c20 ?? ''))
        html = setNthInputByClass(html, 'put23', idx, fmtComma(r.c21 ?? ''))
      })

      html = setInputById(html, 'b11', y)
      html = setInputById(html, 'b12', m)
      html = setInputById(html, 'b13', d)
      html = setInputById(html, 'b15', companyInfo.representative)
    }

    return scopePageIds(html, pageIndex)
  })

  return wrapOfficialDocument({
    key: kind,
    pages,
    totalRowCount: activeRows.length,
    includeToolbar,
  })
}

export function renderOfficialNhisFormHtml(
  state: NhisFormDraftState,
  options?: { includeToolbar?: boolean },
): string {
  const key = state.formId as OfficialTemplateKey
  const f = state.fields
  const [y = '2026', m = '12', d = '26'] = (state.filingDate || '').split('-')
  let html = templateBundle.templates[key].html

  let pages: string[] | undefined
  let totalRowCount = state.rows.length
  const baseTpl = templateBundle.templates[key].html

  switch (state.formId) {
    case 'ACQUISITION_WITH_DEP': {
      pages = chunkArray(state.rows, 6).map((chunk, pageIndex) => {
        let p = baseTpl
        p = setInputById(p, 'b22', f.subscriberName ?? '')
        p = setInputById(p, 'b23', f.subscriberId ?? '')
        chunk.forEach((r, i) => {
          p = setNthSelectByClass(p, 'put31', i, r['관계'] ?? '')
          p = setNthInputByClass(p, 'put32', i, r['성명'] ?? '')
          p = setNthInputByClass(p, 'put33', i, r['주민(외국인)등록번호'] ?? '')
          p = setNthInputByClass(p, 'put34', i, r['장애인·유공자 종별부호'] ?? '')
          p = setNthInputByClass(p, 'put36', i, fmtDateDot(r['등록일'] ?? ''))
          p = setNthInputByClass(p, 'put37', i, r['외국인 국적'] ?? '')
          p = setNthInputByClass(p, 'put38', i, r['체류자격·체류기간'] ?? '')
        })
        p = setInputById(p, 'b24', y)
        p = setInputById(p, 'b25', m)
        p = setInputById(p, 'b26', d)
        p = setInputById(p, 'b28', state.declarant)
        return scopePageIds(p, pageIndex)
      })
      break
    }
    case 'DEPENDENT': {
      pages = chunkArray(state.rows, 8).map((chunk, pageIndex) => {
        let p = baseTpl
        p = setInputById(p, 'b03', f.managementNumber ?? '')
        p = setInputById(p, 'b04', f.companyName ?? '')
        p = setInputById(p, 'b05', f.telephone ?? '')
        p = setInputById(p, 'b06', f.subscriberName ?? '')
        p = setInputById(p, 'b07', f.subscriberId ?? '')
        p = setInputById(p, 'b08', f.subscriberPhone ?? '')
        chunk.forEach((r, i) => {
          p = setNthSelectByClass(p, 'put01', i, r['⑦ 관계'] ?? '')
          p = setNthInputByClass(p, 'put02', i, r['⑧ 성명'] ?? '')
          p = setNthInputByClass(p, 'put03', i, r['⑨ 주민(외국인)등록번호'] ?? '')
          p = setNthInputByClass(p, 'put04', i, fmtDateDot(r['⑩ 취득(상실)일'] ?? ''))
          p = setNthSelectByClass(p, 'put05', i, r['⑪ 취득(상실)부호'] ?? '')
          p = setNthSelectByClass(p, 'put06', i, r['⑫ 장애인·유공자'] ?? '')
          p = setNthInputByClass(p, 'put09', i, r['⑬ 외국인(국적·체류자격)'] ?? '')
        })
        p = setInputById(p, 'b09', y)
        p = setInputById(p, 'b10', m)
        p = setInputById(p, 'b11', d)
        p = setInputById(p, 'b13', state.declarant)
        return scopePageIds(p, pageIndex)
      })
      break
    }
    case 'WORKPLACE_CHANGE': {
      pages = chunkArray(state.rows, 5).map((chunk, pageIndex) => {
        let p = baseTpl
        p = setInputById(p, 'b03', f.managementNumber ?? '')
        p = setInputById(p, 'b04', f.companyName ?? '')
        p = setInputById(p, 'b05', f.telephone ?? '')
        chunk.forEach((r, i) => {
          p = setNthInputByClass(p, 'put01', i, String(pageIndex * 5 + i + 1))
          p = setNthInputByClass(p, 'put02', i, r['④ 성명'] ?? '')
          p = setNthInputByClass(p, 'put03', i, r['⑤ 주민(외국인)등록번호'] ?? '')
          p = setNthSelectByClass(p, 'put04', i, r['⑥ 변동부호'] ?? '')
          p = setNthInputByClass(p, 'put05', i, fmtDateDot(r['⑦ 변동일자'] ?? ''))
          p = setNthInputByClass(p, 'put07', i, r['⑩ 단위사업장기호'] ?? f.unitSymbol ?? '000')
          p = setNthSelectByClass(p, 'put11', i, r['⑭ 감면(해제)사유'] ?? '')
          p = setNthInputByClass(p, 'put12', i, fmtDateDot(r['⑧ 변동사유종료일'] ?? ''))
        })
        p = setInputById(p, 'b06', y)
        p = setInputById(p, 'b07', m)
        p = setInputById(p, 'b08', d)
        p = setInputById(p, 'b10', state.declarant)
        return scopePageIds(p, pageIndex)
      })
      break
    }
    case 'SALARY_CHANGE': {
      pages = chunkArray(state.rows, 4).map((chunk, pageIndex) => {
        let p = baseTpl
        p = setCheckedById(p, 'b01', state.agencies.nps)
        p = setCheckedById(p, 'b02', state.agencies.nhis)
        p = setCheckedById(p, 'b03', state.agencies.ei || state.agencies.iai)
        p = setInputById(p, 'c04', f.managementNumber ?? '')
        p = setInputById(p, 'c05', f.companyName ?? '')
        p = setInputById(p, 'c06', f.telephone ?? '')
        p = setInputById(p, 'c07', f.fax ?? '')
        p = setInputById(p, 'c08', f.email ?? '')
        p = setInputById(p, 'c09', f.mobile ?? '')
        p = setInputById(p, 'c10', f.address ?? '')
        chunk.forEach((r, i) => {
          p = setNthInputByClass(p, 'put01', i, r['성명'] ?? '')
          p = setNthInputByClass(p, 'put02', i, r['주민(외국인)등록번호'] ?? '')
          p = setNthInputByClass(p, 'put03', i, fmtComma(r['현재 기준소득월액(연금)'] ?? ''))
          p = setNthInputByClass(p, 'put04', i, fmtComma(r['변경 기준소득월액(연금)'] ?? ''))
          p = setNthInputByClass(p, 'put06', i, fmtComma(r['변경 후 보수월액(건강)'] ?? ''))
          p = setNthInputByClass(p, 'put07', i, r['보수 변경 월'] ?? '')
          p = setNthInputByClass(p, 'put08', i, r['변경사유'] ?? '')
          p = setNthInputByClass(p, 'put09', i, fmtComma(r['변경 후 월평균보수(고용·산재)'] ?? ''))
          p = setNthInputByClass(p, 'put10', i, fmtComma(r['변경 후 월평균보수(고용·산재)'] ?? ''))
          p = setNthInputByClass(p, 'put11', i, r['변경사유'] ?? '')
        })
        p = setInputById(p, 'c11', y)
        p = setInputById(p, 'c12', m)
        p = setInputById(p, 'c13', d)
        p = setInputById(p, 'c15', state.declarant)
        return scopePageIds(p, pageIndex)
      })
      break
    }
    case 'WORKPLACE_APPLY': {
      html = setCheckedById(html, 'a01', state.agencies.nps)
      html = setCheckedById(html, 'a02', state.agencies.nhis)
      html = setCheckedById(html, 'a03', state.agencies.ei)
      html = setCheckedById(html, 'a05', state.agencies.iai)
      html = setInputById(html, 'c03', f.managementNumber ?? '')
      html = setInputById(html, 'c04', f.companyName ?? '')
      html = setCheckedById(html, f.businessType === '개인' ? 'c06' : 'c05', true)
      html = setInputById(html, 'c07', f.postalCode ?? '')
      html = setInputById(html, 'c08', f.address ?? '')
      html = setInputById(html, 'c09', f.postalCode ?? '')
      html = setInputById(html, 'c10', f.address ?? '')
      html = setInputById(html, 'c11', f.email ?? '')
      html = setInputById(html, 'c12', f.telephone ?? '')
      html = setInputById(html, 'c15', f.industry ?? '')
      html = setInputById(html, 'c18', f.industryCode ?? '')
      html = setInputById(html, 'c19', f.businessNumber ?? '')
      html = setInputById(html, 'c20', f.corporateNumber ?? '')
      html = setInputById(html, 'c21', f.refundBank ?? '')
      html = setInputById(html, 'c23', f.refundAccount ?? '')
      html = setInputById(html, 'c24', f.representative ?? '')
      html = setInputById(html, 'c25', f.repId ?? '')
      html = setInputById(html, 'c26', f.telephone ?? '')
      html = setInputById(html, 'd05', f.employeeCount ?? '')
      html = setInputById(html, 'd06', f.insuredCount ?? '')
      html = setInputById(html, 'd07', fmtDateDot(f.foundedOn ?? ''))
      html = setInputById(html, 'd11', f.insuredCount ?? '')
      html = setInputById(html, 'd13', fmtDateDot(f.foundedOn ?? ''))
      html = setInputById(html, 'd18', f.employeeCount ?? '')
      html = setInputById(html, 'd19', f.insuredCount ?? '')
      html = setInputById(html, 'd20', fmtDateDot(f.foundedOn ?? ''))
      html = setCheckedById(html, f.prioritySme === '비해당' ? 'd29' : 'd28', true)
      html = setInputById(html, 'd31', f.employeeCount ?? '')
      html = setInputById(html, 'd32', fmtDateDot(f.foundedOn ?? ''))
      html = setInputById(html, 'd33', f.industryCode ?? '')
      html = setInputById(html, 'd54', state.consentSharedAdminInfo ? state.declarant : '')
      html = setInputById(html, 'd43', y)
      html = setInputById(html, 'd44', m)
      html = setInputById(html, 'd45', d)
      html = setInputById(html, 'd47', state.declarant)
      break
    }
    case 'INFO_CHANGE': {
      pages = chunkArray(state.rows, 4).map((chunk, pageIndex) => {
        let p = baseTpl
        p = setCheckedById(p, 'a01', state.agencies.nps)
        p = setCheckedById(p, 'a02', state.agencies.nhis)
        p = setCheckedById(p, 'a03', state.agencies.ei)
        p = setCheckedById(p, 'a04', state.agencies.iai)
        p = setInputById(p, 'b03', f.managementNumber ?? '')
        p = setInputById(p, 'b04', f.companyName ?? '')
        p = setInputById(p, 'b05', f.telephone ?? '')
        p = setInputById(p, 'b06', f.fax ?? '')
        p = setInputById(p, 'b07', f.address ?? '')
        p = setInputById(p, 'b08', f.postalCode ?? '')
        chunk.forEach((r, i) => {
          p = setNthInputByClass(p, 'put01', i, String(pageIndex * 4 + i + 1))
          p = setNthInputByClass(p, 'put02', i, r['성명'] ?? '')
          p = setNthInputByClass(p, 'put03', i, r['주민(외국인)등록번호'] ?? '')
          p = setNthInputByClass(p, 'put04', i, fmtDateDot(r['변경연월일'] ?? ''))
          p = setNthSelectByClass(p, 'put05', i, r['변경부호'] ?? '')
          p = setNthInputByClass(p, 'put06', i, r['변경 전'] ?? '')
          p = setNthInputByClass(p, 'put07', i, r['변경 후'] ?? '')
        })
        p = setInputById(p, 'b14', y)
        p = setInputById(p, 'b15', m)
        p = setInputById(p, 'b16', d)
        p = setInputById(p, 'b18', state.declarant)
        return scopePageIds(p, pageIndex)
      })
      break
    }
    case 'WORKPLACE_MODIFY': {
      html = setCheckedById(html, 'a01', state.agencies.nps)
      html = setCheckedById(html, 'a02', state.agencies.nhis)
      html = setCheckedById(html, 'a03', state.agencies.ei)
      html = setCheckedById(html, 'a04', state.agencies.iai)
      html = setInputById(html, 'b03', f.eiStartNo ?? '')
      html = setInputById(html, 'b04', f.iaiStartNo ?? '')
      html = setInputById(html, 'b05', f.managementNumber ?? '')
      html = setInputById(html, 'b06', f.telephone ?? '')
      html = setInputById(html, 'b07', f.companyName ?? '')
      html = setInputById(html, 'b08', f.address ?? '')
      html = setInputById(html, 'b09', f.agencyName ?? '')
      html = setInputById(html, 'b10', f.agencyNo ?? '')
      html = setInputById(html, 'b11', f.representative ?? '')
      html = setInputById(html, 'b12', f.repId ?? '')
      html = setInputById(html, 'b13', fmtDateDot(f.repChangeDate ?? ''))
      html = setInputById(html, 'b14', f.repBefore ?? '')
      html = setInputById(html, 'b15', f.repAfter ?? '')
      const rowIdPairs: [string, string, string][] = [
        ['명칭', 'b25', 'b26'],
        ['전화번호', 'b27', 'b28'],
        ['휴대전화번호', 'b58', 'b59'],
        ['FAX번호', 'b29', 'b30'],
        ['전자우편주소', 'b31', 'b32'],
        ['소재지', 'b33', 'b34'],
        ['우편물 수령지', 'b35', 'b36'],
        ['사업자등록번호', 'b37', 'b38'],
        ['법인등록번호', 'b39', 'b40'],
        ['종류(업종)', 'b41', 'b42'],
        ['사업의 기간', 'b43', 'b44'],
        ['기타', 'b45', 'b46'],
      ]
      for (const [labelKey, dateId, valId] of rowIdPairs) {
        const matchRow = state.rows.find((r) => r['변경 항목'] === labelKey)
        if (matchRow) {
          html = setInputById(html, dateId, fmtDateDot(matchRow['변경일(YYYY-MM-DD)'] ?? ''))
          html = setInputById(html, valId, matchRow['변경 후 내용 (변경 시 입력)'] ?? '')
        }
      }
      html = setInputById(html, 'b50', state.consentSharedAdminInfo ? state.declarant : '')
      html = setInputById(html, 'b51', y)
      html = setInputById(html, 'b52', m)
      html = setInputById(html, 'b53', d)
      html = setInputById(html, 'b55', state.declarant)
      break
    }
    case 'WORKPLACE_WITHDRAW': {
      html = setCheckedById(html, 'a01', state.agencies.nps)
      html = setCheckedById(html, 'a02', state.agencies.nhis)
      html = setCheckedById(html, 'a05', state.agencies.ei)
      html = setCheckedById(html, 'a06', state.agencies.iai)
      html = setInputById(html, 'b03', f.managementNumber ?? '')
      html = setInputById(html, 'b04', f.companyName ?? '')
      html = setInputById(html, 'b05', f.telephone ?? '')
      html = setInputById(html, 'b06', f.businessNumber ?? '')
      html = setInputById(html, 'b07', f.corporateNumber ?? '')
      html = setInputById(html, 'b08', f.address ?? '')
      html = setInputById(html, 'b09', f.postalCode ?? '')
      html = setInputById(html, 'c21', f.refundBank ?? '')
      html = setInputById(html, 'c23', f.refundAccount ?? '')
      html = setInputById(html, 'c22', f.refundHolder ?? '')
      html = setInputById(html, 'b12', f.representative ?? '')
      html = setInputById(html, 'b13', f.repId ?? '')
      html = setInputById(html, 'b16', f.telephone ?? '')
      const reasonIdMap: Record<string, string> = {
        폐업: 'b17',
        통폐합: 'b18',
        '사업 종료': 'b19',
        기타: 'b20',
        휴업: 'b21',
        '근로자 없음': 'b22',
        '근로자 없이 1년 경과': 'b23',
      }
      const rid = reasonIdMap[f.withdrawReason ?? '폐업']
      if (rid) html = setCheckedById(html, rid, true)
      html = setInputById(html, 'b24', fmtDateDot(f.withdrawDate ?? ''))
      html = setInputById(html, 'b25', f.postAddress ?? '')
      html = setInputById(html, 'b28', fmtDateDot(f.withdrawDate ?? ''))
      html = setInputById(html, 'b32', f.employeeCount ?? '')
      html = setInputById(html, 'b33', fmtDateDot(f.withdrawDate ?? ''))
      html = setInputById(html, 'b34', f.employeeCount ?? '')
      html = setInputById(html, 'b35', fmtDateDot(f.withdrawDate ?? ''))
      html = setInputById(html, 'b36', f.employeeCount ?? '')
      html = setInputById(html, 'b37', fmtDateDot(f.withdrawDate ?? ''))
      html = setInputById(html, 'b47', state.consentSharedAdminInfo ? state.declarant : '')
      html = setInputById(html, 'b40', y)
      html = setInputById(html, 'b41', m)
      html = setInputById(html, 'b42', d)
      html = setInputById(html, 'b44', state.declarant)
      break
    }
    case 'REMUNERATION_NOTICE': {
      pages = chunkArray(state.rows, 10).map((chunk, pageIndex) => {
        let p = baseTpl
        p = setInputById(p, 'b03', f.unitName ?? f.companyName ?? '')
        p = setInputById(p, 'b04', f.accountingCode ?? '00')
        p = setInputById(p, 'b05', f.managementNumber ?? '')
        p = setInputById(p, 'b06', f.companyName ?? '')
        p = setInputById(p, 'b07', f.telephone ?? '')
        p = setInputById(p, 'b09', f.writerName ?? state.declarant)
        chunk.forEach((r, i) => {
          p = setNthInputByClass(p, 'put01', i, r['① 일련번호'] ?? String(pageIndex * 10 + i + 1))
          p = setNthInputByClass(p, 'put03', i, r['③ 성명'] ?? '')
          p = setNthInputByClass(p, 'put04', i, r['④ 주민(외국인)등록번호'] ?? '')
          p = setNthInputByClass(p, 'put05', i, fmtDateDot(r['⑤ 자격취득일'] ?? ''))
          p = setNthInputByClass(p, 'put06', i, fmtComma(r['⑥ 전년도 보험료 부과총액(원)'] ?? ''))
          p = setNthInputByClass(p, 'put07', i, fmtComma(r['⑦ 전년도 보수총액(원)'] ?? ''))
          p = setNthInputByClass(p, 'put08', i, r['⑧ 근무개월수'] ?? '')
        })
        p = setInputById(p, 'b10', y)
        p = setInputById(p, 'b11', m)
        p = setInputById(p, 'b12', d)
        p = setInputById(p, 'b14', state.declarant)
        return scopePageIds(p, pageIndex)
      })
      break
    }
    case 'UNPAID_CEO': {
      const [sy = '', sm = '', sd = ''] = (f.unpaidStart || '').split('-')
      const [ey = '', em = '', ed = ''] = (f.unpaidEnd || '').split('-')
      html = setInputById(html, 'b01', f.companyName ?? '')
      html = setInputById(html, 'b02', f.businessNumber ?? '')
      html = setInputById(html, 'b04', f.managementNumber ?? '')
      html = setInputById(html, 'b03', f.telephone ?? '')
      html = setInputById(html, 'b20', f.fax ?? '')
      html = setInputById(html, 'b21', f.email ?? '')
      html = setInputById(html, 'b05', f.representative ?? '')
      html = setInputById(html, 'b06', f.repBirth ?? '')
      html = setInputById(html, 'b07', f.repGenderDigit ?? '')
      html = setInputById(html, 'b08', f.repMobile ?? '')
      html = setInputById(html, 'b22', f.repEmail ?? '')
      html = setInputById(html, 'b09', sy)
      html = setInputById(html, 'b10', sm)
      html = setInputById(html, 'b11', sd)
      html = setInputById(html, 'b12', ey)
      html = setInputById(html, 'b13', em)
      html = setInputById(html, 'b14', ed)
      html = setInputById(html, 'b16', y)
      html = setInputById(html, 'b17', m)
      html = setInputById(html, 'b18', d)
      html = setInputById(html, 'b19', state.declarant)
      break
    }
  }

  return wrapOfficialDocument({
    key,
    filledFormHtml: html,
    pages,
    totalRowCount,
    includeToolbar: options?.includeToolbar,
  })
}

function readControlVal(scope: Element | Document, selector: string, index: number): string | undefined {
  const els = scope.querySelectorAll(selector)
  const el = els[index] as HTMLInputElement | HTMLSelectElement | undefined
  if (!el) return undefined
  return el.value
}

function cleanNumeric(v: string | undefined): string {
  if (v === undefined) return ''
  return v.replace(/,/g, '').trim()
}

function cleanDateDigits(v: string | undefined): string {
  if (v === undefined) return ''
  return v.replace(/[^\d]/g, '').trim()
}

export function extractDraftFromIframeDocument(
  doc: Document,
  current: NhisFormDraftState,
): NhisFormDraftState {
  const pages = Array.from(doc.querySelectorAll('.nhis-sheet-page'))
  if (!pages.length) return current

  const nextFields = { ...current.fields }
  const nextRows = current.rows.map((r) => ({ ...r }))
  const makeBlankRow = () => Object.fromEntries(current.tableHeaders.map((h) => [h, '']))

  const ensureRow = (idx: number) => {
    while (nextRows.length <= idx) nextRows.push(makeBlankRow())
    return nextRows[idx]
  }

  const updateRowField = (rowIdx: number, header: string, val: string | undefined) => {
    if (val === undefined) return
    const trimmed = val.trim()
    if (!trimmed && !nextRows[rowIdx]?.[header]) return
    ensureRow(rowIdx)[header] = trimmed
  }

  const firstPage = pages[0]
  const readById = (id: string) => (firstPage.querySelector(`#${id}`) as HTMLInputElement | null)?.value

  if (current.formId === 'ACQUISITION') {
    const mgmt = readById('b03')
    if (mgmt !== undefined) nextFields.managementNumber = mgmt
    const cname = readById('b04')
    if (cname !== undefined) nextFields.companyName = cname
    const addr = readById('b07')
    if (addr !== undefined) nextFields.address = addr
    const tel = readById('b09')
    if (tel !== undefined) nextFields.telephone = tel

    pages.forEach((page, pageIdx) => {
      for (let i = 0; i < 4; i += 1) {
        const name = readControlVal(page, 'input.put01', i)
        if (!name && !nextRows[pageIdx * 4 + i]?.['공통 · 성명']) continue
        const rowIdx = pageIdx * 4 + i
        updateRowField(rowIdx, '공통 · 성명', name)
        updateRowField(rowIdx, '공통 · 주민등록번호', readControlVal(page, 'input.put02', i))
        updateRowField(rowIdx, '공통 · 국적', readControlVal(page, 'input.put03', i))
        updateRowField(rowIdx, '공통 · 체류자격', readControlVal(page, 'input.put04', i))
        const pay = cleanNumeric(readControlVal(page, 'input.put07', i))
        if (pay) {
          updateRowField(rowIdx, '건강보험 · 보수월액', pay)
          updateRowField(rowIdx, '국민연금 · 소득월액', pay)
          updateRowField(rowIdx, '고용보험 · 월평균보수', pay)
          updateRowField(rowIdx, '산재보험 · 월평균보수', pay)
        }
        const dt = cleanDateDigits(readControlVal(page, 'input.put08', i))
        if (dt) {
          updateRowField(rowIdx, '국민연금 · 자격취득일', dt)
          updateRowField(rowIdx, '건강보험 · 자격취득일', dt)
          updateRowField(rowIdx, '고용보험 · 자격취득일', dt)
          updateRowField(rowIdx, '산재보험 · 자격취득일', dt)
        }
        const npCode = readControlVal(page, 'select.put11', i)
        if (npCode) updateRowField(rowIdx, '국민연금 · 취득부호', npCode)
        const hiCode = readControlVal(page, 'select.put15', i)
        if (hiCode) updateRowField(rowIdx, '건강보험 · 취득부호', hiCode)
        const occ = readControlVal(page, 'select.put24', i)
        if (occ) {
          updateRowField(rowIdx, '고용보험 · 직종', occ)
          updateRowField(rowIdx, '산재보험 · 직종', occ)
        }
        const hrs = readControlVal(page, 'input.put25', i)
        if (hrs) {
          updateRowField(rowIdx, '고용보험 · 주소정 근로시간', hrs)
          updateRowField(rowIdx, '산재보험 · 주소정 근로시간', hrs)
        }
      }
    })
  } else if (current.formId === 'LOSS') {
    pages.forEach((page, pageIdx) => {
      for (let i = 0; i < 4; i += 1) {
        const name = readControlVal(page, 'input.put02', i)
        if (!name && !nextRows[pageIdx * 4 + i]?.['공통 · 성명']) continue
        const rowIdx = pageIdx * 4 + i
        updateRowField(rowIdx, '공통 · 성명', name)
        updateRowField(rowIdx, '공통 · 주민등록번호', readControlVal(page, 'input.put03', i))
        updateRowField(rowIdx, '공통 · 전화번호', readControlVal(page, 'input.put04', i))
        const dt = cleanDateDigits(readControlVal(page, 'input.put05', i))
        if (dt) {
          updateRowField(rowIdx, '국민연금 · 상실일', dt)
          updateRowField(rowIdx, '건강보험 · 상실일', dt)
          updateRowField(rowIdx, '고용보험 · 상실일', dt)
          updateRowField(rowIdx, '산재보험 · 상실일', dt)
        }
        const npCode = readControlVal(page, 'select.put06', i)
        if (npCode) updateRowField(rowIdx, '국민연금 · 상실부호', npCode)
        const hiCode = readControlVal(page, 'select.put08', i)
        if (hiCode) updateRowField(rowIdx, '건강보험 · 상실부호', hiCode)
        updateRowField(rowIdx, '건강보험 · 당해년도보수총액', cleanNumeric(readControlVal(page, 'input.put09', i)))
        updateRowField(rowIdx, '건강보험 · 당해연도산정월수', readControlVal(page, 'input.put10', i))
        updateRowField(rowIdx, '건강보험 · 전년도 보수총액', cleanNumeric(readControlVal(page, 'input.put11', i)))
        updateRowField(rowIdx, '건강보험 · 전년도 산정월수', readControlVal(page, 'input.put12', i))
        updateRowField(rowIdx, '고용보험 · 구체적 상실사유', readControlVal(page, 'input.put14', i))
        const eiCode = readControlVal(page, 'select.put15', i)
        if (eiCode) updateRowField(rowIdx, '고용보험 · 상실사유', eiCode)
        updateRowField(rowIdx, '고용보험 · 해당연도 보수총액', cleanNumeric(readControlVal(page, 'input.put20', i)))
        updateRowField(rowIdx, '고용보험 · 전년도 보수총액', cleanNumeric(readControlVal(page, 'input.put21', i)))
        updateRowField(rowIdx, '산재보험 · 해당연도보수총액', cleanNumeric(readControlVal(page, 'input.put22', i)))
        updateRowField(rowIdx, '산재보험 · 전년도 보수총액', cleanNumeric(readControlVal(page, 'input.put23', i)))
      }
    })
  } else if (current.formId === 'ACQUISITION_WITH_DEP') {
    const subName = readById('b22')
    if (subName !== undefined) nextFields.subscriberName = subName
    const subId = readById('b23')
    if (subId !== undefined) nextFields.subscriberId = subId
    pages.forEach((page, pageIdx) => {
      for (let i = 0; i < 6; i += 1) {
        const name = readControlVal(page, 'input.put32', i)
        const rowIdx = pageIdx * 6 + i
        if (!name && !nextRows[rowIdx]?.['성명']) continue
        updateRowField(rowIdx, '관계', readControlVal(page, 'select.put31', i))
        updateRowField(rowIdx, '성명', name)
        updateRowField(rowIdx, '주민(외국인)등록번호', readControlVal(page, 'input.put33', i))
        updateRowField(rowIdx, '장애인·유공자 종별부호', readControlVal(page, 'input.put34', i))
        updateRowField(rowIdx, '등록일', readControlVal(page, 'input.put36', i))
        updateRowField(rowIdx, '외국인 국적', readControlVal(page, 'input.put37', i))
        updateRowField(rowIdx, '체류자격·체류기간', readControlVal(page, 'input.put38', i))
      }
    })
  } else if (current.formId === 'DEPENDENT') {
    pages.forEach((page, pageIdx) => {
      for (let i = 0; i < 8; i += 1) {
        const name = readControlVal(page, 'input.put02', i)
        const rowIdx = pageIdx * 8 + i
        if (!name && !nextRows[rowIdx]?.['⑧ 성명']) continue
        updateRowField(rowIdx, '⑦ 관계', readControlVal(page, 'select.put01', i))
        updateRowField(rowIdx, '⑧ 성명', name)
        updateRowField(rowIdx, '⑨ 주민(외국인)등록번호', readControlVal(page, 'input.put03', i))
        updateRowField(rowIdx, '⑩ 취득(상실)일', readControlVal(page, 'input.put04', i))
        updateRowField(rowIdx, '⑪ 취득(상실)부호', readControlVal(page, 'select.put05', i))
        updateRowField(rowIdx, '⑫ 장애인·유공자', readControlVal(page, 'select.put06', i))
        updateRowField(rowIdx, '⑬ 외국인(국적·체류자격)', readControlVal(page, 'input.put09', i))
      }
    })
  } else if (current.formId === 'REMUNERATION_NOTICE') {
    pages.forEach((page, pageIdx) => {
      for (let i = 0; i < 10; i += 1) {
        const name = readControlVal(page, 'input.put03', i)
        const rowIdx = pageIdx * 10 + i
        if (!name && !nextRows[rowIdx]?.['③ 성명']) continue
        updateRowField(rowIdx, '③ 성명', name)
        updateRowField(rowIdx, '④ 주민(외국인)등록번호', readControlVal(page, 'input.put04', i))
        updateRowField(rowIdx, '⑤ 자격취득일', readControlVal(page, 'input.put05', i))
        updateRowField(rowIdx, '⑥ 전년도 보험료 부과총액(원)', cleanNumeric(readControlVal(page, 'input.put06', i)))
        updateRowField(rowIdx, '⑦ 전년도 보수총액(원)', cleanNumeric(readControlVal(page, 'input.put07', i)))
        updateRowField(rowIdx, '⑧ 근무개월수', readControlVal(page, 'input.put08', i))
      }
    })
  }

  return { ...current, fields: nextFields, rows: nextRows }
}

export function serializeLiveIframeHtml(doc: Document, title?: string): string {
  doc.querySelectorAll('input').forEach((el) => {
    const inp = el as HTMLInputElement
    if (inp.type === 'checkbox' || inp.type === 'radio') {
      if (inp.checked) inp.setAttribute('checked', 'checked')
      else inp.removeAttribute('checked')
    } else {
      inp.setAttribute('value', inp.value)
    }
  })
  doc.querySelectorAll('select').forEach((el) => {
    const sel = el as HTMLSelectElement
    Array.from(sel.options).forEach((opt) => {
      if (opt.selected) opt.setAttribute('selected', 'selected')
      else opt.removeAttribute('selected')
    })
  })
  doc.querySelectorAll('textarea').forEach((el) => {
    const ta = el as HTMLTextAreaElement
    ta.textContent = ta.value
  })
  let out = '<!doctype html>\n' + doc.documentElement.outerHTML
  if (!out.includes('class="nhis-toolbar')) {
    const bar = `<div class="nhis-toolbar no-print"><div class="nhis-toolbar-info"><strong>${escAttr(title || doc.title)}</strong><span>공단 공식 서식 원본 레이아웃 · 각 입력란을 클릭해 수정 후 인쇄(PDF 저장)할 수 있습니다.</span></div><div class="nhis-toolbar-actions"><button type="button" class="nhis-btn primary" onclick="window.print()">인쇄 / PDF 저장</button></div></div>`
    out = out.replace(/<body([^>]*)>/i, `<body$1>\n${bar}`)
  }
  return out
}

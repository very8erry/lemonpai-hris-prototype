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

function wrapOfficialDocument(input: {
  key: OfficialTemplateKey
  filledFormHtml: string
  includeToolbar?: boolean
  noteText?: string
}): string {
  const tpl = templateBundle.templates[input.key]
  const orient = tpl.orientation
  const isWide = orient === 'landscape'
  const toolbarHtml =
    input.includeToolbar !== false
      ? `<div class="nhis-toolbar no-print">
  <div class="nhis-toolbar-info">
    <strong>${escAttr(tpl.title)}</strong>
    <span>공단 공식 서식 원본 레이아웃 · 각 입력란을 클릭해 직접 수정·보완 후 인쇄(PDF 저장)할 수 있습니다.</span>
  </div>
  <div class="nhis-toolbar-actions">
    <button type="button" class="nhis-btn primary" onclick="window.print()">인쇄 / PDF 저장</button>
    <button type="button" class="nhis-btn" onclick="if(confirm('입력 내용을 모두 지우시겠습니까?')){document.getElementById('officialForm').reset();document.querySelectorAll('.sel_result,.sel_result2,.sel_result3,.sel_result4').forEach(a=>a.textContent='');}">입력 초기화</button>
  </div>
</div>`
      : ''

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
}
.nhis-sheet {
  background: #fff;
  margin: 0 auto;
  padding: 18px 20px 24px;
  width: ${isWide ? '1144px' : '1140px'};
  max-width: none;
  box-shadow: 0 2px 12px rgba(15, 23, 42, 0.08);
  border: 1px solid #cbd5e1;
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
  .nhis-sheet-wrap { padding: 0 !important; overflow: visible !important; }
  .nhis-sheet {
    box-shadow: none !important;
    border: none !important;
    padding: 0 !important;
    width: 100% !important;
    zoom: ${isWide ? '0.92' : '0.67'};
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
  <div class="nhis-sheet">
    <form id="officialForm" autocomplete="off">
      ${input.filledFormHtml}
    </form>
  </div>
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
  let html = templateBundle.templates[kind].html
  const activeRows = ediRows.filter((r) => String(r.c1 ?? '').trim()).slice(0, 4)

  if (kind === 'ACQUISITION') {
    const flags = String(activeRows[0]?.c0 || 'YYYY')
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

    activeRows.forEach((r, idx) => {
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
    const flags = String(activeRows[0]?.c0 || 'YYYY')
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

    activeRows.forEach((r, idx) => {
      html = setNthInputByClass(html, 'put01', idx, String(idx + 1))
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

  return wrapOfficialDocument({ key: kind, filledFormHtml: html, includeToolbar })
}

export function renderOfficialNhisFormHtml(
  state: NhisFormDraftState,
  options?: { includeToolbar?: boolean },
): string {
  const key = state.formId as OfficialTemplateKey
  const f = state.fields
  const [y = '2026', m = '12', d = '26'] = (state.filingDate || '').split('-')
  let html = templateBundle.templates[key].html

  switch (state.formId) {
    case 'ACQUISITION_WITH_DEP': {
      html = setInputById(html, 'b22', f.subscriberName ?? '')
      html = setInputById(html, 'b23', f.subscriberId ?? '')
      state.rows.slice(0, 6).forEach((r, i) => {
        html = setNthSelectByClass(html, 'put31', i, r['관계'] ?? '')
        html = setNthInputByClass(html, 'put32', i, r['성명'] ?? '')
        html = setNthInputByClass(html, 'put33', i, r['주민(외국인)등록번호'] ?? '')
        html = setNthInputByClass(html, 'put34', i, r['장애인·유공자 종별부호'] ?? '')
        html = setNthInputByClass(html, 'put36', i, fmtDateDot(r['등록일'] ?? ''))
        html = setNthInputByClass(html, 'put37', i, r['외국인 국적'] ?? '')
        html = setNthInputByClass(html, 'put38', i, r['체류자격·체류기간'] ?? '')
      })
      html = setInputById(html, 'b24', y)
      html = setInputById(html, 'b25', m)
      html = setInputById(html, 'b26', d)
      html = setInputById(html, 'b28', state.declarant)
      break
    }
    case 'DEPENDENT': {
      html = setInputById(html, 'b03', f.managementNumber ?? '')
      html = setInputById(html, 'b04', f.companyName ?? '')
      html = setInputById(html, 'b05', f.telephone ?? '')
      html = setInputById(html, 'b06', f.subscriberName ?? '')
      html = setInputById(html, 'b07', f.subscriberId ?? '')
      html = setInputById(html, 'b08', f.subscriberPhone ?? '')
      state.rows.slice(0, 8).forEach((r, i) => {
        html = setNthSelectByClass(html, 'put01', i, r['⑦ 관계'] ?? '')
        html = setNthInputByClass(html, 'put02', i, r['⑧ 성명'] ?? '')
        html = setNthInputByClass(html, 'put03', i, r['⑨ 주민(외국인)등록번호'] ?? '')
        html = setNthInputByClass(html, 'put04', i, fmtDateDot(r['⑩ 취득(상실)일'] ?? ''))
        html = setNthSelectByClass(html, 'put05', i, r['⑪ 취득(상실)부호'] ?? '')
        html = setNthSelectByClass(html, 'put06', i, r['⑫ 장애인·유공자'] ?? '')
        html = setNthInputByClass(html, 'put09', i, r['⑬ 외국인(국적·체류자격)'] ?? '')
      })
      html = setInputById(html, 'b09', y)
      html = setInputById(html, 'b10', m)
      html = setInputById(html, 'b11', d)
      html = setInputById(html, 'b13', state.declarant)
      break
    }
    case 'WORKPLACE_CHANGE': {
      html = setInputById(html, 'b03', f.managementNumber ?? '')
      html = setInputById(html, 'b04', f.companyName ?? '')
      html = setInputById(html, 'b05', f.telephone ?? '')
      state.rows.slice(0, 5).forEach((r, i) => {
        html = setNthInputByClass(html, 'put01', i, String(i + 1))
        html = setNthInputByClass(html, 'put02', i, r['④ 성명'] ?? '')
        html = setNthInputByClass(html, 'put03', i, r['⑤ 주민(외국인)등록번호'] ?? '')
        html = setNthSelectByClass(html, 'put04', i, r['⑥ 변동부호'] ?? '')
        html = setNthInputByClass(html, 'put05', i, fmtDateDot(r['⑦ 변동일자'] ?? ''))
        html = setNthInputByClass(html, 'put07', i, r['⑩ 단위사업장기호'] ?? f.unitSymbol ?? '000')
        html = setNthSelectByClass(html, 'put11', i, r['⑭ 감면(해제)사유'] ?? '')
        html = setNthInputByClass(html, 'put12', i, fmtDateDot(r['⑧ 변동사유종료일'] ?? ''))
      })
      html = setInputById(html, 'b06', y)
      html = setInputById(html, 'b07', m)
      html = setInputById(html, 'b08', d)
      html = setInputById(html, 'b10', state.declarant)
      break
    }
    case 'SALARY_CHANGE': {
      html = setCheckedById(html, 'b01', state.agencies.nps)
      html = setCheckedById(html, 'b02', state.agencies.nhis)
      html = setCheckedById(html, 'b03', state.agencies.ei || state.agencies.iai)
      html = setInputById(html, 'c04', f.managementNumber ?? '')
      html = setInputById(html, 'c05', f.companyName ?? '')
      html = setInputById(html, 'c06', f.telephone ?? '')
      html = setInputById(html, 'c07', f.fax ?? '')
      html = setInputById(html, 'c08', f.email ?? '')
      html = setInputById(html, 'c09', f.mobile ?? '')
      html = setInputById(html, 'c10', f.address ?? '')
      state.rows.slice(0, 4).forEach((r, i) => {
        html = setNthInputByClass(html, 'put01', i, r['성명'] ?? '')
        html = setNthInputByClass(html, 'put02', i, r['주민(외국인)등록번호'] ?? '')
        html = setNthInputByClass(html, 'put03', i, fmtComma(r['현재 기준소득월액(연금)'] ?? ''))
        html = setNthInputByClass(html, 'put04', i, fmtComma(r['변경 기준소득월액(연금)'] ?? ''))
        html = setNthInputByClass(html, 'put06', i, fmtComma(r['변경 후 보수월액(건강)'] ?? ''))
        html = setNthInputByClass(html, 'put07', i, r['보수 변경 월'] ?? '')
        html = setNthInputByClass(html, 'put08', i, r['변경사유'] ?? '')
        html = setNthInputByClass(html, 'put09', i, fmtComma(r['변경 후 월평균보수(고용·산재)'] ?? ''))
        html = setNthInputByClass(html, 'put10', i, fmtComma(r['변경 후 월평균보수(고용·산재)'] ?? ''))
        html = setNthInputByClass(html, 'put11', i, r['변경사유'] ?? '')
      })
      html = setInputById(html, 'c11', y)
      html = setInputById(html, 'c12', m)
      html = setInputById(html, 'c13', d)
      html = setInputById(html, 'c15', state.declarant)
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
      html = setCheckedById(html, 'a01', state.agencies.nps)
      html = setCheckedById(html, 'a02', state.agencies.nhis)
      html = setCheckedById(html, 'a03', state.agencies.ei)
      html = setCheckedById(html, 'a04', state.agencies.iai)
      html = setInputById(html, 'b03', f.managementNumber ?? '')
      html = setInputById(html, 'b04', f.companyName ?? '')
      html = setInputById(html, 'b05', f.telephone ?? '')
      html = setInputById(html, 'b06', f.fax ?? '')
      html = setInputById(html, 'b07', f.address ?? '')
      html = setInputById(html, 'b08', f.postalCode ?? '')
      state.rows.slice(0, 4).forEach((r, i) => {
        html = setNthInputByClass(html, 'put01', i, String(i + 1))
        html = setNthInputByClass(html, 'put02', i, r['성명'] ?? '')
        html = setNthInputByClass(html, 'put03', i, r['주민(외국인)등록번호'] ?? '')
        html = setNthInputByClass(html, 'put04', i, fmtDateDot(r['변경연월일'] ?? ''))
        html = setNthSelectByClass(html, 'put05', i, r['변경부호'] ?? '')
        html = setNthInputByClass(html, 'put06', i, r['변경 전'] ?? '')
        html = setNthInputByClass(html, 'put07', i, r['변경 후'] ?? '')
      })
      html = setInputById(html, 'b14', y)
      html = setInputById(html, 'b15', m)
      html = setInputById(html, 'b16', d)
      html = setInputById(html, 'b18', state.declarant)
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
      html = setInputById(html, 'b03', f.unitName ?? f.companyName ?? '')
      html = setInputById(html, 'b04', f.accountingCode ?? '00')
      html = setInputById(html, 'b05', f.managementNumber ?? '')
      html = setInputById(html, 'b06', f.companyName ?? '')
      html = setInputById(html, 'b07', f.telephone ?? '')
      html = setInputById(html, 'b09', f.writerName ?? state.declarant)
      state.rows.slice(0, 10).forEach((r, i) => {
        html = setNthInputByClass(html, 'put01', i, r['① 일련번호'] ?? String(i + 1))
        html = setNthInputByClass(html, 'put03', i, r['③ 성명'] ?? '')
        html = setNthInputByClass(html, 'put04', i, r['④ 주민(외국인)등록번호'] ?? '')
        html = setNthInputByClass(html, 'put05', i, fmtDateDot(r['⑤ 자격취득일'] ?? ''))
        html = setNthInputByClass(html, 'put06', i, fmtComma(r['⑥ 전년도 보험료 부과총액(원)'] ?? ''))
        html = setNthInputByClass(html, 'put07', i, fmtComma(r['⑦ 전년도 보수총액(원)'] ?? ''))
        html = setNthInputByClass(html, 'put08', i, r['⑧ 근무개월수'] ?? '')
      })
      html = setInputById(html, 'b10', y)
      html = setInputById(html, 'b11', m)
      html = setInputById(html, 'b12', d)
      html = setInputById(html, 'b14', state.declarant)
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
    includeToolbar: options?.includeToolbar,
  })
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

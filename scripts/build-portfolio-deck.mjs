import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const OUT_FILE = path.join(ROOT, 'public', 'portfolio-deck.html')

function readText(relPath) {
  const full = path.join(ROOT, relPath)
  return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : ''
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function gitDate() {
  try {
    return execFileSync('git', ['log', '-1', '--format=%cs'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim()
  } catch {
    return new Date().toISOString().slice(0, 10)
  }
}

function parseVersion() {
  const txt = readText('src/app/version.ts')
  return txt.match(/BUILD_VERSION\s*=\s*['"]([^'"]+)['"]/)?.[1] ?? '0.7.9'
}

function parseMenus() {
  const app = readText('src/app/App.tsx')
  const navBlock = app.match(/<nav aria-label="주요 메뉴">([\s\S]*?)<\/nav>/)?.[1] ?? ''
  const [wsPart = '', extPart = ''] = navBlock.split('<div className="navGroup">확장 모듈</div>')

  const extractNavs = (chunk) =>
    [...chunk.matchAll(/<Nav\b([\s\S]*?)>([^<>]+)<\/Nav>/g)].map((m) => {
      const attrs = m[1]
      const label = m[2].trim()
      if (/[{}<>]|=>|setView|;/.test(label)) {
        throw new Error(`Invalid parsed nav label: ${label}`)
      }
      const badge = attrs.match(/badge="([^"]+)"/)?.[1] ?? ''
      return { label, badge }
    })

  const workspace = extractNavs(wsPart)
  const extensionActive = extractNavs(extPart)
  const disabledMatch = extPart.match(/\[([^\]]+)\]\.map\(label=>/)?.[1] ?? ''
  const extensionPlanned = [...disabledMatch.matchAll(/['"]([^'"]+)['"]/g)].map((m) => ({
    label: m[1],
    badge: '추후',
  }))

  const payrollTxt = readText('src/modules/payroll/PayrollPage.tsx')
  const payrollMainTabs = [...payrollTxt.matchAll(/\['[a-z]+','([^']+)'\]/g)].map((m) => m[1])
  return { workspace, extensionActive, extensionPlanned, payrollMainTabs }
}

function parseSchemaErd() {
  const raw = readText('docs/design-review/schema.json')
  if (!raw) return {}
  const schema = JSON.parse(raw)
  const wanted = {
    Company: ['id', 'name', 'reportingInfo', 'attendanceClosed'],
    Organization: ['id', 'companyId', 'parentId', 'type'],
    Person: ['id', 'fullName', 'domesticForeignType', 'nationality'],
    Employment: ['id', 'companyId', 'personId', 'employeeNumber', 'status'],
    Assignment: ['id', 'employmentId', 'organizationId', 'occupationCode'],
    AttendanceMonthlySummary: ['id', 'employmentId', 'period', 'paidCreditHours', 'confirmedAt'],
    PayrollRun: ['id', 'companyId', 'period', 'payDate', 'status'],
    PayrollEntry: ['id', 'runId', 'employmentId', 'attendanceBasisSnapshot', 'settlementInput'],
    PayrollResult: ['id', 'runId', 'employmentId', 'calculationEvidence', 'appliedItemAmounts'],
    PolicyDocument: ['id', 'purpose', 'version', 'standards', 'workflow'],
    CalendarEvent: ['id', 'scope', 'startDate', 'endDate', 'work'],
    AuditLog: ['id', 'actor', 'action', 'entityType', 'occurredAt'],
  }

  const out = {}
  for (const [entity, picks] of Object.entries(wanted)) {
    const def = schema[entity]
    if (!def) continue
    const byName = new Map(def.fields.map((f) => [f.name, f]))
    out[entity] = {
      totalFields: def.fields.length,
      fields: picks.map((name) => {
        const f = byName.get(name)
        const rawType = f ? f.type : 'string'
        const isOptional = Boolean(f?.optional || /\bnull\b|\bundefined\b/.test(rawType))
        let badge = 'varchar'
        if (/\[\]\s*$/.test(rawType.replace(/\|\s*(?:null|undefined)/g, '').trim())) {
          badge = 'JSON 배열'
        } else if (/\{|Record<|CompanyInfo|AttendanceBasis|Snapshot|Evidence|Input|Office|WorkTask|Policy/.test(rawType)) {
          badge = 'JSON 객체'
        } else if (/\bnumber\b/.test(rawType)) {
          badge = 'number'
        } else if (/\bboolean\b/.test(rawType)) {
          badge = 'boolean'
        } else if (/\|/.test(rawType) && !/\bnull\b/.test(rawType)) {
          badge = 'enum'
        }
        if (name === 'id') badge = 'PK · varchar'
        else if (/Id$/.test(name)) badge = isOptional ? 'FK · 선택' : 'FK · NN'
        else if (isOptional) badge = `${badge} · 선택`
        else badge = `${badge} · NN`
        return { name, badge }
      }),
    }
  }
  return out
}

function renderErdBox(x, y, w, title, accent, info) {
  const fields = info?.fields ?? []
  const h = 32 + fields.length * 21 + 8
  const headerText = accent === 'var(--ink)' ? 'var(--ink-fg)' : '#ffffff'
  const pkColor = accent === 'var(--ink)' ? 'var(--accent)' : accent
  const rows = fields
    .map(
      (f, idx) =>
        `<text x="10" y="${48 + idx * 21}" fill="var(--fg)" font-size="11"${f.name === 'id' ? ' font-weight="700"' : ''}>${escapeHtml(f.name)}</text>` +
        `<text x="${w - 10}" y="${48 + idx * 21}" text-anchor="end" fill="${f.name === 'id' ? pkColor : 'var(--muted)'}" font-size="10.5"${f.name === 'id' ? ' font-weight="700"' : ''}>${escapeHtml(f.badge)}</text>`,
    )
    .join('')
  const countLabel = info ? ` (${info.totalFields})` : ''
  return `<g transform="translate(${x}, ${y})">
    <rect width="${w}" height="${h}" rx="7" fill="var(--surface)" stroke="${accent === 'var(--ink)' ? 'var(--border-strong)' : accent}" stroke-width="1.4" />
    <rect width="${w}" height="26" rx="7" fill="${accent}" />
    <rect y="18" width="${w}" height="8" fill="${accent}" />
    <text x="10" y="17" fill="${headerText}" font-size="11.5" font-weight="700">${escapeHtml(title)}${countLabel}</text>
    ${rows}
  </g>`
}

export function buildPortfolioDeck() {
  const version = parseVersion()
  const updated = gitDate()
  const menus = parseMenus()
  const erd = parseSchemaErd()
  const totalActive = menus.workspace.length + menus.extensionActive.length
  const totalMenus = totalActive + menus.extensionPlanned.length

  const wsChips = menus.workspace
    .map((m, i) => `<div class="ia-pill"><span>${String(i + 1).padStart(2, '0')}</span><strong>${escapeHtml(m.label)}</strong></div>`)
    .join('')
  const extChips = [
    ...menus.extensionActive.map((m) => `<div class="ia-pill ext"><strong>${escapeHtml(m.label)}</strong><em>${escapeHtml(m.badge || '활성')}</em></div>`),
    ...menus.extensionPlanned.map((m) => `<div class="ia-pill planned"><strong>${escapeHtml(m.label)}</strong><em>추후</em></div>`),
  ].join('')

  const html = `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>lemonpAI HRIS · B2B SaaS / ERP PM 시각 포트폴리오 덱 (v${escapeHtml(version)})</title>
  <style>
    :root {
      --canvas: #eeeeec;
      --surface: #ffffff;
      --recessed: #f6f6f4;
      --fg: #18181b;
      --fg-sub: #3f3f46;
      --muted: #71717a;
      --border: #e4e4e7;
      --border-strong: #d4d4d8;
      --ink: #18181b;
      --ink-fg: #ffffff;
      --accent: #3b5bdb;
      --accent-soft: #eef2ff;
      --teal: #1d6f5c;
      --teal-soft: #edf7f4;
      --amber: #9a6700;
      --amber-soft: #fdf8eb;
      --rose: #9f3a38;
      --rose-soft: #fdf2f2;
      --shadow: 0 8px 30px rgba(24, 24, 27, 0.07);
    }
    [data-theme="dark"] {
      --canvas: #09090b;
      --surface: #111113;
      --recessed: #18181b;
      --fg: #f4f4f5;
      --fg-sub: #d4d4d8;
      --muted: #a1a1aa;
      --border: #27272a;
      --border-strong: #3f3f46;
      --ink: #f4f4f5;
      --ink-fg: #09090b;
      --accent: #818cf8;
      --accent-soft: rgba(129, 140, 248, 0.14);
      --teal: #34d399;
      --teal-soft: rgba(52, 211, 153, 0.12);
      --amber: #fbbf24;
      --amber-soft: rgba(251, 191, 36, 0.12);
      --rose: #f87171;
      --rose-soft: rgba(248, 113, 113, 0.12);
      --shadow: 0 10px 34px rgba(0, 0, 0, 0.45);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--canvas);
      color: var(--fg);
      font-family: "Pretendard", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif;
      word-break: keep-all;
      overflow-wrap: break-word;
      -webkit-font-smoothing: antialiased;
    }

    /* Top Control Bar (hidden in print) */
    .deck-bar {
      position: sticky; top: 0; z-index: 30;
      display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
      padding: 10px 24px;
      background: var(--surface); border-bottom: 1px solid var(--border);
    }
    .deck-brand { display: flex; align-items: center; gap: 10px; font-size: 13px; }
    .deck-brand strong { font-weight: 700; letter-spacing: -0.02em; }
    .deck-controls { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .btn {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 6px 12px; border-radius: 7px; border: 1px solid var(--border-strong);
      background: var(--surface); color: var(--fg); font-size: 12px; font-weight: 600;
      cursor: pointer; text-decoration: none;
    }
    .btn:hover { background: var(--recessed); }
    .btn.primary { background: var(--ink); border-color: var(--ink); color: var(--ink-fg); }
    .btn.active { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); }
    .slide-counter { font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; padding: 0 6px; }

    /* Deck Stage */
    .deck {
      max-width: 1280px; margin: 0 auto; padding: 24px 20px 64px;
      display: flex; flex-direction: column; gap: 28px; align-items: center;
    }
    body.present-mode .deck { padding: 18px 20px 24px; gap: 0; }
    body.present-mode .slide { display: none; }
    body.present-mode .slide.current { display: flex; }

    /* 16:9 Landscape Slide Frame */
    .slide {
      width: 100%; max-width: 1200px; aspect-ratio: 16 / 9;
      background: var(--surface); border: 1px solid var(--border);
      border-radius: 14px; box-shadow: var(--shadow);
      padding: 30px 36px 24px;
      display: flex; flex-direction: column; justify-content: space-between;
      overflow: hidden; position: relative;
    }
    .slide-head {
      display: flex; align-items: flex-end; justify-content: space-between; gap: 16px;
      padding-bottom: 12px; border-bottom: 1px solid var(--border);
      flex: none;
    }
    .eyebrow {
      font-size: 11px; font-weight: 700; letter-spacing: 0.04em;
      color: var(--accent); text-transform: uppercase;
    }
    .slide-head h2 {
      margin: 3px 0 0; font-size: 21px; font-weight: 700; letter-spacing: -0.025em; line-height: 1.25;
    }
    .slide-meta {
      font-size: 11.5px; color: var(--muted); white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }

    /* Visual Canvas Center (75%+ of slide) */
    .slide-visual {
      flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center;
      padding: 12px 0;
    }
    .slide-visual svg {
      width: 100%; height: 100%; max-height: 100%; display: block;
    }

    /* Concise 1-2 line Footer Caption */
    .slide-caption {
      flex: none; display: flex; align-items: baseline; justify-content: space-between; gap: 16px;
      padding: 10px 14px; border-radius: 8px;
      background: var(--recessed); border-left: 3px solid var(--ink);
      font-size: 12.5px; line-height: 1.5; color: var(--fg-sub);
    }
    .slide-caption strong { color: var(--fg); }
    .slide-caption .cap-note { font-size: 11px; color: var(--muted); white-space: nowrap; }

    /* Cover Slide Specifics */
    .cover-grid {
      width: 100%; height: 100%; display: grid;
      grid-template-columns: 1.15fr 1fr; gap: 28px; align-items: center;
    }
    .cover-left h1 {
      margin: 12px 0 10px; font-size: 29px; font-weight: 800; line-height: 1.28; letter-spacing: -0.03em;
    }
    .cover-left p { margin: 0 0 16px; font-size: 14px; color: var(--muted); line-height: 1.6; }
    .cover-kpis {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: 16px;
    }
    .ckpi {
      background: var(--recessed); border: 1px solid var(--border); border-radius: 10px; padding: 11px 14px;
    }
    .ckpi strong { display: block; font-size: 16px; font-weight: 700; letter-spacing: -0.02em; }
    .ckpi span { display: block; font-size: 11px; color: var(--muted); margin-top: 2px; }
    .cover-links { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 14px; }
    .url-plain { font-size: 12px; color: var(--muted); text-decoration: underline; text-underline-offset: 3px; }

    /* Slide 8 3-Col Board */
    .board-3 {
      width: 100%; height: 100%; display: grid;
      grid-template-columns: 1.35fr 0.85fr 0.85fr; gap: 14px; align-items: stretch;
    }
    .bpanel {
      background: var(--recessed); border: 1px solid var(--border);
      border-radius: 10px; padding: 14px 16px; display: flex; flex-direction: column; gap: 8px;
    }
    .bpanel h3 { margin: 0; font-size: 13px; font-weight: 700; display: flex; justify-content: space-between; align-items: center; }
    .bpanel h3 small { font-weight: 600; font-size: 11px; color: var(--muted); }
    .ia-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
    .ia-pill {
      display: flex; align-items: center; gap: 6px; padding: 6px 8px; border-radius: 6px;
      background: var(--surface); border: 1px solid var(--border); font-size: 11.5px;
    }
    .ia-pill span { font-family: ui-monospace, Menlo, monospace; font-size: 10px; color: var(--muted); }
    .ia-pill.ext { justify-content: space-between; }
    .ia-pill.ext em, .ia-pill.planned em {
      font-style: normal; font-size: 10px; padding: 1px 5px; border-radius: 4px;
      background: var(--recessed); color: var(--muted);
    }
    .ia-pill.planned { justify-content: space-between; border-style: dashed; opacity: 0.72; }
    .payroll-strip {
      background: var(--surface); border: 1px solid var(--border-strong); border-left: 3px solid var(--accent);
      border-radius: 7px; padding: 7px 10px; font-size: 11px; color: var(--fg-sub); line-height: 1.45;
    }
    .mini-list { margin: 0; padding-left: 16px; font-size: 11.5px; line-height: 1.55; color: var(--fg-sub); }
    .mini-list li { margin: 4px 0; }
    .mini-box {
      background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px;
    }
    .mini-box strong.subh { display: block; font-size: 11.5px; margin-bottom: 4px; color: var(--fg); }

    svg text { font-family: "Pretendard", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", sans-serif; }

    @media screen and (max-width: 960px) {
      .slide { aspect-ratio: auto; padding: 20px; gap: 14px; }
      .cover-grid, .board-3 { grid-template-columns: 1fr; }
      .ia-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .slide-caption { flex-direction: column; gap: 4px; }
    }

    @page { size: A4 landscape; margin: 0; }
    @media print {
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      :root, [data-theme="dark"] {
        --canvas: #ffffff;
        --surface: #ffffff;
        --recessed: #f6f6f4;
        --fg: #18181b;
        --fg-sub: #3f3f46;
        --muted: #52525b;
        --border: #d4d4d8;
        --border-strong: #a1a1aa;
        --ink: #18181b;
        --ink-fg: #ffffff;
        --accent: #3b5bdb;
        --accent-soft: #eef2ff;
        --teal: #1d6f5c;
        --teal-soft: #edf7f4;
        --amber: #9a6700;
        --amber-soft: #fdf8eb;
        --rose: #9f3a38;
        --rose-soft: #fdf2f2;
      }
      .no-print { display: none !important; }
      body { background: #ffffff !important; }
      .deck { max-width: none; padding: 0; margin: 0; gap: 0; }
      body.present-mode .slide { display: flex !important; }
      .slide {
        width: 297mm; height: 210mm; max-width: none; aspect-ratio: auto;
        border: 0; border-radius: 0; box-shadow: none;
        padding: 13mm 15mm 11mm;
        page-break-after: always; break-after: page;
      }
      .slide:last-child { page-break-after: auto; break-after: auto; }
      .cover-grid { grid-template-columns: 1.08fr 1fr !important; }
      .board-3 { grid-template-columns: 1.32fr 0.84fr 0.84fr !important; }
      .ia-grid { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
      .slide-caption { flex-direction: row !important; }
    }
  </style>
</head>
<body>
  <header class="deck-bar no-print">
    <div class="deck-brand">
      <strong>lemonpAI HRIS · Visual PM Deck</strong>
      <span style="color:var(--muted)">v${escapeHtml(version)} · 가로 도식형 (16:9 / A4 Landscape)</span>
    </div>
    <div class="deck-controls">
      <a class="btn" href="./portfolio.html">세로 문서형 보기</a>
      <button id="modeBtn" type="button" class="btn">발표 모드 (1장씩)</button>
      <button id="prevBtn" type="button" class="btn" style="display:none;">← 이전</button>
      <span id="counter" class="slide-counter">8 Slides</span>
      <button id="nextBtn" type="button" class="btn" style="display:none;">다음 →</button>
      <button id="themeBtn" type="button" class="btn">테마 전환</button>
      <button id="printBtn" type="button" class="btn primary">가로 A4 PDF 저장</button>
    </div>
  </header>

  <main class="deck">
    <!-- ==================== SLIDE 01: COVER ==================== -->
    <section class="slide current" data-slide="1">
      <div class="slide-head">
        <div>
          <div class="eyebrow">B2B SaaS · HRIS Product Manager Portfolio</div>
          <h2>lemonpAI HRIS — 가상 원장 기반 인사·급여 정합성 설계</h2>
        </div>
        <span class="slide-meta">01 / 08 · v${escapeHtml(version)} · ${escapeHtml(updated)}</span>
      </div>

      <div class="slide-visual">
        <div class="cover-grid">
          <div class="cover-left">
            <span style="display:inline-block;padding:3px 10px;border-radius:999px;border:1px solid var(--border-strong);font-size:11.5px;font-weight:700;">HR Training Lab · 정합성 검증 프로토타입</span>
            <h1>규정·원장·근태·급여·신고를<br/>하나의 데이터 흐름으로 연결한<br/>HRIS 아키텍처 개선 사례</h1>
            <p>반복되는 급여·4대보험 대조와 취업규칙 설정 불일치를 실전 규모 가상 원장으로 직접 검증하고, 예외 중심의 업무 구조로 재설계했습니다.</p>
            <div class="cover-links">
              <a class="btn primary" href="https://very8erry.github.io/lemonpai-hris-prototype/" target="_blank" rel="noopener noreferrer">라이브 프로토타입 체험하기 ↗</a>
              <a class="url-plain" href="https://very8erry.github.io/lemonpai-hris-prototype/" target="_blank" rel="noopener noreferrer">very8erry.github.io/lemonpai-hris-prototype/</a>
            </div>
            <div class="cover-kpis">
              <div class="ckpi"><strong>336명 · 과거 21개월</strong><span>재직·휴직 기준 (고용이력 374 · 일용 24 별도)</span></div>
              <div class="ckpi"><strong>${totalActive} / ${totalMenus}개 메뉴</strong><span>워크스페이스 ${menus.workspace.length} · 확장 모듈 ${menus.extensionActive.length + menus.extensionPlanned.length}</span></div>
              <div class="ckpi"><strong>대표 3건 + 보강 1건</strong><span>크로스체크 · 취업규칙 · 초기진입 · 보수총액</span></div>
              <div class="ckpi"><strong>직접 검증 가능</strong><span>브라우저 내 원장 계산·예외 분류 확인</span></div>
            </div>
          </div>

          <svg viewBox="0 0 500 370" role="img" aria-label="lemonpAI 3계층 구조 요약">
            <defs>
              <marker id="cArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--accent)"/></marker>
            </defs>
            <!-- Layer 1 -->
            <rect x="20" y="14" width="460" height="78" rx="12" fill="var(--amber-soft)" stroke="var(--amber)" stroke-width="1.4"/>
            <text x="38" y="38" fill="var(--amber)" font-size="11" font-weight="700">LAYER 1 · 기준 · 거버넌스</text>
            <text x="38" y="59" fill="var(--fg)" font-size="14" font-weight="700">취업규칙 원문 · 15개 기관 법령 정보원</text>
            <text x="38" y="77" fill="var(--muted)" font-size="11.5">원문 기준값(키워드) 자동 추출 → 회사 설정 대조 · 7하원칙 감사로그</text>

            <path d="M250 92 L250 120" stroke="var(--accent)" stroke-width="1.8" marker-end="url(#cArr)"/>

            <!-- Layer 2 -->
            <rect x="20" y="124" width="460" height="86" rx="12" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.8"/>
            <text x="38" y="148" fill="var(--accent)" font-size="11" font-weight="700">LAYER 2 · 마스터 데이터 (단일 기준 원장)</text>
            <text x="38" y="170" fill="var(--fg)" font-size="14.5" font-weight="800">직원 · 고용 · 계약 · 휴직 원장 (374건 / 재직·휴직 336)</text>
            <text x="38" y="191" fill="var(--fg-sub)" font-size="11.5">개인·고용 이력 분리 · 근로계약 조건 · 감면·자격 스냅샷 보존</text>

            <path d="M135 210 L135 240" stroke="var(--accent)" stroke-width="1.6" marker-end="url(#cArr)"/>
            <path d="M250 210 L250 240" stroke="var(--accent)" stroke-width="1.6" marker-end="url(#cArr)"/>
            <path d="M365 210 L365 240" stroke="var(--accent)" stroke-width="1.6" marker-end="url(#cArr)"/>

            <!-- Layer 3 -->
            <rect x="20" y="244" width="144" height="110" rx="10" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.4"/>
            <text x="34" y="268" fill="var(--teal)" font-size="10.5" font-weight="700">CASE 1</text>
            <text x="34" y="288" fill="var(--fg)" font-size="13" font-weight="700">근태 · 급여 · 보험</text>
            <text x="34" y="309" fill="var(--muted)" font-size="11">근태 마감 가드</text>
            <text x="34" y="325" fill="var(--muted)" font-size="11">자동 크로스체크</text>
            <text x="34" y="341" fill="var(--muted)" font-size="11">336명 중 6명 선별</text>

            <rect x="178" y="244" width="144" height="110" rx="10" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.4"/>
            <text x="192" y="268" fill="var(--accent)" font-size="10.5" font-weight="700">CASE 2</text>
            <text x="192" y="288" fill="var(--fg)" font-size="13" font-weight="700">취업규칙 · 일정</text>
            <text x="192" y="309" fill="var(--muted)" font-size="11">맞춤 자동 작성</text>
            <text x="192" y="325" fill="var(--muted)" font-size="11">기준값 설정 대조</text>
            <text x="192" y="341" fill="var(--muted)" font-size="11">7단계·중복 정리</text>

            <rect x="336" y="244" width="144" height="110" rx="10" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.4"/>
            <text x="350" y="268" fill="var(--fg)" font-size="10.5" font-weight="700">CASE 3 · 보강</text>
            <text x="350" y="288" fill="var(--fg)" font-size="13" font-weight="700">초기진입 · 대사</text>
            <text x="350" y="309" fill="var(--muted)" font-size="11">12월 선진입·21M</text>
            <text x="350" y="325" fill="var(--muted)" font-size="11">연간 합계 보호</text>
            <text x="350" y="341" fill="var(--muted)" font-size="11">월별 ±상쇄 경고</text>
          </svg>
        </div>
      </div>

      <div class="slide-caption">
        <span><strong>한눈에 보기:</strong> 가상 데이터 기반 정합성 검증 프로토타입이며, 기업용 상용 Cloud(다중 테넌트·권한·보안)는 향후 확장 방향입니다.</span>
        <span class="cap-note">키보드 ← / → 이동 가능</span>
      </div>
    </section>

    <!-- ==================== SLIDE 02: SYSTEM ARCHITECTURE ==================== -->
    <section class="slide" data-slide="2">
      <div class="slide-head">
        <div>
          <div class="eyebrow">01 · Enterprise HRIS Architecture</div>
          <h2>3계층 업무 아키텍처 — 공통 기준 · 인사원장 · 지급·신고 분리</h2>
        </div>
        <span class="slide-meta">02 / 08 · End-to-End System Map</span>
      </div>

      <div class="slide-visual">
        <svg viewBox="0 0 1120 420" role="img" aria-label="3계층 HRIS 아키텍처 다이어그램">
          <defs>
            <marker id="aPri" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--accent)"/></marker>
            <marker id="aMut" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--muted)"/></marker>
            <marker id="aAmb" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--amber)"/></marker>
            <marker id="aTea" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--teal)"/></marker>
          </defs>

          <!-- TOP LAYER: Governance & Policy -->
          <rect x="16" y="10" width="1088" height="72" rx="10" fill="var(--amber-soft)" stroke="var(--amber)" stroke-width="1.4"/>
          <text x="34" y="32" fill="var(--amber)" font-size="11" font-weight="700">GOVERNANCE &amp; POLICY LAYER · 공통 기준</text>
          <rect x="34" y="42" width="330" height="30" rx="6" fill="var(--surface)" stroke="var(--border-strong)"/>
          <text x="199" y="61" text-anchor="middle" fill="var(--fg)" font-size="12" font-weight="600">15개 기관 법령 정보원 (로컬 기본 · 키워드 추적)</text>
          <rect x="380" y="42" width="340" height="30" rx="6" fill="var(--surface)" stroke="var(--border-strong)"/>
          <text x="550" y="61" text-anchor="middle" fill="var(--fg)" font-size="12" font-weight="600">취업규칙 · 사내규정 원문 → 기준값 자동 추출</text>
          <rect x="736" y="42" width="350" height="30" rx="6" fill="var(--surface)" stroke="var(--border-strong)"/>
          <text x="911" y="61" text-anchor="middle" fill="var(--fg)" font-size="12" font-weight="600">연간업무관리 · 업무일정(간트) · 마감 기한 유도</text>

          <path d="M295 82 L295 112" stroke="var(--amber)" stroke-width="1.5" stroke-dasharray="4 3" marker-end="url(#aAmb)"/>
          <path d="M550 82 L550 112" stroke="var(--amber)" stroke-width="1.5" stroke-dasharray="4 3" marker-end="url(#aAmb)"/>
          <path d="M911 82 L911 112" stroke="var(--amber)" stroke-width="1.5" stroke-dasharray="4 3" marker-end="url(#aAmb)"/>

          <!-- MIDDLE FLOW: Core Master -> Operational -> Payroll/Filing -->
          <!-- Block 1: Recruiting -->
          <rect x="16" y="116" width="150" height="196" rx="10" fill="var(--recessed)" stroke="var(--border-strong)"/>
          <text x="91" y="142" text-anchor="middle" fill="var(--muted)" font-size="10.5" font-weight="700">ENTRY</text>
          <text x="91" y="164" text-anchor="middle" fill="var(--fg)" font-size="14" font-weight="700">채용 · 입사</text>
          <rect x="30" y="182" width="122" height="34" rx="6" fill="var(--surface)" stroke="var(--border)"/>
          <text x="91" y="203" text-anchor="middle" fill="var(--fg-sub)" font-size="11.5">채용 파이프라인</text>
          <rect x="30" y="224" width="122" height="34" rx="6" fill="var(--surface)" stroke="var(--border)"/>
          <text x="91" y="245" text-anchor="middle" fill="var(--fg-sub)" font-size="11.5">근로계약서 작성</text>
          <rect x="30" y="266" width="122" height="34" rx="6" fill="var(--surface)" stroke="var(--border)"/>
          <text x="91" y="287" text-anchor="middle" fill="var(--fg-sub)" font-size="11.5">신규 입사 등록</text>

          <path d="M166 214 L198 214" stroke="var(--accent)" stroke-width="2" marker-end="url(#aPri)"/>

          <!-- Block 2: Master Data Core -->
          <rect x="202" y="116" width="218" height="196" rx="10" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.8"/>
          <text x="311" y="142" text-anchor="middle" fill="var(--accent)" font-size="10.5" font-weight="700">MASTER DATA CORE</text>
          <text x="311" y="164" text-anchor="middle" fill="var(--fg)" font-size="14.5" font-weight="800">인사 · 고용 기준 원장</text>
          <rect x="218" y="182" width="186" height="34" rx="6" fill="var(--surface)" stroke="var(--border-strong)"/>
          <text x="311" y="203" text-anchor="middle" fill="var(--fg)" font-size="11.5" font-weight="600">고용이력 374 · 재직/휴직 336</text>
          <rect x="218" y="224" width="186" height="34" rx="6" fill="var(--surface)" stroke="var(--border-strong)"/>
          <text x="311" y="245" text-anchor="middle" fill="var(--fg-sub)" font-size="11.5">개인 / 고용 / 발령 / 비자 분리</text>
          <rect x="218" y="266" width="186" height="34" rx="6" fill="var(--surface)" stroke="var(--border-strong)"/>
          <text x="311" y="287" text-anchor="middle" fill="var(--fg-sub)" font-size="11.5">소정근로계약 · 감면 · 자격이력</text>

          <!-- Orthogonal Split from Core to 3 Operational Inputs -->
          <path d="M420 214 L448 214 L448 150 L476 150" fill="none" stroke="var(--accent)" stroke-width="1.8" marker-end="url(#aPri)"/>
          <path d="M448 214 L476 214" fill="none" stroke="var(--accent)" stroke-width="1.8" marker-end="url(#aPri)"/>
          <path d="M448 214 L448 278 L476 278" fill="none" stroke="var(--accent)" stroke-width="1.8" marker-end="url(#aPri)"/>

          <!-- Block 3: 3 Operational Inputs -->
          <rect x="480" y="118" width="212" height="58" rx="8" fill="var(--teal-soft)" stroke="var(--teal)" stroke-width="1.6"/>
          <text x="586" y="142" text-anchor="middle" fill="var(--fg)" font-size="13" font-weight="700">근태 정산 · 마감 락</text>
          <text x="586" y="162" text-anchor="middle" fill="var(--teal)" font-size="11">급여 하위 통합 · 변경 시 재합산</text>

          <rect x="480" y="185" width="212" height="58" rx="8" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.4"/>
          <text x="586" y="209" text-anchor="middle" fill="var(--fg)" font-size="13" font-weight="700">수시이슈 · 서류작성</text>
          <text x="586" y="229" text-anchor="middle" fill="var(--muted)" font-size="11">출산·육아·산재 · 계약·사직·취업규칙</text>

          <rect x="480" y="252" width="212" height="58" rx="8" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.4"/>
          <text x="586" y="276" text-anchor="middle" fill="var(--fg)" font-size="13" font-weight="700">인사평가 · 일용직(24명)</text>
          <text x="586" y="296" text-anchor="middle" fill="var(--muted)" font-size="11">NCS 평가·인상안 · 일당·비자코드</text>

          <!-- Merge into Payroll & Statutory Engine -->
          <path d="M692 147 L720 147 L720 214 L748 214" fill="none" stroke="var(--teal)" stroke-width="2" marker-end="url(#aTea)"/>
          <path d="M692 214 L748 214" fill="none" stroke="var(--accent)" stroke-width="1.8"/>
          <path d="M692 281 L720 281 L720 214" fill="none" stroke="var(--accent)" stroke-width="1.8"/>

          <!-- Block 4: Payroll & Statutory Engine -->
          <rect x="752" y="116" width="352" height="196" rx="10" fill="var(--surface)" stroke="var(--teal)" stroke-width="2"/>
          <rect x="752" y="116" width="352" height="34" rx="10" fill="var(--teal)"/>
          <rect x="752" y="140" width="352" height="10" fill="var(--teal)"/>
          <text x="928" y="138" text-anchor="middle" fill="#ffffff" font-size="13.5" font-weight="700">급여 산출 · 검증 · 법정 신고 엔진</text>

          <rect x="768" y="164" width="154" height="58" rx="7" fill="var(--recessed)" stroke="var(--border)"/>
          <text x="845" y="187" text-anchor="middle" fill="var(--fg)" font-size="12" font-weight="700">급여 입력 · 조회</text>
          <text x="845" y="206" text-anchor="middle" fill="var(--muted)" font-size="10.5">산출식·변수 스냅샷</text>

          <rect x="934" y="164" width="154" height="58" rx="7" fill="var(--recessed)" stroke="var(--border)"/>
          <text x="1011" y="187" text-anchor="middle" fill="var(--fg)" font-size="12" font-weight="700">4대보험 · 민원서식 12</text>
          <text x="1011" y="206" text-anchor="middle" fill="var(--muted)" font-size="10.5">예외 6명 · 이직확인서</text>

          <rect x="768" y="232" width="154" height="58" rx="7" fill="var(--recessed)" stroke="var(--border)"/>
          <text x="845" y="255" text-anchor="middle" fill="var(--fg)" font-size="12" font-weight="700">보수총액 대사 실습</text>
          <text x="845" y="274" text-anchor="middle" fill="var(--muted)" font-size="10.5">월별 ±상쇄 경고</text>

          <rect x="934" y="232" width="154" height="58" rx="7" fill="var(--recessed)" stroke="var(--border)"/>
          <text x="1011" y="255" text-anchor="middle" fill="var(--fg)" font-size="12" font-weight="700">퇴직 · 연말 · 원천세</text>
          <text x="1011" y="274" text-anchor="middle" fill="var(--muted)" font-size="10.5">DB/DC · 간이지급</text>

          <text x="928" y="305" text-anchor="middle" fill="var(--teal)" font-size="10.5" font-weight="600">※ 기지급 원장 스냅샷 불변 보호 (과거 월 덮어쓰기 차단)</text>

          <!-- BOTTOM LAYER: Audit & Feedback -->
          <path d="M928 312 L928 344" stroke="var(--muted)" stroke-width="1.8" marker-end="url(#aMut)"/>
          <rect x="16" y="348" width="1088" height="56" rx="10" fill="var(--recessed)" stroke="var(--border-strong)"/>
          <text x="36" y="372" fill="var(--fg)" font-size="12.5" font-weight="700">AUDIT &amp; CONTROL LAYER · 7하원칙 감사로그 &amp; 예외 검토 피드백</text>
          <text x="36" y="392" fill="var(--muted)" font-size="11.5">확정·마감·수정 이력 추적 → 사내 운영 기준 및 급여 검증 절차 개선 (법령·원장 자동 변경 없이 담당자 검토 후 반영)</text>
        </svg>
      </div>

      <div class="slide-caption">
        <span><strong>아키텍처 의도:</strong> 모든 지급·신고 화면이 직원·계약 기준 원장과 근태 스냅샷을 공유해, 데이터가 화면마다 갈라지는 기존 HRIS의 정합성 문제를 줄였습니다.</span>
        <span class="cap-note">15 활성 / 17 전체 메뉴</span>
      </div>
    </section>

    <!-- ==================== SLIDE 03: CASE 1 SWIMLANE & GATE ==================== -->
    <section class="slide" data-slide="3">
      <div class="slide-head">
        <div>
          <div class="eyebrow">02 · Case 1 · Cross-Check Gate &amp; Exception Triage</div>
          <h2>근태–급여 자동 크로스체크 및 336명 4대보험 예외 우선 검토</h2>
        </div>
        <span class="slide-meta">03 / 08 · Swimlane Process Diagram</span>
      </div>

      <div class="slide-visual">
        <svg viewBox="0 0 1120 420" role="img" aria-label="사례 1 스윔레인 및 크로스체크 게이트 다이어그램">
          <defs>
            <marker id="sPri" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--accent)"/></marker>
            <marker id="sRos" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--rose)"/></marker>
            <marker id="sTea" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--teal)"/></marker>
          </defs>

          <!-- 4 Horizontal Swimlanes -->
          <!-- Lane 1 -->
          <rect x="12" y="10" width="1096" height="88" rx="8" fill="var(--recessed)" stroke="var(--border)"/>
          <rect x="12" y="10" width="132" height="88" rx="8" fill="var(--surface)" stroke="var(--border)"/>
          <text x="78" y="48" text-anchor="middle" fill="var(--fg)" font-size="12" font-weight="700">1. 인사원장</text>
          <text x="78" y="66" text-anchor="middle" fill="var(--muted)" font-size="10.5">직원·계약·휴직</text>

          <rect x="166" y="26" width="210" height="56" rx="8" fill="var(--surface)" stroke="var(--border-strong)"/>
          <text x="271" y="50" text-anchor="middle" fill="var(--fg)" font-size="12.5" font-weight="700">입퇴사 · 휴직 · 감면 원천</text>
          <text x="271" y="69" text-anchor="middle" fill="var(--muted)" font-size="11">2026-12 가상 급여 336명 기준</text>

          <!-- Lane 2 -->
          <rect x="12" y="108" width="1096" height="104" rx="8" fill="var(--surface)" stroke="var(--border)"/>
          <rect x="12" y="108" width="132" height="104" rx="8" fill="var(--teal-soft)" stroke="var(--teal)"/>
          <text x="78" y="154" text-anchor="middle" fill="var(--teal)" font-size="12" font-weight="700">2. 근태 · 게이트</text>
          <text x="78" y="172" text-anchor="middle" fill="var(--teal)" font-size="10.5">자동 크로스체크</text>

          <rect x="166" y="132" width="184" height="56" rx="8" fill="var(--surface)" stroke="var(--teal)" stroke-width="1.5"/>
          <text x="258" y="156" text-anchor="middle" fill="var(--fg)" font-size="12.5" font-weight="700">근태 정산 · 일괄수정</text>
          <text x="258" y="174" text-anchor="middle" fill="var(--muted)" font-size="10.5">연차·휴무·연장/야간 집계</text>

          <path d="M271 82 L271 128" stroke="var(--accent)" stroke-width="1.7" marker-end="url(#sPri)"/>
          <path d="M350 160 L396 160" stroke="var(--teal)" stroke-width="1.8" marker-end="url(#sTea)"/>

          <!-- Gate Diamond -->
          <polygon points="462,122 526,160 462,198 398,160" fill="var(--amber-soft)" stroke="var(--amber)" stroke-width="1.6"/>
          <text x="462" y="156" text-anchor="middle" fill="var(--fg)" font-size="11.5" font-weight="700">근태 마감</text>
          <text x="462" y="172" text-anchor="middle" fill="var(--amber)" font-size="10.5" font-weight="700">완료 여부?</text>

          <!-- NO branch -->
          <path d="M526 160 L578 160" stroke="var(--rose)" stroke-width="1.6" stroke-dasharray="4 3" marker-end="url(#sRos)"/>
          <text x="552" y="152" text-anchor="middle" fill="var(--rose)" font-size="10.5" font-weight="700">미마감</text>
          <rect x="582" y="128" width="194" height="64" rx="8" fill="var(--rose-soft)" stroke="var(--rose)" stroke-width="1.3"/>
          <text x="679" y="152" text-anchor="middle" fill="var(--rose)" font-size="12" font-weight="700">급여 마감 차단 🔒</text>
          <text x="679" y="171" text-anchor="middle" fill="var(--fg-sub)" font-size="10.5">근태 수정 시 급여 스냅샷</text>
          <text x="679" y="185" text-anchor="middle" fill="var(--fg-sub)" font-size="10.5">자동 무효화 → 재합산 유도</text>

          <!-- Lane 3 -->
          <rect x="12" y="222" width="1096" height="92" rx="8" fill="var(--recessed)" stroke="var(--border)"/>
          <rect x="12" y="222" width="132" height="92" rx="8" fill="var(--accent-soft)" stroke="var(--accent)"/>
          <text x="78" y="262" text-anchor="middle" fill="var(--accent)" font-size="12" font-weight="700">3. 4대보험 점검</text>
          <text x="78" y="280" text-anchor="middle" fill="var(--accent)" font-size="10.5">내부 규칙 분류</text>

          <!-- YES branch down to Lane 3 -->
          <path d="M462 198 L462 238" stroke="var(--teal)" stroke-width="2" marker-end="url(#sTea)"/>
          <text x="486" y="218" fill="var(--teal)" font-size="10.5" font-weight="700">마감 완료</text>

          <rect x="356" y="242" width="212" height="54" rx="8" fill="var(--surface)" stroke="var(--accent)" stroke-width="1.6"/>
          <text x="462" y="265" text-anchor="middle" fill="var(--fg)" font-size="12.5" font-weight="700">336명 자동 점검 엔진</text>
          <text x="462" y="284" text-anchor="middle" fill="var(--muted)" font-size="11">급여·감면·보수총액 규칙 대조</text>

          <path d="M568 269 L616 269 L616 248 L646 248" fill="none" stroke="var(--muted)" stroke-width="1.6" marker-end="url(#sPri)"/>
          <path d="M616 269 L616 289 L646 289" fill="none" stroke="var(--accent)" stroke-width="2" marker-end="url(#sPri)"/>

          <rect x="650" y="230" width="206" height="36" rx="7" fill="var(--surface)" stroke="var(--border-strong)"/>
          <text x="753" y="253" text-anchor="middle" fill="var(--fg-sub)" font-size="12"><tspan font-weight="700" fill="var(--fg)">330명</tspan> · 점검 규칙 미해당</text>

          <rect x="650" y="272" width="206" height="36" rx="7" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.6"/>
          <text x="753" y="295" text-anchor="middle" fill="var(--accent)" font-size="12.5" font-weight="700">6명 · 검토 사유 표시 (우선)</text>

          <!-- Lane 4 -->
          <rect x="12" y="324" width="1096" height="86" rx="8" fill="var(--surface)" stroke="var(--border)"/>
          <rect x="12" y="324" width="132" height="86" rx="8" fill="var(--ink)"/>
          <text x="78" y="362" text-anchor="middle" fill="var(--ink-fg)" font-size="12" font-weight="700">4. 담당자 조회</text>
          <text x="78" y="380" text-anchor="middle" fill="var(--ink-fg)" opacity="0.78" font-size="10.5">목적별 정렬·검토</text>

          <path d="M856 290 L910 290 L910 340" fill="none" stroke="var(--accent)" stroke-width="2" marker-end="url(#sPri)"/>

          <rect x="166" y="340" width="440" height="54" rx="8" fill="var(--recessed)" stroke="var(--border-strong)"/>
          <text x="386" y="362" text-anchor="middle" fill="var(--fg)" font-size="12.5" font-weight="700">목적별 정렬 통일: 이름 가나다순 ↔ 이슈 유무 우선 정렬</text>
          <text x="386" y="381" text-anchor="middle" fill="var(--muted)" font-size="11">검색·필터 중에도 전체 336명 기준 판정 유지 · 중복 요약 카드 제거</text>

          <rect x="630" y="340" width="458" height="54" rx="8" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
          <text x="859" y="362" text-anchor="middle" fill="var(--fg)" font-size="12.5" font-weight="700">담당자 우선 검토 진입점 압축 (336명 → 검토 사유 6명)</text>
          <text x="859" y="381" text-anchor="middle" fill="var(--muted)" font-size="11">※ 실제 공단 고지서 일치 여부 · 미탐지율(330명 포함) · 시간 단축은 미측정</text>
        </svg>
      </div>

      <div class="slide-caption">
        <span><strong>해결한 목적:</strong> 근태 정산 결과의 급여 반영을 마감 게이트로 크로스체크하고, 가나다순 조회와 이슈 우선 검토를 한 테이블에서 일관되게 처리합니다.</span>
        <span class="cap-note">336명 정렬 대조 통과</span>
      </div>
    </section>

    <!-- ==================== SLIDE 04: CASE 2 RULE-TO-SYSTEM PIPELINE ==================== -->
    <section class="slide" data-slide="4">
      <div class="slide-head">
        <div>
          <div class="eyebrow">03 · Case 2 · Master Rule-to-System Governance</div>
          <h2>취업규칙 자동 작성 · 원문 기준값(키워드) 추출 및 회사 설정 대조</h2>
        </div>
        <span class="slide-meta">04 / 08 · Policy Governance Flow</span>
      </div>

      <div class="slide-visual">
        <svg viewBox="0 0 1120 420" role="img" aria-label="취업규칙 자동 작성 및 시스템 설정 대조 파이프라인">
          <defs>
            <marker id="rPri" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--accent)"/></marker>
            <marker id="rTea" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--teal)"/></marker>
            <marker id="rAmb" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--amber)"/></marker>
          </defs>

          <!-- Top 4-Stage Pipeline -->
          <!-- Stage 1 -->
          <rect x="16" y="18" width="244" height="172" rx="10" fill="var(--surface)" stroke="var(--accent)" stroke-width="1.8"/>
          <rect x="16" y="18" width="244" height="32" rx="10" fill="var(--accent)"/>
          <rect x="16" y="42" width="244" height="8" fill="var(--accent)"/>
          <text x="138" y="39" text-anchor="middle" fill="#ffffff" font-size="12.5" font-weight="700">1. 서류작성 &gt; 취업규칙</text>
          <text x="32" y="76" fill="var(--fg)" font-size="13" font-weight="700">사업장 맞춤 자동 작성</text>
          <text x="32" y="98" fill="var(--muted)" font-size="11.5">• 근무형태 · 운영 제도 선택</text>
          <text x="32" y="118" fill="var(--muted)" font-size="11.5">• 필수 조항 누락 자동 점검</text>
          <text x="32" y="138" fill="var(--muted)" font-size="11.5">• 회사 지급일 불일치 검증</text>
          <rect x="32" y="154" width="212" height="24" rx="5" fill="var(--accent-soft)"/>
          <text x="138" y="170" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="700">개정 초안 자동 생성</text>

          <path d="M260 104 L292 104" stroke="var(--accent)" stroke-width="2" marker-end="url(#rPri)"/>

          <!-- Stage 2 -->
          <rect x="296" y="18" width="218" height="172" rx="10" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.5"/>
          <rect x="296" y="18" width="218" height="32" rx="10" fill="var(--recessed)"/>
          <text x="405" y="39" text-anchor="middle" fill="var(--fg)" font-size="12.5" font-weight="700">2. 회사정보 &gt; 취업규칙</text>
          <text x="312" y="76" fill="var(--fg)" font-size="13" font-weight="700">단일 원문 · 버전 보관</text>
          <text x="312" y="98" fill="var(--muted)" font-size="11.5">• 확정/검토 원문 중앙 저장</text>
          <text x="312" y="118" fill="var(--muted)" font-size="11.5">• 시행일 · 버전 이력 관리</text>
          <text x="312" y="138" fill="var(--muted)" font-size="11.5">• 4개 메뉴가 동일 원문 참조</text>
          <rect x="312" y="154" width="186" height="24" rx="5" fill="var(--recessed)"/>
          <text x="405" y="170" text-anchor="middle" fill="var(--fg-sub)" font-size="11" font-weight="600">단순 첨부파일 탈피</text>

          <path d="M514 104 L546 104" stroke="var(--accent)" stroke-width="2" marker-end="url(#rPri)"/>

          <!-- Stage 3 (Core Highlight) -->
          <rect x="550" y="18" width="284" height="172" rx="10" fill="var(--teal-soft)" stroke="var(--teal)" stroke-width="2"/>
          <rect x="550" y="18" width="284" height="32" rx="10" fill="var(--teal)"/>
          <rect x="550" y="42" width="284" height="8" fill="var(--teal)"/>
          <text x="692" y="39" text-anchor="middle" fill="#ffffff" font-size="12.5" font-weight="700">3. 급여설정 &gt; 취업규칙 ★핵심</text>
          <text x="566" y="76" fill="var(--fg)" font-size="13" font-weight="700">원문 기준값(키워드) 추출·대조</text>
          <text x="566" y="98" fill="var(--fg-sub)" font-size="11.5">• 지급일 · 주 소정시간 · 월 209h 추출</text>
          <text x="566" y="118" fill="var(--fg-sub)" font-size="11.5">• 연장/야간/휴일 가산율 · 연차 기준 대조</text>
          <text x="566" y="138" fill="var(--fg-sub)" font-size="11.5">• 중복되던 [급여설정 &gt; 제도] 탭 제거</text>
          <rect x="566" y="154" width="252" height="24" rx="5" fill="var(--surface)" stroke="var(--teal)"/>
          <text x="692" y="170" text-anchor="middle" fill="var(--teal)" font-size="11" font-weight="700">불일치 알림 → 원천 설정 바로 열기</text>

          <path d="M834 104 L866 104" stroke="var(--accent)" stroke-width="2" marker-end="url(#rPri)"/>

          <!-- Stage 4 -->
          <rect x="870" y="18" width="234" height="172" rx="10" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.5"/>
          <rect x="870" y="18" width="234" height="32" rx="10" fill="var(--recessed)"/>
          <text x="987" y="39" text-anchor="middle" fill="var(--fg)" font-size="12.5" font-weight="700">4. 연간업무관리</text>
          <text x="886" y="76" fill="var(--fg)" font-size="13" font-weight="700">개정 업무 7단계 추적</text>
          <text x="886" y="98" fill="var(--muted)" font-size="11.5">• 의견청취 · 동의 · 신고 · 게시</text>
          <text x="886" y="118" fill="var(--muted)" font-size="11.5">• 문서 연결 일정 자동 동기화</text>
          <text x="886" y="138" fill="var(--muted)" font-size="11.5">• 중복 기본 일정만 자동 숨김</text>
          <rect x="886" y="154" width="202" height="24" rx="5" fill="var(--recessed)"/>
          <text x="987" y="170" text-anchor="middle" fill="var(--fg-sub)" font-size="11" font-weight="600">수기 변경 일정은 유지</text>

          <!-- Bottom Left: Keyword-to-System Mapping Table Visual -->
          <path d="M692 190 L692 224" stroke="var(--teal)" stroke-width="1.8" marker-end="url(#rTea)"/>
          <rect x="16" y="228" width="698" height="176" rx="10" fill="var(--recessed)" stroke="var(--border-strong)"/>
          <text x="34" y="253" fill="var(--fg)" font-size="12.5" font-weight="700">원문 키워드 추출 → 회사 시스템 설정 대조 구조 (기존 확정 급여 임의 덮어쓰기 금지)</text>

          <rect x="34" y="268" width="154" height="118" rx="8" fill="var(--surface)" stroke="var(--border)"/>
          <text x="111" y="292" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="700">근로시간 조항</text>
          <text x="111" y="314" text-anchor="middle" fill="var(--fg)" font-size="12" font-weight="700">주 40h · 월 209h</text>
          <text x="111" y="336" text-anchor="middle" fill="var(--muted)" font-size="10.5">↓ 대조</text>
          <text x="111" y="356" text-anchor="middle" fill="var(--fg-sub)" font-size="11">근로시간 산출기준</text>
          <text x="111" y="372" text-anchor="middle" fill="var(--muted)" font-size="10">개별 근로계약 설정</text>

          <rect x="200" y="268" width="154" height="118" rx="8" fill="var(--surface)" stroke="var(--border)"/>
          <text x="277" y="292" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="700">임금·가산 조항</text>
          <text x="277" y="314" text-anchor="middle" fill="var(--fg)" font-size="12" font-weight="700">지급일 · 1.5x/2.0x</text>
          <text x="277" y="336" text-anchor="middle" fill="var(--muted)" font-size="10.5">↓ 대조</text>
          <text x="277" y="356" text-anchor="middle" fill="var(--fg-sub)" font-size="11">급여 산출기준</text>
          <text x="277" y="372" text-anchor="middle" fill="var(--muted)" font-size="10">기본 지급일 · 배율</text>

          <rect x="366" y="268" width="154" height="118" rx="8" fill="var(--surface)" stroke="var(--border)"/>
          <text x="443" y="292" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="700">휴가·휴일 조항</text>
          <text x="443" y="314" text-anchor="middle" fill="var(--fg)" font-size="12" font-weight="700">연차 · 약정휴일</text>
          <text x="443" y="336" text-anchor="middle" fill="var(--muted)" font-size="10.5">↓ 대조</text>
          <text x="443" y="356" text-anchor="middle" fill="var(--fg-sub)" font-size="11">연차 · 회사 캘린더</text>
          <text x="443" y="372" text-anchor="middle" fill="var(--muted)" font-size="10">유급휴가 원장 반영</text>

          <rect x="532" y="268" width="164" height="118" rx="8" fill="var(--amber-soft)" stroke="var(--amber)"/>
          <text x="614" y="292" text-anchor="middle" fill="var(--amber)" font-size="11" font-weight="700">불일치 감지 가드</text>
          <text x="614" y="316" text-anchor="middle" fill="var(--fg)" font-size="12" font-weight="700">차이 항목 팝업</text>
          <text x="614" y="338" text-anchor="middle" fill="var(--fg-sub)" font-size="10.5">담당자 검토 후</text>
          <text x="614" y="355" text-anchor="middle" fill="var(--fg-sub)" font-size="10.5">원천 설정 직접 수정</text>
          <text x="614" y="373" text-anchor="middle" fill="var(--muted)" font-size="10">기지급 급여 보호</text>

          <!-- Bottom Right: Deduplication Rule -->
          <path d="M987 190 L987 224" stroke="var(--amber)" stroke-width="1.8" marker-end="url(#rAmb)"/>
          <rect x="734" y="228" width="370" height="176" rx="10" fill="var(--surface)" stroke="var(--border-strong)"/>
          <text x="752" y="253" fill="var(--fg)" font-size="12.5" font-weight="700">연간 일정 중복 제거 분기 (4개 조건 확인)</text>
          <rect x="752" y="268" width="334" height="36" rx="6" fill="var(--teal-soft)" stroke="var(--teal)"/>
          <text x="764" y="290" fill="var(--fg)" font-size="11"><tspan font-weight="700">문서 일정 + 미수정 기본 일정</tspan> → 기본 일정 숨김 (2→1)</text>
          <rect x="752" y="312" width="334" height="36" rx="6" fill="var(--recessed)" stroke="var(--border)"/>
          <text x="764" y="334" fill="var(--fg-sub)" font-size="11"><tspan font-weight="700" fill="var(--fg)">수기 수정한 업무/단계</tspan> → 중복이라도 그대로 보존 (2→2)</text>
          <rect x="752" y="356" width="334" height="32" rx="6" fill="var(--recessed)" stroke="var(--border)"/>
          <text x="766" y="376" fill="var(--muted)" font-size="11">※ 다회 개정 후 연결 영속성은 추가 검증 과제</text>
        </svg>
      </div>

      <div class="slide-caption">
        <span><strong>해결한 목적:</strong> 취업규칙 자동 작성과 원문 기준값(키워드) 추출을 통해 사내 규정과 급여·근로시간 시스템 설정의 괴리를 줄이고 중복 일정만 정리했습니다.</span>
        <span class="cap-note">4개 메뉴 공유 · 개정 7단계</span>
      </div>
    </section>

    <!-- ==================== SLIDE 05: CASE 3 ASYNC TIMELINE ==================== -->
    <section class="slide" data-slide="5">
      <div class="slide-head">
        <div>
          <div class="eyebrow">04 · Case 3 · Bootstrapping &amp; Integrity Trade-off</div>
          <h2>최근 월 선진입 × 집계 중 연간 합계 보호 (대기 화면 · 백업 제한)</h2>
        </div>
        <span class="slide-meta">05 / 08 · Async Architecture Timeline</span>
      </div>

      <div class="slide-visual">
        <svg viewBox="0 0 1120 420" role="img" aria-label="초기 진입 대안 비교 타임라인 다이어그램">
          <defs>
            <marker id="tPri" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--accent)"/></marker>
            <marker id="tTea" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--teal)"/></marker>
          </defs>

          <!-- Timeline Axis Header -->
          <text x="236" y="24" fill="var(--muted)" font-size="11" font-weight="700">t = 0 (초기 진입)</text>
          <text x="580" y="24" fill="var(--muted)" font-size="11" font-weight="700">백그라운드 과거 이력 생성 (2025-01 ~ 2026-09 · 21개월)</text>
          <text x="1030" y="24" fill="var(--muted)" font-size="11" font-weight="700">집계 완료</text>
          <line x1="236" y1="32" x2="1095" y2="32" stroke="var(--border-strong)" stroke-width="1.5"/>
          <line x1="236" y1="32" x2="236" y2="395" stroke="var(--border)" stroke-dasharray="3 3"/>
          <line x1="940" y1="32" x2="940" y2="395" stroke="var(--border)" stroke-dasharray="3 3"/>

          <!-- Option A -->
          <rect x="16" y="48" width="204" height="82" rx="8" fill="var(--recessed)" stroke="var(--border)"/>
          <text x="30" y="72" fill="var(--muted)" font-size="10.5" font-weight="700">OPTION A · 기각</text>
          <text x="30" y="92" fill="var(--fg)" font-size="13" font-weight="700">전체 준비 후 진입</text>
          <text x="30" y="112" fill="var(--muted)" font-size="11">접근성 낮음 · 오인 위험 낮음</text>

          <rect x="236" y="58" width="700" height="58" rx="8" fill="var(--recessed)" stroke="var(--border-strong)" stroke-dasharray="5 3"/>
          <text x="586" y="83" text-anchor="middle" fill="var(--muted)" font-size="12.5" font-weight="700">21개월 전체 원장 생성 완료까지 화면 차단 (대기 중 이탈 우려)</text>
          <text x="586" y="102" text-anchor="middle" fill="var(--muted)" font-size="11">336명·다개월 정합성 검증을 시작하기 전 장시간 대기</text>
          <rect x="944" y="58" width="152" height="58" rx="8" fill="var(--surface)" stroke="var(--border-strong)"/>
          <text x="1020" y="91" text-anchor="middle" fill="var(--fg)" font-size="12" font-weight="600">화면 첫 진입</text>

          <!-- Option B -->
          <rect x="16" y="146" width="204" height="82" rx="8" fill="var(--recessed)" stroke="var(--border)"/>
          <text x="30" y="170" fill="var(--rose)" font-size="10.5" font-weight="700">OPTION B · 기각</text>
          <text x="30" y="190" fill="var(--fg)" font-size="13" font-weight="700">전체 화면 무제한 선표시</text>
          <text x="30" y="210" fill="var(--muted)" font-size="11">접근성 높음 · 0원 오인 위험 높음</text>

          <rect x="236" y="156" width="190" height="58" rx="8" fill="var(--surface)" stroke="var(--border-strong)"/>
          <text x="331" y="189" text-anchor="middle" fill="var(--fg)" font-size="12" font-weight="600">전체 화면 선표시</text>
          <rect x="434" y="156" width="502" height="58" rx="8" fill="var(--rose-soft)" stroke="var(--rose)" stroke-width="1.4"/>
          <text x="685" y="181" text-anchor="middle" fill="var(--rose)" font-size="12.5" font-weight="700">⚠️ 계산 전 연간 급여 합계가 ‘0원’처럼 노출</text>
          <text x="685" y="200" text-anchor="middle" fill="var(--fg-sub)" font-size="11">급여 실무에서 가장 치명적인 숫자 신뢰 훼손 + 불완전 백업 내보내기 가능</text>
          <rect x="944" y="156" width="152" height="58" rx="8" fill="var(--surface)" stroke="var(--border)"/>
          <text x="1020" y="189" text-anchor="middle" fill="var(--muted)" font-size="11.5">숫자 뒤늦게 변경</text>

          <!-- Option C (Adopted) -->
          <rect x="16" y="246" width="204" height="150" rx="10" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="2"/>
          <rect x="30" y="260" width="66" height="20" rx="4" fill="var(--ink)"/>
          <text x="63" y="274" text-anchor="middle" fill="var(--ink-fg)" font-size="10.5" font-weight="700">채택 · 안 C</text>
          <text x="30" y="302" fill="var(--fg)" font-size="13.5" font-weight="800">최근 월 우선 진입</text>
          <text x="30" y="320" fill="var(--fg)" font-size="13.5" font-weight="800">+ 미완성 영역 제한</text>
          <text x="30" y="346" fill="var(--fg-sub)" font-size="11">• 전체 집계 전 진입 가능</text>
          <text x="30" y="364" fill="var(--fg-sub)" font-size="11">• 연간 합계 대기 화면</text>
          <text x="30" y="382" fill="var(--fg-sub)" font-size="11">• 전체 백업 비활성화</text>

          <!-- Track C top lane: Active foreground -->
          <rect x="236" y="250" width="698" height="62" rx="8" fill="var(--teal-soft)" stroke="var(--teal)" stroke-width="1.6"/>
          <text x="256" y="276" fill="var(--teal)" font-size="12.5" font-weight="700">① 2026-12 실습 급여 선진입 (집계 0%에서도 메뉴·최근 월 확인 가능)</text>
          <text x="256" y="296" fill="var(--fg-sub)" font-size="11">상단 진행률(%) 배지 표시 · 빈 계약서 목록 조건일 때만 샘플 계약서 시드 (기존 데이터 보존)</text>

          <!-- Track C bottom lane: Guarded background -->
          <rect x="236" y="322" width="698" height="72" rx="8" fill="var(--amber-soft)" stroke="var(--amber)" stroke-width="1.4"/>
          <text x="256" y="346" fill="var(--amber)" font-size="12" font-weight="700">② 백그라운드 21개월(2025-01~2026-09) 생성 중 보호 가드</text>
          <rect x="256" y="356" width="214" height="26" rx="5" fill="var(--surface)" stroke="var(--border-strong)"/>
          <text x="363" y="373" text-anchor="middle" fill="var(--fg)" font-size="11" font-weight="600">연간 급여 합계 = 로딩 대기 화면</text>
          <rect x="480" y="356" width="196" height="26" rx="5" fill="var(--surface)" stroke="var(--border-strong)"/>
          <text x="578" y="373" text-anchor="middle" fill="var(--fg)" font-size="11" font-weight="600">전체 백업 내보내기 잠금 🔒</text>
          <rect x="686" y="356" width="234" height="26" rx="5" fill="var(--surface)" stroke="var(--border-strong)"/>
          <text x="803" y="373" text-anchor="middle" fill="var(--muted)" font-size="10.5">잔여 과제: 4대보험 탭 0명 일시 노출</text>

          <!-- Completion box -->
          <path d="M934 322 L942 322" stroke="var(--teal)" stroke-width="2" marker-end="url(#tTea)"/>
          <rect x="944" y="250" width="152" height="144" rx="8" fill="var(--ink)"/>
          <text x="1020" y="294" text-anchor="middle" fill="var(--ink-fg)" font-size="13" font-weight="700">집계 완료</text>
          <text x="1020" y="318" text-anchor="middle" fill="var(--ink-fg)" opacity="0.82" font-size="11">연간 합계</text>
          <text x="1020" y="335" text-anchor="middle" fill="var(--ink-fg)" opacity="0.82" font-size="11">일괄 표시 &amp;</text>
          <text x="1020" y="352" text-anchor="middle" fill="var(--ink-fg)" opacity="0.82" font-size="11">백업 활성화</text>
        </svg>
      </div>

      <div class="slide-caption">
        <span><strong>트레이드오프 판단:</strong> 격리 새 프로필 3회 시험에서 집계 0% 상태 메뉴 표시와 백업 비활성화를 확인했습니다. (실제 진입 시간·이탈률은 미측정)</span>
        <span class="cap-note">안 A 완결성 + 안 B 선진입 결합</span>
      </div>
    </section>

    <!-- ==================== SLIDE 06: BONUS CASE RECONCILIATION ==================== -->
    <section class="slide" data-slide="6">
      <div class="slide-head">
        <div>
          <div class="eyebrow">05 · Bonus Case · Remuneration Reconciliation</div>
          <h2>보수총액 대사 — 월별 ±상쇄 오류 경고 및 기지급 원장 비파괴 복원</h2>
        </div>
        <span class="slide-meta">06 / 08 · Offset Detection &amp; Audit-Safe Fallback</span>
      </div>

      <div class="slide-visual">
        <svg viewBox="0 0 1120 420" role="img" aria-label="보수총액 월별 상쇄 감지 및 비파괴 복원 도식">
          <defs>
            <marker id="bPri" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--accent)"/></marker>
            <marker id="bTea" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--teal)"/></marker>
          </defs>

          <!-- LEFT PANEL: Monthly Offset Trap Visual -->
          <rect x="16" y="14" width="530" height="306" rx="12" fill="var(--recessed)" stroke="var(--border-strong)"/>
          <text x="36" y="42" fill="var(--fg)" font-size="14" font-weight="700">① 연간 합계 ‘0원 착시’ (월별 ±상쇄 오류 감지)</text>
          <text x="36" y="61" fill="var(--muted)" font-size="11.5">기존 연간 총액 대조는 월별 과부족이 서로 상쇄되면 정상으로 오판</text>

          <!-- Baseline -->
          <line x1="56" y1="168" x2="510" y2="168" stroke="var(--border-strong)" stroke-width="1.5"/>
          <text x="38" y="172" fill="var(--muted)" font-size="10.5">0원</text>

          <!-- Jan +100 bar -->
          <rect x="92" y="102" width="76" height="66" rx="6" fill="var(--rose-soft)" stroke="var(--rose)" stroke-width="1.6"/>
          <text x="130" y="94" text-anchor="middle" fill="var(--rose)" font-size="12.5" font-weight="700">+100원</text>
          <text x="130" y="139" text-anchor="middle" fill="var(--rose)" font-size="11" font-weight="600">1월 과다</text>

          <!-- Feb -100 bar -->
          <rect x="206" y="168" width="76" height="66" rx="6" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.6"/>
          <text x="244" y="206" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="600">2월 과소</text>
          <text x="244" y="250" text-anchor="middle" fill="var(--accent)" font-size="12.5" font-weight="700">−100원</text>

          <!-- Arrow to Annual Sum -->
          <path d="M296 168 L346 168" stroke="var(--accent)" stroke-width="2" marker-end="url(#bPri)"/>

          <!-- Result Comparison -->
          <rect x="352" y="96" width="168" height="62" rx="8" fill="var(--surface)" stroke="var(--border-strong)"/>
          <text x="436" y="119" text-anchor="middle" fill="var(--muted)" font-size="10.5" font-weight="700">기존 연간 합계 비교</text>
          <text x="436" y="142" text-anchor="middle" fill="var(--fg)" font-size="13" font-weight="700">합계 0원 → 오류 누락</text>

          <rect x="352" y="176" width="168" height="72" rx="8" fill="var(--amber-soft)" stroke="var(--amber)" stroke-width="1.8"/>
          <text x="436" y="199" text-anchor="middle" fill="var(--amber)" font-size="10.5" font-weight="700">lemonpAI 월별 대사</text>
          <text x="436" y="219" text-anchor="middle" fill="var(--fg)" font-size="12.5" font-weight="700">상쇄 감지 경고</text>
          <text x="436" y="237" text-anchor="middle" fill="var(--fg-sub)" font-size="10.5">급여 원장 재검토 우선 안내</text>

          <rect x="36" y="268" width="490" height="36" rx="7" fill="var(--surface)" stroke="var(--border)"/>
          <text x="281" y="290" text-anchor="middle" fill="var(--fg-sub)" font-size="11"><tspan font-weight="700" fill="var(--fg)">항목별 산출식·변수 공개:</tspan> 최종 금액만 보여주지 않고 계산 근거를 화면에서 직접 역산</text>

          <!-- RIGHT PANEL: Non-Destructive Historical Fallback -->
          <rect x="574" y="14" width="530" height="306" rx="12" fill="var(--surface)" stroke="var(--border-strong)"/>
          <text x="594" y="42" fill="var(--fg)" font-size="14" font-weight="700">② 과거 누락 월 비파괴 복원 조회 (감사 증빙 보호)</text>
          <text x="594" y="61" fill="var(--muted)" font-size="11.5">과거 항목 기록이 생략된 월을 맞추려고 기지급 급여대장을 임의 수정하지 않음</text>

          <rect x="606" y="84" width="466" height="44" rx="8" fill="var(--recessed)" stroke="var(--border-strong)"/>
          <text x="839" y="111" text-anchor="middle" fill="var(--fg)" font-size="12.5" font-weight="700">과거 급여 월의 세부 항목 기록 누락 감지</text>

          <!-- Branch Left: Forbidden -->
          <path d="M720 128 L720 162" stroke="var(--rose)" stroke-width="1.6" stroke-dasharray="4 3"/>
          <rect x="606" y="164" width="222" height="78" rx="8" fill="var(--rose-soft)" stroke="var(--rose)"/>
          <text x="717" y="188" text-anchor="middle" fill="var(--rose)" font-size="12" font-weight="700">금지 · 기지급 원장 수정 ✕</text>
          <text x="717" y="209" text-anchor="middle" fill="var(--fg-sub)" font-size="11">과거 원장 덮어쓰기 차단</text>
          <text x="717" y="226" text-anchor="middle" fill="var(--fg-sub)" font-size="11">차액 임의 수당 변환 금지</text>

          <!-- Branch Right: Safe Read Fallback -->
          <path d="M956 128 L956 160" stroke="var(--teal)" stroke-width="2" marker-end="url(#bTea)"/>
          <rect x="844" y="164" width="228" height="78" rx="8" fill="var(--teal-soft)" stroke="var(--teal)" stroke-width="1.6"/>
          <text x="958" y="188" text-anchor="middle" fill="var(--teal)" font-size="12" font-weight="700">허용 · 읽기 전용 복원 조회 ✓</text>
          <text x="958" y="209" text-anchor="middle" fill="var(--fg)" font-size="11">기본급 ← 당시 지급 결과 참조</text>
          <text x="958" y="226" text-anchor="middle" fill="var(--fg)" font-size="11">상여·과세수당 ← 당시 입력 참조</text>

          <rect x="606" y="262" width="466" height="42" rx="7" fill="var(--recessed)" stroke="var(--border)"/>
          <text x="839" y="287" text-anchor="middle" fill="var(--fg-sub)" font-size="11.5">원본 급여 원장 불변 유지 · 최종 공단 신고 및 원장 정정은 담당자 확정 영역</text>

          <!-- Bottom Verification Split Bar -->
          <rect x="16" y="336" width="530" height="70" rx="10" fill="var(--surface)" stroke="var(--border-strong)"/>
          <text x="36" y="362" fill="var(--accent)" font-size="11" font-weight="700">계산 점검 범위</text>
          <text x="36" y="385" fill="var(--fg)" font-size="12.5" font-weight="600">336명 · 12개월 범위에서 월별 차액 상쇄 및 원장 유지 시나리오 확인</text>

          <rect x="574" y="336" width="530" height="70" rx="10" fill="var(--surface)" stroke="var(--border-strong)"/>
          <text x="594" y="362" fill="var(--muted)" font-size="11" font-weight="700">브라우저 확인 범위 (단위 분리 표기)</text>
          <text x="594" y="385" fill="var(--fg)" font-size="12.5" font-weight="600">Chrome에서 327명 · 3,408건 확인 (대상 선정 조건·건수 단위 추가 대조 필요)</text>
        </svg>
      </div>

      <div class="slide-caption">
        <span><strong>설계 의도:</strong> 연 1회 보수총액 신고 전에 숨어 있는 월별 상쇄 오류를 찾아내되, 기지급 원장은 건드리지 않는 안전한 사전 검증 구조입니다.</span>
        <span class="cap-note">계산 점검 · 브라우저 확인 분리</span>
      </div>
    </section>

    <!-- ==================== SLIDE 07: CONCEPTUAL ERD ==================== -->
    <section class="slide" data-slide="7">
      <div class="slide-head">
        <div>
          <div class="eyebrow">06 · Conceptual Data Model (ERD)</div>
          <h2>핵심 데이터 모델 — 인사 원장 · 근태 스냅샷 · 급여 근거 · 규정/감사 (12종)</h2>
        </div>
        <span class="slide-meta">07 / 08 · TypeScript Domain Model Summary</span>
      </div>

      <div class="slide-visual">
        <svg viewBox="0 0 1140 545" role="img" aria-label="12개 핵심 엔티티 개념 ERD">
          <defs>
            <marker id="eArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--muted)"/></marker>
            <marker id="eArrT" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--teal)"/></marker>
            <marker id="eArrA" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--amber)"/></marker>
          </defs>

          <!-- Relationship orthogonal lines -->
          <path d="M135 144 L135 190" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#eArr)"/>
          <path d="M254 70 L294 70" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#eArr)"/>
          <path d="M254 36 L276 36 L276 8 L754 8 L754 18" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#eArr)"/>
          <path d="M254 416 L276 416 L276 112 L294 112" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#eArr)"/>
          <path d="M254 256 L294 256" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#eArr)"/>
          <path d="M438 168 L438 202" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#eArr)"/>
          <path d="M578 136 L596 136 L596 410 L582 410" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#eArr)"/>
          <path d="M578 462 L610 462 L610 302 L624 302" fill="none" stroke="var(--teal)" stroke-width="2" marker-end="url(#eArrT)"/>
          <path d="M754 168 L754 194" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#eArr)"/>
          <path d="M754 342 L754 378" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#eArr)"/>
          <path d="M910 92 L882 92" fill="none" stroke="var(--amber)" stroke-width="1.8" stroke-dasharray="4 3" marker-end="url(#eArrA)"/>
          <path d="M1018 168 L1018 210" fill="none" stroke="var(--accent)" stroke-width="1.8" marker-end="url(#eArr)"/>

          <text x="264" y="64" fill="var(--muted)" font-size="10.5" font-weight="600">1:N</text>
          <text x="264" y="250" fill="var(--muted)" font-size="10.5" font-weight="600">1:N</text>
          <text x="142" y="172" fill="var(--muted)" font-size="10.5" font-weight="600">1:N</text>
          <text x="445" y="191" fill="var(--muted)" font-size="10.5" font-weight="600">1:N</text>
          <text x="762" y="185" fill="var(--muted)" font-size="10.5" font-weight="600">1:N</text>
          <text x="762" y="365" fill="var(--muted)" font-size="10.5" font-weight="600">1:1</text>
          <text x="1025" y="194" fill="var(--accent)" font-size="10.5" font-weight="600">1:N</text>

          ${renderErdBox(16, 20, 238, 'Company', 'var(--accent)', erd.Company)}
          ${renderErdBox(16, 194, 238, 'Organization', 'var(--accent)', erd.Organization)}
          ${renderErdBox(16, 370, 238, 'Person', 'var(--accent)', erd.Person)}
          ${renderErdBox(298, 20, 280, 'Employment', 'var(--accent)', erd.Employment)}
          ${renderErdBox(298, 206, 280, 'Assignment', 'var(--accent)', erd.Assignment)}
          ${renderErdBox(298, 370, 280, 'AttendanceMonthlySummary', 'var(--teal)', erd.AttendanceMonthlySummary)}
          ${renderErdBox(628, 20, 252, 'PayrollRun', 'var(--teal)', erd.PayrollRun)}
          ${renderErdBox(628, 198, 252, 'PayrollEntry', 'var(--teal)', erd.PayrollEntry)}
          ${renderErdBox(628, 382, 252, 'PayrollResult', 'var(--teal)', erd.PayrollResult)}
          ${renderErdBox(910, 20, 214, 'PolicyDocument', 'var(--ink)', erd.PolicyDocument)}
          ${renderErdBox(910, 214, 214, 'CalendarEvent', 'var(--ink)', erd.CalendarEvent)}
          ${renderErdBox(910, 392, 214, 'AuditLog', 'var(--ink)', erd.AuditLog)}
        </svg>
      </div>

      <div class="slide-caption">
        <span><strong>데이터 설계 요점:</strong> 자료형은 TypeScript 모델을 단순화한 개념 표기(JSON = 객체·배열)이며, 근태 스냅샷(<code>attendanceBasisSnapshot</code>)과 계산 근거(<code>calculationEvidence</code>)를 원장에 보존합니다.</span>
        <span class="cap-note">PK 기본키 · FK 외래키 · NN 필수</span>
      </div>
    </section>

    <!-- ==================== SLIDE 08: IA, OWNERSHIP & ROADMAP ==================== -->
    <section class="slide" data-slide="8">
      <div class="slide-head">
        <div>
          <div class="eyebrow">07 · Information Architecture · Ownership · Next Steps</div>
          <h2>전체 메뉴 구조 (${totalMenus}개) · 역할 분담 및 잔여 개선 과제</h2>
        </div>
        <span class="slide-meta">08 / 08 · Summary &amp; Closing</span>
      </div>

      <div class="slide-visual">
        <div class="board-3">
          <!-- Column 1: IA -->
          <div class="bpanel">
            <h3>메뉴 정보구조 (IA) <small>활성 ${totalActive} / 전체 ${totalMenus}</small></h3>
            <div class="ia-grid">${wsChips}</div>
            <div class="payroll-strip">
              <strong>급여 하위 업무 순서 (11탭):</strong> ${escapeHtml(menus.payrollMainTabs.join(' → '))}
            </div>
            <h3 style="margin-top:4px;">확장 모듈 <small>활성 ${menus.extensionActive.length} · 추후 ${menus.extensionPlanned.length}</small></h3>
            <div class="ia-grid">${extChips}</div>
          </div>

          <!-- Column 2: Ownership -->
          <div class="bpanel">
            <h3>역할 분담 <small>기획자 vs AI</small></h3>
            <div class="mini-box">
              <strong class="subh" style="color:var(--accent);">직접 수행한 기획·의사결정</strong>
              <ul class="mini-list">
                <li>인사원장 기준 <strong>급여→근태·일용직 통합</strong> 및 탭 순서 정렬</li>
                <li>취업규칙 <strong>자동 작성·기준값 대조</strong> 및 제도 탭 삭제 지시</li>
                <li><strong>최근 월 선진입 + 합계 보호(안 C)</strong> 트레이드오프 채택</li>
                <li>보수총액 1회차·이직확인서 입력 누락·정렬 결함 <strong>직접 제보</strong></li>
              </ul>
            </div>
            <div class="mini-box">
              <strong class="subh">AI 도구 활용</strong>
              <ul class="mini-list">
                <li>TypeScript / React 코드 구현 및 스타일 정리</li>
                <li>자동 검증 스크립트·브라우저 재현 테스트 보조</li>
                <li>데이터 모델 추출·시각화 덱 빌드 자동화</li>
              </ul>
            </div>
          </div>

          <!-- Column 3: Priority & Backlog -->
          <div class="bpanel">
            <h3>우선순위 &amp; 잔여 과제 <small>회고</small></h3>
            <div class="mini-box">
              <strong class="subh">위험 기반 우선순위</strong>
              <ul class="mini-list">
                <li><strong>P0:</strong> 미완성 합계 오인 방지 · 초기 대기 완화 · 수기 일정 보호</li>
                <li><strong>P1:</strong> 근태–급여 크로스체크 · 취업규칙 기준 대조 · 중복 정리</li>
                <li><strong>P2:</strong> 목적별 정렬 통일 · 간트 기호 · 달력 간격 정비</li>
              </ul>
            </div>
            <div class="mini-box" style="border-color:var(--amber);">
              <strong class="subh" style="color:var(--amber);">확인된 잔여 과제 (2건)</strong>
              <ul class="mini-list">
                <li><strong>집계 완료 시 탭 유지:</strong> 4대보험 탭 체류 중 완료 시 리마운트 복귀 분리 예정</li>
                <li><strong>0명 일시 노출 분리:</strong> 4대보험 연동 인원 로딩 / 실제 0건 / 오류 상태 분리 예정</li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div class="slide-caption">
        <span><strong>마무리:</strong> 라이브 프로토타입(<a href="https://very8erry.github.io/lemonpai-hris-prototype/" target="_blank" rel="noopener noreferrer" style="color:var(--accent);text-decoration:underline;text-underline-offset:2px;">https://very8erry.github.io/lemonpai-hris-prototype/</a>)에서 모든 도식과 원장 계산 흐름을 직접 확인하실 수 있습니다.</span>
        <span class="cap-note">가상 데이터 기반 개인 프로토타입</span>
      </div>
    </section>
  </main>

  <script>
    (function () {
      const root = document.documentElement;
      const savedTheme = localStorage.getItem('lemonpai_deck_theme');
      if (savedTheme === 'dark') root.setAttribute('data-theme', 'dark');

      document.getElementById('themeBtn')?.addEventListener('click', () => {
        const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        root.setAttribute('data-theme', next);
        localStorage.setItem('lemonpai_deck_theme', next);
      });

      const slides = Array.from(document.querySelectorAll('.slide'));
      let idx = 0;
      let present = false;
      const modeBtn = document.getElementById('modeBtn');
      const prevBtn = document.getElementById('prevBtn');
      const nextBtn = document.getElementById('nextBtn');
      const counter = document.getElementById('counter');

      function sync() {
        slides.forEach((s, i) => s.classList.toggle('current', i === idx));
        if (present) {
          document.body.classList.add('present-mode');
          modeBtn.textContent = '전체 스크롤 보기';
          modeBtn.classList.add('active');
          prevBtn.style.display = '';
          nextBtn.style.display = '';
          counter.textContent = (idx + 1) + ' / ' + slides.length;
        } else {
          document.body.classList.remove('present-mode');
          modeBtn.textContent = '발표 모드 (1장씩)';
          modeBtn.classList.remove('active');
          prevBtn.style.display = 'none';
          nextBtn.style.display = 'none';
          counter.textContent = slides.length + ' Slides';
        }
      }

      modeBtn?.addEventListener('click', () => { present = !present; sync(); });
      prevBtn?.addEventListener('click', () => { idx = Math.max(0, idx - 1); sync(); });
      nextBtn?.addEventListener('click', () => { idx = Math.min(slides.length - 1, idx + 1); sync(); });
      window.addEventListener('keydown', (e) => {
        if (!present) return;
        if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
          e.preventDefault(); idx = Math.min(slides.length - 1, idx + 1); sync();
        } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
          e.preventDefault(); idx = Math.max(0, idx - 1); sync();
        }
      });
      document.getElementById('printBtn')?.addEventListener('click', () => window.print());
      sync();
    })();
  </script>
</body>
</html>
`

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true })
  fs.writeFileSync(OUT_FILE, html, 'utf8')
  console.log(`[build-portfolio-deck] synced public/portfolio-deck.html (v${version}, menus=${totalMenus}, slides=8)`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildPortfolioDeck()
}

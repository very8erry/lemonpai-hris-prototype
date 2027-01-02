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

function parseDataCutoff() {
  const txt = readText('src/modules/operations/demoWorkCompletion.ts')
  return txt.match(/DEMO_WORK_CUTOFF\s*=\s*['"]([^'"]+)['"]/)?.[1] ?? '2026-12-18'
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
  const h = 30 + fields.length * 20 + 6
  const headerText = accent === 'var(--navy)' ? 'var(--navy-fg)' : '#ffffff'
  const pkColor = accent === 'var(--navy)' ? 'var(--accent)' : accent
  const rows = fields
    .map(
      (f, idx) =>
        `<text x="10" y="${46 + idx * 20}" fill="var(--fg)" font-size="10.5"${f.name === 'id' ? ' font-weight="700"' : ''}>${escapeHtml(f.name)}</text>` +
        `<text x="${w - 10}" y="${46 + idx * 20}" text-anchor="end" fill="${f.name === 'id' ? pkColor : 'var(--muted)'}" font-size="10"${f.name === 'id' ? ' font-weight="700"' : ''}>${escapeHtml(f.badge)}</text>`,
    )
    .join('')
  const countLabel = info ? ` (${info.totalFields})` : ''
  return `<g transform="translate(${x}, ${y})">
    <rect width="${w}" height="${h}" rx="8" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.2" />
    <rect width="${w}" height="25" rx="8" fill="${accent}" />
    <rect y="17" width="${w}" height="8" fill="${accent}" />
    <text x="10" y="16.5" fill="${headerText}" font-size="11" font-weight="700">${escapeHtml(title)}${countLabel}</text>
    ${rows}
  </g>`
}

/** Crisp 24x24 single-weight vector icon helpers rendered at (cx, cy) */
function icon(name, cx, cy, color = 'var(--navy)', scale = 1) {
  const paths = {
    users:
      '<circle cx="9" cy="8" r="3"/><path d="M3.5 18.5c0-3 2.5-4.5 5.5-4.5s5.5 1.5 5.5 4.5"/><circle cx="16.5" cy="9" r="2.2"/><path d="M16.5 13.8c2.2 0 4 1.2 4 3.7"/>',
    doc:
      '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 12h6M9 16h4"/>',
    clock:
      '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    wallet:
      '<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M16 12.5h5"/><circle cx="16.5" cy="12.5" r="1"/>',
    shield:
      '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z"/><path d="M9 12l2 2 4-4"/>',
    lock:
      '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>',
    scale:
      '<path d="M12 4v16M5 8h14M7 8l-3 6h6l-3-6zM17 8l-3 6h6l-3-6zM9 20h6"/>',
    calendar:
      '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    sliders:
      '<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="var(--surface)"/><circle cx="15" cy="12" r="2" fill="var(--surface)"/><circle cx="10" cy="17" r="2" fill="var(--surface)"/>',
    search:
      '<circle cx="10.5" cy="10.5" r="6"/><path d="M15.2 15.2L20 20"/>',
    briefcase:
      '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8.5 7V5a1.5 1.5 0 0 1 1.5-1.5h4A1.5 1.5 0 0 1 15.5 5v2"/>',
    sort:
      '<path d="M8 5v14M8 5l-3 3M8 5l3 3M16 19V5M16 19l-3-3M16 19l3-3"/>',
    check:
      '<circle cx="12" cy="12" r="9"/><path d="M8.5 12.2l2.3 2.3 4.8-5"/>',
    sync:
      '<path d="M19 8a7.5 7.5 0 0 0-13-2M5 16a7.5 7.5 0 0 0 13 2"/><path d="M19 4v4h-4M5 20v-4h4"/>',
    layers:
      '<path d="M12 3l9 4.5-9 4.5-9-4.5zM3 12l9 4.5 9-4.5M3 16.5L12 21l9-4.5"/>',
    alert:
      '<path d="M12 3.5L21 19.5H3z"/><path d="M12 9.5v4.5M12 16.8h.01"/>',
    unlock:
      '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 7.6-1.5"/>',
  }
  const s = scale
  const tx = cx - 12 * s
  const ty = cy - 12 * s
  return `<g transform="translate(${tx.toFixed(1)}, ${ty.toFixed(1)}) scale(${s})" fill="none" stroke="${color}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${paths[name] ?? paths.doc}</g>`
}

/** Pill label centered at (x, y) placed cleanly over connector lines */
function pill(x, y, text, bg = 'var(--accent-soft)', fg = 'var(--accent)', w = 78) {
  return `<g transform="translate(${x - w / 2}, ${y - 11})">
    <rect width="${w}" height="22" rx="11" fill="${bg}" stroke="var(--surface)" stroke-width="2"/>
    <text x="${w / 2}" y="14.5" text-anchor="middle" fill="${fg}" font-size="10.5" font-weight="700">${escapeHtml(text)}</text>
  </g>`
}

/** Clean tree node box for Slide 04 orthogonal lineage diagrams */
function treeNode(x, y, w, h, title, sub, tone = 'default') {
  const styles = {
    default: { bg: 'var(--surface)', stroke: 'var(--border-strong)', title: 'var(--fg)', sub: 'var(--muted)', sw: 1.3 },
    accent: { bg: 'var(--accent-soft)', stroke: 'var(--accent)', title: 'var(--accent)', sub: 'var(--fg-sub)', sw: 1.5 },
    teal: { bg: 'var(--teal-soft)', stroke: 'var(--teal)', title: 'var(--teal)', sub: 'var(--fg-sub)', sw: 1.5 },
    amber: { bg: 'var(--amber-soft)', stroke: 'var(--amber)', title: 'var(--amber)', sub: 'var(--fg-sub)', sw: 1.5 },
    navy: { bg: 'var(--navy)', stroke: 'var(--navy)', title: 'var(--navy-fg)', sub: 'var(--navy-fg)', sw: 1.6 },
  }
  const st = styles[tone] ?? styles.default
  const subOp = tone === 'navy' ? ' opacity="0.82"' : ''
  const cy = y + h / 2
  return `<g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${st.bg}" stroke="${st.stroke}" stroke-width="${st.sw}"/>
    <text x="${x + w / 2}" y="${sub ? cy - 3 : cy + 4}" text-anchor="middle" fill="${st.title}" font-size="12" font-weight="800">${escapeHtml(title)}</text>
    ${sub ? `<text x="${x + w / 2}" y="${cy + 13}" text-anchor="middle" fill="${st.sub}"${subOp} font-size="10">${escapeHtml(sub)}</text>` : ''}
  </g>`
}

export function buildPortfolioDeck() {
  const version = parseVersion()
  const dataCutoff = parseDataCutoff()
  const menus = parseMenus()
  const erd = parseSchemaErd()
  const totalActive = menus.workspace.length + menus.extensionActive.length
  const totalMenus = totalActive + menus.extensionPlanned.length
  const totalSlides = 12

  const html = `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>lemonpAI HRIS · B2B SaaS / ERP PM 포트폴리오 (v${escapeHtml(version)})</title>
  <style>
    :root {
      --canvas: #eef1f5;
      --surface: #ffffff;
      --stage: #f8fafc;
      --recessed: #f1f5f9;
      --fg: #0f172a;
      --fg-sub: #334155;
      --muted: #64748b;
      --border: #e2e8f0;
      --border-strong: #cbd5e1;
      --navy: #1b365d;
      --navy-fg: #ffffff;
      --accent: #2563eb;
      --accent-soft: #eff6ff;
      --teal: #0f766e;
      --teal-soft: #f0fdfa;
      --amber: #b45309;
      --amber-soft: #fffbeb;
      --rose: #be123c;
      --rose-soft: #fff1f2;
      --shadow: 0 10px 32px rgba(15, 23, 42, 0.08);
    }
    [data-theme="dark"] {
      --canvas: #0b1120;
      --surface: #111827;
      --stage: #0f172a;
      --recessed: #1e293b;
      --fg: #f8fafc;
      --fg-sub: #cbd5e1;
      --muted: #94a3b8;
      --border: #1e293b;
      --border-strong: #334155;
      --navy: #e2e8f0;
      --navy-fg: #0f172a;
      --accent: #60a5fa;
      --accent-soft: rgba(96, 165, 250, 0.14);
      --teal: #2dd4bf;
      --teal-soft: rgba(45, 212, 191, 0.13);
      --amber: #fbbf24;
      --amber-soft: rgba(251, 191, 36, 0.13);
      --rose: #fb7185;
      --rose-soft: rgba(251, 113, 133, 0.13);
      --shadow: 0 12px 38px rgba(0, 0, 0, 0.48);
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

    /* Sticky Deck Bar */
    .deck-bar {
      position: sticky; top: 0; z-index: 30;
      display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
      padding: 10px 24px;
      background: var(--surface); border-bottom: 1px solid var(--border);
    }
    .deck-brand { display: flex; align-items: center; gap: 10px; font-size: 13px; }
    .deck-brand strong { font-weight: 800; letter-spacing: -0.02em; color: var(--fg); }
    .deck-controls { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .btn {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 6px 12px; border-radius: 7px; border: 1px solid var(--border-strong);
      background: var(--surface); color: var(--fg); font-size: 12px; font-weight: 600;
      cursor: pointer; text-decoration: none;
    }
    .btn:hover { background: var(--recessed); }
    .btn.primary { background: var(--navy); border-color: var(--navy); color: var(--navy-fg); }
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

    /* 16:9 Slide Frame */
    .slide {
      width: 100%; max-width: 1200px; aspect-ratio: 16 / 9;
      background: var(--surface); border: 1px solid var(--border);
      border-radius: 16px; box-shadow: var(--shadow);
      padding: 28px 36px 22px;
      display: flex; flex-direction: column; justify-content: space-between;
      overflow: hidden; position: relative;
    }
    .slide-head {
      display: flex; align-items: flex-end; justify-content: space-between; gap: 16px;
      padding-bottom: 10px; border-bottom: 1px solid var(--border); flex: none;
    }
    .eyebrow {
      font-size: 11px; font-weight: 700; letter-spacing: 0.05em;
      color: var(--accent); text-transform: uppercase;
    }
    .slide-head h2 {
      margin: 3px 0 0; font-size: 21px; font-weight: 800; letter-spacing: -0.025em; line-height: 1.25;
    }
    .slide-meta { font-size: 11.5px; color: var(--muted); white-space: nowrap; font-variant-numeric: tabular-nums; }

    /* Visual Diagram Canvas (75%+ of slide) */
    .slide-visual {
      flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center;
      padding: 10px 0;
    }
    .slide-visual svg { width: 100%; height: 100%; max-height: 100%; display: block; }

    /* Concise 1-2 line Footer Caption */
    .slide-caption {
      flex: none; display: flex; align-items: center; justify-content: space-between; gap: 16px;
      padding: 10px 16px; border-radius: 10px;
      background: var(--stage); border: 1px solid var(--border); border-left: 3.5px solid var(--navy);
      font-size: 12.5px; line-height: 1.5; color: var(--fg-sub);
    }
    .slide-caption strong { color: var(--fg); }
    .slide-caption .cap-note { font-size: 11px; color: var(--muted); white-space: nowrap; }
    .slide-caption a { color: var(--accent); text-decoration: underline; text-underline-offset: 2px; }

    /* Cover Layout */
    .cover-grid {
      width: 100%; height: 100%; display: grid;
      grid-template-columns: 1.05fr 1fr; gap: 24px; align-items: center;
    }
    .cover-left h1 {
      margin: 12px 0 10px; font-size: 29px; font-weight: 800; line-height: 1.28; letter-spacing: -0.03em;
    }
    .cover-left p { margin: 0 0 14px; font-size: 13.5px; color: var(--muted); line-height: 1.6; }
    .cover-kpis {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: 14px;
    }
    .ckpi {
      background: var(--stage); border: 1px solid var(--border); border-radius: 10px; padding: 10px 13px;
    }
    .ckpi strong { display: block; font-size: 15.5px; font-weight: 800; color: var(--navy); letter-spacing: -0.02em; }
    .ckpi span { display: block; font-size: 11px; color: var(--muted); margin-top: 2px; }
    .cover-links { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .url-plain { font-size: 12px; color: var(--accent); text-decoration: underline; text-underline-offset: 3px; }

    svg text { font-family: "Pretendard", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", sans-serif; }

    @media screen and (max-width: 960px) {
      .slide { aspect-ratio: auto; padding: 20px; gap: 14px; }
      .cover-grid { grid-template-columns: 1fr; }
      .slide-caption { flex-direction: column; align-items: flex-start; gap: 4px; }
    }

    @page { size: A4 landscape; margin: 0; }
    @media print {
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      :root, [data-theme="dark"] {
        --canvas: #ffffff;
        --surface: #ffffff;
        --stage: #f8fafc;
        --recessed: #f1f5f9;
        --fg: #0f172a;
        --fg-sub: #334155;
        --muted: #64748b;
        --border: #e2e8f0;
        --border-strong: #cbd5e1;
        --navy: #1b365d;
        --navy-fg: #ffffff;
        --accent: #2563eb;
        --accent-soft: #eff6ff;
        --teal: #0f766e;
        --teal-soft: #f0fdfa;
        --amber: #b45309;
        --amber-soft: #fffbeb;
        --rose: #be123c;
        --rose-soft: #fff1f2;
      }
      .no-print { display: none !important; }
      body { background: #ffffff !important; }
      .deck { max-width: none; padding: 0; margin: 0; gap: 0; }
      body.present-mode .slide { display: flex !important; }
      .slide {
        width: 297mm; height: 210mm; max-width: none; aspect-ratio: auto;
        border: 0; border-radius: 0; box-shadow: none;
        padding: 12mm 14mm 10mm;
        page-break-after: always; break-after: page;
      }
      .slide:last-child { page-break-after: auto; break-after: auto; }
      .cover-grid { grid-template-columns: 1.05fr 1fr !important; }
      .slide-caption { flex-direction: row !important; }
    }
  </style>
</head>
<body>
  <header class="deck-bar no-print">
    <div class="deck-brand">
      <strong>lemonpAI HRIS · PM Portfolio</strong>
      <span style="color:var(--muted)">v${escapeHtml(version)} · 가로 도식형 (${totalSlides} Slides)</span>
    </div>
    <div class="deck-controls">
      <a class="btn" href="./portfolio.html">세로 문서형 보기</a>
      <button id="modeBtn" type="button" class="btn">발표 모드 (1장씩)</button>
      <button id="prevBtn" type="button" class="btn" style="display:none;">← 이전</button>
      <span id="counter" class="slide-counter">${totalSlides} Slides</span>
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
          <div class="eyebrow">B2B SaaS · HRIS PM 포트폴리오</div>
          <h2>lemonpAI HRIS — 가상 원장 기반 인사·급여 정합성 설계</h2>
        </div>
        <span class="slide-meta">01 / ${totalSlides} · v${escapeHtml(version)} · 실습 데이터 기준 ${escapeHtml(dataCutoff)}</span>
      </div>

      <div class="slide-visual">
        <div class="cover-grid">
          <div class="cover-left">
            <span style="display:inline-block;padding:4px 11px;border-radius:999px;background:var(--accent-soft);color:var(--accent);font-size:11.5px;font-weight:700;">실습 데이터 기준 ${escapeHtml(dataCutoff)} (2025-01 ~ 2026-12 원장)</span>
            <h1>규정·원장·근태·급여를<br/>하나의 구조로 연결한<br/>HRIS 정합성 설계 사례</h1>
            <p>사내 규정 불일치와 반복적인 급여·4대보험 수기 대조를 실전 규모 가상 원장으로 검증하고, 예외 중심의 업무 흐름으로 재설계했습니다.</p>
            <div class="cover-links">
              <a class="btn primary" href="https://very8erry.github.io/lemonpai-hris-prototype/" target="_blank" rel="noopener noreferrer">라이브 프로토타입 체험 ↗</a>
              <a class="url-plain" href="https://very8erry.github.io/lemonpai-hris-prototype/" target="_blank" rel="noopener noreferrer">very8erry.github.io/lemonpai-hris-prototype/</a>
            </div>
            <div class="cover-kpis">
              <div class="ckpi"><strong>336명 · 과거 21개월</strong><span>재직 327·휴직 9 (퇴직 38 포함 374 · 일용 24)</span></div>
              <div class="ckpi"><strong>${totalMenus}개 메뉴 (활성 ${totalActive})</strong><span>운영 ${menus.workspace.length} · 확장 ${menus.extensionActive.length} 활성 · 추후 ${menus.extensionPlanned.length}(AI실습·인재개발)</span></div>
              <div class="ckpi"><strong>대표 3건 + 보강 1건</strong><span>크로스체크 · 취업규칙 · 초기진입 · 보수대사</span></div>
              <div class="ckpi"><strong>직접 검증 가능</strong><span>브라우저 내 원장 계산 · 예외 분류 확인</span></div>
            </div>
          </div>

          <!-- 3-Circle Venn Intersection (re-centered inward toward true circle centers) -->
          <svg viewBox="0 0 520 400" role="img" aria-label="규정 기준, 단일 인사원장, 급여 검증 핵심 교집합">
            <rect x="6" y="6" width="508" height="388" rx="18" fill="var(--stage)" stroke="var(--border)"/>
            <text x="260" y="30" text-anchor="middle" fill="var(--muted)" font-size="11" font-weight="700" letter-spacing="0.04em">핵심 설계 교집합</text>

            <!-- Top Circle (cx=260, cy=140, r=96; content shifted down closer to circle center) -->
            <circle data-venn="top" cx="260" cy="140" r="96" fill="var(--amber-soft)" fill-opacity="0.78" stroke="var(--amber)" stroke-width="1.8"/>
            ${icon('scale', 260, 100, 'var(--amber)', 1.0)}
            <text data-venn-label="top" x="260" y="131" text-anchor="middle" fill="var(--fg)" font-size="13.5" font-weight="800">규정 · 법령 기준</text>
            <text x="260" y="149" text-anchor="middle" fill="var(--muted)" font-size="10.5">취업규칙 · 15개 기관</text>

            <!-- Bottom Left Circle (cx=176, cy=266, r=96; content shifted right to x=170, near cx=176) -->
            <circle data-venn="left" cx="176" cy="266" r="96" fill="var(--accent-soft)" fill-opacity="0.78" stroke="var(--accent)" stroke-width="1.8"/>
            ${icon('users', 170, 248, 'var(--accent)', 1.0)}
            <text data-venn-label="left" x="170" y="279" text-anchor="middle" fill="var(--fg)" font-size="13" font-weight="800">단일 인사 원장</text>
            <text x="170" y="297" text-anchor="middle" fill="var(--muted)" font-size="10">고용·계약·휴직 마스터</text>

            <!-- Bottom Right Circle (cx=344, cy=266, r=96; mirror content shifted left to x=350, near cx=344) -->
            <circle data-venn="right" cx="344" cy="266" r="96" fill="var(--teal-soft)" fill-opacity="0.78" stroke="var(--teal)" stroke-width="1.8"/>
            ${icon('shield', 350, 248, 'var(--teal)', 1.0)}
            <text data-venn-label="right" x="350" y="279" text-anchor="middle" fill="var(--fg)" font-size="13" font-weight="800">지급 · 신고 검증</text>
            <text x="350" y="297" text-anchor="middle" fill="var(--muted)" font-size="10">근태락 · 4대보험 · 대사</text>

            <!-- Center Core Intersection Badge (cx=260, cy=224, r=42) -->
            <circle data-venn="core" cx="260" cy="224" r="42" fill="var(--navy)" stroke="var(--surface)" stroke-width="3.5"/>
            <text data-venn-label="core" x="260" y="219" text-anchor="middle" fill="var(--navy-fg)" font-size="12.5" font-weight="800">lemonpAI</text>
            <text x="260" y="236" text-anchor="middle" fill="var(--navy-fg)" opacity="0.84" font-size="10.5" font-weight="600">정합성 코어</text>
          </svg>
        </div>
      </div>

      <div class="slide-caption">
        <span><strong>한눈에 보기:</strong> 규정·원장·검증이 만나는 지점을 실전 가상 데이터로 검증한 프로토타입이며, 상용 다중 테넌트 Cloud는 향후 확장 방향입니다.</span>
        <span class="cap-note">키보드 ← / → 이동</span>
      </div>
    </section>

    <!-- ==================== SLIDE 02: AS-IS vs TO-BE (WHY WE BUILT IT) ==================== -->
    <section class="slide" data-slide="2">
      <div class="slide-head">
        <div>
          <div class="eyebrow">01 · 문제 정의 및 차별화</div>
          <h2>기존 HRIS의 한계와 lemonpAI 핵심 차별 설계</h2>
        </div>
        <span class="slide-meta">02 / ${totalSlides} · 기존 한계 → 개선</span>
      </div>

      <div class="slide-visual">
        <svg viewBox="0 0 1120 420" role="img" aria-label="기존 HRIS 불편함과 lemonpAI 차별 설계 비교">
          <defs>
            <marker id="dArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--accent)"/></marker>
          </defs>

          <rect x="14" y="8" width="1092" height="404" rx="18" fill="var(--stage)" stroke="var(--border)"/>

          <!-- Column Headers -->
          <rect x="40" y="26" width="468" height="36" rx="10" fill="var(--rose-soft)" stroke="var(--rose)" stroke-opacity="0.4"/>
          <text x="274" y="49" text-anchor="middle" fill="var(--rose)" font-size="13" font-weight="800">AS-IS · 기존 HRIS / 현업 실무의 불편함</text>

          <rect x="612" y="26" width="468" height="36" rx="10" fill="var(--navy)"/>
          <text x="846" y="49" text-anchor="middle" fill="var(--navy-fg)" font-size="13" font-weight="800">TO-BE · lemonpAI 차별 설계</text>

          <!-- Row 1 -->
          <rect x="40" y="78" width="468" height="70" rx="12" fill="var(--surface)" stroke="var(--border-strong)"/>
          <circle cx="76" cy="113" r="18" fill="var(--rose-soft)"/>
          ${icon('alert', 76, 113, 'var(--rose)', 0.8)}
          <text x="108" y="106" fill="var(--fg)" font-size="13" font-weight="800">근태·급여 단절 &amp; 4대보험 전수 대조 부담</text>
          <text x="108" y="126" fill="var(--muted)" font-size="11">근태 수정이 급여에 누락되고, 수백 명 보험료를 엑셀로 전수 확인</text>

          <path d="M516 113 L602 113" stroke="var(--accent)" stroke-width="2" marker-end="url(#dArr)"/>
          ${pill(560, 113, '사례 1', 'var(--accent-soft)', 'var(--accent)', 54)}

          <rect x="612" y="78" width="468" height="70" rx="12" fill="var(--surface)" stroke="var(--accent)" stroke-width="1.5"/>
          <circle cx="648" cy="113" r="18" fill="var(--accent-soft)"/>
          ${icon('lock', 648, 113, 'var(--accent)', 0.8)}
          <text x="680" y="106" fill="var(--navy)" font-size="13" font-weight="800">근태 마감 게이트 + 재검토 대상(6명) 우선 선별</text>
          <text x="680" y="126" fill="var(--fg-sub)" font-size="11">미마감 급여 차단 · 변경 시 스냅샷 무효화 · 이슈 사유 상단 집중</text>

          <!-- Row 2 -->
          <rect x="40" y="160" width="468" height="70" rx="12" fill="var(--surface)" stroke="var(--border-strong)"/>
          <circle cx="76" cy="195" r="18" fill="var(--rose-soft)"/>
          ${icon('doc', 76, 195, 'var(--rose)', 0.8)}
          <text x="108" y="188" fill="var(--fg)" font-size="13" font-weight="800">취업규칙 첨부파일 방치 &amp; 시스템 설정 괴리</text>
          <text x="108" y="208" fill="var(--muted)" font-size="11">규정을 개정해도 급여 지급일·근로시간·가산율 반영 여부를 수기 대조</text>

          <path d="M516 195 L602 195" stroke="var(--accent)" stroke-width="2" marker-end="url(#dArr)"/>
          ${pill(560, 195, '사례 2', 'var(--teal-soft)', 'var(--teal)', 54)}

          <rect x="612" y="160" width="468" height="70" rx="12" fill="var(--surface)" stroke="var(--teal)" stroke-width="1.5"/>
          <circle cx="648" cy="195" r="18" fill="var(--teal-soft)"/>
          ${icon('sync', 648, 195, 'var(--teal)', 0.8)}
          <text x="680" y="188" fill="var(--teal)" font-size="13" font-weight="800">법령 기반 취업규칙 자동 작성 · 시스템 설정 반영</text>
          <text x="680" y="208" fill="var(--fg-sub)" font-size="11">법령 테두리 안에서 안전하게 자동 생성하고 핵심 키워드를 회사 설정에 연계</text>

          <!-- Row 3 -->
          <rect x="40" y="242" width="468" height="70" rx="12" fill="var(--surface)" stroke="var(--border-strong)"/>
          <circle cx="76" cy="277" r="18" fill="var(--rose-soft)"/>
          ${icon('clock', 76, 277, 'var(--rose)', 0.8)}
          <text x="108" y="270" fill="var(--fg)" font-size="13" font-weight="800">소규모 5~10명 데모 한계 vs 초기 대기·0원 오인</text>
          <text x="108" y="290" fill="var(--muted)" font-size="11">실전 규모 원장은 진입이 막히고, 먼저 열면 미집계 금액이 0원으로 오인</text>

          <path d="M516 277 L602 277" stroke="var(--accent)" stroke-width="2" marker-end="url(#dArr)"/>
          ${pill(560, 277, '사례 3', 'var(--accent-soft)', 'var(--accent)', 54)}

          <rect x="612" y="242" width="468" height="70" rx="12" fill="var(--surface)" stroke="var(--accent)" stroke-width="1.5"/>
          <circle cx="648" cy="277" r="18" fill="var(--accent-soft)"/>
          ${icon('shield', 648, 277, 'var(--accent)', 0.8)}
          <text x="680" y="270" fill="var(--navy)" font-size="13" font-weight="800">최근 월 즉시 진입 + 집계 중 합계·백업 보호</text>
          <text x="680" y="290" fill="var(--fg-sub)" font-size="11">336명·과거 21개월 백그라운드 생성 중에도 오인 없이 최근 월 즉시 검증</text>

          <!-- Row 4 -->
          <rect x="40" y="324" width="468" height="70" rx="12" fill="var(--surface)" stroke="var(--border-strong)"/>
          <circle cx="76" cy="359" r="18" fill="var(--rose-soft)"/>
          ${icon('search', 76, 359, 'var(--rose)', 0.8)}
          <text x="108" y="352" fill="var(--fg)" font-size="13" font-weight="800">연간 보수총액 ‘0원 착시’ &amp; 과거 원장 훼손 위험</text>
          <text x="108" y="372" fill="var(--muted)" font-size="11">월별 ±오차가 연간 합계에서 상쇄되고, 누락 월 보정 시 과거 원장 훼손</text>

          <path d="M516 359 L602 359" stroke="var(--accent)" stroke-width="2" marker-end="url(#dArr)"/>
          ${pill(560, 359, '보강', 'var(--amber-soft)', 'var(--amber)', 54)}

          <rect x="612" y="324" width="468" height="70" rx="12" fill="var(--surface)" stroke="var(--amber)" stroke-width="1.5"/>
          <circle cx="648" cy="359" r="18" fill="var(--amber-soft)"/>
          ${icon('check', 648, 359, 'var(--amber)', 0.8)}
          <text x="680" y="352" fill="var(--amber)" font-size="13" font-weight="800">월별 ±상쇄 경고 + 기지급 원장 비파괴 복원</text>
          <text x="680" y="372" fill="var(--fg-sub)" font-size="11">산출식·변수 화면 공개 및 과거 원장을 건드리지 않는 읽기 전용 대사</text>
        </svg>
      </div>

      <div class="slide-caption">
        <span><strong>기획 출발점:</strong> 단순 화면 배치가 아니라, 인사 실무에서 실제로 숫자 오류와 누락을 만드는 4가지 구조적 단절을 해결하는 데 집중했습니다.</span>
        <span class="cap-note">문제 정의 → 사례 1~4 연계</span>
      </div>
    </section>

    <!-- ==================== SLIDE 03: 6-MODULE INTEGRATION MAP ==================== -->
    <section class="slide" data-slide="3">
      <div class="slide-head">
        <div>
          <div class="eyebrow">02 · 전체 시스템 연계</div>
          <h2>인사·고용 원장 중심 6대 업무 연계 구조</h2>
        </div>
        <span class="slide-meta">03 / ${totalSlides} · 전체 구조</span>
      </div>

      <div class="slide-visual">
        <svg viewBox="0 0 1120 430" role="img" aria-label="인사 원장 중심 6대 업무 연계 구조">
          <defs>
            <marker id="hArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--navy)"/></marker>
            <marker id="hArrRev" viewBox="0 0 10 10" refX="2" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M10 0 L0 5 L10 10z" fill="var(--navy)"/></marker>
          </defs>

          <rect x="14" y="8" width="1092" height="414" rx="18" fill="var(--stage)" stroke="var(--border)"/>
          <rect x="44" y="24" width="1032" height="328" rx="22" fill="none" stroke="var(--border-strong)" stroke-width="1.2" stroke-dasharray="6 5"/>

          <!-- Orthogonal Rounded Connectors -->
          <path d="M462 162 L390 162 Q378 162 378 150 L378 104 Q378 92 366 92 L292 92" fill="none" stroke="var(--border-strong)" stroke-width="1.8" marker-end="url(#hArr)"/>
          <path d="M462 190 L292 190" fill="none" stroke="var(--teal)" stroke-width="2" marker-start="url(#hArrRev)" marker-end="url(#hArr)"/>
          <path d="M462 218 L390 218 Q378 218 378 230 L378 276 Q378 288 366 288 L292 288" fill="none" stroke="var(--border-strong)" stroke-width="1.8" marker-end="url(#hArr)"/>

          <path d="M658 162 L730 162 Q742 162 742 150 L742 104 Q742 92 754 92 L828 92" fill="none" stroke="var(--amber)" stroke-width="1.8" marker-start="url(#hArrRev)"/>
          <path d="M658 190 L828 190" fill="none" stroke="var(--accent)" stroke-width="2.2" marker-end="url(#hArr)"/>
          <path d="M658 218 L730 218 Q742 218 742 230 L742 276 Q742 288 754 288 L828 288" fill="none" stroke="var(--accent)" stroke-width="1.8" marker-end="url(#hArr)"/>

          <path d="M560 120 L560 88" fill="none" stroke="var(--border-strong)" stroke-width="1.6" marker-end="url(#hArr)"/>
          <path d="M560 256 L560 288" fill="none" stroke="var(--border-strong)" stroke-width="1.6" marker-end="url(#hArr)"/>

          ${pill(378, 126, '입사·계약', 'var(--accent-soft)', 'var(--accent)', 74)}
          ${pill(378, 190, '근태 스냅샷', 'var(--teal-soft)', 'var(--teal)', 84)}
          ${pill(378, 254, '휴직·일당', 'var(--accent-soft)', 'var(--accent)', 74)}
          ${pill(742, 126, '기준값 대조', 'var(--amber-soft)', 'var(--amber)', 84)}
          ${pill(742, 190, '지급 원천', 'var(--accent-soft)', 'var(--accent)', 74)}
          ${pill(742, 254, '신고·대사', 'var(--accent-soft)', 'var(--accent)', 74)}

          <!-- Center Hub -->
          <rect x="462" y="122" width="196" height="134" rx="20" fill="var(--navy)" stroke="var(--surface)" stroke-width="4"/>
          <circle cx="560" cy="162" r="24" fill="var(--surface)" fill-opacity="0.16"/>
          ${icon('users', 560, 162, 'var(--navy-fg)', 1.1)}
          <text x="560" y="206" text-anchor="middle" fill="var(--navy-fg)" font-size="16" font-weight="800">인사 · 고용 원장</text>
          <text x="560" y="227" text-anchor="middle" fill="var(--navy-fg)" opacity="0.82" font-size="11.5" font-weight="600">이력 374 · 재직/휴직 336</text>

          <!-- Top & Bottom Nodes -->
          <rect x="468" y="34" width="184" height="52" rx="12" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.3"/>
          <circle cx="498" cy="60" r="16" fill="var(--recessed)"/>
          ${icon('calendar', 498, 60, 'var(--navy)', 0.78)}
          <text x="524" y="56" fill="var(--fg)" font-size="12.5" font-weight="700">연간 · 업무일정</text>
          <text x="524" y="72" fill="var(--muted)" font-size="10.5">기한 유도 · 간트</text>

          <rect x="468" y="290" width="184" height="52" rx="12" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.3"/>
          <circle cx="498" cy="316" r="16" fill="var(--recessed)"/>
          ${icon('shield', 498, 316, 'var(--navy)', 0.78)}
          <text x="524" y="312" fill="var(--fg)" font-size="12.5" font-weight="700">7하원칙 감사로그</text>
          <text x="524" y="328" fill="var(--muted)" font-size="10.5">확정·수정 이력</text>

          <!-- 6 Satellite Cards -->
          <rect x="76" y="52" width="212" height="78" rx="14" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.3"/>
          <circle cx="114" cy="91" r="22" fill="var(--accent-soft)"/>
          ${icon('briefcase', 114, 91, 'var(--accent)', 0.95)}
          <text x="148" y="86" fill="var(--fg)" font-size="14" font-weight="800">채용 · 계약</text>
          <text x="148" y="106" fill="var(--muted)" font-size="11">채용 연동 · 계약서</text>

          <rect x="76" y="151" width="212" height="78" rx="14" fill="var(--surface)" stroke="var(--teal)" stroke-width="1.6"/>
          <circle cx="114" cy="190" r="22" fill="var(--teal-soft)"/>
          ${icon('clock', 114, 190, 'var(--teal)', 0.95)}
          <text x="148" y="185" fill="var(--fg)" font-size="14" font-weight="800">근태 · 마감락</text>
          <text x="148" y="205" fill="var(--teal)" font-size="11" font-weight="600">급여 하위 통합</text>

          <rect x="76" y="250" width="212" height="78" rx="14" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.3"/>
          <circle cx="114" cy="289" r="22" fill="var(--recessed)"/>
          ${icon('doc', 114, 289, 'var(--navy)', 0.95)}
          <text x="148" y="284" fill="var(--fg)" font-size="14" font-weight="800">수시 · 일용직</text>
          <text x="148" y="304" fill="var(--muted)" font-size="11">휴직·평가 · 일용 24</text>

          <rect x="832" y="52" width="212" height="78" rx="14" fill="var(--surface)" stroke="var(--amber)" stroke-width="1.6"/>
          <circle cx="870" cy="91" r="22" fill="var(--amber-soft)"/>
          ${icon('scale', 870, 91, 'var(--amber)', 0.95)}
          <text x="904" y="86" fill="var(--fg)" font-size="14" font-weight="800">취업규칙 · 법령</text>
          <text x="904" y="106" fill="var(--amber)" font-size="11" font-weight="600">원문 · 15개 기관</text>

          <rect x="832" y="151" width="212" height="78" rx="14" fill="var(--surface)" stroke="var(--accent)" stroke-width="1.6"/>
          <circle cx="870" cy="190" r="22" fill="var(--accent-soft)"/>
          ${icon('wallet', 870, 190, 'var(--accent)', 0.95)}
          <text x="904" y="185" fill="var(--fg)" font-size="14" font-weight="800">급여 산출 · 조회</text>
          <text x="904" y="205" fill="var(--accent)" font-size="11" font-weight="600">산출식 · 스냅샷</text>

          <rect x="832" y="250" width="212" height="78" rx="14" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.3"/>
          <circle cx="870" cy="289" r="22" fill="var(--recessed)"/>
          ${icon('sliders', 870, 289, 'var(--navy)', 0.95)}
          <text x="904" y="284" fill="var(--fg)" font-size="14" font-weight="800">4대보험 · 대사</text>
          <text x="904" y="304" fill="var(--muted)" font-size="11">서식 12 · 보수총액</text>

          <!-- Bottom Checkpoint Strip -->
          <rect x="44" y="366" width="1032" height="42" rx="12" fill="var(--surface)" stroke="var(--border)"/>
          <text x="72" y="392" fill="var(--navy)" font-size="12" font-weight="800">정합성 체크포인트</text>
          <line x1="186" y1="376" x2="186" y2="398" stroke="var(--border-strong)"/>
          ${icon('check', 214, 387, 'var(--teal)', 0.72)}
          <text x="232" y="391" fill="var(--fg-sub)" font-size="12" font-weight="600">단일 원장 공유</text>
          ${icon('check', 392, 387, 'var(--teal)', 0.72)}
          <text x="410" y="391" fill="var(--fg-sub)" font-size="12" font-weight="600">근태 스냅샷 연계</text>
          ${icon('check', 586, 387, 'var(--teal)', 0.72)}
          <text x="604" y="391" fill="var(--fg-sub)" font-size="12" font-weight="600">기지급 원장 불변 보호</text>
          ${icon('check', 804, 387, 'var(--teal)', 0.72)}
          <text x="822" y="391" fill="var(--fg-sub)" font-size="12" font-weight="600">담당자 검토 후 수동 반영</text>
        </svg>
      </div>

      <div class="slide-caption">
        <span><strong>아키텍처 의도:</strong> 모든 지급·신고 모듈이 하나의 인사·고용 원장과 근태 스냅샷을 공유하도록 설계해, 화면마다 기준이 갈라지는 정합성 문제를 줄였습니다.</span>
        <span class="cap-note">활성 ${totalActive} · 추후 ${menus.extensionPlanned.length} (AI실습·인재개발)</span>
      </div>
    </section>

    <!-- ==================== SLIDE 04: FEATURE LINEAGE TREES (NEW!) ==================== -->
    <section class="slide" data-slide="4">
      <div class="slide-head">
        <div>
          <div class="eyebrow">03 · 기능별 데이터 흐름</div>
          <h2>대표 기능별 업무·데이터 연계 흐름</h2>
        </div>
        <span class="slide-meta">04 / ${totalSlides} · 기능별 분기·합류</span>
      </div>

      <div class="slide-visual">
        <!-- 3 Crisp Orthogonal Family-Tree Flows (직각 가계도: 분기 후 합류 & 하향 확장) -->
        <svg viewBox="0 0 1120 426" role="img" aria-label="대표 기능별 업무 데이터 직각 가계도">
          <defs>
            <marker id="tArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--navy)"/></marker>
            <marker id="tArrB" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--accent)"/></marker>
            <marker id="tArrT" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--teal)"/></marker>
          </defs>

          <!-- ===== TREE A: 급여·일용직·4대보험 합류 흐름 (Top Full-Width Band) ===== -->
          <rect x="14" y="6" width="1092" height="162" rx="16" fill="var(--stage)" stroke="var(--border)"/>
          <rect x="30" y="18" width="184" height="24" rx="12" fill="var(--navy)"/>
          <text x="122" y="34" text-anchor="middle" fill="var(--navy-fg)" font-size="11" font-weight="800">① 급여 · 일용직 · 신고 흐름</text>

          <!-- Branch 1: 인사정보 -> 근태 -->
          ${treeNode(34, 52, 166, 46, '인사정보 (원장)', '직원·계약·휴직·감면', 'accent')}
          <path d="M200 75 L254 75" stroke="var(--accent)" stroke-width="1.8" marker-end="url(#tArrB)"/>
          ${treeNode(258, 52, 166, 46, '근태 정산 · 마감', '연차·연장·야간 스냅샷', 'teal')}

          <!-- Branch 2: 취업규칙 -> 급여설정 -->
          ${treeNode(34, 110, 166, 46, '취업규칙 원문', '지급일·소정시간·가산율', 'amber')}
          <path d="M200 133 L254 133" stroke="var(--amber)" stroke-width="1.8" marker-end="url(#tArr)"/>
          ${treeNode(258, 110, 166, 46, '급여설정', '기준값 대조·지급 규칙', 'default')}

          <!-- Orthogonal Merge (Branch 1 + Branch 2 -> 급여 입력·조회) -->
          <path d="M424 75 L466 75 L466 104 L504 104" fill="none" stroke="var(--teal)" stroke-width="2" marker-end="url(#tArrT)"/>
          <path d="M424 133 L466 133 L466 104" fill="none" stroke="var(--navy)" stroke-width="1.8"/>

          ${treeNode(508, 76, 174, 56, '급여 입력 · 조회', '산출식·변수 스냅샷 확정', 'navy')}

          <!-- Orthogonal Split from 급여 -> 일용직 급여 / 4대보험·보수대사 -->
          <path d="M682 104 L724 104 L724 75 L762 75" fill="none" stroke="var(--navy)" stroke-width="1.8" marker-end="url(#tArr)"/>
          <path d="M724 104 L724 133 L762 133" fill="none" stroke="var(--navy)" stroke-width="1.8" marker-end="url(#tArr)"/>

          ${treeNode(766, 52, 152, 46, '일용직 급여', '일당·비자·공단 신고', 'default')}
          <path d="M918 75 L946 75" stroke="var(--muted)" stroke-width="1.6" marker-end="url(#tArr)"/>
          ${treeNode(950, 52, 140, 46, '원천세 · 간이', '지급명세서 집계', 'default')}

          ${treeNode(766, 110, 152, 46, '4대보험 신고', '재검토 6명·서식 12종', 'accent')}
          <path d="M918 133 L946 133" stroke="var(--accent)" stroke-width="1.6" marker-end="url(#tArrB)"/>
          ${treeNode(950, 110, 140, 46, '보수총액 대사', '월별 ±상쇄 경고', 'teal')}

          <!-- ===== TREE B (Bottom Left): 규정·법령 → 설정·일정 ===== -->
          <rect x="14" y="182" width="538" height="236" rx="16" fill="var(--stage)" stroke="var(--border)"/>
          <rect x="30" y="196" width="184" height="24" rx="12" fill="var(--teal)"/>
          <text x="122" y="212" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="800">② 규정 · 법령 · 일정 흐름</text>

          ${treeNode(32, 238, 138, 52, '서류작성', '취업규칙 자동 작성', 'accent')}
          ${treeNode(32, 322, 138, 52, '업무 변동 추적', '15개 기관 법령 키워드', 'amber')}

          <!-- Merge to 회사정보 -->
          <path d="M170 264 L194 264 L194 306 L210 306" fill="none" stroke="var(--accent)" stroke-width="1.8" marker-end="url(#tArrB)"/>
          <path d="M170 348 L194 348 L194 306" fill="none" stroke="var(--amber)" stroke-width="1.6"/>

          ${treeNode(214, 278, 132, 56, '회사정보', '단일 원문·버전 보관', 'navy')}

          <!-- Split to 급여설정 & 연간업무관리 -->
          <path d="M346 306 L368 306 L368 264 L384 264" fill="none" stroke="var(--teal)" stroke-width="1.8" marker-end="url(#tArrT)"/>
          <path d="M368 306 L368 348 L384 348" fill="none" stroke="var(--navy)" stroke-width="1.8" marker-end="url(#tArr)"/>

          ${treeNode(388, 238, 148, 52, '급여설정 > 취업규칙', '기준값 불일치 대조', 'teal')}
          ${treeNode(388, 322, 148, 52, '연간업무관리', '개정 7단계·중복 정리', 'default')}

          <!-- ===== TREE C (Bottom Right): 입사·변동·퇴사 흐름 ===== -->
          <rect x="568" y="182" width="538" height="236" rx="16" fill="var(--stage)" stroke="var(--border)"/>
          <rect x="584" y="196" width="184" height="24" rx="12" fill="var(--accent)"/>
          <text x="676" y="212" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="800">③ 입사 · 변동 · 퇴사 흐름</text>

          ${treeNode(586, 238, 134, 52, '채용 · 입사', '후보자 채용 등록', 'default')}
          ${treeNode(586, 322, 134, 52, '근로계약서', '소정근로·임금 조건', 'accent')}

          <!-- Merge to 직원 관리 -->
          <path d="M720 264 L744 264 L744 306 L760 306" fill="none" stroke="var(--navy)" stroke-width="1.8" marker-end="url(#tArr)"/>
          <path d="M720 348 L744 348 L744 306" fill="none" stroke="var(--accent)" stroke-width="1.8"/>

          ${treeNode(764, 278, 126, 56, '직원 관리', '고용·발령 원장', 'navy')}

          <!-- Split to 수시이슈 & 사직/퇴직 -->
          <path d="M890 306 L912 306 L912 264 L928 264" fill="none" stroke="var(--teal)" stroke-width="1.8" marker-end="url(#tArrT)"/>
          <path d="M912 306 L912 348 L928 348" fill="none" stroke="var(--navy)" stroke-width="1.8" marker-end="url(#tArr)"/>

          ${treeNode(932, 238, 158, 52, '수시이슈 · 휴직', '출산·육아·산재 일할', 'teal')}
          ${treeNode(932, 322, 158, 52, '사직 · 퇴직 · 이직', '퇴직정산·이직확인서', 'default')}
        </svg>
      </div>

      <div class="slide-caption">
        <span><strong>흐름 정리:</strong> ‘인사정보→근태’와 ‘취업규칙→급여설정’처럼 서로 다른 원천이 급여에서 합류해 일용직·4대보험·보수대사로 이어지도록 직각 계보로 연결했습니다.</span>
        <span class="cap-note">3대 핵심 업무 계보</span>
      </div>
    </section>

    <!-- ==================== SLIDE 05: CASE 1 (CROSS-CHECK & TRIAGE) ==================== -->
    <section class="slide" data-slide="5">
      <div class="slide-head">
        <div>
          <div class="eyebrow">04 · 대표 사례 1 · 근태·급여 크로스체크</div>
          <h2>근태 마감 크로스체크 및 4대보험 재검토 대상 선별</h2>
        </div>
        <span class="slide-meta">05 / ${totalSlides} · 대표 사례 1</span>
      </div>

      <div class="slide-visual">
        <svg viewBox="0 0 1120 420" role="img" aria-label="근태 마감 게이트와 336명에서 6명 재검토 대상 선별">
          <defs>
            <marker id="fArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--navy)"/></marker>
            <marker id="fArrR" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--rose)"/></marker>
            <marker id="fArrB" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--accent)"/></marker>
          </defs>

          <rect x="14" y="10" width="1092" height="400" rx="18" fill="var(--stage)" stroke="var(--border)"/>

          <text x="128" y="42" text-anchor="middle" fill="var(--muted)" font-size="11" font-weight="700">STEP 1 · 대상 원장</text>
          <text x="368" y="42" text-anchor="middle" fill="var(--teal)" font-size="11" font-weight="700">STEP 2 · 자동 크로스체크</text>
          <text x="646" y="42" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="700">STEP 3 · 내부 규칙 선별</text>
          <text x="954" y="42" text-anchor="middle" fill="var(--navy)" font-size="11" font-weight="700">STEP 4 · 우선 검토</text>

          <!-- STEP 1 -->
          <rect x="44" y="108" width="168" height="204" rx="16" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.5"/>
          <circle cx="128" cy="162" r="28" fill="var(--accent-soft)"/>
          ${icon('users', 128, 162, 'var(--accent)', 1.25)}
          <text x="128" y="220" text-anchor="middle" fill="var(--navy)" font-size="28" font-weight="800">336명</text>
          <text x="128" y="244" text-anchor="middle" fill="var(--fg)" font-size="12.5" font-weight="700">2026-12 실습 급여</text>
          <text x="128" y="266" text-anchor="middle" fill="var(--muted)" font-size="11">근태 · 감면 · 휴직 원천</text>

          <path d="M212 210 L274 210" stroke="var(--navy)" stroke-width="2" marker-end="url(#fArr)"/>

          <!-- STEP 2 -->
          <circle cx="368" cy="210" r="78" fill="var(--teal-soft)" stroke="var(--teal)" stroke-width="2.2"/>
          <circle cx="368" cy="176" r="22" fill="var(--teal)"/>
          ${icon('lock', 368, 176, '#ffffff', 0.9)}
          <text x="368" y="218" text-anchor="middle" fill="var(--fg)" font-size="14" font-weight="800">근태 마감 게이트</text>
          <text x="368" y="238" text-anchor="middle" fill="var(--teal)" font-size="11" font-weight="700">급여 자동 대조</text>

          <path d="M368 132 L368 106" stroke="var(--rose)" stroke-width="1.8" stroke-dasharray="4 3" marker-end="url(#fArrR)"/>
          <rect x="266" y="58" width="204" height="44" rx="10" fill="var(--rose-soft)" stroke="var(--rose)" stroke-width="1.4"/>
          <text x="368" y="78" text-anchor="middle" fill="var(--rose)" font-size="12" font-weight="800">미마감 시 급여 차단 ✕</text>
          <text x="368" y="94" text-anchor="middle" fill="var(--fg-sub)" font-size="10.5">근태 수정 시 스냅샷 무효화</text>

          <path d="M446 210 L516 210" stroke="var(--teal)" stroke-width="2.2" marker-end="url(#fArr)"/>
          ${pill(481, 210, '통과', 'var(--teal-soft)', 'var(--teal)', 46)}

          <!-- STEP 3 -->
          <polygon points="522,118 754,158 754,262 522,302" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.6"/>
          <text x="630" y="198" text-anchor="middle" fill="var(--navy)" font-size="14" font-weight="800">4대보험 내부 점검</text>
          <text x="630" y="219" text-anchor="middle" fill="var(--muted)" font-size="11">보수·감면·입퇴사 규칙</text>

          <!-- Top Wide Stream (330명) -->
          <path d="M754 182 L826 150" stroke="var(--border-strong)" stroke-width="14" stroke-linecap="round" opacity="0.65"/>
          <rect x="832" y="114" width="244" height="68" rx="14" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.3"/>
          <text x="858" y="146" fill="var(--fg)" font-size="20" font-weight="800">330명</text>
          <text x="930" y="145" fill="var(--muted)" font-size="12" font-weight="700">재검토 대상 미해당</text>
          <text x="858" y="167" fill="var(--muted)" font-size="10.5">전원 점검 통과 · 수기 대조 부담 축소</text>

          <!-- Bottom Highlight Stream (6명) -->
          <path d="M754 238 L826 266" stroke="var(--accent)" stroke-width="4" stroke-linecap="round" marker-end="url(#fArrB)"/>
          <rect x="832" y="204" width="244" height="92" rx="14" fill="var(--navy)" stroke="var(--accent)" stroke-width="2"/>
          <text x="858" y="242" fill="var(--navy-fg)" font-size="26" font-weight="800">6명</text>
          <rect x="918" y="222" width="140" height="22" rx="11" fill="var(--accent)"/>
          <text x="988" y="237" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="700">재검토 대상 · 사유 표시</text>
          <text x="858" y="274" fill="var(--navy-fg)" opacity="0.82" font-size="11">고지서 우선 대조 진입점</text>

          <!-- Bottom Guard Bar -->
          <rect x="522" y="324" width="554" height="64" rx="14" fill="var(--surface)" stroke="var(--border-strong)"/>
          <circle cx="556" cy="356" r="18" fill="var(--accent-soft)"/>
          ${icon('sort', 556, 356, 'var(--accent)', 0.82)}
          <text x="588" y="351" fill="var(--fg)" font-size="13" font-weight="800">이슈 우선 모아보기 &amp; 대상자 혼동 차단</text>
          <text x="588" y="371" fill="var(--muted)" font-size="11">재검토 대상(6명) 상단 우선 배치 · 검색 중 전체 336명 기준 유지 · 중복 요약 카드 제거</text>
        </svg>
      </div>

      <div class="slide-caption">
        <span><strong>해결한 목적:</strong> 근태 정산 결과의 급여 반영을 마감 게이트로 자동 크로스체크하고, 재검토 대상 6명을 상단으로 모아 대상자 혼동 없이 우선 점검합니다.</span>
        <span class="cap-note">※ 미측정 항목: 실제 공단 고지서 일치 여부 · 미탐지율 · 시간 단축</span>
      </div>
    </section>

    <!-- ==================== SLIDE 06: CASE 2 (WORK RULES) ==================== -->
    <section class="slide" data-slide="6">
      <div class="slide-head">
        <div>
          <div class="eyebrow">05 · 대표 사례 2 · 법령 기반 규정 효율화</div>
          <h2>법령 기준 취업규칙 자동 작성 및 회사 시스템 설정 반영</h2>
        </div>
        <span class="slide-meta">06 / ${totalSlides} · 대표 사례 2</span>
      </div>

      <div class="slide-visual">
        <svg viewBox="0 0 1120 420" role="img" aria-label="취업규칙 4개 메뉴 순환과 원문 기준값 시스템 대조">
          <defs>
            <marker id="cPri" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--accent)"/></marker>
            <marker id="cTea" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--teal)"/></marker>
          </defs>

          <!-- LEFT: 4-Stage Circular Cycle -->
          <rect x="14" y="10" width="530" height="400" rx="18" fill="var(--stage)" stroke="var(--border)"/>
          <text x="38" y="40" fill="var(--navy)" font-size="13" font-weight="800">① 4개 메뉴 순환 구조 (단일 원문 공유)</text>

          <circle cx="279" cy="224" r="118" fill="none" stroke="var(--border-strong)" stroke-width="2" stroke-dasharray="6 5"/>
          <path d="M336 121 A118 118 0 0 1 384 170" fill="none" stroke="var(--accent)" stroke-width="2.4" marker-end="url(#cPri)"/>
          <path d="M384 278 A118 118 0 0 1 336 327" fill="none" stroke="var(--teal)" stroke-width="2.4" marker-end="url(#cTea)"/>
          <path d="M222 327 A118 118 0 0 1 174 278" fill="none" stroke="var(--accent)" stroke-width="2.4" marker-end="url(#cPri)"/>
          <path d="M174 170 A118 118 0 0 1 222 121" fill="none" stroke="var(--accent)" stroke-width="2.4" marker-end="url(#cPri)"/>

          <circle cx="279" cy="224" r="54" fill="var(--navy)"/>
          ${icon('doc', 279, 208, 'var(--navy-fg)', 0.95)}
          <text x="279" y="236" text-anchor="middle" fill="var(--navy-fg)" font-size="12" font-weight="800">취업규칙</text>
          <text x="279" y="252" text-anchor="middle" fill="var(--navy-fg)" opacity="0.82" font-size="10.5">단일 원문</text>

          <rect x="196" y="64" width="166" height="58" rx="29" fill="var(--surface)" stroke="var(--accent)" stroke-width="1.6"/>
          <circle cx="224" cy="93" r="16" fill="var(--accent)"/>
          <text x="224" y="97" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="800">01</text>
          <text x="250" y="90" fill="var(--fg)" font-size="12.5" font-weight="800">자동 작성</text>
          <text x="250" y="106" fill="var(--muted)" font-size="10.5">서류작성 · 맞춤 조항</text>

          <rect x="358" y="195" width="168" height="58" rx="29" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.5"/>
          <circle cx="386" cy="224" r="16" fill="var(--navy)"/>
          <text x="386" y="228" text-anchor="middle" fill="var(--navy-fg)" font-size="11" font-weight="800">02</text>
          <text x="412" y="221" fill="var(--fg)" font-size="12.5" font-weight="800">원문 보관</text>
          <text x="412" y="237" fill="var(--muted)" font-size="10.5">회사정보 · 버전</text>

          <rect x="184" y="328" width="190" height="62" rx="31" fill="var(--teal-soft)" stroke="var(--teal)" stroke-width="2"/>
          <circle cx="214" cy="359" r="17" fill="var(--teal)"/>
          <text x="214" y="363" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="800">03</text>
          <text x="240" y="355" fill="var(--teal)" font-size="13" font-weight="800">키워드 추출·대조</text>
          <text x="240" y="373" fill="var(--fg-sub)" font-size="10.5">급여설정 · 제도 탭 제거</text>

          <rect x="22" y="190" width="184" height="68" rx="34" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.5"/>
          <circle cx="52" cy="224" r="16" fill="var(--navy)"/>
          <text x="52" y="228" text-anchor="middle" fill="var(--navy-fg)" font-size="11" font-weight="800">04</text>
          <text x="76" y="212" fill="var(--fg)" font-size="12.5" font-weight="800">7단계 추적</text>
          <text x="76" y="228" fill="var(--muted)" font-size="10">연간업무관리</text>
          <text x="76" y="244" fill="var(--accent)" font-size="9.6" font-weight="700">예) 검토·동의·신고·반영</text>

          <!-- RIGHT: Keyword-to-System Sync Bridge -->
          <rect x="564" y="10" width="542" height="400" rx="18" fill="var(--stage)" stroke="var(--border)"/>
          <text x="588" y="40" fill="var(--navy)" font-size="13" font-weight="800">② 법령 기반 키워드 추출 → 회사 시스템 설정 대조·반영</text>

          <rect x="588" y="62" width="194" height="232" rx="14" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.4"/>
          <rect x="588" y="62" width="194" height="36" rx="14" fill="var(--navy)"/>
          <rect x="588" y="86" width="194" height="12" fill="var(--navy)"/>
          <text x="685" y="85" text-anchor="middle" fill="var(--navy-fg)" font-size="12.5" font-weight="800">취업규칙 추출 기준값</text>

          <rect x="604" y="112" width="162" height="48" rx="9" fill="var(--accent-soft)"/>
          ${icon('clock', 628, 136, 'var(--accent)', 0.78)}
          <text x="648" y="133" fill="var(--fg)" font-size="12" font-weight="700">주 40h · 월 209h</text>
          <text x="648" y="149" fill="var(--muted)" font-size="10">소정근로시간</text>

          <rect x="604" y="170" width="162" height="48" rx="9" fill="var(--accent-soft)"/>
          ${icon('wallet', 628, 194, 'var(--accent)', 0.78)}
          <text x="648" y="191" fill="var(--fg)" font-size="12" font-weight="700">지급일 · 1.5x/2x</text>
          <text x="648" y="207" fill="var(--muted)" font-size="10">임금·가산수당</text>

          <rect x="604" y="228" width="162" height="48" rx="9" fill="var(--accent-soft)"/>
          ${icon('calendar', 628, 252, 'var(--accent)', 0.78)}
          <text x="648" y="249" fill="var(--fg)" font-size="12" font-weight="700">연차 · 약정휴일</text>
          <text x="648" y="265" fill="var(--muted)" font-size="10">휴가·휴일 조항</text>

          <path d="M782 178 L888 178" stroke="var(--teal)" stroke-width="2.2" marker-end="url(#cTea)"/>
          <circle cx="835" cy="178" r="34" fill="var(--teal)" stroke="var(--surface)" stroke-width="4"/>
          ${icon('sync', 835, 168, '#ffffff', 0.8)}
          <text x="835" y="194" text-anchor="middle" fill="#ffffff" font-size="10" font-weight="800">자동 대조</text>

          <rect x="890" y="62" width="194" height="232" rx="14" fill="var(--surface)" stroke="var(--teal)" stroke-width="1.6"/>
          <rect x="890" y="62" width="194" height="36" rx="14" fill="var(--teal)"/>
          <rect x="890" y="86" width="194" height="12" fill="var(--teal)"/>
          <text x="987" y="85" text-anchor="middle" fill="#ffffff" font-size="12.5" font-weight="800">회사 시스템 설정</text>

          <rect x="906" y="112" width="162" height="48" rx="9" fill="var(--teal-soft)"/>
          <text x="987" y="133" text-anchor="middle" fill="var(--fg)" font-size="12" font-weight="700">근로시간 산출기준</text>
          <text x="987" y="149" text-anchor="middle" fill="var(--teal)" font-size="10">불일치 시 바로 열기</text>

          <rect x="906" y="170" width="162" height="48" rx="9" fill="var(--teal-soft)"/>
          <text x="987" y="191" text-anchor="middle" fill="var(--fg)" font-size="12" font-weight="700">급여 지급일 · 배율</text>
          <text x="987" y="207" text-anchor="middle" fill="var(--teal)" font-size="10">확정 급여 덮어쓰기 금지</text>

          <rect x="906" y="228" width="162" height="48" rx="9" fill="var(--teal-soft)"/>
          <text x="987" y="249" text-anchor="middle" fill="var(--fg)" font-size="12" font-weight="700">연차 · 회사 캘린더</text>
          <text x="987" y="265" text-anchor="middle" fill="var(--teal)" font-size="10">검토 후 수동 반영</text>

          <rect x="588" y="314" width="496" height="76" rx="12" fill="var(--surface)" stroke="var(--border-strong)"/>
          <text x="608" y="338" fill="var(--navy)" font-size="11.5" font-weight="800">연간 일정 중복 방지 (개정 문서 작성 시 매년 기본 일정과 겹칠 때)</text>
          <rect x="608" y="349" width="224" height="28" rx="7" fill="var(--teal-soft)" stroke="var(--teal)"/>
          <text x="720" y="367" text-anchor="middle" fill="var(--teal)" font-size="11" font-weight="700">기본 일정 미수정 → 문서 일정만 표시</text>
          <rect x="844" y="349" width="224" height="28" rx="7" fill="var(--amber-soft)" stroke="var(--amber)"/>
          <text x="956" y="367" text-anchor="middle" fill="var(--amber)" font-size="11" font-weight="700">기본 일정 수기 수정 → 편집 보호·유지</text>
        </svg>
      </div>

      <div class="slide-caption">
        <span><strong>해결한 목적:</strong> 수기 작성·대조의 법적 리스크와 반복 업무를 줄이기 위해, 법령 테두리 안에서 취업규칙을 안전하게 자동 작성하고 핵심 키워드를 추출해 회사 설정에 대조·반영합니다.</span>
        <span class="cap-note">4개 메뉴 공유 · 다회 개정 연결은 추가 과제</span>
      </div>
    </section>

    <!-- ==================== SLIDE 07: CASE 3 (QUADRANT + CONCRETE STATE TRANSITION) ==================== -->
    <section class="slide" data-slide="7">
      <div class="slide-head">
        <div>
          <div class="eyebrow">06 · 대표 사례 3 · 진입 속도 × 숫자 신뢰</div>
          <h2>초기 진입 속도 × 집계 숫자 신뢰도 트레이드오프</h2>
        </div>
        <span class="slide-meta">07 / ${totalSlides} · 대표 사례 3</span>
      </div>

      <div class="slide-visual">
        <svg viewBox="0 0 1120 420" role="img" aria-label="초기 진입 대안 비교 및 채택 안 C의 화면 상태 전환">
          <defs>
            <marker id="qArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--navy)"/></marker>
            <marker id="qPri" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--accent)"/></marker>
            <marker id="qTea" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--teal)"/></marker>
          </defs>

          <!-- LEFT: 2x2 Decision Positioning -->
          <rect x="14" y="10" width="530" height="400" rx="18" fill="var(--stage)" stroke="var(--border)"/>
          <text x="38" y="40" fill="var(--navy)" font-size="13" font-weight="800">① 3개 대안 비교 (진입 속도 × 숫자 신뢰도)</text>

          <rect x="86" y="82" width="204" height="136" rx="6" fill="var(--surface)" stroke="var(--border)"/>
          <rect x="290" y="82" width="212" height="136" rx="6" fill="var(--teal-soft)" stroke="var(--teal)" stroke-width="1.4"/>
          <rect x="86" y="218" width="204" height="136" rx="6" fill="var(--recessed)" stroke="var(--border)"/>
          <rect x="290" y="218" width="212" height="136" rx="6" fill="var(--rose-soft)" stroke="var(--rose)" stroke-opacity="0.45"/>

          <line x1="290" y1="360" x2="290" y2="74" stroke="var(--navy)" stroke-width="1.6" marker-end="url(#qArr)"/>
          <line x1="80" y1="218" x2="512" y2="218" stroke="var(--navy)" stroke-width="1.6" marker-end="url(#qArr)"/>

          <text x="290" y="65" text-anchor="middle" fill="var(--navy)" font-size="11" font-weight="800">숫자 신뢰도 높음 (0원 오인 차단)</text>
          <text x="290" y="378" text-anchor="middle" fill="var(--muted)" font-size="10.5" font-weight="600">숫자 오인 위험 높음</text>
          <text x="48" y="214" text-anchor="middle" fill="var(--muted)" font-size="10.5" font-weight="600">느림</text>
          <text x="48" y="230" text-anchor="middle" fill="var(--muted)" font-size="10">(대기)</text>
          <text x="476" y="208" text-anchor="end" fill="var(--navy)" font-size="11" font-weight="800">빠른 진입 →</text>

          <path d="M214 140 Q278 126 338 140" fill="none" stroke="var(--accent)" stroke-width="1.6" stroke-dasharray="4 3" marker-end="url(#qPri)"/>
          <path d="M398 252 L398 196" fill="none" stroke="var(--accent)" stroke-width="1.6" stroke-dasharray="4 3" marker-end="url(#qPri)"/>

          <circle cx="174" cy="146" r="39" fill="var(--recessed)" stroke="var(--border-strong)" stroke-width="1.6"/>
          <text x="174" y="142" text-anchor="middle" fill="var(--fg)" font-size="13" font-weight="800">안 A</text>
          <text x="174" y="159" text-anchor="middle" fill="var(--muted)" font-size="10">전체 대기</text>
          <text x="174" y="201" text-anchor="middle" fill="var(--muted)" font-size="10.5">기각 · 이탈 우려</text>

          <circle cx="398" cy="288" r="39" fill="var(--surface)" stroke="var(--rose)" stroke-width="1.6"/>
          <text x="398" y="284" text-anchor="middle" fill="var(--rose)" font-size="13" font-weight="800">안 B</text>
          <text x="398" y="301" text-anchor="middle" fill="var(--rose)" font-size="10">무제한 선표시</text>
          <text x="398" y="341" text-anchor="middle" fill="var(--rose)" font-size="10.5">기각 · 0원 오인</text>

          <circle cx="398" cy="144" r="48" fill="var(--navy)" stroke="var(--teal)" stroke-width="3.5"/>
          <text x="398" y="133" text-anchor="middle" fill="#6ee7b7" font-size="10.5" font-weight="800">최종 채택</text>
          <text x="398" y="152" text-anchor="middle" fill="var(--navy-fg)" font-size="15" font-weight="800">안 C 채택</text>
          <text x="398" y="169" text-anchor="middle" fill="var(--navy-fg)" opacity="0.82" font-size="10">선진입 + 보호</text>

          <!-- RIGHT: Concrete Product State Transition (NO abstract curve!) -->
          <rect x="562" y="10" width="544" height="400" rx="18" fill="var(--stage)" stroke="var(--border)"/>
          <text x="586" y="40" fill="var(--navy)" font-size="13" font-weight="800">② 채택한 안 C의 실제 화면 상태 전환</text>

          <!-- State 1 Box: During Background Sync (0~99%) -->
          <rect x="586" y="58" width="496" height="148" rx="14" fill="var(--surface)" stroke="var(--amber)" stroke-width="1.6"/>
          <rect x="586" y="58" width="496" height="32" rx="14" fill="var(--amber-soft)"/>
          <rect x="586" y="80" width="496" height="10" fill="var(--amber-soft)"/>
          <text x="604" y="79" fill="var(--amber)" font-size="12" font-weight="800">상태 1 · 과거 21개월(2025-01~2026-09) 백그라운드 집계 중 (0~99%)</text>

          <!-- 3 Screen Zone Tiles inside State 1 -->
          <rect x="602" y="104" width="148" height="86" rx="10" fill="var(--teal-soft)" stroke="var(--teal)"/>
          ${icon('check', 628, 128, 'var(--teal)', 0.78)}
          <text x="646" y="132" fill="var(--teal)" font-size="11.5" font-weight="800">즉시 작업 가능</text>
          <text x="614" y="156" fill="var(--fg)" font-size="11" font-weight="700">2026-12 최근 월</text>
          <text x="614" y="173" fill="var(--fg-sub)" font-size="10">메뉴·급여 바로 확인</text>

          <rect x="760" y="104" width="148" height="86" rx="10" fill="var(--recessed)" stroke="var(--border-strong)"/>
          ${icon('clock', 786, 128, 'var(--amber)', 0.78)}
          <text x="804" y="132" fill="var(--amber)" font-size="11.5" font-weight="800">로딩 화면 보호</text>
          <text x="772" y="156" fill="var(--fg)" font-size="11" font-weight="700">연간 급여 합계</text>
          <text x="772" y="173" fill="var(--muted)" font-size="10">‘0원’ 오인 원천 차단</text>

          <rect x="918" y="104" width="148" height="86" rx="10" fill="var(--rose-soft)" stroke="var(--rose)" stroke-opacity="0.5"/>
          ${icon('lock', 944, 128, 'var(--rose)', 0.78)}
          <text x="962" y="132" fill="var(--rose)" font-size="11.5" font-weight="800">내보내기 잠금</text>
          <text x="930" y="156" fill="var(--fg)" font-size="11" font-weight="700">전체 백업 버튼</text>
          <text x="930" y="173" fill="var(--fg-sub)" font-size="10">불완전 백업 방지</text>

          <!-- Transition Arrow Down -->
          <path d="M834 206 L834 244" stroke="var(--teal)" stroke-width="2.2" marker-end="url(#qTea)"/>
          ${pill(834, 224, '21개월 집계 완료 (100%)', 'var(--teal-soft)', 'var(--teal)', 152)}

          <!-- State 2 Box: After Sync Complete (100%) -->
          <rect x="586" y="248" width="496" height="88" rx="14" fill="var(--navy)"/>
          <circle cx="624" cy="292" r="20" fill="var(--surface)" fill-opacity="0.16"/>
          ${icon('unlock', 624, 292, 'var(--navy-fg)', 0.9)}
          <text x="658" y="282" fill="var(--navy-fg)" font-size="13.5" font-weight="800">상태 2 · 집계 완료 → 연간 합계 일괄 공개 &amp; 전체 백업 해제</text>
          <text x="658" y="304" fill="var(--navy-fg)" opacity="0.82" font-size="11">빈 계약서 목록일 때만 샘플 계약서 자동 생성 (기존 사용자 데이터 보존)</text>

          <!-- Bottom Backlog Note -->
          <rect x="586" y="348" width="496" height="44" rx="10" fill="var(--amber-soft)" stroke="var(--amber)"/>
          ${icon('alert', 612, 370, 'var(--amber)', 0.78)}
          <text x="634" y="374" fill="var(--fg)" font-size="11.5" font-weight="700">확인된 잔여 과제: <tspan fill="var(--fg-sub)" font-weight="500">4대보험 탭 0명 일시 노출 분리 · 집계 완료 시 탭 이탈 방지</tspan></text>
        </svg>
      </div>

      <div class="slide-caption">
        <span><strong>트레이드오프 판단:</strong> 격리 새 프로필 3회 시험으로 집계 0% 상태 최근 월 진입과 백업 비활성화를 확인했습니다.</span>
        <span class="cap-note">※ 미측정 항목: 실제 진입 시간 · 이탈률</span>
      </div>
    </section>

    <!-- ==================== SLIDE 08: BONUS CASE (REMUNERATION) ==================== -->
    <section class="slide" data-slide="8">
      <div class="slide-head">
        <div>
          <div class="eyebrow">07 · 보강 사례 · 보수총액 대사</div>
          <h2>보수총액 월별 상쇄 오류 감지 및 기지급 원장 보호</h2>
        </div>
        <span class="slide-meta">08 / ${totalSlides} · 보강 사례</span>
      </div>

      <div class="slide-visual">
        <svg viewBox="0 0 1120 420" role="img" aria-label="보수총액 월별 상쇄 오류 감지와 기지급 원장 비파괴 복원">
          <defs>
            <marker id="oArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--teal)"/></marker>
          </defs>

          <!-- LEFT PANEL -->
          <rect x="14" y="10" width="590" height="320" rx="18" fill="var(--stage)" stroke="var(--border)"/>
          <text x="38" y="40" fill="var(--navy)" font-size="13.5" font-weight="800">① 12개월 월별 차액 대사 — 연간 ‘0원 착시’ 감지</text>

          <rect x="38" y="56" width="542" height="202" rx="12" fill="var(--surface)" stroke="var(--border)"/>
          <line x1="76" y1="158" x2="554" y2="158" stroke="var(--navy)" stroke-width="1.5"/>
          <text x="68" y="162" text-anchor="end" fill="var(--navy)" font-size="10.5" font-weight="700">0원</text>
          <text x="68" y="96" text-anchor="end" fill="var(--rose)" font-size="10">+100</text>
          <text x="68" y="226" text-anchor="end" fill="var(--accent)" font-size="10">−100</text>
          <line x1="76" y1="92" x2="554" y2="92" stroke="var(--border)" stroke-dasharray="3 3"/>
          <line x1="76" y1="224" x2="554" y2="224" stroke="var(--border)" stroke-dasharray="3 3"/>

          <rect x="92" y="92" width="28" height="66" rx="5" fill="var(--rose)" opacity="0.88"/>
          <text x="106" y="84" text-anchor="middle" fill="var(--rose)" font-size="11" font-weight="800">+100</text>
          <rect x="132" y="158" width="28" height="66" rx="5" fill="var(--accent)" opacity="0.88"/>
          <text x="146" y="240" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="800">−100</text>
          <rect x="172" y="154" width="24" height="8" rx="3" fill="var(--border-strong)"/>
          <rect x="208" y="154" width="24" height="8" rx="3" fill="var(--border-strong)"/>
          <rect x="244" y="154" width="24" height="8" rx="3" fill="var(--border-strong)"/>
          <rect x="280" y="154" width="24" height="8" rx="3" fill="var(--border-strong)"/>
          <rect x="316" y="154" width="24" height="8" rx="3" fill="var(--border-strong)"/>
          <rect x="352" y="154" width="24" height="8" rx="3" fill="var(--border-strong)"/>
          <rect x="388" y="154" width="24" height="8" rx="3" fill="var(--border-strong)"/>
          <rect x="424" y="154" width="24" height="8" rx="3" fill="var(--border-strong)"/>
          <rect x="460" y="154" width="24" height="8" rx="3" fill="var(--border-strong)"/>
          <rect x="496" y="154" width="24" height="8" rx="3" fill="var(--border-strong)"/>

          <text x="106" y="176" text-anchor="middle" fill="var(--muted)" font-size="9.5">1월</text>
          <text x="146" y="148" text-anchor="middle" fill="var(--muted)" font-size="9.5">2월</text>
          <text x="346" y="178" text-anchor="middle" fill="var(--muted)" font-size="9.5">3월 ~ 12월 (월별 차액 0원)</text>

          <line x1="188" y1="120" x2="544" y2="120" stroke="var(--amber)" stroke-width="2" stroke-dasharray="5 4"/>
          <rect x="260" y="72" width="286" height="36" rx="10" fill="var(--amber-soft)" stroke="var(--amber)" stroke-width="1.5"/>
          <text x="403" y="94" text-anchor="middle" fill="var(--amber)" font-size="11.5" font-weight="800">⚠️ 연간 합계 0원 착시 → 월별 상쇄 경고</text>

          <rect x="38" y="272" width="542" height="44" rx="10" fill="var(--surface)" stroke="var(--border-strong)"/>
          ${icon('search', 64, 294, 'var(--accent)', 0.78)}
          <text x="86" y="298" fill="var(--fg)" font-size="12" font-weight="700">항목별 산출식 · 변수 공개 <tspan fill="var(--muted)" font-weight="500">(금액만 노출하지 않고 화면에서 직접 역산)</tspan></text>

          <!-- RIGHT PANEL -->
          <rect x="622" y="10" width="484" height="320" rx="18" fill="var(--stage)" stroke="var(--border)"/>
          <text x="646" y="40" fill="var(--navy)" font-size="13.5" font-weight="800">② 기지급 원장 불변 보호 &amp; 읽기 전용 복원</text>

          <rect x="654" y="64" width="420" height="82" rx="14" fill="var(--navy)"/>
          <circle cx="696" cy="105" r="22" fill="var(--surface)" fill-opacity="0.16"/>
          ${icon('lock', 696, 105, 'var(--navy-fg)', 0.95)}
          <text x="734" y="98" fill="var(--navy-fg)" font-size="14" font-weight="800">과거 기지급 급여 원장 (불변 보호)</text>
          <text x="734" y="120" fill="var(--navy-fg)" opacity="0.82" font-size="11">임의 덮어쓰기 · 차액 수당 변환 전면 금지</text>

          <path d="M864 146 L864 206" stroke="var(--teal)" stroke-width="2.2" stroke-dasharray="5 3" marker-end="url(#oArr)"/>
          ${pill(864, 176, '읽기 전용 복원 조회', 'var(--teal-soft)', 'var(--teal)', 130)}

          <rect x="654" y="212" width="420" height="102" rx="14" fill="var(--surface)" stroke="var(--teal)" stroke-width="1.8"/>
          <circle cx="696" cy="263" r="22" fill="var(--teal-soft)"/>
          ${icon('search', 696, 263, 'var(--teal)', 0.95)}
          <text x="734" y="246" fill="var(--teal)" font-size="13.5" font-weight="800">누락 월 비파괴 복원 조회 ✓</text>
          <text x="734" y="268" fill="var(--fg)" font-size="11.5">• 기본급 ← 당시 지급 결과 참조</text>
          <text x="734" y="288" fill="var(--fg)" font-size="11.5">• 상여·과세수당 ← 당시 입력 참조</text>

          <!-- Bottom Separated Verification Scope -->
          <rect x="14" y="344" width="590" height="66" rx="14" fill="var(--surface)" stroke="var(--border-strong)"/>
          <circle cx="48" cy="377" r="16" fill="var(--accent-soft)"/>
          ${icon('check', 48, 377, 'var(--accent)', 0.78)}
          <text x="76" y="370" fill="var(--accent)" font-size="11" font-weight="800">계산 점검 범위</text>
          <text x="76" y="391" fill="var(--fg)" font-size="12.5" font-weight="700">336명 · 12개월 범위 월별 상쇄 및 원장 유지 확인</text>

          <rect x="622" y="344" width="484" height="66" rx="14" fill="var(--surface)" stroke="var(--border-strong)"/>
          <circle cx="656" cy="377" r="16" fill="var(--recessed)"/>
          ${icon('search', 656, 377, 'var(--navy)', 0.78)}
          <text x="684" y="370" fill="var(--muted)" font-size="11" font-weight="800">브라우저 확인 범위 (단위 분리 표기)</text>
          <text x="684" y="391" fill="var(--fg)" font-size="12.5" font-weight="700">Chrome 327명 · 3,408건 (조건·단위 추가 대조 필요)</text>
        </svg>
      </div>

      <div class="slide-caption">
        <span><strong>설계 의도:</strong> 연 1회 보수총액 신고 전에 숨어 있는 월별 ±상쇄 오류를 드러내되, 감사 증빙인 기지급 원장은 건드리지 않습니다.</span>
        <span class="cap-note">계산 점검 · 브라우저 확인 분리</span>
      </div>
    </section>

    <!-- ==================== SLIDE 09: ERD ==================== -->
    <section class="slide" data-slide="9">
      <div class="slide-head">
        <div>
          <div class="eyebrow">08 · 데이터 구조</div>
          <h2>ERD — 핵심 데이터 구조 (12개 엔티티)</h2>
        </div>
        <span class="slide-meta">09 / ${totalSlides} · 핵심 엔티티 12종</span>
      </div>

      <div class="slide-visual">
        <svg viewBox="0 0 1140 556" role="img" aria-label="핵심 12개 엔티티 ERD">
          <defs>
            <marker id="eArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--muted)"/></marker>
            <marker id="eArrT" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--teal)"/></marker>
            <marker id="eArrA" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--amber)"/></marker>
          </defs>

          <rect x="6" y="6" width="258" height="542" rx="14" fill="var(--accent-soft)" fill-opacity="0.45" stroke="var(--accent)" stroke-opacity="0.3" stroke-dasharray="5 4"/>
          <text x="135" y="25" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="800">① 회사 · 개인 마스터</text>

          <rect x="284" y="6" width="304" height="542" rx="14" fill="var(--stage)" stroke="var(--border-strong)" stroke-dasharray="5 4"/>
          <text x="436" y="25" text-anchor="middle" fill="var(--navy)" font-size="11" font-weight="800">② 고용 · 발령 · 근태 스냅샷</text>

          <rect x="614" y="6" width="278" height="542" rx="14" fill="var(--teal-soft)" fill-opacity="0.55" stroke="var(--teal)" stroke-opacity="0.35" stroke-dasharray="5 4"/>
          <text x="753" y="25" text-anchor="middle" fill="var(--teal)" font-size="11" font-weight="800">③ 급여 산출 · 계산 근거</text>

          <rect x="904" y="6" width="230" height="542" rx="14" fill="var(--recessed)" stroke="var(--border-strong)" stroke-dasharray="5 4"/>
          <text x="1019" y="25" text-anchor="middle" fill="var(--navy)" font-size="11" font-weight="800">④ 규정 · 일정 · 감사</text>

          <path d="M135 156 L135 204" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#eArr)"/>
          <path d="M254 88 L294 88" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#eArr)"/>
          <path d="M254 432 L274 432 L274 128 L294 128" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#eArr)"/>
          <path d="M254 272 L294 272" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#eArr)"/>
          <path d="M438 180 L438 218" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#eArr)"/>
          <path d="M578 468 L602 468 L602 316 L624 316" fill="none" stroke="var(--teal)" stroke-width="2" marker-end="url(#eArrT)"/>
          <path d="M754 180 L754 210" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#eArr)"/>
          <path d="M754 352 L754 390" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#eArr)"/>
          <path d="M914 108 L882 108" fill="none" stroke="var(--amber)" stroke-width="1.8" stroke-dasharray="4 3" marker-end="url(#eArrA)"/>
          <path d="M1019 180 L1019 224" fill="none" stroke="var(--accent)" stroke-width="1.8" marker-end="url(#eArr)"/>

          <text x="266" y="82" fill="var(--muted)" font-size="10" font-weight="700">1:N</text>
          <text x="266" y="266" fill="var(--muted)" font-size="10" font-weight="700">1:N</text>
          <text x="142" y="185" fill="var(--muted)" font-size="10" font-weight="700">1:N</text>
          <text x="445" y="204" fill="var(--muted)" font-size="10" font-weight="700">1:N</text>
          <text x="762" y="200" fill="var(--muted)" font-size="10" font-weight="700">1:N</text>
          <text x="762" y="376" fill="var(--muted)" font-size="10" font-weight="700">1:1</text>
          <text x="1026" y="206" fill="var(--accent)" font-size="10" font-weight="700">1:N</text>

          ${renderErdBox(16, 40, 238, 'Company', 'var(--accent)', erd.Company)}
          ${renderErdBox(16, 208, 238, 'Organization', 'var(--accent)', erd.Organization)}
          ${renderErdBox(16, 382, 238, 'Person', 'var(--accent)', erd.Person)}
          ${renderErdBox(298, 40, 280, 'Employment', 'var(--accent)', erd.Employment)}
          ${renderErdBox(298, 222, 280, 'Assignment', 'var(--accent)', erd.Assignment)}
          ${renderErdBox(298, 382, 280, 'AttendanceMonthlySummary', 'var(--teal)', erd.AttendanceMonthlySummary)}
          ${renderErdBox(628, 40, 252, 'PayrollRun', 'var(--teal)', erd.PayrollRun)}
          ${renderErdBox(628, 214, 252, 'PayrollEntry', 'var(--teal)', erd.PayrollEntry)}
          ${renderErdBox(628, 394, 252, 'PayrollResult', 'var(--teal)', erd.PayrollResult)}
          ${renderErdBox(914, 40, 210, 'PolicyDocument', 'var(--navy)', erd.PolicyDocument)}
          ${renderErdBox(914, 228, 210, 'CalendarEvent', 'var(--navy)', erd.CalendarEvent)}
          ${renderErdBox(914, 402, 210, 'AuditLog', 'var(--navy)', erd.AuditLog)}
        </svg>
      </div>

      <div class="slide-caption">
        <span><strong>데이터 설계 요점:</strong> 시스템 데이터 모델을 단순화한 개념 표기이며, 근태 스냅샷과 급여 계산 근거를 원장에 함께 보존합니다.</span>
        <span class="cap-note">PK 기본키 · FK 외래키 · NN 필수</span>
      </div>
    </section>

    <!-- ==================== SLIDE 10: STAKEHOLDER, GUARDRAILS & PIVOTS (NEW!) ==================== -->
    <section class="slide" data-slide="10">
      <div class="slide-head">
        <div>
          <div class="eyebrow">09 · 이해관계자 조율 · 의도적 제약 · 가설 수정</div>
          <h2>이해관계자 욕구 균형 · 안 만든 기준 · 검증 중 수정 사례</h2>
        </div>
        <span class="slide-meta">10 / ${totalSlides} · 의사결정 기록</span>
      </div>

      <div class="slide-visual">
        <svg viewBox="0 0 1120 420" role="img" aria-label="이해관계자 욕구 조율, 의도적 제약, 가설 수정 사례">
          <!-- LEFT: 3-Stakeholder Tension Triangle -->
          <rect x="14" y="10" width="468" height="400" rx="18" fill="var(--stage)" stroke="var(--border)"/>
          <text x="36" y="40" fill="var(--navy)" font-size="13" font-weight="800">① 이해관계자 욕구 충돌 → 시스템 규칙으로 균형</text>

          <!-- Triangle Lines connecting 3 Stakeholders -->
          <polygon points="248,118 118,312 378,312" fill="var(--accent-soft)" fill-opacity="0.38" stroke="var(--border-strong)" stroke-width="1.8" stroke-dasharray="5 4"/>

          <!-- Top Stakeholder: 경영진 -->
          <rect x="148" y="64" width="200" height="74" rx="14" fill="var(--surface)" stroke="var(--navy)" stroke-width="1.6"/>
          <circle cx="178" cy="101" r="18" fill="var(--recessed)"/>
          ${icon('shield', 178, 101, 'var(--navy)', 0.8)}
          <text x="206" y="95" fill="var(--navy)" font-size="12.5" font-weight="800">경영진 · 감사</text>
          <text x="206" y="114" fill="var(--muted)" font-size="10.5">법적 안전 · 원장 통제</text>

          <!-- Bottom Left Stakeholder: HR 실무자 -->
          <rect x="30" y="294" width="206" height="78" rx="14" fill="var(--surface)" stroke="var(--teal)" stroke-width="1.6"/>
          <circle cx="60" cy="333" r="18" fill="var(--teal-soft)"/>
          ${icon('clock', 60, 333, 'var(--teal)', 0.8)}
          <text x="88" y="327" fill="var(--teal)" font-size="12.5" font-weight="800">HR 실무자</text>
          <text x="88" y="346" fill="var(--muted)" font-size="10.5">반복 대조 축소 · 자동화</text>

          <!-- Bottom Right Stakeholder: 직원 -->
          <rect x="260" y="294" width="206" height="78" rx="14" fill="var(--surface)" stroke="var(--accent)" stroke-width="1.6"/>
          <circle cx="290" cy="333" r="18" fill="var(--accent-soft)"/>
          ${icon('users', 290, 333, 'var(--accent)', 0.8)}
          <text x="318" y="327" fill="var(--accent)" font-size="12.5" font-weight="800">임직원</text>
          <text x="318" y="346" fill="var(--muted)" font-size="10.5">명세 투명성 · 권리 보호</text>

          <!-- Center Balance Core -->
          <circle cx="248" cy="224" r="52" fill="var(--navy)" stroke="var(--surface)" stroke-width="4"/>
          <text x="248" y="216" text-anchor="middle" fill="var(--navy-fg)" font-size="12" font-weight="800">규칙 균형점</text>
          <text x="248" y="234" text-anchor="middle" fill="var(--navy-fg)" opacity="0.82" font-size="10">자동 점검 +</text>
          <text x="248" y="248" text-anchor="middle" fill="var(--navy-fg)" opacity="0.82" font-size="10">검토 후 확정</text>

          <!-- RIGHT TOP: Intentional Guardrails (Saying No) -->
          <rect x="500" y="10" width="606" height="192" rx="18" fill="var(--stage)" stroke="var(--border)"/>
          <text x="524" y="40" fill="var(--rose)" font-size="13" font-weight="800">② 의도적으로 만들지 않은 것 (리스크 통제 원칙)</text>

          <rect x="524" y="56" width="558" height="40" rx="10" fill="var(--surface)" stroke="var(--border-strong)"/>
          <circle cx="550" cy="76" r="12" fill="var(--rose-soft)"/>
          <text x="550" y="80" text-anchor="middle" fill="var(--rose)" font-size="11" font-weight="800">✕</text>
          <text x="572" y="80" fill="var(--fg)" font-size="12" font-weight="700">법령·규정 변경 시 급여 원장 자동 덮어쓰기 금지 <tspan fill="var(--muted)" font-weight="500">→ 불일치 알림 후 담당자 확정</tspan></text>

          <rect x="524" y="104" width="558" height="40" rx="10" fill="var(--surface)" stroke="var(--border-strong)"/>
          <circle cx="550" cy="124" r="12" fill="var(--rose-soft)"/>
          <text x="550" y="128" text-anchor="middle" fill="var(--rose)" font-size="11" font-weight="800">✕</text>
          <text x="572" y="128" fill="var(--fg)" font-size="12" font-weight="700">과거 기지급 급여대장 임의 보정 금지 <tspan fill="var(--muted)" font-weight="500">→ 감사 증빙 불변 + 읽기 전용 복원</tspan></text>

          <rect x="524" y="152" width="558" height="40" rx="10" fill="var(--surface)" stroke="var(--border-strong)"/>
          <circle cx="550" cy="172" r="12" fill="var(--rose-soft)"/>
          <text x="550" y="176" text-anchor="middle" fill="var(--rose)" font-size="11" font-weight="800">✕</text>
          <text x="572" y="176" fill="var(--fg)" font-size="12" font-weight="700">초기 진입 편의용 ‘빠른 이동’ 과잉 UI 보류 <tspan fill="var(--muted)" font-weight="500">→ 숫자 신뢰·입력 완성도 선행</tspan></text>

          <!-- RIGHT BOTTOM: Discovery & Pivot (Initial Assumptions Corrected) -->
          <rect x="500" y="218" width="606" height="192" rx="18" fill="var(--stage)" stroke="var(--border)"/>
          <text x="524" y="248" fill="var(--teal)" font-size="13" font-weight="800">③ 직접 검증 중 초기 설계를 수정한 사례</text>

          <rect x="524" y="264" width="558" height="40" rx="10" fill="var(--surface)" stroke="var(--teal)" stroke-opacity="0.5"/>
          <rect x="536" y="274" width="44" height="20" rx="6" fill="var(--teal-soft)"/>
          <text x="558" y="288" text-anchor="middle" fill="var(--teal)" font-size="10" font-weight="800">수정 1</text>
          <text x="590" y="288" fill="var(--fg)" font-size="11.5" font-weight="700">급여설정 ‘제도’ 탭 중복 발견 <tspan fill="var(--teal)">→ 탭 삭제 후 취업규칙 단일 원문으로 통합</tspan></text>

          <rect x="524" y="312" width="558" height="40" rx="10" fill="var(--surface)" stroke="var(--teal)" stroke-opacity="0.5"/>
          <rect x="536" y="322" width="44" height="20" rx="6" fill="var(--teal-soft)"/>
          <text x="558" y="336" text-anchor="middle" fill="var(--teal)" font-size="10" font-weight="800">수정 2</text>
          <text x="590" y="336" fill="var(--fg)" font-size="11.5" font-weight="700">이직확인서 입력·일수 수기 누락 발견 <tspan fill="var(--teal)">→ 대상기간 드롭박스 자동 산정·자동채우기 적용</tspan></text>

          <rect x="524" y="360" width="558" height="40" rx="10" fill="var(--surface)" stroke="var(--teal)" stroke-opacity="0.5"/>
          <rect x="536" y="370" width="44" height="20" rx="6" fill="var(--teal-soft)"/>
          <text x="558" y="384" text-anchor="middle" fill="var(--teal)" font-size="10" font-weight="800">수정 3</text>
          <text x="590" y="384" fill="var(--fg)" font-size="11.5" font-weight="700">보수총액 연간 합계 0원 착시 발견 <tspan fill="var(--teal)">→ 월별 ±상쇄 경고·산출식 역산 추가</tspan></text>
        </svg>
      </div>

      <div class="slide-caption">
        <span><strong>PM 의사결정 원칙:</strong> 모든 기능을 자동화하기보다 ‘자동 점검 + 담당자 검토 후 확정’ 경계를 지켜 법적 안전과 실무 효율의 균형을 잡았습니다.</span>
        <span class="cap-note">리스크 통제 · 반복 검증</span>
      </div>
    </section>

    <!-- ==================== SLIDE 11: ROI MEASUREMENT & COMMERCIAL ROADMAP (NEW!) ==================== -->
    <section class="slide" data-slide="11">
      <div class="slide-head">
        <div>
          <div class="eyebrow">10 · 성과 측정 계획 및 상용화 로드맵</div>
          <h2>실제 기업 도입 시 성과 지표(ROI) 측정 계획 및 상용 확장 방향</h2>
        </div>
        <span class="slide-meta">11 / ${totalSlides} · 검증 계획 · 확장</span>
      </div>

      <div class="slide-visual">
        <svg viewBox="0 0 1120 420" role="img" aria-label="도입 시 성과 지표 측정 계획 및 상용 B2B SaaS 3단계 로드맵">
          <defs>
            <marker id="rArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="var(--navy)"/></marker>
          </defs>

          <!-- LEFT: ROI Measurement Plan for Unmeasured Metrics -->
          <rect x="14" y="10" width="584" height="400" rx="18" fill="var(--stage)" stroke="var(--border)"/>
          <text x="38" y="40" fill="var(--navy)" font-size="13" font-weight="800">① 미측정 3대 지표의 파일럿 도입 검증 계획</text>

          <!-- Metric Card 1 -->
          <rect x="38" y="58" width="536" height="102" rx="14" fill="var(--surface)" stroke="var(--accent)" stroke-width="1.5"/>
          <circle cx="72" cy="96" r="18" fill="var(--accent-soft)"/>
          ${icon('clock', 72, 96, 'var(--accent)', 0.82)}
          <text x="104" y="88" fill="var(--accent)" font-size="13" font-weight="800">지표 1 · 월 급여·4대보험 마감 검토 소요시간</text>
          <text x="104" y="110" fill="var(--fg)" font-size="11.5" font-weight="600">측정 방법: 도입 전 엑셀 전수 대조 vs 도입 후 재검토 대상 집중 검토 비교</text>
          <text x="104" y="130" fill="var(--muted)" font-size="11">검증 기준: 100~300인 파일럿 사업장 3개월 병행 마감 리드타임 기록</text>

          <!-- Metric Card 2 -->
          <rect x="38" y="172" width="536" height="102" rx="14" fill="var(--surface)" stroke="var(--teal)" stroke-width="1.5"/>
          <circle cx="72" cy="210" r="18" fill="var(--teal-soft)"/>
          ${icon('shield', 72, 210, 'var(--teal)', 0.82)}
          <text x="104" y="202" fill="var(--teal)" font-size="13" font-weight="800">지표 2 · 실제 공단 고지서 일치율 &amp; 미탐지율</text>
          <text x="104" y="224" fill="var(--fg)" font-size="11.5" font-weight="600">측정 방법: 시스템 산출액과 실제 건강·연금·고용 고지서 전수 대조</text>
          <text x="104" y="244" fill="var(--muted)" font-size="11">검증 기준: ‘재검토 미해당’ 분류 인원 중 실제 차액 발생(미탐지) 건수 추적</text>

          <!-- Metric Card 3 -->
          <rect x="38" y="286" width="536" height="102" rx="14" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.4"/>
          <circle cx="72" cy="324" r="18" fill="var(--recessed)"/>
          ${icon('users', 72, 324, 'var(--navy)', 0.82)}
          <text x="104" y="316" fill="var(--navy)" font-size="13" font-weight="800">지표 3 · 초기 진입 완료율 &amp; 숫자 오인 문의율</text>
          <text x="104" y="338" fill="var(--fg)" font-size="11.5" font-weight="600">측정 방법: 첫 실행 이탈률 · 집계 중 ‘0원’ 오인 CS 문의 건수 계측</text>
          <text x="104" y="358" fill="var(--muted)" font-size="11">검증 기준: 4대보험 탭 로딩/0건 상태 분리 배포 전후 비교</text>

          <!-- RIGHT: 3-Stage Commercialization Roadmap -->
          <rect x="616" y="10" width="490" height="400" rx="18" fill="var(--stage)" stroke="var(--border)"/>
          <text x="640" y="40" fill="var(--navy)" font-size="13" font-weight="800">② 상용 B2B SaaS 전환 3단계 로드맵</text>

          <!-- Stage 1 (Current) -->
          <rect x="640" y="60" width="442" height="94" rx="14" fill="var(--navy)"/>
          <rect x="656" y="74" width="76" height="22" rx="11" fill="var(--teal)"/>
          <text x="694" y="89" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="800">1단계 · 현재</text>
          <text x="744" y="89" fill="var(--navy-fg)" font-size="13" font-weight="800">정합성 검증 프로토타입</text>
          <text x="656" y="116" fill="var(--navy-fg)" opacity="0.86" font-size="11">• 브라우저 내 가상 원장(336명·21개월) 기반 계산·예외 검증</text>
          <text x="656" y="135" fill="var(--navy-fg)" opacity="0.86" font-size="11">• 근태락 · 취업규칙 키워드 대조 · 보수총액 ±상쇄 실증</text>

          <path d="M861 154 L861 178" stroke="var(--navy)" stroke-width="2" marker-end="url(#rArr)"/>

          <!-- Stage 2 (Pilot) -->
          <rect x="640" y="182" width="442" height="94" rx="14" fill="var(--surface)" stroke="var(--accent)" stroke-width="1.6"/>
          <rect x="656" y="196" width="76" height="22" rx="11" fill="var(--accent-soft)"/>
          <text x="694" y="211" text-anchor="middle" fill="var(--accent)" font-size="10.5" font-weight="800">2단계 · 파일럿</text>
          <text x="744" y="211" fill="var(--fg)" font-size="13" font-weight="800">멀티테넌트 · 역할 권한(RBAC)</text>
          <text x="656" y="238" fill="var(--fg-sub)" font-size="11">• 사업장별 데이터 격리 · 급여/인사/승인자 권한 분리</text>
          <text x="656" y="257" fill="var(--fg-sub)" font-size="11">• 실데이터 3개월 병행 운영으로 ROI 3대 지표 정량 계측</text>

          <path d="M861 276 L861 300" stroke="var(--navy)" stroke-width="2" marker-end="url(#rArr)"/>

          <!-- Stage 3 (Commercial Scale) -->
          <rect x="640" y="304" width="442" height="90" rx="14" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.4"/>
          <rect x="656" y="318" width="76" height="22" rx="11" fill="var(--recessed)"/>
          <text x="694" y="333" text-anchor="middle" fill="var(--navy)" font-size="10.5" font-weight="800">3단계 · 상용화</text>
          <text x="744" y="333" fill="var(--fg)" font-size="13" font-weight="800">외부 신고 연계 · 보안 인증</text>
          <text x="656" y="360" fill="var(--fg-sub)" font-size="11">• 4대보험·국세청 전자신고 연계 · 근로계약/규칙 전자서명</text>
          <text x="656" y="378" fill="var(--fg-sub)" font-size="11">• 개인정보 암호화 · 감사로그 장기 보관 · 권한 변경 알림</text>
        </svg>
      </div>

      <div class="slide-caption">
        <span><strong>확장 관점:</strong> 현재 프로토타입에서 검증하지 못한 실무 ROI 지표는 파일럿 병행 운영으로 측정하고, 상용화에 필수인 권한·보안·외부 연계를 단계적으로 확장합니다.</span>
        <span class="cap-note">가설 검증 → 파일럿 → 상용화</span>
      </div>
    </section>

    <!-- ==================== SLIDE 12: MENU STRUCTURE, OWNERSHIP & PRIORITY ==================== -->
    <section class="slide" data-slide="12">
      <div class="slide-head">
        <div>
          <div class="eyebrow">11 · 요약 및 마무리</div>
          <h2>메뉴 구조 (${totalMenus}개) · 역할 분담 · 우선순위</h2>
        </div>
        <span class="slide-meta">12 / ${totalSlides} · 마무리</span>
      </div>

      <div class="slide-visual">
        <svg viewBox="0 0 1120 420" role="img" aria-label="메뉴 구조, 역할 분담, 우선순위 요약">
          <!-- WIDGET 1 (Left): Menu Structure -->
          <rect x="14" y="10" width="444" height="400" rx="18" fill="var(--stage)" stroke="var(--border)"/>
          <text x="36" y="40" fill="var(--navy)" font-size="13" font-weight="800">① 메뉴 구조 (활성 ${totalActive} · 추후 ${menus.extensionPlanned.length})</text>

          <rect x="34" y="58" width="196" height="126" rx="12" fill="var(--surface)" stroke="var(--border-strong)"/>
          <circle cx="62" cy="86" r="16" fill="var(--accent-soft)"/>
          ${icon('calendar', 62, 86, 'var(--accent)', 0.72)}
          <text x="86" y="90" fill="var(--fg)" font-size="12.5" font-weight="800">일정 · 운영</text>
          <text x="48" y="118" fill="var(--fg-sub)" font-size="11">대시보드 · 업무일정</text>
          <text x="48" y="136" fill="var(--fg-sub)" font-size="11">연간업무 · 수시업무</text>
          <text x="48" y="154" fill="var(--muted)" font-size="11">업무 변동 추적 · 로그</text>

          <rect x="242" y="58" width="196" height="126" rx="12" fill="var(--surface)" stroke="var(--border-strong)"/>
          <circle cx="270" cy="86" r="16" fill="var(--accent-soft)"/>
          ${icon('users', 270, 86, 'var(--accent)', 0.72)}
          <text x="294" y="90" fill="var(--fg)" font-size="12.5" font-weight="800">인사 · 규정 · 복지</text>
          <text x="256" y="118" fill="var(--fg-sub)" font-size="11">직원 관리 (원장)</text>
          <text x="256" y="136" fill="var(--fg-sub)" font-size="11">서류작성 (계약·규칙)</text>
          <text x="256" y="154" fill="var(--muted)" font-size="11">회사정보 · 복지</text>

          <rect x="34" y="196" width="404" height="106" rx="12" fill="var(--teal-soft)" stroke="var(--teal)" stroke-width="1.5"/>
          <circle cx="62" cy="224" r="16" fill="var(--teal)"/>
          ${icon('wallet', 62, 224, '#ffffff', 0.72)}
          <text x="86" y="228" fill="var(--teal)" font-size="12.5" font-weight="800">급여 · 지급·신고 통합 (11탭 업무 순서)</text>
          <text x="48" y="256" fill="var(--fg)" font-size="11" font-weight="600">근태 → 급여 입력 → 급여 조회 → 일용직 급여 → 퇴직정산</text>
          <text x="48" y="276" fill="var(--fg-sub)" font-size="11">→ 연말정산 → 원천세 → 간이지급 → 4대보험 → 요약 → 설정</text>

          <rect x="34" y="314" width="404" height="78" rx="12" fill="var(--surface)" stroke="var(--border-strong)"/>
          <circle cx="62" cy="342" r="15" fill="var(--recessed)"/>
          ${icon('layers', 62, 342, 'var(--navy)', 0.7)}
          <text x="86" y="346" fill="var(--fg)" font-size="12" font-weight="800">확장 모듈 6종 <tspan fill="var(--muted)" font-weight="600">(활성 4 · 추후 2)</tspan></text>
          <text x="48" y="374" fill="var(--fg-sub)" font-size="11">채용(연계/로컬) · 인사평가 · 시뮬레이션  |  <tspan fill="var(--muted)">AI 실습 · 인재개발(추후)</tspan></text>

          <!-- WIDGET 2 (Middle): Role Venn (vertically centered inside each visible crescent!) -->
          <rect x="476" y="10" width="320" height="400" rx="18" fill="var(--stage)" stroke="var(--border)"/>
          <text x="498" y="40" fill="var(--navy)" font-size="13" font-weight="800">② 역할 분담 (기획자 × AI)</text>

          <!-- Top Circle: center (636, 150), r=86; visible y=64..208 -> exact midpoint 136 -->
          <circle cx="636" cy="150" r="86" fill="var(--accent-soft)" fill-opacity="0.88" stroke="var(--accent)" stroke-width="1.8"/>
          <text x="636" y="112" text-anchor="middle" fill="var(--accent)" font-size="13" font-weight="800">직접 기획 · 의사결정</text>
          <text x="636" y="134" text-anchor="middle" fill="var(--fg)" font-size="11">급여·근태·일용직 통합</text>
          <text x="636" y="152" text-anchor="middle" fill="var(--fg)" font-size="11">취업규칙 키워드 대조 지시</text>
          <text x="636" y="170" text-anchor="middle" fill="var(--fg)" font-size="11">안 C 채택 · 결함 직접 제보</text>

          <!-- Bottom Circle: center (636, 298), r=86; visible y=240..384 -> exact midpoint 312 -->
          <circle cx="636" cy="298" r="86" fill="var(--recessed)" fill-opacity="0.9" stroke="var(--navy)" stroke-width="1.6"/>
          <text x="636" y="288" text-anchor="middle" fill="var(--navy)" font-size="13" font-weight="800">AI 도구 활용</text>
          <text x="636" y="310" text-anchor="middle" fill="var(--fg-sub)" font-size="11">화면·로직 코드 구현</text>
          <text x="636" y="328" text-anchor="middle" fill="var(--fg-sub)" font-size="11">자동 테스트 · 빌드 자동화</text>
          <text x="636" y="346" text-anchor="middle" fill="var(--fg-sub)" font-size="11">포트폴리오 문서 동기화</text>

          <!-- Center Overlap Pill: y=208..240 (center 224) -->
          <rect x="576" y="208" width="120" height="32" rx="16" fill="var(--navy)" stroke="var(--surface)" stroke-width="3"/>
          <text x="636" y="228" text-anchor="middle" fill="var(--navy-fg)" font-size="11.5" font-weight="800">반복 검증·개선</text>

          <!-- WIDGET 3 (Right): Priority & Backlog -->
          <rect x="814" y="10" width="292" height="400" rx="18" fill="var(--stage)" stroke="var(--border)"/>
          <text x="836" y="40" fill="var(--navy)" font-size="13" font-weight="800">③ 우선순위 &amp; 잔여 과제</text>

          <rect x="834" y="64" width="252" height="68" rx="12" fill="var(--navy)"/>
          <rect x="848" y="76" width="38" height="22" rx="6" fill="var(--rose)"/>
          <text x="867" y="91" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="800">P0</text>
          <text x="896" y="91" fill="var(--navy-fg)" font-size="12.5" font-weight="800">숫자 신뢰 · 원장 보호</text>
          <text x="848" y="117" fill="var(--navy-fg)" opacity="0.82" font-size="10.5">0원 오인 차단 · 수기 일정 보존</text>

          <rect x="848" y="142" width="238" height="64" rx="12" fill="var(--surface)" stroke="var(--accent)" stroke-width="1.6"/>
          <rect x="862" y="153" width="38" height="22" rx="6" fill="var(--accent)"/>
          <text x="881" y="168" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="800">P1</text>
          <text x="910" y="168" fill="var(--fg)" font-size="12.5" font-weight="800">자동 대조 · 크로스체크</text>
          <text x="862" y="192" fill="var(--muted)" font-size="10.5">근태락 · 취업규칙 키워드 대조</text>

          <rect x="862" y="216" width="224" height="58" rx="12" fill="var(--surface)" stroke="var(--border-strong)"/>
          <rect x="876" y="226" width="38" height="20" rx="6" fill="var(--recessed)"/>
          <text x="895" y="240" text-anchor="middle" fill="var(--navy)" font-size="10.5" font-weight="800">P2</text>
          <text x="922" y="240" fill="var(--fg)" font-size="12" font-weight="700">이슈 우선 정렬 · UX</text>
          <text x="876" y="261" fill="var(--muted)" font-size="10.5">이슈 모아보기 · 간트·달력 정비</text>

          <rect x="834" y="292" width="252" height="100" rx="12" fill="var(--amber-soft)" stroke="var(--amber)" stroke-width="1.4"/>
          <text x="850" y="316" fill="var(--amber)" font-size="12" font-weight="800">확인된 잔여 과제 (2건)</text>
          <text x="850" y="340" fill="var(--fg)" font-size="11" font-weight="700">1. 집계 완료 시 4대보험 탭 유지</text>
          <text x="850" y="356" fill="var(--fg-sub)" font-size="10">완료 순간 다른 화면으로 튕김 방지</text>
          <text x="850" y="378" fill="var(--fg)" font-size="11" font-weight="700">2. 로딩 중 0명과 실제 0건 분리</text>
        </svg>
      </div>

      <div class="slide-caption">
        <span><strong>마무리:</strong> 라이브 프로토타입(<a href="https://very8erry.github.io/lemonpai-hris-prototype/" target="_blank" rel="noopener noreferrer">https://very8erry.github.io/lemonpai-hris-prototype/</a>)에서 모든 도식과 원장 계산 흐름을 직접 확인하실 수 있습니다.</span>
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

function verifyDeckHtml(html, expectedSlides) {
  const slides = (html.match(/data-slide="\d+"/g) || []).length
  if (slides !== expectedSlides) throw new Error(`[deck-harness] expected ${expectedSlides} slides, got ${slides}`)
  const svgs = [...html.matchAll(/<svg[\s\S]*?<\/svg>/g)].map((m) => m[0])
  if (svgs.length !== expectedSlides) throw new Error(`[deck-harness] expected ${expectedSlides} SVGs, got ${svgs.length}`)
  for (const [i, svg] of svgs.entries()) {
    const badTag = svg.match(/<(strong|div|span|p|em|b|code)\b/i)
    if (badTag) throw new Error(`[deck-harness] invalid HTML tag <${badTag[1]}> inside slide ${i + 1} SVG`)
  }
  if (/github\.com\/very8erry/i.test(html)) throw new Error('[deck-harness] GitHub repo URL must not appear in portfolio deck')
  if (/calculationEvidence|attendanceBasisSnapshot/.test((html.match(/<div class="slide-caption">[\s\S]*?<\/div>/g) || []).join('\n'))) {
    throw new Error('[deck-harness] raw code identifier leaked into slide caption')
  }
  // Geometric Venn alignment check (Cover 3-circle Venn: label x/y stays cleanly centered near each circle center)
  const circles = Object.fromEntries(
    [...html.matchAll(/<circle data-venn="([^"]+)" cx="(\d+)" cy="(\d+)" r="(\d+)"/g)].map((m) => [
      m[1],
      { cx: Number(m[2]), cy: Number(m[3]), r: Number(m[4]) },
    ]),
  )
  const labels = Object.fromEntries(
    [...html.matchAll(/<text data-venn-label="([^"]+)" x="(\d+)" y="(\d+)"/g)].map((m) => [
      m[1],
      { x: Number(m[2]), y: Number(m[3]) },
    ]),
  )
  if (!circles.top || !circles.left || !circles.right || !labels.top || !labels.left || !labels.right) {
    throw new Error('[deck-harness] missing cover Venn geometry markers')
  }
  if (Math.abs(labels.left.x - circles.left.cx) > 10 || Math.abs(labels.right.x - circles.right.cx) > 10) {
    throw new Error('[deck-harness] cover Venn left/right labels drifted horizontally from circle centers')
  }
  if (Math.abs(labels.top.x - circles.top.cx) > 1 || Math.abs(labels.top.y - circles.top.cy) > 16) {
    throw new Error('[deck-harness] cover Venn top label drifted from circle center')
  }
}

  verifyDeckHtml(html, totalSlides)
  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true })
  fs.writeFileSync(OUT_FILE, html, 'utf8')
  console.log(`[build-portfolio-deck] synced & verified public/portfolio-deck.html (v${version}, menus=${totalMenus}, slides=${totalSlides})`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildPortfolioDeck()
}

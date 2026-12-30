import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const OUT_FILE = path.join(ROOT, 'public', 'portfolio.html')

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

function gitInfo() {
  try {
    const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim()
    const date = execFileSync('git', ['log', '-1', '--format=%cs'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim()
    const rawLog = execFileSync('git', ['log', '-n', '8', '--format=%h|%cs|%s'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim()
    const recent = rawLog
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const [hash, dt, ...rest] = line.split('|')
        return { hash, date: dt, subject: rest.join('|') }
      })
    return { sha, date, recent }
  } catch {
    return { sha: 'local', date: new Date().toISOString().slice(0, 10), recent: [] }
  }
}

function parseVersion() {
  const txt = readText('src/app/version.ts')
  return txt.match(/BUILD_VERSION\s*=\s*['"]([^'"]+)['"]/)?.[1] ?? '0.7.9'
}

function parseTrackerInfo() {
  const txt = readText('src/modules/operations/regulatoryTracker.ts')
  const mode = txt.match(/mode:\s*['"]([^'"]+)['"]/)?.[1] ?? 'LOCAL_ONLY'
  const sitesTxt = readText('src/modules/operations/scheduleData.ts')
  const siteMatches = sitesTxt.match(/url:\s*['"]https?:\/\//g)
  const siteCount = siteMatches ? Math.min(siteMatches.length, 30) : 15
  return { mode, siteCount }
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

  // Parse subtabs from live pages
  const payrollTxt = readText('src/modules/payroll/PayrollPage.tsx')
  const payrollMainTabs = [...payrollTxt.matchAll(/\['[a-z]+','([^']+)'\]/g)].map((m) => m[1])
  const payrollSettingsBlock = payrollTxt.match(/view==='settings'[\s\S]*?\[([^\]]+)\]\.map\(t=>/)?.[1] ?? ''
  const payrollSettingsTabs = [...payrollSettingsBlock.matchAll(/'([^']+)'/g)].map((m) => m[1])

  const contractsTxt = readText('src/modules/contracts/ContractsPage.tsx')
  const contractsTabs = []
  for (const label of ['근로계약서', '교부 현황', '사직서', '취업규칙']) {
    if (contractsTxt.includes(label)) contractsTabs.push(label)
  }

  const companyTxt = readText('src/modules/payroll/CompanyInfoPage.tsx')
  const companyBlock = companyTxt.match(/moduleTabs">[\s\S]*?\[([\s\S]*?)\]\.map/)?.[1] ?? ''
  const companyTabs = [...companyBlock.matchAll(/'([^']+)'/g)].map((m) => m[1])

  const atsTxt = readText('src/modules/recruiting/EnterpriseAtsPage.tsx')
  const atsBlock = atsTxt.match(/const tabs = \[([\s\S]*?)\] as const/)?.[1] ?? ''
  const atsTabs = [...atsBlock.matchAll(/'([^']+)'/g)].map((m) => m[1])

  const localAtsTxt = readText('src/modules/recruiting/RecruitingPage.tsx')
  const localAtsBlock = localAtsTxt.match(/atsTabs">\{\[([^\]]+)\]/)?.[1] ?? ''
  const localAtsTabs = [...localAtsBlock.matchAll(/'([^']+)'/g)].map((m) => m[1])

  const perfTxt = readText('src/modules/performance/PerformancePage.tsx')
  const perfBlock = perfTxt.match(/const pages:[\s\S]*?=\s*\{([\s\S]*?)\}/)?.[1] ?? ''
  const perfTabs = [...perfBlock.matchAll(/(?:'([^']+)'|([가-힣A-Za-z]+))\s*:/g)].map((m) => m[1] || m[2])

  const submap = {
    대시보드: ['회사/업무 캘린더', '일일·일별·월별 대시보드', '오늘 알림'],
    업무일정: ['업무 단계(간트)', '달력', '목록', '설정·템플릿', '수기/긴급 등록'],
    연간업무관리: ['연말정산 자료수집', '취업규칙 7단계 통합', '연간 법정업무'],
    수시업무관리: ['출산·육아·산재·가족돌봄 단계 추적'],
    '직원 관리': ['목록/등록', '상세 8탭(요약·개인·고용·급여/세무·역량·근태설정·이력·문서)'],
    서류작성: contractsTabs,
    급여: [
      ...payrollMainTabs.filter((t) => t !== '급여 설정'),
      payrollSettingsTabs.length ? `급여 설정(${payrollSettingsTabs.join('·')})` : '급여 설정',
    ],
    일용직: ['일용직 목록(국적·비자코드)', '근무·수당 목록', '공단 엑셀 신고'],
    회사정보: companyTabs,
    '업무 변동 추적': ['기관 정보원 등록', '키워드·영향 검토 지원'],
    로그: ['7하원칙 감사로그'],
    복지: ['직장어린이집 신청·선정'],
    채용: atsTabs,
    '채용 (로컬)': localAtsTabs,
    인사평가: perfTabs,
    시뮬레이션: ['보수총액 대사 · 원천 대조 · 감면·고지 검토'],
    '인공지능 실습': ['담당자 승인형 검토 보조 구상'],
    인재개발: ['NCS 역량 기반 교육·경력개발 구상'],
  }

  return {
    workspace: workspace.map((m) => ({ ...m, subs: submap[m.label] ?? [] })),
    extensionActive: extensionActive.map((m) => ({ ...m, subs: submap[m.label] ?? [] })),
    extensionPlanned: extensionPlanned.map((m) => ({ ...m, subs: submap[m.label] ?? [] })),
    payrollSettingsTabs,
    hasWorkRulesInContracts: contractsTabs.includes('취업규칙'),
    hasInstitutionTabRemoved: !payrollSettingsTabs.includes('제도'),
  }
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
        let badge = 'varchar'
        if (/number/.test(rawType)) badge = 'number'
        else if (/boolean/.test(rawType)) badge = 'boolean'
        else if (/\{|\[\]|Record|Snapshot|Evidence|Input|Office|WorkTask|Policy/.test(rawType)) badge = 'JSON'
        else if (/\|/.test(rawType) && !/null/.test(rawType)) badge = 'enum'
        if (name === 'id') badge = 'PK · varchar'
        else if (/Id$/.test(name)) badge = f?.optional || /null/.test(rawType) ? 'FK · 선택' : 'FK · NN'
        else if (f?.optional || /null/.test(rawType)) badge = `${badge} · 선택`
        else badge = `${badge} · NN`
        return { name, badge }
      }),
    }
  }
  return out
}

function inferArea(title, content) {
  const hay = `${title} ${content}`
  if (/일용직/.test(hay)) return '일용직·급여'
  if (/보험료|4대보험|감면/.test(hay)) return '급여·4대보험'
  if (/보수총액|시뮬레이션|원장/.test(hay)) return '보수총액 실습'
  if (/사직|퇴직/.test(hay)) return '퇴직·서류'
  if (/업무일정|분장|일정/.test(hay)) return '업무일정'
  if (/취업규칙|규정/.test(hay)) return '규정·노무'
  return '인사·운영'
}

function cleanSummary(text) {
  const plain = text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\bDay\s*1\b/g, '1회차(첫날)')
    .replace(/\s+/g, ' ')
    .trim()
  if (plain.length <= 95) return plain
  const cut = plain.slice(0, 95)
  const lastPeriod = cut.lastIndexOf('.')
  return lastPeriod > 35 ? cut.slice(0, lastPeriod + 1) : `${cut.trimEnd()}…`
}

function parseVerifications() {
  const dir = path.join(ROOT, 'docs', 'verification')
  if (!fs.existsSync(dir)) return []
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((file) => {
      const full = path.join(dir, file)
      const content = fs.readFileSync(full, 'utf8')
      const lines = content.split('\n').map((l) => l.trim())
      const rawTitle = (lines.find((l) => l.startsWith('# ')) ?? `# ${file}`).replace(/^#\s+/, '')
      const dateFromName = file.match(/(20\d{2}-?\d{2}-?\d{2})/)?.[1]?.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3')
      const dateFromTitle = rawTitle.match(/(20\d{2}-\d{2}-\d{2})/)?.[1]
      const stat = fs.statSync(full)
      const date = dateFromName || dateFromTitle || stat.mtime.toISOString().slice(0, 10)
      const title = rawTitle.replace(/^20\d{2}-\d{2}-\d{2}\s*/, '').trim()
      const rawSummary =
        lines.find(
          (l) =>
            l &&
            !l.startsWith('#') &&
            !l.startsWith('|') &&
            !l.startsWith('-') &&
            !l.startsWith('>') &&
            !/^20\d{2}-\d{2}-\d{2}\s*·/.test(l) &&
            !/PR\s*#\d+/.test(l),
        ) ?? ''
      const summary = cleanSummary(rawSummary)
      const area = inferArea(title, summary)
      return { date, title, summary, area }
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.title.localeCompare(a.title))
  return files.slice(0, 6)
}

function renderErdBox(x, y, w, title, accent, info) {
  const fields = info?.fields ?? []
  const h = 36 + fields.length * 24 + 8
  const headerText = accent === 'var(--fg)' ? 'var(--bg)' : '#ffffff'
  const pkColor = accent === 'var(--fg)' ? 'var(--primary)' : accent
  const rows = fields
    .map(
      (f, idx) =>
        `<text x="10" y="${54 + idx * 24}" fill="var(--fg)" font-size="12"${f.name === 'id' ? ' font-weight="700"' : ''}>${escapeHtml(f.name)}</text>` +
        `<text x="${w - 10}" y="${54 + idx * 24}" text-anchor="end" fill="${f.name === 'id' ? pkColor : 'var(--muted)'}" font-size="12"${f.name === 'id' ? ' font-weight="700"' : ''}>${escapeHtml(f.badge)}</text>`,
    )
    .join('')
  const countLabel = info ? ` (${info.totalFields})` : ''
  return `<g transform="translate(${x}, ${y})">
    <rect width="${w}" height="${h}" rx="6" fill="var(--surface)" stroke="${accent === 'var(--fg)' ? 'var(--border)' : accent}" stroke-width="1.6" />
    <rect width="${w}" height="28" rx="6" fill="${accent}" />
    <rect y="20" width="${w}" height="8" fill="${accent}" />
    <text x="10" y="19" fill="${headerText}" font-size="13" font-weight="700">${escapeHtml(title)}${countLabel}</text>
    ${rows}
  </g>`
}

export function buildPortfolio() {
  const version = parseVersion()
  const git = gitInfo()
  const tracker = parseTrackerInfo()
  const menus = parseMenus()
  const erd = parseSchemaErd()
  const verifications = parseVerifications()

  const totalMenus = menus.workspace.length + menus.extensionActive.length + menus.extensionPlanned.length
  const totalActive = menus.workspace.length + menus.extensionActive.length
  const trackerModeLabel =
    tracker.mode === 'LOCAL_ONLY'
      ? `로컬 기본 모드(${tracker.siteCount}개 기관 정보원 등록 · 외부 피드 연결 선택)`
      : `외부 연동 활성(${tracker.mode} · ${tracker.siteCount}개 기관)`

  const renderMenuList = (items, startIdx) =>
    items
      .map((m, i) => {
        const badge = m.badge ? ` <span class="tag">${escapeHtml(m.badge)}</span>` : ''
        const subs = m.subs.length ? ` — ${escapeHtml(m.subs.join(' · '))}` : ''
        return `<div class="ia-node"><strong>${startIdx + i}. ${escapeHtml(m.label)}</strong>${badge}<span class="muted">${subs}</span></div>`
      })
      .join('\n')

  const verificationRows = verifications
    .map(
      (v) => `<tr>
        <td class="nowrap">${escapeHtml(v.date)}</td>
        <td class="nowrap"><span class="tag">${escapeHtml(v.area)}</span></td>
        <td><strong>${escapeHtml(v.title)}</strong><div class="muted small">${escapeHtml(v.summary)}</div></td>
      </tr>`,
    )
    .join('\n')

  const html = `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>lemonpAI HRIS · B2B SaaS PM 포트폴리오 (v${escapeHtml(version)})</title>
  <style>
    :root {
      --bg: #f7f7f5;
      --surface: #ffffff;
      --recessed: #f4f4f5;
      --fg: #18181b;
      --fg-sub: #3f3f46;
      --muted: #71717a;
      --border: #e4e4e7;
      --border-strong: #d4d4d8;
      --soft: #f4f4f5;
      --ink: #18181b;
      --ink-fg: #ffffff;
      --primary: #3b5bdb;
      --primary-fg: #ffffff;
      --primary-soft: rgba(59, 91, 219, 0.06);
      --success: #2f7d57;
      --warning: #9a6700;
      --error: #a63a3a;
      --link: #3b5bdb;
      --shadow-sm: 0 1px 2px rgba(24, 24, 27, 0.04);
    }
    [data-theme="dark"] {
      --bg: #09090b;
      --surface: #111113;
      --recessed: #18181b;
      --fg: #f4f4f5;
      --fg-sub: #d4d4d8;
      --muted: #a1a1aa;
      --border: #27272a;
      --border-strong: #3f3f46;
      --soft: #1f1f23;
      --ink: #f4f4f5;
      --ink-fg: #09090b;
      --primary: #818cf8;
      --primary-fg: #09090b;
      --primary-soft: rgba(129, 140, 248, 0.1);
      --success: #6ee7b7;
      --warning: #fcd34d;
      --error: #fca5a5;
      --link: #818cf8;
      --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.35);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: var(--bg);
      color: var(--fg);
      font-family: "Pretendard", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif;
      font-size: 14px;
      line-height: 1.65;
      word-break: keep-all;
      overflow-wrap: break-word;
      -webkit-font-smoothing: antialiased;
    }
    .wrap { max-width: 1060px; margin: 0 auto; padding: 36px 20px 64px; display: flex; flex-direction: column; gap: 28px; }
    .card {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: 16px; padding: 28px 30px; box-shadow: var(--shadow-sm);
    }
    .subcard {
      background: var(--recessed); border: 1px solid var(--border);
      border-radius: 12px; padding: 16px 18px;
    }
    .subcard.primary, .subcard.success, .subcard.warning {
      background: var(--surface); border: 1px solid var(--border-strong); box-shadow: var(--shadow-sm);
    }
    .subcard.dashed { background: transparent; border-style: dashed; border-color: var(--border-strong); }
    h1 { margin: 10px 0 8px; font-size: 25px; font-weight: 700; line-height: 1.35; letter-spacing: -0.028em; }
    h2 { margin: 4px 0 0; font-size: 19px; font-weight: 700; line-height: 1.35; letter-spacing: -0.022em; }
    h3 { margin: 0 0 8px; font-size: 14px; font-weight: 600; letter-spacing: -0.01em; color: var(--fg); }
    p { margin: 6px 0; }
    ul { margin: 6px 0; padding-left: 18px; }
    li { margin: 6px 0; }
    code {
      background: var(--soft); border: 1px solid var(--border); color: var(--fg);
      padding: 1px 6px; border-radius: 5px; font-size: 12px; white-space: nowrap;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .muted { color: var(--muted); }
    .small { font-size: 12.5px; }
    .body-sm { font-size: 13.5px; color: var(--fg-sub); line-height: 1.65; }
    .nowrap { white-space: nowrap; }
    .tldr {
      display: flex; align-items: baseline; gap: 12px;
      background: var(--recessed); border-left: 3px solid var(--ink);
      border-radius: 8px; padding: 13px 16px; margin-bottom: 18px;
      font-size: 14px; font-weight: 600; color: var(--fg); letter-spacing: -0.01em;
    }
    .tldr-badge {
      flex: none; font-size: 11px; font-weight: 700; letter-spacing: 0.02em;
      padding: 2px 7px; border-radius: 4px; background: var(--ink); color: var(--ink-fg);
    }
    .ba-list { display: flex; flex-direction: column; gap: 10px; }
    .ba-row {
      display: grid; grid-template-columns: minmax(0, 1fr) 22px minmax(0, 1fr); gap: 10px; align-items: stretch;
    }
    .ba-cell {
      border-radius: 10px; padding: 13px 16px; font-size: 13.5px; line-height: 1.6;
    }
    .ba-cell.before {
      background: var(--recessed); border: 1px solid var(--border); color: var(--fg-sub);
    }
    .ba-cell.after {
      background: var(--surface); border: 1px solid var(--border-strong); color: var(--fg);
      box-shadow: var(--shadow-sm);
    }
    .ba-arrow { display: flex; align-items: center; justify-content: center; color: var(--muted); font-weight: 500; font-size: 15px; }
    .ba-label {
      display: inline-block; font-size: 11.5px; font-weight: 700; margin-bottom: 4px;
      letter-spacing: -0.01em;
    }
    .ba-cell.before .ba-label { color: var(--muted); }
    .ba-cell.after .ba-label { color: var(--primary); }
    .chip-num { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; font-weight: 700; color: var(--muted); }
    .chip-title { font-size: 13.5px; font-weight: 700; margin: 3px 0 4px; color: var(--fg); }
    .chip-sub { font-size: 12.5px; color: var(--muted); margin: 0; line-height: 1.55; }
    .mini-note {
      display: flex; flex-wrap: wrap; gap: 8px 18px; align-items: center;
      font-size: 12.5px; color: var(--muted); background: var(--recessed);
      border: 1px solid var(--border); border-radius: 8px; padding: 10px 14px;
    }
    .row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
    .row-start { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 14px; }
    .badges { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; font-size: 12px; }
    .pill {
      display: inline-flex; align-items: center; gap: 4px; padding: 3px 10px;
      border-radius: 999px; border: 1px solid var(--border-strong); background: var(--surface);
      font-weight: 600; font-size: 11.5px; color: var(--fg); letter-spacing: 0.01em;
    }
    .tag {
      display: inline-block; padding: 2px 7px; border-radius: 5px;
      background: var(--soft); border: 1px solid var(--border); color: var(--fg-sub);
      font-size: 11px; font-weight: 600; margin-left: 4px;
    }
    .tag.ok { background: var(--surface); border-color: var(--border-strong); color: var(--fg); }
    .tag.pri { background: var(--ink); border-color: var(--ink); color: var(--ink-fg); }
    .btn {
      display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 8px;
      border: 1px solid var(--border); background: var(--surface); color: var(--fg); font-size: 12.5px;
      font-weight: 600; cursor: pointer; text-decoration: none; transition: background 0.15s, border-color 0.15s;
    }
    .btn.primary { background: var(--ink); border-color: var(--ink); color: var(--ink-fg); }
    .btn:hover { border-color: var(--border-strong); background: var(--recessed); }
    .btn.primary:hover { opacity: 0.88; background: var(--ink); }
    .nav {
      display: flex; flex-wrap: wrap; gap: 6px; padding-top: 16px;
      border-top: 1px solid var(--border); margin-top: 18px;
    }
    .nav button { border-color: transparent; background: transparent; color: var(--muted); padding: 7px 12px; }
    .nav button:hover { background: var(--recessed); color: var(--fg); border-color: transparent; }
    .nav button[aria-selected="true"] { background: var(--ink); border-color: var(--ink); color: var(--ink-fg); }
    .sec-head {
      display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between;
      gap: 10px; padding-bottom: 14px; border-bottom: 1px solid var(--border); margin-bottom: 18px;
    }
    .eyebrow {
      font-size: 11.5px; font-weight: 700; color: var(--primary);
      letter-spacing: 0.02em; text-transform: uppercase;
    }
    .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
    .grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
    .kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; text-align: left; margin: 12px 0; }
    .kpi {
      background: var(--recessed); border: 1px solid var(--border);
      border-radius: 10px; padding: 12px 14px;
    }
    .kpi strong {
      display: block; font-size: 22px; font-weight: 700; color: var(--fg);
      font-variant-numeric: tabular-nums; letter-spacing: -0.03em; line-height: 1.2; margin-bottom: 2px;
    }
    .kpi.accent strong { color: var(--primary); }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border-bottom: 1px solid var(--border); padding: 11px 12px; text-align: left; vertical-align: top; }
    th {
      background: var(--recessed); font-weight: 600; font-size: 12px; color: var(--muted);
      border-top: 1px solid var(--border);
    }
    tbody tr:last-child td { border-bottom: none; }
    .scroll-x { overflow-x: auto; }
    svg text { font-family: inherit; }
    details { border: 1px solid var(--border); border-radius: 12px; background: var(--recessed); padding: 15px 18px; }
    details + details { margin-top: 12px; }
    summary { font-weight: 600; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 8px; list-style: none; }
    summary::-webkit-details-marker { display: none; }
    .details-body { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--border); }
    .ia-body { position: relative; padding-left: 18px; margin-left: 12px; border-left: 1.5px solid var(--border-strong); display: flex; flex-direction: column; gap: 6px; margin-top: 8px; }
    .ia-node { position: relative; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 8px 12px; font-size: 12.5px; }
    .ia-node::before { content: ""; position: absolute; left: -18px; top: 16px; width: 18px; height: 1.5px; background: var(--border-strong); }
    .ia-node:last-child::after { content: ""; position: absolute; left: -20px; top: 18px; bottom: -4px; width: 6px; background: var(--recessed); }
    .dim-stage { position: relative; overflow: hidden; border: 1px solid var(--border); border-radius: 12px; padding: 18px; background: var(--surface); }
    .dim-bg { position: absolute; inset: 0; padding: 18px; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; opacity: 0.2; pointer-events: none; }
    .dim-bg > div { border: 1px solid var(--border-strong); border-radius: 8px; padding: 10px; font-size: 12px; font-weight: 600; }
    .dim-scrim { position: absolute; inset: 0; background: rgba(24, 24, 27, 0.5); pointer-events: none; }
    .dim-fg { position: relative; z-index: 2; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    .hero-stats {
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px;
      margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--border);
    }
    .hero-stat {
      background: var(--recessed); border: 1px solid var(--border);
      border-radius: 10px; padding: 11px 14px;
    }
    .hero-stat strong {
      display: block; font-size: 16px; font-weight: 700; color: var(--fg);
      letter-spacing: -0.02em; font-variant-numeric: tabular-nums;
    }
    .hero-stat span { display: block; font-size: 11.5px; color: var(--muted); margin-top: 2px; }
    .svg-wrap { width: 100%; }
    a.url { color: var(--muted); text-decoration: underline; text-underline-offset: 3px; word-break: break-all; }
    a.url:hover { color: var(--fg); }
    @media (max-width: 680px) {
      .wrap { padding: 20px 14px 48px; }
      .card { padding: 20px 18px; }
      .grid-2, .grid-3, .grid-4, .hero-stats, .dim-fg { grid-template-columns: 1fr; }
      .ba-row { grid-template-columns: 1fr; }
      .ba-arrow { transform: rotate(90deg); height: 18px; }
      .dim-bg { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @page { size: A4 portrait; margin: 11mm 12mm; }
    @media print {
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      :root, [data-theme="dark"] {
        --bg: #ffffff;
        --surface: #ffffff;
        --recessed: #f5f5f4;
        --fg: #18181b;
        --fg-sub: #3f3f46;
        --muted: #52525b;
        --border: #d4d4d8;
        --border-strong: #a1a1aa;
        --soft: #f4f4f5;
        --ink: #18181b;
        --ink-fg: #ffffff;
        --primary: #3b5bdb;
        --shadow-sm: none;
      }
      .no-print { display: none !important; }
      body { background: #fff !important; color: #18181b !important; font-size: 11px; line-height: 1.5; }
      .wrap { max-width: 100%; padding: 0; gap: 12px; }
      .card {
        padding: 15px 17px; border-radius: 10px; border: 1px solid #d4d4d8;
        box-shadow: none; break-inside: auto;
      }
      .sec-block { display: block !important; }
      .sec-head { padding-bottom: 8px; margin-bottom: 11px; break-after: avoid; }
      h1 { font-size: 18.5px; margin: 6px 0 5px; }
      h2 { font-size: 14.5px; break-after: avoid; }
      h3 { font-size: 12px; margin-bottom: 5px; break-after: avoid; }
      p, li { font-size: 11px; line-height: 1.48; }
      .body-sm { font-size: 11px; line-height: 1.48; }
      .small { font-size: 10.5px; }
      code { font-size: 10px; padding: 0.5px 4px; }
      .hero-stats { margin-top: 11px; padding-top: 10px; gap: 8px; break-inside: avoid; }
      .hero-stat { padding: 8px 10px; }
      .hero-stat strong { font-size: 13px; }
      .hero-stat span { font-size: 10px; }
      .tldr { padding: 9px 12px; margin-bottom: 11px; font-size: 11.5px; break-inside: avoid; break-after: avoid; }
      .ba-list { gap: 7px; }
      .ba-row { gap: 7px; break-inside: avoid; }
      .ba-cell { padding: 8px 10px; font-size: 11px; line-height: 1.45; }
      .subcard { padding: 10px 12px; break-inside: avoid; }
      .grid-2 { gap: 10px; }
      .grid-3 { gap: 8px; break-inside: avoid; }
      .grid-4 { gap: 8px; break-inside: avoid; }
      .kpis { gap: 8px; margin: 8px 0; break-inside: avoid; }
      .kpi { padding: 8px 10px; }
      .kpi strong { font-size: 16px; }
      table { font-size: 10.5px; }
      th, td { padding: 6px 8px; }
      tr { break-inside: avoid; }
      .mini-note { padding: 7px 10px; font-size: 10.5px; break-inside: avoid; }
      .scroll-x { overflow: visible !important; }
      svg { min-width: 0 !important; width: 100% !important; height: auto !important; }
      .svg-wrap { break-inside: avoid; }
      details.appendix-item { padding: 10px 12px; }
      details.appendix-item:not([open]) { display: none !important; }
      details.appendix-item > summary > span:last-child { display: none !important; }
      body.print-summary-only details.appendix-item { display: none !important; }
      body.print-with-appendix details.appendix-item:first-of-type { break-before: page; }
      .ia-node { padding: 5px 8px; font-size: 10.5px; break-inside: avoid; }
      .dim-stage { break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <!-- HEADER -->
    <header id="top" class="card">
      <div class="row-start">
        <div style="max-width: 760px;">
          <div class="badges">
            <span class="pill">HR SaaS PM Portfolio</span>
            <span class="muted">lemonpAI · v${escapeHtml(version)}</span>
            <span class="muted">·</span>
            <span class="muted">최근 업데이트: ${escapeHtml(git.date)}</span>
          </div>
          <h1>인사 실무의 규정 대조·급여 검토를 가상 원장으로 검증한<br/>HRIS 프로토타입 기획 및 정합성 개선 사례</h1>
          <p class="muted">
            인사 업무에서 반복되는 근태 마감, 급여·4대보험 검토, 취업규칙 개정을 하나의 데이터 흐름으로 연결한 실습형 프로토타입입니다.
            현재 단계는 <strong>가상 데이터 기반 업무 흐름·정합성 검증</strong>이며, 기업용 상용 Cloud는 향후 검증할 확장 가설로 구분합니다.
          </p>
          <div class="badges" style="margin-top: 12px;">
            <a class="btn primary" href="https://very8erry.github.io/lemonpai-hris-prototype/" target="_blank" rel="noopener noreferrer">라이브 프로토타입 체험하기 ↗</a>
            <a class="url small" href="https://very8erry.github.io/lemonpai-hris-prototype/" target="_blank" rel="noopener noreferrer">https://very8erry.github.io/lemonpai-hris-prototype/</a>
          </div>
        </div>
        <div class="no-print badges">
          <button id="themeBtn" type="button" class="btn">테마 전환</button>
          <button id="printSummaryBtn" type="button" class="btn">PDF 저장 (핵심 본문)</button>
          <button id="printFullBtn" type="button" class="btn">PDF 저장 (부록 포함)</button>
        </div>
      </div>

      <div class="hero-stats">
        <div class="hero-stat">
          <strong>336명 · 21개월</strong>
          <span>가상 원장 규모 (입퇴사·휴직·정산)</span>
        </div>
        <div class="hero-stat">
          <strong>${totalActive} / ${totalMenus}개 메뉴</strong>
          <span>워크스페이스·확장 모듈 설계</span>
        </div>
        <div class="hero-stat">
          <strong>4건 핵심 사례</strong>
          <span>정합성 · 업무흐름 · 진입 · 대사</span>
        </div>
        <div class="hero-stat">
          <strong>실시간 체험 가능</strong>
          <span>설치 없이 브라우저에서 직접 검증</span>
        </div>
      </div>

      <nav class="nav no-print" role="tablist" aria-label="포트폴리오 섹션 이동">
        <button role="tab" aria-selected="true" data-sec="all" class="btn">전체 보기</button>
        <button role="tab" aria-selected="false" data-sec="s1" class="btn">01 개요·업무 흐름</button>
        <button role="tab" aria-selected="false" data-sec="s2" class="btn">02 사례 1 (급여·근태·보험)</button>
        <button role="tab" aria-selected="false" data-sec="s3" class="btn">03 사례 2 (취업규칙)</button>
        <button role="tab" aria-selected="false" data-sec="s4" class="btn">04 사례 3 (초기 진입)</button>
        <button role="tab" aria-selected="false" data-sec="s5" class="btn">05 보강·회고·확장</button>
        <button role="tab" aria-selected="false" data-sec="s6" class="btn">06 기여도·설계 부록</button>
      </nav>
    </header>

    <!-- SECTION 1 -->
    <section id="s1" class="card sec-block">
      <div class="sec-head">
        <div>
          <div class="eyebrow">01 · 프로덕트 단계 구분 &amp; 핵심 업무 흐름</div>
          <h2>실습형 프로토타입 · 정합성 탐색 · 기업용 확장 가설 분리</h2>
        </div>
        <span class="small muted">활성 메뉴 ${totalActive}개 / 전체 ${totalMenus}개 · 법령 추적: ${escapeHtml(trackerModeLabel)}</span>
      </div>

      <div class="grid-3">
        <div class="subcard primary">
          <div class="row"><strong>현재 · HR Training Lab</strong><span class="tag pri">구현 완료</span></div>
          <p class="small muted">대상: HR 실무 학습자·초급 담당자</p>
          <p class="small">가상 직원·급여·근태·규정 원장으로 월 마감·신고·대사 실무를 안전하게 체험</p>
        </div>
        <div class="subcard">
          <div class="row"><strong>탐색 · 통합 HRIS 정합성</strong><span class="tag">검증 중</span></div>
          <p class="small muted">대상: 인사·급여 실무 담당자</p>
          <p class="small">근태 마감→급여 산출→4대보험 검토, 취업규칙→설정 대조 등 데이터 불일치 최소화</p>
        </div>
        <div class="subcard dashed">
          <div class="row"><strong class="muted">구상 · 기업용 Cloud</strong><span class="tag">미검증 가설</span></div>
          <p class="small muted">대상: 인사책임자·경영진 (도입 의사결정자)</p>
          <p class="small muted">다중 테넌트·권한·보안·외부 연동 및 승인형 검토 보조로 운영 리스크 절감 탐색</p>
        </div>
      </div>

      <!-- Core Differentiation Pillars (concise index; details live inside Cases 1-3 & Bonus) -->
      <div style="margin-top: 18px;">
        <div class="row" style="margin-bottom: 8px;">
          <h3>기존 HRIS와 다른 핵심 설계 4축</h3>
          <span class="small muted">상세 내용은 아래 사례 1~3 참조</span>
        </div>
        <div class="grid-4">
          <div class="subcard">
            <div class="row"><strong>1. 근태·급여·보험 일체화</strong><span class="tag">사례 1</span></div>
            <p class="small muted">근태를 급여 하위 지급 원천으로 통합하고, 4대보험 예외 인원만 자동 선별</p>
          </div>
          <div class="subcard">
            <div class="row"><strong>2. 규정 문서–설정 연결</strong><span class="tag">사례 2</span></div>
            <p class="small muted">취업규칙 작성·원문 보관·급여 기준 대조·법정 7단계 절차를 단일 문서로 연결</p>
          </div>
          <div class="subcard">
            <div class="row"><strong>3. 실전 규모 즉시 체험</strong><span class="tag">사례 3</span></div>
            <p class="small muted">300인 이상·21개월 가상 원장을 최근 월부터 즉시 열되 미완성 집계 숫자는 차단</p>
          </div>
          <div class="subcard">
            <div class="row"><strong>4. 예외 검증·특수고용</strong><span class="tag">보강·확장</span></div>
            <p class="small muted">보수총액 월별 상쇄 경고, 일용직(비자)·출산/산재 수시 트래커·${tracker.siteCount}개 기관 추적</p>
          </div>
        </div>
      </div>

      <div class="svg-wrap" style="margin-top: 16px;">
        <div class="row" style="margin-bottom: 8px;">
          <h3>HR 핵심 업무 흐름도</h3>
          <span class="small muted">공통 기준 · 기준 원장 · 지급 · 감사 분리</span>
        </div>
        <div class="subcard scroll-x">
          <svg viewBox="0 0 1040 355" style="width:100%;min-width:820px;display:block" role="img" aria-label="HR 핵심 업무 인과 흐름도">
            <defs>
              <marker id="wfArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--primary)" /></marker>
              <marker id="wfArrowMuted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--muted)" /></marker>
              <marker id="wfArrowWarn" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--warning)" /></marker>
            </defs>
            <rect x="20" y="14" width="1000" height="50" rx="8" fill="var(--surface)" stroke="var(--warning)" stroke-width="1.6" />
            <text x="38" y="35" fill="var(--fg)" font-size="13" font-weight="700">공통 기준 · 법령 정보원(${tracker.siteCount}개 등록·변경 추적) &amp; 사내규정(취업규칙·세칙)</text>
            <text x="38" y="54" fill="var(--muted)" font-size="12">규정 원문 보관(회사정보) → 급여·근로시간 기준값 대조 지원(급여설정) · 담당자 검토 후 반영</text>
            <path d="M 280 64 L 280 96" fill="none" stroke="var(--warning)" stroke-width="1.6" stroke-dasharray="4 3" marker-end="url(#wfArrowWarn)" />
            <path d="M 650 64 L 650 96" fill="none" stroke="var(--warning)" stroke-width="1.6" stroke-dasharray="4 3" marker-end="url(#wfArrowWarn)" />
            <path d="M 910 64 L 910 96" fill="none" stroke="var(--warning)" stroke-width="1.6" stroke-dasharray="4 3" marker-end="url(#wfArrowWarn)" />

            <g transform="translate(20, 100)">
              <rect width="150" height="84" rx="8" fill="var(--surface)" stroke="var(--border)" stroke-width="1.5" />
              <text x="75" y="28" text-anchor="middle" fill="var(--fg)" font-size="13" font-weight="700">채용 · 입사</text>
              <text x="75" y="50" text-anchor="middle" fill="var(--muted)" font-size="12">ATS · 면접 평가</text>
              <text x="75" y="69" text-anchor="middle" fill="var(--muted)" font-size="12">신규 입사자 등록</text>
            </g>
            <path d="M 170 142 L 204 142" fill="none" stroke="var(--primary)" stroke-width="2" marker-end="url(#wfArrow)" />

            <g transform="translate(208, 100)">
              <rect width="186" height="84" rx="8" fill="var(--surface)" stroke="var(--primary)" stroke-width="1.8" />
              <text x="93" y="28" text-anchor="middle" fill="var(--primary)" font-size="13" font-weight="700">직원·고용 기준 원장</text>
              <text x="93" y="50" text-anchor="middle" fill="var(--fg)" font-size="12">인적·발령·비자·계약</text>
              <text x="93" y="69" text-anchor="middle" fill="var(--muted)" font-size="12">개인/고용 이력 분리</text>
            </g>

            <path d="M 394 142 L 424 142 L 424 114 L 448 114" fill="none" stroke="var(--primary)" stroke-width="1.8" stroke-linejoin="miter" marker-end="url(#wfArrow)" />
            <path d="M 424 142 L 424 188 L 448 188" fill="none" stroke="var(--primary)" stroke-width="1.8" stroke-linejoin="miter" marker-end="url(#wfArrow)" />
            <path d="M 424 188 L 424 260 L 448 260" fill="none" stroke="var(--primary)" stroke-width="1.8" stroke-linejoin="miter" marker-end="url(#wfArrow)" />

            <g transform="translate(452, 86)">
              <rect width="174" height="56" rx="8" fill="var(--surface)" stroke="var(--success)" stroke-width="1.6" />
              <text x="87" y="24" text-anchor="middle" fill="var(--fg)" font-size="13" font-weight="700">근태 관리 · 마감</text>
              <text x="87" y="44" text-anchor="middle" fill="var(--muted)" font-size="12">급여 내 통합 · 확정 락</text>
            </g>
            <g transform="translate(452, 160)">
              <rect width="174" height="56" rx="8" fill="var(--surface)" stroke="var(--border)" stroke-width="1.5" />
              <text x="87" y="24" text-anchor="middle" fill="var(--fg)" font-size="13" font-weight="700">계약 · 발령 · 수시이슈</text>
              <text x="87" y="44" text-anchor="middle" fill="var(--muted)" font-size="12">근로계약·출산·육아·산재</text>
            </g>
            <g transform="translate(452, 232)">
              <rect width="174" height="56" rx="8" fill="var(--surface)" stroke="var(--border)" stroke-width="1.5" />
              <text x="87" y="24" text-anchor="middle" fill="var(--fg)" font-size="13" font-weight="700">인사평가 · 보상</text>
              <text x="87" y="44" text-anchor="middle" fill="var(--muted)" font-size="12">NCS 평가·승진·인상안</text>
            </g>

            <path d="M 626 114 L 656 114 L 656 188 L 682 188" fill="none" stroke="var(--success)" stroke-width="2" stroke-linejoin="miter" marker-end="url(#wfArrow)" />
            <path d="M 626 188 L 682 188" fill="none" stroke="var(--primary)" stroke-width="1.8" />
            <path d="M 626 260 L 656 260 L 656 188" fill="none" stroke="var(--primary)" stroke-width="1.8" stroke-linejoin="miter" />

            <g transform="translate(686, 100)">
              <rect width="176" height="172" rx="8" fill="var(--surface)" stroke="var(--success)" stroke-width="2" />
              <rect width="176" height="30" rx="8" fill="var(--success)" /><rect y="22" width="176" height="8" fill="var(--success)" />
              <text x="88" y="20" text-anchor="middle" fill="#ffffff" font-size="13" font-weight="700">급여 산출 · 검증 · 신고</text>
              <text x="12" y="56" fill="var(--fg)" font-size="12">• 정규·일용직 급여 산출</text>
              <text x="12" y="78" fill="var(--fg)" font-size="12">• 4대보험·보수총액 대사</text>
              <text x="12" y="100" fill="var(--fg)" font-size="12">• 퇴직(DB/DC)·연말정산</text>
              <text x="12" y="122" fill="var(--fg)" font-size="12">• 원천세·간이지급 검토</text>
              <text x="12" y="148" fill="var(--muted)" font-size="12">※ 스냅샷 기반 기지급 보호</text>
            </g>

            <g transform="translate(894, 100)">
              <rect width="126" height="172" rx="8" fill="var(--surface)" stroke="var(--border)" stroke-width="1.5" />
              <text x="63" y="28" text-anchor="middle" fill="var(--fg)" font-size="13" font-weight="700">업무일정·연간</text>
              <text x="63" y="54" text-anchor="middle" fill="var(--muted)" font-size="12">기한·단계 안내</text>
              <text x="63" y="78" text-anchor="middle" fill="var(--muted)" font-size="12">간트 업무 단계</text>
              <text x="63" y="102" text-anchor="middle" fill="var(--muted)" font-size="12">취업규칙 7단계</text>
              <text x="63" y="126" text-anchor="middle" fill="var(--muted)" font-size="12">연간 법정업무</text>
              <text x="63" y="152" text-anchor="middle" fill="var(--muted)" font-size="12">마감 일정 유도</text>
            </g>
            <path d="M 894 188 L 866 188" fill="none" stroke="var(--muted)" stroke-width="1.6" stroke-dasharray="4 3" marker-end="url(#wfArrowMuted)" />

            <path d="M 774 272 L 774 298" fill="none" stroke="var(--muted)" stroke-width="1.8" marker-end="url(#wfArrowMuted)" />
            <rect x="208" y="302" width="812" height="40" rx="8" fill="var(--surface)" stroke="var(--border)" stroke-width="1.5" />
            <text x="226" y="327" fill="var(--fg)" font-size="12" font-weight="700">감사로그(7하원칙) · 예외 검토 → 내부 운영 기준 및 업무 절차 개선 피드백</text>
          </svg>
        </div>
      </div>
    </section>

    <!-- SECTION 2: CASE 1 -->
    <section id="s2" class="card sec-block">
      <div class="sec-head">
        <div>
          <div class="eyebrow">02 · 대표 사례 1 (HR 도메인 · 데이터 정합성)</div>
          <h2>급여 내 근태 통합 및 336명 개인별 4대보험 예외 검토 정비</h2>
        </div>
        <span class="small muted">2026-12-28 · 급여 → 근태 / 4대보험 신고</span>
      </div>

      <div class="tldr">
        <span class="tldr-badge">핵심 요약</span>
        <span>근태를 급여로 통합하고 4대보험 예외 6명만 자동 선별 → 담당자는 336명 전수 대조 대신 6명만 고지서 최종 대조</span>
      </div>

      <div class="ba-list">
        <div class="ba-row">
          <div class="ba-cell before"><span class="ba-label">기존 불편함 · 화면 단절</span><br/>근태가 ‘출퇴근·휴가’ 메뉴로 분리돼 매월 마감마다 급여·근태를 왕복 수기 대조</div>
          <div class="ba-arrow">→</div>
          <div class="ba-cell after"><span class="ba-label">개선 · 지급 도메인 통합</span><br/>별도 메뉴를 없애고 <code>급여 → 근태</code>로 통합, 마감·연차·일괄수정을 급여 산출과 직결</div>
        </div>
        <div class="ba-row">
          <div class="ba-cell before"><span class="ba-label">기존 불편함 · 전수 대조 부담</span><br/>보험료 최종 총액만 노출돼 입퇴사·휴직·보수월액 차이를 엑셀로 수백 명 전수 확인</div>
          <div class="ba-arrow">→</div>
          <div class="ba-cell after"><span class="ba-label">개선 · 예외 자동 선별</span><br/>전 직원을 <strong>정상 / 검토 필요</strong>로 1차 자동 분류하고 행별 사유를 표기해 예외 인원만 집중 검토</div>
        </div>
        <div class="ba-row">
          <div class="ba-cell before"><span class="ba-label">기존 불편함 · 대상자 범위 혼동</span><br/>연간 차액 필터와 당월 전체 인원 카드가 유사하고 검색 시 정렬·고정 열 가독성 저하</div>
          <div class="ba-arrow">→</div>
          <div class="ba-cell after"><span class="ba-label">개선 · 정합성 가드</span><br/>검색 전 전체 판정 기준 유지, O/X·화살표 정렬 일치, 중복 카드 제거 및 고정 열 정비</div>
        </div>
      </div>

      <div class="grid-2" style="margin-top: 16px;">
        <div class="subcard success">
          <div class="row"><strong>검증 결과 · 2026-12 실습 급여 (가상 336명)</strong><span class="small muted">자동 점검·정렬 통과</span></div>
          <div class="kpis">
            <div class="kpi"><strong>336명</strong><span class="small muted">1차 자동 점검</span></div>
            <div class="kpi"><strong>330명</strong><span class="small muted">정상 자동 통과</span></div>
            <div class="kpi accent"><strong>6명</strong><span class="small muted">예외 검토 선별</span></div>
          </div>
          <p class="small muted" style="margin-bottom:0;">O → X → O·화살표 정렬 336셀 순서 대조 통과 · 필터 인원 손실 없음</p>
        </div>
        <div class="subcard primary">
          <h3>결론 · 시스템과 담당자의 역할 분리</h3>
          <ul class="body-sm">
            <li><strong>시스템 역할:</strong> 336명 중 정상 330명을 걸러내고 <strong>이상 징후 6명 + 사유</strong>만 선별</li>
            <li><strong>담당자 역할:</strong> 선별된 <strong>6명만 실제 공단 고지서와 최종 대조·확정</strong></li>
            <li class="muted small">미측정: 실제 검토 시간 단축·오류 감소 폭 (추후 사용자 테스트 대상)</li>
          </ul>
        </div>
      </div>
    </section>

    <!-- SECTION 3: CASE 2 -->
    <section id="s3" class="card sec-block">
      <div class="sec-head">
        <div>
          <div class="eyebrow">03 · 대표 사례 2 (업무 흐름 &amp; 수기 예외 보호)</div>
          <h2>취업규칙 역할 분리 · 단일 문서 연결 및 연간 중복 표시 해소</h2>
        </div>
        <span class="small muted">2026-12-29 · 서류작성·회사정보·급여설정·연간업무관리</span>
      </div>

      <div class="tldr">
        <span class="tldr-badge">핵심 요약</span>
        <span>취업규칙 4단계 메뉴를 하나의 원문으로 연결하고 중복 탭 제거 → 수기 일정은 보호하면서 연간 중복 표시만 해소</span>
      </div>

      <div class="grid-4" style="margin-bottom: 12px;">
        <div class="subcard primary"><div class="chip-title">1. 서류작성 &gt; 취업규칙</div><p class="chip-sub">초안·개정안 작성 (${menus.hasWorkRulesInContracts ? '반영됨' : '확인'})</p></div>
        <div class="subcard"><div class="chip-title">2. 회사정보 &gt; 취업규칙</div><p class="chip-sub">확정 원문·버전 보관</p></div>
        <div class="subcard"><div class="chip-title">3. 급여설정 &gt; 취업규칙</div><p class="chip-sub">원문 기준값 대조 (${menus.hasInstitutionTabRemoved ? '제도 탭 제거' : '확인'})</p></div>
        <div class="subcard success"><div class="chip-title">4. 연간업무관리</div><p class="chip-sub">법정 7단계 단일 추적</p></div>
      </div>

      <div class="ba-list">
        <div class="ba-row">
          <div class="ba-cell before"><span class="ba-label">기존 불편함 · 규정–설정 괴리</span><br/>취업규칙이 단순 첨부파일로 끝나, 개정 후 급여·근로시간 기준 반영 여부를 수기 대조</div>
          <div class="ba-arrow">→</div>
          <div class="ba-cell after"><span class="ba-label">개선 · 단일 원문 연결</span><br/>4개 메뉴 역할은 유지하되 하나의 <strong>취업규칙 원문</strong>으로 연결, 중복되던 <code>급여설정 &gt; 제도</code> 탭 제거</div>
        </div>
        <div class="ba-row">
          <div class="ba-cell before"><span class="ba-label">기존 불편함 · 7단계 절차 누락·중복</span><br/>의견청취·동의·신고·게시 등 7단계 절차가 일정과 끊겨 누락되거나 화면마다 중복 표시</div>
          <div class="ba-arrow">→</div>
          <div class="ba-cell after"><span class="ba-label">개선 · 수기 보호 필터</span><br/>문서 연결 일정이 있으면 <strong>수기 수정 없는 자동 생성 기본 일정만</strong> 표시 제외 (원장 삭제 아님)</div>
        </div>
      </div>

      <div class="mini-note" style="margin-top: 12px;">
        <span><strong>검증 통과:</strong> 4개 분기(문서+자동 2→1, 수기 업무 2→2, 1단계 수기 2→2, 자동 단독 1→1) · 다회 개정 영속성은 추가 과제</span>
        <span><strong>별도 UX 정비(P1~P2):</strong> <code>2026-12</code> 기준일(<code>12-18</code>) 통일로 급여 11단계 오판 지연 정정 · 28일 바 분산 · 간트 기호·달력 간격 정렬</span>
      </div>
    </section>

    <!-- SECTION 4: CASE 3 -->
    <section id="s4" class="card sec-block">
      <div class="sec-head">
        <div>
          <div class="eyebrow">04 · 대표 사례 3 (초기 접근성 × 데이터 정합성 트레이드오프)</div>
          <h2>최근 월 선진입 + 미완성 집계 보호(스켈레톤·백업 제한)</h2>
        </div>
        <span class="small muted">2026-12-29 · 초기화·대시보드·급여·과거 집계</span>
      </div>

      <div class="tldr">
        <span class="tldr-badge">핵심 요약</span>
        <span>300인+·21개월 실전 원장을 최근 월부터 즉시 열되, 계산 전 과거 합계는 스켈레톤·백업 차단으로 ‘0원 오인’ 방지</span>
      </div>

      <div class="grid-3" style="margin-bottom: 16px;">
        <div class="subcard">
          <span class="chip-num">01 · 기존 데모 한계</span>
          <div class="chip-title">5~10명 가벼운 더미</div>
          <p class="chip-sub">300인+ 기업의 입퇴사·휴직·연간 정산 복잡도를 체험 불가</p>
        </div>
        <div class="subcard">
          <span class="chip-num">02 · 일괄 생성 딜레마</span>
          <div class="chip-title">21개월 전체 대기</div>
          <p class="chip-sub">첫 화면 진입이 장시간 막혀 체험 전 이탈 유발</p>
        </div>
        <div class="subcard">
          <span class="chip-num">03 · 무제한 선표시 위험</span>
          <div class="chip-title">미집계 ‘0원’ 오인</div>
          <p class="chip-sub">계산 전 화면을 열면 급여에서 가장 치명적인 숫자 신뢰 훼손</p>
        </div>
      </div>

      <div class="scroll-x">
        <table>
          <thead>
            <tr><th>초기화 대안 비교</th><th>초기 접근성</th><th>미완성 숫자 오인 위험</th><th>구현 복잡도</th><th>판단</th></tr>
          </thead>
          <tbody>
            <tr><td><strong>안 A · 전체 준비 후 진입</strong></td><td class="muted">낮음</td><td>낮음</td><td class="muted">낮음</td><td class="muted">집계 영역 완결성 철학만 차용</td></tr>
            <tr><td><strong>안 B · 전체 화면 선표시</strong></td><td>높음</td><td class="muted">높음 (미집계 0원 오인)</td><td class="muted">중간</td><td class="muted">최근 월 선진입 뼈대만 차용</td></tr>
            <tr><td><strong>안 C · 최근 월 우선 + 미완성 영역 제한</strong></td><td><strong>높음</strong></td><td><strong>낮음 (스켈레톤·백업 차단)</strong></td><td class="muted">높음</td><td><span class="tag pri" style="margin-left:0;">채택</span></td></tr>
          </tbody>
        </table>
      </div>
      <div class="grid-2" style="margin-top: 14px;">
        <div class="subcard">
          <h3>구현된 보호 규칙</h3>
          <ul class="body-sm">
            <li>최근 월 선표시 후 과거 21개월 백그라운드 생성 + 진행률(%) 배지</li>
            <li>완료 전 연간 합계 스켈레톤 유지 · <code>전체 백업 내보내기</code> 비활성화</li>
            <li>계약서 목록이 빈 경우에만 샘플 계약서 자동 생성 (기존 데이터 보존)</li>
          </ul>
        </div>
        <div class="subcard dashed">
          <h3>검증 결과 &amp; 지표 구분</h3>
          <ul class="body-sm">
            <li>격리 새 프로필 3회 시험: 집계 0% 상태 메뉴 표시·백업 차단 확인</li>
            <li class="muted small">초기 진입 시간과 TTV(첫 급여 근거 확인·이상 식별)는 별개 지표 · 이탈률 미측정</li>
          </ul>
        </div>
      </div>
    </section>

    <!-- SECTION 5: BONUS CASE + PRIORITY + RETROSPECTIVE + B2B HYPOTHESIS + LIVE VERIFICATION LOG -->
    <section id="s5" class="card sec-block">
      <div class="sec-head">
        <div>
          <div class="eyebrow">05 · 보강 사례 · 우선순위 · 회고 · 확장 방향 · 검증 이력</div>
          <h2>보수총액 대사 예외 규칙 및 최근 기능 검증 이력</h2>
        </div>
      </div>

      <div class="subcard">
        <div class="row" style="margin-bottom: 10px;">
          <h3 style="margin:0;">보강 사례 · 보수총액 대사 시뮬레이션</h3>
          <span class="tag ok">계산·브라우저 검증 통과</span>
        </div>
        <div class="tldr" style="margin-bottom: 12px;">
          <span class="tldr-badge">핵심 요약</span>
          <span>연간 합계 0원에 묻히는 월별 ±상쇄 오류를 경고하고, 과거 원장 훼손 없이 신고 전 사전 검증</span>
        </div>
        <div class="grid-3">
          <div class="ba-cell before">
            <span class="chip-num">01 · 현업 불편함</span>
            <ul class="small" style="margin:6px 0 0;padding-left:16px;">
              <li>1월 +100원·2월 −100원 오류가 상쇄돼 연간 합계 0원으로 누락</li>
              <li>세부 기록 없는 과거 월을 임의 수정 시 감사 증빙 훼손</li>
            </ul>
          </div>
          <div class="ba-cell after">
            <span class="chip-num" style="color:var(--primary);">02 · 투명 설계 원칙</span>
            <ul class="small" style="margin:6px 0 0;padding-left:16px;">
              <li>항목별 산출식·적용 값 공개 + 월별 상쇄 시 재검토 경고 우선 표기</li>
              <li>누락 월은 원장 덮어쓰기 없이 당시 지급 결과·입력에서 안전 조회</li>
            </ul>
          </div>
          <div class="ba-cell after">
            <span class="chip-num" style="color:var(--fg);">03 · 확인 내용 &amp; 결론</span>
            <ul class="small" style="margin:6px 0 0;padding-left:16px;">
              <li>336명×12개월 계산·Chrome(327명·3,408건) 검증 통과, 원장 불변</li>
              <li>신고 전 숨은 오류만 선별 조치 (최종 공단 신고·정정은 담당자 확정)</li>
            </ul>
          </div>
        </div>
      </div>

      <div class="grid-2" style="margin-top: 16px;">
        <div class="subcard">
          <h3>업무 위험 기반 우선순위 (P0 / P1 / P2)</h3>
          <ul class="body-sm">
            <li><strong>P0 위험 차단:</strong> 미완성 급여 숫자 오인 방지 · 진입 차단 해소 · 수기 데이터 보호</li>
            <li><strong>P1 운영 혼선:</strong> 취업규칙 중복 표시 정리 · 실습 기준월 오판 지연 정정 · 빈 상태 보강</li>
            <li><strong>P2 시각 정합:</strong> 간트 1일 기호 통일 · 달력/기간 버튼 간격 정렬</li>
          </ul>
        </div>
        <div class="subcard warning">
          <h3>검증 중 발견한 잔여 과제 (회고)</h3>
          <ul class="body-sm">
            <li><strong>집계 완료 시 탭 초기화:</strong> 과거 이력 집계 중 <code>4대보험 신고</code> 탭에 있으면 완료 시 화면이 새로고침되며 <code>급여 입력</code>으로 복귀 → 데이터 갱신과 선택 탭 상태를 분리 예정.</li>
            <li><strong>비동기 조회 0명 일시 노출:</strong> <code>4대보험 신고</code> 화면의 보수총액 연동 인원이 로딩 직후 <code>0명</code>에서 <code>336명</code>으로 전환 → 로딩 중 / 실제 0건 / 오류 상태 분리 예정.</li>
          </ul>
        </div>
      </div>

      <div class="subcard dashed" style="margin-top: 14px;">
        <h3>향후 B2B 확장 방향 — 교육용 Lab vs 기업용 Cloud</h3>
        <div class="scroll-x">
          <table>
            <thead><tr><th>구분</th><th>교육용 Lab (현재)</th><th>기업용 Cloud (확장 가설)</th></tr></thead>
            <tbody class="muted">
              <tr><td><strong>사용자 / 구매자</strong></td><td>취준생·초급 실무자 / 개인·교육기관</td><td>인사담당자·직원 / 인사책임자·경영진</td></tr>
              <tr><td><strong>가치 / 도입 장벽</strong></td><td>실무 체험 / 학습 난이도</td><td>오류·위험 감소 가능성 / 데이터 이전·권한·보안·내부 승인</td></tr>
              <tr><td><strong>탐색 순서</strong></td><td colspan="2">개인 실무 교육 → 기업 HR팀 신규 담당자 온보딩 → 가상 급여·규정 검증 → 승인형 검토 보조 → 기업용 SaaS 수요 검증</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div style="margin-top: 16px;">
        <div class="row" style="margin-bottom: 8px;">
          <h3>최근 기능 검증·개선 이력</h3>
          <span class="small muted">최신 검증 6건 요약</span>
        </div>
        <div class="scroll-x">
          <table>
            <thead><tr><th>기준일</th><th>영역</th><th>검증 주제 및 주요 개선 내용</th></tr></thead>
            <tbody>${verificationRows}</tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- SECTION 6: CONTRIBUTION & AUTO-SYNCED APPENDICES -->
    <section id="s6" class="card sec-block">
      <div class="sec-head">
        <div>
          <div class="eyebrow">06 · 역할 분담 · 설계 부록</div>
          <h2>역할 분담 및 설계 산출물 (IA · ERD)</h2>
        </div>
        <span class="small muted no-print">부록 포함 인쇄는 상단 [PDF 저장 (부록 포함)] 이용</span>
      </div>

      <div class="grid-2" style="margin-bottom: 16px;">
        <div class="subcard primary">
          <h3>직접 수행한 기획·의사결정</h3>
          <ul class="body-sm">
            <li><strong>도메인 IA:</strong> 별도 근태 메뉴 제거 및 <code>급여 → 근태</code> 통합 결정</li>
            <li><strong>스코핑·트레이드오프:</strong> 하이브리드 부팅(안 C) 채택, 샘플 계약서 포함·빠른이동 보류 선택</li>
            <li><strong>프로세스 개편:</strong> 취업규칙 4단계 역할 분리, <code>급여설정 &gt; 제도</code> 삭제·연간 중복 제거 지시</li>
            <li><strong>실무 QA·예외 발굴:</strong> 보수총액 실습 첫날(1회차) 오류 제보, 간트 기호·28일 바·달력 간격 결함 검출</li>
          </ul>
        </div>
        <div class="subcard">
          <h3>AI 도구 활용</h3>
          <ul class="body-sm">
            <li>TypeScript / React 코드 구현 및 스타일 정리</li>
            <li>자동화 검증 스크립트·브라우저 재현 테스트 실행 보조</li>
            <li>대안 비교표·데이터 모델 시각화·포트폴리오 빌드 자동화</li>
            <li class="muted small">※ 가상 데이터 기반 개인 프로토타입</li>
          </ul>
        </div>
      </div>

      <!-- Appendix A: Live Auto-Parsed IA -->
      <details class="appendix-item">
        <summary><span>부록 A · 메뉴 정보구조 (IA · 전체 ${totalMenus}개 메뉴)</span><span class="small" style="color:var(--primary)">펼쳐서 보기 ▾</span></summary>
        <div class="details-body grid-2">
          <div>
            <span class="tag pri">워크스페이스 (${menus.workspace.length})</span>
            <div class="ia-body">${renderMenuList(menus.workspace, 1)}</div>
          </div>
          <div>
            <span class="tag">확장 모듈 (활성 ${menus.extensionActive.length} · 추후 ${menus.extensionPlanned.length})</span>
            <div class="ia-body">
              ${renderMenuList(menus.extensionActive, menus.workspace.length + 1)}
              ${renderMenuList(menus.extensionPlanned, menus.workspace.length + menus.extensionActive.length + 1)}
            </div>
          </div>
        </div>
      </details>

      <!-- Appendix B: Live Auto-Parsed Conceptual ERD -->
      <details class="appendix-item">
        <summary><span>부록 B · 핵심 데이터 모델 (ERD · 12개 엔티티)</span><span class="small" style="color:var(--primary)">펼쳐서 보기 ▾</span></summary>
        <div class="details-body">
          <p class="small muted" style="margin-bottom: 10px;">프로토타입의 주요 엔티티 12종과 관계 흐름을 정리한 개념 데이터 모델입니다. (괄호 숫자는 전체 필드 수)</p>
          <div class="scroll-x" style="border:1px solid var(--border);border-radius:10px;padding:12px;background:var(--surface);">
            <svg viewBox="0 0 1140 620" style="width:100%;min-width:920px;display:block" role="img" aria-label="핵심 데이터 모델 ERD">
              <defs>
                <marker id="eArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--muted)" /></marker>
                <marker id="eArrS" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--success)" /></marker>
                <marker id="eArrW" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--warning)" /></marker>
              </defs>
              <path d="M 135 164 L 135 216" fill="none" stroke="var(--muted)" stroke-width="1.6" marker-end="url(#eArr)" />
              <path d="M 250 78 L 296 78" fill="none" stroke="var(--muted)" stroke-width="1.6" marker-end="url(#eArr)" />
              <path d="M 250 42 L 274 42 L 274 10 L 748 10 L 748 20" fill="none" stroke="var(--muted)" stroke-width="1.6" marker-end="url(#eArr)" />
              <path d="M 250 468 L 274 468 L 274 126 L 296 126" fill="none" stroke="var(--muted)" stroke-width="1.6" marker-end="url(#eArr)" />
              <path d="M 250 296 L 296 296" fill="none" stroke="var(--muted)" stroke-width="1.6" marker-end="url(#eArr)" />
              <path d="M 435 190 L 435 228" fill="none" stroke="var(--muted)" stroke-width="1.6" marker-end="url(#eArr)" />
              <path d="M 570 156 L 588 156 L 588 462 L 574 462" fill="none" stroke="var(--muted)" stroke-width="1.6" marker-end="url(#eArr)" />
              <path d="M 570 518 L 604 518 L 604 342 L 620 342" fill="none" stroke="var(--success)" stroke-width="2" marker-end="url(#eArrS)" />
              <path d="M 748 188 L 748 216" fill="none" stroke="var(--muted)" stroke-width="1.6" marker-end="url(#eArr)" />
              <path d="M 748 386 L 748 428" fill="none" stroke="var(--muted)" stroke-width="1.6" marker-end="url(#eArr)" />
              <path d="M 906 104 L 876 104" fill="none" stroke="var(--warning)" stroke-width="2" stroke-dasharray="4 3" marker-end="url(#eArrW)" />
              <path d="M 1013 190 L 1013 240" fill="none" stroke="var(--primary)" stroke-width="2" marker-end="url(#eArr)" />

              <rect x="256" y="59" width="32" height="16" rx="4" fill="var(--surface)" /><text x="272" y="71" text-anchor="middle" fill="var(--muted)" font-size="12" font-weight="600">1:N</text>
              <rect x="256" y="277" width="32" height="16" rx="4" fill="var(--surface)" /><text x="272" y="289" text-anchor="middle" fill="var(--muted)" font-size="12" font-weight="600">1:N</text>
              <text x="143" y="198" fill="var(--muted)" font-size="12" font-weight="600">1:N</text>
              <text x="443" y="216" fill="var(--muted)" font-size="12" font-weight="600">1:N</text>
              <text x="756" y="206" fill="var(--muted)" font-size="12" font-weight="600">1:N</text>
              <text x="756" y="414" fill="var(--muted)" font-size="12" font-weight="600">1:1</text>
              <text x="1021" y="222" fill="var(--primary)" font-size="12" font-weight="600">1:N</text>

              ${renderErdBox(20, 24, 230, 'Company', 'var(--primary)', erd.Company)}
              ${renderErdBox(20, 220, 230, 'Organization', 'var(--primary)', erd.Organization)}
              ${renderErdBox(20, 420, 230, 'Person', 'var(--primary)', erd.Person)}
              ${renderErdBox(300, 24, 270, 'Employment', 'var(--primary)', erd.Employment)}
              ${renderErdBox(300, 232, 270, 'Assignment', 'var(--primary)', erd.Assignment)}
              ${renderErdBox(300, 420, 270, 'AttendanceMonthlySummary', 'var(--success)', erd.AttendanceMonthlySummary)}
              ${renderErdBox(624, 24, 248, 'PayrollRun', 'var(--success)', erd.PayrollRun)}
              ${renderErdBox(624, 220, 248, 'PayrollEntry', 'var(--success)', erd.PayrollEntry)}
              ${renderErdBox(624, 432, 248, 'PayrollResult', 'var(--success)', erd.PayrollResult)}
              ${renderErdBox(906, 24, 214, 'PolicyDocument', 'var(--fg)', erd.PolicyDocument)}
              ${renderErdBox(906, 244, 214, 'CalendarEvent', 'var(--fg)', erd.CalendarEvent)}
              ${renderErdBox(906, 444, 214, 'AuditLog', 'var(--fg)', erd.AuditLog)}
            </svg>
          </div>
          <div class="grid-4 small" style="margin-top: 10px;">
            <div><strong>PK / FK</strong> : 기본키 / 외래키</div>
            <div><strong>NN</strong> : 필수값 (Not Null)</div>
            <div><strong>선택</strong> : 빈 값(NULL) 허용</div>
            <div><strong>JSON</strong> : 구조화 객체/배열</div>
          </div>
        </div>
      </details>

      <!-- Appendix C: Improvement Area Summary -->
      <details class="appendix-item">
        <summary><span>부록 C · 전체 시스템 대비 개선 영역 요약</span><span class="small" style="color:var(--primary)">펼쳐서 보기 ▾</span></summary>
        <div class="details-body">
          <div class="dim-stage">
            <div class="dim-bg" aria-hidden="true">
              <div>초기화 · 대시보드</div><div>급여 · 근태 · 4대보험</div><div>서류 · 회사정보</div><div>연간 · 업무일정</div>
              <div>보수총액 대사</div><div>직원 · 조직</div><div>채용 · 인사평가</div><div>변동 추적 · AI(추후)</div>
            </div>
            <div class="dim-scrim"></div>
            <div class="dim-fg">
              <div class="subcard primary"><strong>P0 · 급여·근태 통합 &amp; 336명 보험료 검토</strong><p class="small muted">별도 근태 메뉴 통합, 전체 판정 기준 유지, 정상 330 / 검토 필요 6명 분리</p></div>
              <div class="subcard primary"><strong>P0 · 초기 접근성 × 미완성 숫자 보호</strong><p class="small muted">최근 월 우선 진입, 과거 집계 스켈레톤 및 전체 백업 비활성화</p></div>
              <div class="subcard primary"><strong>P1 · 취업규칙 연결 · 수기 보존 · 보수총액 대사</strong><p class="small muted">제도 탭 제거, 미수정 기본 일정 표시 제외, 누락 원장·월별 상쇄 검증</p></div>
              <div class="subcard primary"><strong>향후 과제 · 탭 보존 · 0명 일시 노출 · B2B 검증</strong><p class="small muted">집계 완료 시 탭 유지, 로딩/0건 분리, Lab→Cloud 도입 검증</p></div>
            </div>
          </div>
        </div>
      </details>

      <div class="no-print" style="display:flex;justify-content:flex-end;margin-top:14px;">
        <a href="#top" class="small muted">↑ 처음으로</a>
      </div>
    </section>
  </div>

  <script>
    (function () {
      const root = document.documentElement;
      const savedTheme = localStorage.getItem('lemonpai_portfolio_theme');
      if (savedTheme === 'dark' || (!savedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
        root.setAttribute('data-theme', 'dark');
      }
      document.getElementById('themeBtn')?.addEventListener('click', () => {
        const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        root.setAttribute('data-theme', next);
        localStorage.setItem('lemonpai_portfolio_theme', next);
      });

      const tabs = document.querySelectorAll('.nav button[data-sec]');
      const sections = document.querySelectorAll('.sec-block');
      tabs.forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = btn.getAttribute('data-sec');
          tabs.forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
          sections.forEach((sec) => {
            sec.style.display = target === 'all' || sec.id === target ? '' : 'none';
          });
        });
      });

      const appendices = document.querySelectorAll('.appendix-item');
      let openStates = [];
      const preparePrint = (includeAppendices) => {
        openStates = Array.from(appendices).map((d) => d.open);
        document.body.classList.remove('print-summary-only', 'print-with-appendix');
        if (includeAppendices) {
          document.body.classList.add('print-with-appendix');
          appendices.forEach((d) => (d.open = true));
        } else {
          document.body.classList.add('print-summary-only');
        }
      };
      const restoreAfterPrint = () => {
        document.body.classList.remove('print-summary-only', 'print-with-appendix');
        appendices.forEach((d, i) => {
          if (openStates[i] !== undefined) d.open = openStates[i];
        });
      };
      window.addEventListener('afterprint', restoreAfterPrint);
      document.getElementById('printSummaryBtn')?.addEventListener('click', () => {
        preparePrint(false);
        window.print();
      });
      document.getElementById('printFullBtn')?.addEventListener('click', () => {
        preparePrint(true);
        window.print();
      });
    })();
  </script>
</body>
</html>
`

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true })
  fs.writeFileSync(OUT_FILE, html, 'utf8')
  console.log(
    `[build-portfolio] synced public/portfolio.html (v${version}, ${git.sha}, menus=${totalMenus}, verifications=${verifications.length})`,
  )
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildPortfolio()
}

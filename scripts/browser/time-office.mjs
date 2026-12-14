// Run against an isolated Chrome profile with HRIS_PLAYWRIGHT_PATH and optionally HRIS_CHROME_PATH.
import { pathToFileURL } from 'node:url'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
const { chromium } = await import(
  process.env.HRIS_PLAYWRIGHT_PATH ? pathToFileURL(process.env.HRIS_PLAYWRIGHT_PATH).href : 'playwright-core'
)
const out = 'test-output/time-office-check'
fs.mkdirSync(out, { recursive: true })
fs.writeFileSync(out + '/blank.html', '<!doctype html><title>Isolated statement test</title>')
const server = await createServer({
  server: {
    host: '127.0.0.1',
    port: 5217,
    strictPort: true,
    hmr: false,
    watch: { ignored: ['**/test-output/**'] },
  },
})
await server.listen()
const base = 'http://127.0.0.1:5217/'
const browser = await chromium.launch({
  executablePath:
    process.env.HRIS_CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
})
const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, locale: 'ko-KR' })
const external = [],
  errors = []
await context.route('**/*', (route) => {
  const url = route.request().url()
  if (!/^https?:/.test(url) || url.startsWith(base)) return route.continue()
  external.push(new URL(url).host)
  return route.abort()
})
await context.addInitScript(() => localStorage.setItem('dismissedBuild', '0.7.9'))
const page = await context.newPage()
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(12000)
const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
page.setDefaultTimeout(45000)
page.on('dialog', async (dialog) => {
  console.log(dialog.message().slice(0, 55))
  await dialog.accept()
})
const shot = (name) => page.screenshot({ path: out + '/' + name + '.png' })
try {
  if (!process.env.HRIS_FULL_SEED) {
    await page.goto(base + out + '/blank.html')
    await page.evaluate(async () => {
      const { IndexedDbHrRepository } = await import('/src/infrastructure/db/indexedDb.ts')
      const repo = new IndexedDbHrRepository()
      await repo.initialize()
      const run = await repo.createPayrollRun({
        period: '2026-11',
        payDate: '2026-11-25',
        note: '가상 수집 검증',
      })
      await repo.calculatePayrollRun(run.id)
      await repo.importDatabase(await repo.exportDatabase())
    })
  }
  await page.goto(base)
  await button('연간업무관리').waitFor({ timeout: 210000 })
  await page.locator('.timeAlerts span').first().waitFor()
  const bar = await page
    .locator('.timeAlerts>div')
    .evaluate((e) => [e.clientHeight, e.scrollWidth, e.clientWidth])
  assert(bar[0] < 60 && bar[1] > bar[2])
  const a = page.locator('.timeAlerts span').first(),
    label = await a.innerText()
  await shot('alerts')
  await a.getByRole('button').click()
  await page.waitForFunction(
    (s) => ![...document.querySelectorAll('.timeAlerts span')].some((el) => el.innerText === s),
    label,
  )
  await page.reload()
  await page.locator('.timeAlerts span').first().waitFor()
  assert(!(await page.locator('.timeAlerts span').allInnerTexts()).includes(label))
  console.log('PASS dashboard acknowledgement + reload', bar)
  await button('연간업무관리').click()
  await page.locator('.timeTrack').first().waitFor()
  await shot('board')
  await page.getByText('중소기업확인서 발급·갱신', { exact: true }).click()
  await page.locator('input[name=start]').fill('2026-12-14')
  await page.locator('input[name=end]').fill('2026-12-30')
  await page.locator('input[name=basis]').fill('시험 대상 기간 확인')
  await button('업무 등록').click()
  await page.locator('article.timeBox').filter({ hasText: '중소기업확인서 갱신' }).waitFor()
  await page.locator('summary').filter({ hasText: '연말정산 자료수집' }).click()
  await page.locator('section details.timeBox tbody input').first().check()
  await page.locator('[name=note]').fill('연말정산 요청 시나리오')
  await button('선택 저장').click()
  await page
    .getByText(/저장했습니다/)
    .first()
    .waitFor()
  console.log('PASS conditional certificate + year end request')
  await button('급여').click()
  await button('급여 설정').click()
  await button('연차').click()
  const rules = page.locator('section.timeBox')
  await rules.getByLabel('적용일').fill('2026-01-01')
  await rules.getByLabel('사용촉진').check()
  await rules.getByLabel('변경 사유').fill('브라우저 연차 정책 검증')
  await rules.getByLabel('시행 규정').fill('가상 합의 1')
  await rules.getByLabel('필요 절차').check()
  await button('신규 발생분에 적용').click()
  await rules.getByText(/저장했습니다/).waitFor()
  await shot('policy')
  await button('근태').click()
  await button('휴무').click()
  await page.locator('select[aria-label="원장 직원"] option').first().waitFor({ state: 'attached' })
  await button('발생분 등록').click()
  const dlg = page.locator('form.timeBox')
  await dlg.getByLabel('발생일').fill('2026-12-14')
  await dlg.getByLabel('사용기한').fill('2027-02-28')
  await dlg.getByLabel('부여시간').fill('4')
  await dlg.getByLabel('처리 사유').fill('휴무 시나리오')
  await dlg.getByLabel('증빙번호').fill('RD-12')
  await button('저장', dlg).click()
  await page.locator('.timeBox tbody tr').filter({ hasText: 'RD-12' }).waitFor()
  await page.reload()
  await button('근태').click()
  await button('휴무').click()
  await page.locator('.timeBox tbody tr').filter({ hasText: 'RD-12' }).waitFor()
  await shot('rest')
  await button('연차').click()
  await button('검토 확인').click()
  await button('연차촉진').click()
  await page
    .getByText(/연차촉진 ·/)
    .first()
    .waitFor()
  await shot('promotion')
  console.log('PASS policy, rest grant, IDB reload, review and promotion dialog')
  assert.deepEqual(errors, [])
  assert.deepEqual(external, [])
  console.log('PASS zero external requests and exceptions')
} catch (e) {
  await shot('error')
  console.error(
    'ERRORS',
    errors.slice(0, 3),
    (await page.locator('[role=alert],[role=status]').allTextContents()).join(' ').slice(0, 240),
  )
  throw e
} finally {
  await browser.close()
  await server.close()
}

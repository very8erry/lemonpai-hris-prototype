// Run with an isolated profile. HRIS_PLAYWRIGHT_PATH may point to a local playwright-core entry.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import { createServer } from 'vite'
const { chromium } = await import(
  process.env.HRIS_PLAYWRIGHT_PATH
    ? pathToFileURL(process.env.HRIS_PLAYWRIGHT_PATH).href
    : 'playwright-core'
)
const out = 'test-output/company-documents'
fs.mkdirSync(out, { recursive: true })
fs.writeFileSync(out + '/blank.html', '<!DOCTYPE html><title>Local QA</title>')
const server = await createServer({
  server: {
    host: '127.0.0.1',
    port: 5234,
    strictPort: true,
    hmr: false,
    watch: { ignored: ['**/test-output/**'] },
  },
})
await server.listen()
const base = 'http://127.0.0.1:5234/'
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.HRIS_CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const page = await browser.newPage({ locale: 'ko-KR', viewport: { width: 1440, height: 965 } })
page.setDefaultTimeout(18000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.route('**/*', (route) => {
  const url = route.request().url()
  if (!/^https?:/.test(url) || url.startsWith(base)) return route.continue()
  errors.push(new URL(url).host)
  return route.abort()
})
const shot = (key) => page.screenshot({ path: out + '/' + key + '.png' })
const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
const tab = (name) => button(name, page.locator('main .moduleTabs').first()).click()
const company = async () => {
  await button('회사정보', page.locator('.sidebar')).click()
  await page.getByLabel('사업장 산재보험 요율', { exact: false }).waitFor()
}
const gaps = () =>
  page.evaluate(() => {
    const rate =
      document.querySelector('[name="industrialAccidentEmployerRate"]') ??
      document.querySelector('form.panel input[type=number]')
    const previous = document.querySelector('form.panel input[type=date]')
    const label = rate.closest('label')
    const range = document.createRange()
    range.selectNodeContents(label.childNodes[0])
    const text = range.getBoundingClientRect()
    return [
      text.top - previous.getBoundingClientRect().bottom,
      rate.getBoundingClientRect().top - text.bottom,
    ]
  })
try {
  await page.goto(base + out + '/blank.html')
  await page.evaluate(async () => {
    const { IndexedDbHrRepository } = await import('/src/infrastructure/db/indexedDb.ts')
    const repo = new IndexedDbHrRepository()
    await repo.initialize()
    const backup = await repo.exportDatabase()
    // Simulate a backup made before the ethics draft was introduced.
    backup.data.policyDocuments = backup.data.policyDocuments.filter((d) => d.id !== 'POL-ETHICS-AI')
    backup.data.auditLogs = backup.data.auditLogs.filter((d) => d.entityId !== 'POL-ETHICS-AI')
    await repo.importDatabase(backup)
    const { policyDocuments } = await repo.operations()
    const preserved = policyDocuments.filter((d) => d.id !== 'POL-ETHICS-AI')
    if (JSON.stringify(preserved) !== JSON.stringify(backup.data.policyDocuments))
      throw Error('Restored documents changed')
    if (policyDocuments.length !== preserved.length + 1) throw Error('Missing or duplicated draft')
  })
  await page.goto(base)
  await company()
  const size = async (width) => {
    await page.setViewportSize({ width, height: 965 })
    if (width <= 680) {
      await page.waitForFunction(
        () => document.querySelector('.sidebar').getBoundingClientRect().right <= 0,
      )
      await page.locator('.companyPage .moduleTabs .active').scrollIntoViewIfNeeded()
    }
  }
  const checkWidth = async () => {
    const widths = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth])
    assert.ok(widths[0] <= widths[1], 'Page overflow ' + widths.join('/'))
  }
  const checkForm = async (width) => {
    await size(width)
    const measures = await gaps()
    const rows = await page.locator('.companyGroup label').evaluateAll((labels) => {
      const rects = labels.map((label) => label.getBoundingClientRect())
      return labels.map((label, i) => {
        const range = document.createRange()
        range.selectNodeContents(label.childNodes[0])
        const toOwn =
          label.querySelector('input').getBoundingClientRect().top - range.getBoundingClientRect().bottom
        const previous = rects
          .slice(0, i)
          .filter((r) => Math.abs(r.x - rects[i].x) < 1)
          .at(-1)
        return [toOwn, previous ? rects[i].top - previous.bottom : null]
      })
    })
    console.log('field gaps, px', width, measures, rows.length)
    assert.ok(measures[0] >= 24 && measures[1] > 0 && measures[1] <= 10)
    assert.ok(
      rows.every(
        ([own, other]) => own > 0 && own <= 10 && (other === null || (other >= 17 && other > own)),
      ),
    )
    await checkWidth()
  }
  await checkForm(1440)
  await shot('after-info')
  await checkForm(1151)
  await checkForm(1024)
  await checkForm(390)
  await page.locator('.companyGroup').last().scrollIntoViewIfNeeded()
  await shot('mobile-info')
  await size(1440)
  await page.evaluate(() => scrollTo(0, 0))
  await tab('취업규칙')
  const chapter = page.locator('.regChapter')
  await chapter.first().waitFor()
  const title = page.locator('.paperHead h3')
  const original = await title.innerText()
  await shot('rules')
  assert.match(await chapter.innerText(), /제1조/)
  await page.locator('.regChapters button').filter({ hasText: '복무 및 정보보호' }).click()
  assert.match(await chapter.innerText(), /제18조.*생성형 AI/)
  await button('전문 보기').click()
  console.log('full text', await chapter.count(), await page.locator('.regArticle').count())
  assert.equal(await chapter.count(), 16)
  assert.equal(await page.locator('.regArticle').count(), 98)
  assert.equal(await page.locator('.regAnnex dt').count(), 6)
  assert.ok((await page.locator('.paperFiles a[download]').count()) >= 1)
  const picker = page.getByLabel('문서 선택')
  const originalKey = await picker.inputValue()
  await picker.selectOption('POL-MOEL-2026')
  assert.notEqual(await title.innerText(), original)
  await picker.selectOption(originalKey)
  await size(390)
  await page.getByLabel('장 선택').selectOption('2')
  assert.match(await chapter.innerText(), /제18조/)
  await checkWidth()
  await shot('mobile-rules')
  await size(1440)
  await tab('세칙')
  await page.locator('.policyPaper > .policyProse').waitFor()
  await shot('bylaw')
  await button('확인·수정').click()
  await page.locator('form.policyEdit').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('form.policyEdit').waitFor({ state: 'hidden' })
  await tab('윤리강령')
  await chapter.waitFor()
  assert.match(await page.locator('.paperMeta').innerText(), /초안[\s\S]*미정/)
  await page.locator('.regChapters button').filter({ hasText: '책임 있는 AI' }).click()
  assert.match(await chapter.innerText(), /급여나 수당/)
  await shot('ethics')
  await size(390)
  await checkWidth()
  await shot('mobile-ethics')
  await size(1440)
  await button('전문 보기').click()
  assert.equal(await page.locator('.regArticle').count(), 10)
  await button('확인·수정').click()
  const form = page.locator('form.policyEdit')
  const content = form.getByLabel('내용', { exact: true })
  const originalText = await content.inputValue()
  await content.fill(originalText + '\n검토용 문구')
  await form.getByLabel('변경 사유', { exact: true }).fill('초안 보관 시험')
  await button('저장', form).click()
  await form.waitFor({ state: 'hidden' })
  await tab('공지게시판')
  const notices = page.locator('.noticeRow')
  const verifyDownload = async (link) => {
    const expected = await link.getAttribute('download')
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()])
    assert.equal(download.suggestedFilename(), expected)
    assert.ok(fs.statSync(await download.path()).size > 0)
  }
  await notices.first().waitFor()
  const total = await notices.count()
  assert.ok(total >= 10)
  await shot('notices')
  const search = page.getByLabel('공지 검색')
  const query = await notices.first().locator('strong').innerText()
  await search.fill(query)
  assert.ok((await notices.count()) < total)
  const fileCount = await notices.first().locator('.fileCount').innerText()
  await notices.first().click()
  assert.equal(await title.innerText(), query)
  await shot('notice-detail')
  const attachments = page.locator('.noticeSheet a[download]')
  assert.equal(await attachments.count(), Number.parseInt(fileCount, 10))
  await verifyDownload(attachments.first())
  await size(390)
  await checkWidth()
  await shot('mobile-detail')
  await size(1440)
  await button('공지 수정').click()
  await button('취소', form).click()
  await button('공지 목록').click()
  assert.equal(await search.inputValue(), query)
  await search.fill('')
  await size(390)
  await checkWidth()
  await shot('mobile-notices')
  await size(1440)
  await button('공지 작성').click()
  await form.getByLabel('제목', { exact: true }).fill('검토용 제목')
  await form.getByLabel('내용', { exact: true }).fill('안내 문구')
  await form
    .locator('input[type=file]')
    .setInputFiles({ name: '검토.txt', mimeType: 'text/plain', buffer: Buffer.from('공지 첨부 확인') })
  await form.locator('a[download="검토.txt"]').waitFor()
  await button('공지 저장', form).click()
  await form.waitFor({ state: 'hidden' })
  assert.equal(await title.innerText(), '검토용 제목')
  await verifyDownload(attachments.first())
  await page.evaluate(async () => {
    const { IndexedDbHrRepository } = await import('/src/infrastructure/db/indexedDb.ts')
    const repo = new IndexedDbHrRepository()
    await repo.initialize()
    const backup = await repo.exportDatabase()
    const item = backup.data.policyDocuments.find((d) => d.id === 'POL-ETHICS-AI')
    if (
      item.status !== 'Draft' ||
      item.effectiveDate ||
      item.version !== 2 ||
      item.versions?.[0].document.contents.includes('검토용 문구') !== false
    ) {
      throw Error('Unexpected publication or lost version')
    }
    await repo.importDatabase(backup)
    const after = await repo.operations()
    if (JSON.stringify(after.policyDocuments) !== JSON.stringify(backup.data.policyDocuments))
      throw Error('Backup mismatch')
  })
  await page.reload()
  await company()
  await tab('윤리강령')
  await button('전문 보기').click()
  assert.match(await page.locator('.policyPaper').innerText(), /검토용 문구/)
  await tab('공지게시판')
  await notices.first().waitFor()
  assert.equal(await notices.count(), total + 1)
  assert.equal(await notices.filter({ hasText: '임직원 윤리강령' }).count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'PASS company forms, regulations, ethics, notice list, attachments, edits and reload without external requests',
  )
} catch (error) {
  await shot('error')
  console.error(errors, error.message)
  throw error
} finally {
  await browser.close()
  await server.close()
}

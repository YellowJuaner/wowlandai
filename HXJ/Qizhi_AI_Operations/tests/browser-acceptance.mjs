import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import express from 'express';
import { createApp } from '../backend/src/server.mjs';
import { openDatabase } from '../backend/src/generationRecordService.mjs';
import { templateCsv } from '../backend/src/importService.mjs';

// Optional Playwright installation, independent of the production packages.
const { chromium } = createRequire(import.meta.url)('playwright');
const dist = resolve(import.meta.dirname, '../frontend/dist');
const db = openDatabase(':memory:');
const api = createApp({ db, config: { provider: 'mock', model: 'mock-model', retries: 1 }, logger: () => {} });
const app = express();
app.use((req,res,next) => /^\/(api\/|health$)/.test(req.path) ? api(req,res) : next());
app.use(express.static(dist));
app.get('/{*rest}', (req,res) => res.sendFile(resolve(dist, 'index.html')));
const server = app.listen(0, '127.0.0.1');
await once(server,'listening');
const baseURL = `http://127.0.0.1:${server.address().port}`;
let browser, page;
try {
  browser = await chromium.launch({ executablePath: process.env.BROWSER_PATH || undefined });
  page = await browser.newPage({ baseURL, viewport: {width: 1366, height: 850} });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => { if (e.type() === 'error' && !e.text().includes('Failed to load resource')) errors.push(e.text()); });
  await page.route('**/*', route => route.request().url().startsWith(baseURL + '/') ? route.continue() : route.abort());
  const button = name => page.getByRole('button', { name, exact: true });
  const click = name => button(name).click();
  const visible = text => page.getByText(text).first().waitFor();
  const go = async path => { await page.goto(path); await page.locator('h1').first().waitFor(); };
  const checkWidth = async () => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 1, `${page.url()} overflow ${overflow}`);
  };
  await go('/topics');
  await click('DEMO 样例');
  await visible('当前来源共 0 条');
  await click('生成选题');
  await visible('生成请求 ID req_');
  await click('审核通过');
  await visible('审核请求 ID req_');
  await page.reload(); await visible('已通过');
  await page.locator('a.evidence-link').first().click(); await page.waitForURL('**/cases?case=*');
  await go('/analytics');
  await page.getByLabel('账号').selectOption('CHANNEL_DEMO_001');
  for (const field of ['开始日期','结束日期']) await page.getByLabel(field).fill('2026-11-26');
  await click('生成报告'); await visible('依据 METRIC_DEMO_001');
  await click('驳回'); await visible('审核请求 ID req_');
  await click('刷新历史'); await page.reload(); await visible('已驳回');
  await click('真实公开数据 V0.2'); await visible('当前来源共 0 条');
  await click('生成报告'); await visible('至'); await visible('当前没有可用指标');
  await click('机构授权数据'); await visible('当前来源共 0 条');
  assert.equal(await button('生成报告').isDisabled(),true);
  console.log('PASS demo generation/review/reload, public snapshot, source isolation');
  await go('/import');
  const fixtures = {
    accounts: [{ account_id:'AC01', account_name:'验收账号', platform:'测试平台' }],
    content: 'content_id,account_id,platform,title,publish_time\nPO01,AC01,测试平台,验收活动,2026-11-26',
    metrics: [{ metric_id:'ME01', content_id:'PO01', account_id:'AC01', platform:'测试平台', period_start:'2026-11-26',period_end:'2026-11-27', likes:15,views:123,donation_clicks:0 }],
    cases: 'case_id,title,summary,category,source,source_url,published_at,verified\nCA01,验收案例,模拟验收,公益,测试,https://example.org/test,2026-11-26,true'
  };
  for (const [kind,rows] of Object.entries(fixtures)) {
    await page.getByLabel('机构模板').selectOption(kind);
    const [download] = await Promise.all([page.waitForEvent('download'), click('下载机构模板')]);
    assert.equal((await readFile(await download.path(),'utf8')).trim(), templateCsv(kind).trim());
    const csv = typeof rows === 'string';
    await page.locator('input[accept=".json,.csv"]').setInputFiles({name:kind+(csv?'.csv':'.json'),mimeType:csv?'text/csv':'application/json',buffer:Buffer.from(csv?rows:JSON.stringify(rows))});
    await click('预览并校验'); await visible('可入库 1 行'); await click('确认入库'); await visible('入库请求 ID req_');
    if (kind === 'accounts') {
      await click('预览并校验'); await visible('ID 在文件中重复或已入库');
      assert.ok(await button('确认入库').isDisabled());
    }
    console.log('PASS template and import',kind);
  }
  await go('/topics'); await visible('当前来源共 0 条');
  await page.getByLabel('平台').first().selectOption({label:'测试平台'});
  await click('生成选题'); await visible('CA01《验收案例'); await visible('ME01');
  for (const [status, hint] of [[401,'模型认证失败'],[422,'数据校验失败'],[502,'模型服务暂时不可用'],[504,'模型响应超时']]) {
    await page.route('**/api/v1/topics/generate',route=>route.fulfill({status,json:{success:false,error:{code:'TEST',message:'test',details:[]},meta:{request_id:`req_test_${status}`}}}),{times:1});
    await click('生成选题'); await visible(`req_test_${status}`);
    assert.ok((await page.getByRole('alert').innerText()).includes(hint));
  }
  await go('/analytics'); await click('生成报告'); await visible('依据 ME01'); await visible('2026-11-26 至 2026-11-27');
  console.log('PASS imported evidence in topics and reports, 401/422/502/504');
  await page.setViewportSize({width:390,height:844});
  for (const path of ['/','/accounts','/calendar','/cases','/topics','/analytics','/dashboard','/workflow','/import']) {
    await go(path);
    if (['/topics','/analytics'].includes(path)) await visible('生成请求 ID req_');
    await checkWidth();
  }
  assert.deepEqual(errors,[]);
  console.log('PASS 9 mobile routes, no page exceptions');
} catch (e) {
  if (page) console.error(page.url(), (await page.locator('body').innerText()).slice(0,800));
  throw e;
} finally { await browser?.close(); server.close(); db.close(); }

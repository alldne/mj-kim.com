// Independent contract: compare cohorts separately and expose evidence without hover.
const assert = require('node:assert/strict');
const pw = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.PORTFOLIO_URL || 'http://127.0.0.1:8789/';
const title = 'From a two-week pilot to app-wide adoption';
const checks = [];
const check = (name, pass, actual) => checks.push({name,pass:!!pass,actual});
const compact = text => text.replace(/,/g,'').replace(/\s+/g,' ');
async function enter(page) {
  await page.goto(base + '#/work/samsung');
  const section = page.getByRole('heading',{name:title,exact:true}).locator('xpath=ancestor::section');
  await section.scrollIntoViewIfNeeded();
  return section;
}
async function inspect(page, section, label) {
  const table = section.getByRole('table').first();
  check(label+' evidence table visible',await table.isVisible());
  const evidence = compact(await table.innerText());
  for (const value of ['0%','52.0%','97.8%','79.5%','90.2%','10.7','179','1147','405','742']) {
    check(label+' evidence includes '+value,evidence.includes(value),evidence);
  }
  const pilot = section.getByRole('button',{name:'Pilot widgets',exact:true});
  const app = section.getByRole('button',{name:'App-wide cleanup',exact:true});
  await pilot.focus();
  await page.keyboard.press('Enter');
  check(label+' keyboard selects pilot',await pilot.getAttribute('aria-pressed')==='true');
  for (const [name,percentage] of [['Before PoC','0%'],['After PoC','52.0%'],['Dec 9, 2026','97.8%']]) {
    const stage = section.getByRole('button').filter({hasText:name}).filter({hasText:percentage});
    check(label+' pilot stage '+name,await stage.count()===1);
    await stage.focus();
    await page.keyboard.press('Space');
    const status = section.locator('[role="status"], [aria-live="polite"]').first();
    check(label+' keyboard selects '+percentage,await stage.getAttribute('aria-pressed')==='true');
    const detail = await status.innerText();
    const expectedEvidence = {'Before PoC':['0 token references','119 hard-coded'],'After PoC':['64 token references','59 hard-coded'],'Dec 9, 2026':['88 token references','2 hard-coded']}[name];
    check(label+' stage evidence '+name,expectedEvidence.every(term=>detail.includes(term)),detail);
  }
  await app.click();
  check(label+' click selects app',await app.getAttribute('aria-pressed')==='true');
  for (const [name,percentage] of [['Oct 29, 2026','79.5%'],['Dec 9, 2026','90.2%']]) {
    const stage = section.getByRole('button').filter({hasText:name}).filter({hasText:percentage});
    await stage.click();
    check(label+' app stage '+name,(await section.locator('[role="status"], [aria-live="polite"]').first().innerText()).includes(name==='Dec 9, 2026'?'7,710 token references and 842 hard-coded values':percentage));
  }
  check(label+' no pilot bars in app dataset',await section.getByRole('button').filter({hasText:'97.8%'}).count()===0);
  check(label+' evidence remains visible after selection',await table.isVisible());
  check(label+' section and page fit viewport',await section.evaluate(el =>
    document.documentElement.scrollWidth<=innerWidth+1 && el.getBoundingClientRect().right<=innerWidth+1));
  const timeline = section.locator('section.adoption-timeline');
  check(label+' timeline permanently visible',await timeline.isVisible());
  check(label+' no collapsible timeline',await section.locator('details,summary').count()===0);
  const text = compact(await timeline.innerText());
  for (const value of ['405','742','146','82.4%','90.2%']) check(label+' historical UX evidence '+value,text.includes(value),text);
  check(label+' timeline has six visible rows',await timeline.locator('tbody tr').count()===6 && await timeline.locator('tbody tr').last().isVisible());
  check(label+' pending distinguished',/pending|planned/i.test(text),text);
  check(label+' main evidence excludes same-day baseline',!evidence.includes('82.4%'));
  check(label+' app scope expansion explicit',/expand/i.test(await section.innerText()));
  check(label+' latest audit scope qualified',/latest[^.]*179|179[^.]*latest/i.test(evidence),evidence);
  check(label+' approximately six weeks visible',/approximately six weeks/i.test(await section.innerText()));

}
(async () => {
  const browser = await pw[process.env.BROWSER_ENGINE || 'chromium'].launch({headless:true});
  const errors=[];
  try {
    for (const width of [1440,320]) {
      const page = await browser.newPage({viewport:{width,height:1000},reducedMotion:'reduce'});
      page.on('pageerror',error=>errors.push(error.message));
      for (const theme of ['light','dark']) {
        const section = await enter(page);
        await page.evaluate(t=>document.documentElement.setAttribute('data-theme',t),theme);
        await inspect(page,section,width+' '+theme);
      }
      await page.evaluate(()=>location.hash='#/about');
      await page.getByRole('heading',{name:'About',exact:true}).waitFor();
      await page.evaluate(()=>location.hash='#/work/samsung');
      const returned=page.getByRole('heading',{name:title,exact:true}).locator('xpath=ancestor::section');
      await returned.waitFor();
      check(width+' revisit mounts one chart',await returned.locator('.samsung-adoption').count()===1);
      await returned.getByRole('button',{name:'App-wide cleanup',exact:true}).click();
      check(width+' revisit remains interactive',await returned.getByRole('button',{name:'App-wide cleanup',exact:true}).getAttribute('aria-pressed')==='true');
      await page.close();
    }
  } finally { await browser.close(); }
  check('no browser exceptions',errors.length===0,errors);
  const failures=checks.filter(c=>!c.pass);
  console.log(JSON.stringify({checks:checks.length,failures},null,2));
  assert.equal(failures.length,0,'Adoption chart contract failures');
})().catch(error=>{console.error(error);process.exitCode=1;});

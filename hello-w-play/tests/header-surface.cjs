// Header contrast follows the visible surface independently of the page theme.
const assert = require('node:assert/strict');
const pw = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.PORTFOLIO_URL || 'http://127.0.0.1:8789/';
const checks = [];
(async () => {
  const browser = await pw[process.env.BROWSER_ENGINE || 'chromium'].launch({headless:true});
  for (const width of [1440, 390]) {
    const page = await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
    await page.goto(base + '#/work/samsung');
    for (const theme of ['light', 'dark', 'light']) {
      if (await page.locator('html').getAttribute('data-theme') !== theme) {
        await page.locator('#themeBtn').click();
      }
      for (const [name, selector] of [['agent','.band--agent-context'], ['monitoring','[data-samsung-story]']]) {
        await page.locator(selector).evaluate(el => scrollTo({
          top:el.getBoundingClientRect().top + scrollY + 100, behavior:'instant'
        }));
        await page.waitForTimeout(250);
        const actual = await page.evaluate(selector => {
          const nav = document.querySelector('#nav');
          // Let the browser decode CSS colors, rather than reproducing the product parser.
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = 1;
          const context = canvas.getContext('2d');
          context.fillStyle = getComputedStyle(document.querySelector(selector)).backgroundColor;
          context.fillRect(0,0,1,1);
          return {
            expectedBackground:[...context.getImageData(0,0,1,1).data].slice(0,3),
            background:nav.style.getPropertyValue('--nav-bg').match(/[\d.]+/g).map(Number),
            text:nav.style.getPropertyValue('--nav-text')
          };
        }, selector);
        const expectedText = name === 'agent' && theme === 'dark' ? '#f5f5f5' : '#171717';
        const pass = actual.text === expectedText && actual.background.every(
          (value,index) => Math.abs(value - actual.expectedBackground[index]) <= 1
        );
        checks.push({width,theme,name,pass,...actual});
      }
    }
    await page.close();
  }
  await browser.close();
  const failures = checks.filter(check => !check.pass);
  console.log(JSON.stringify({checks:checks.length,failures},null,2));
  assert.equal(failures.length,0,'Header must match the visible surface through theme toggles');
})().catch(error => { console.error(error); process.exitCode = 1; });

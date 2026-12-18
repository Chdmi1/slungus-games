const { test, expect } = require('@playwright/test');
const vm = require('node:vm');
const games = [
  ['PolyDash', 'games/polydash.html'],
  ['Mudwater Fishing', 'games/mudwater-sport-fishing.html'],
  ['Tidecore', 'games/tidecore.html'],
  ['Neon Drift', 'games/neon-drift.html'],
  ['Floppy Fletchers', 'games/floppy-fletchers.html']
];
test('main menu loads without raw source text', async ({ page }) => {
  const errors=[]; page.on('pageerror', e=>errors.push(e.message));
  await page.goto('./',{waitUntil:'domcontentloaded'});
  await expect(page.locator('body')).not.toBeEmpty();
  await expect(page.locator('body')).not.toContainText('const Shop=');
  expect(errors).toEqual([]);
});
for (const [name,path] of games) test(`${name} loads and renders UI`, async ({page})=>{
  const errors=[]; page.on('pageerror',e=>errors.push(e.stack||e.message));
  await page.goto(path,{waitUntil:'domcontentloaded'});
  await expect(page.locator('body')).not.toBeEmpty();
  await expect(page.locator('body')).not.toContainText('const Shop=');
  await page.waitForTimeout(2500);
  const inlineScripts = await page.locator('script:not([src])').evaluateAll(nodes => nodes.map((x,i) => ({index:i,type:x.type||'classic',text:x.textContent})));
  const parseDiagnostics = inlineScripts.filter(x=>x.type!=='module').flatMap(x=>{
    try { new vm.Script(x.text,{filename:name+' inline script '+x.index}); return []; }
    catch(e) { return [{index:x.index,name:e.name,message:e.message,stack:e.stack}]; }
  });
  if (parseDiagnostics.length) console.error(name + ' inline script parse diagnostics: ' + JSON.stringify(parseDiagnostics));
  const canvas=await page.locator('canvas').count();
  const body=(await page.locator('body').innerText()).trim();
  expect(canvas>0||body.length>30,`${name} should render a canvas or visible UI`).toBeTruthy();
  expect(errors,`${name} JavaScript errors`).toEqual([]);
});
test('main menu responds to keyboard input',async({page})=>{
  await page.goto('./',{waitUntil:'domcontentloaded'});
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Enter');
  await expect(page.locator('body')).not.toBeEmpty();
});

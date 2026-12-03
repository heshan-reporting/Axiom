/* Screenshots of the Partner view for the owner (MOCKED providers; nothing is spent): the start, the plan in the conversation, the
 * directions, the pieces with the tile, and the light theme. Into SHOTS_OUT or the ignored tests/shots/partner/.
 *   node --experimental-sqlite tests/studio-partner-shots.mjs */
import fs from 'node:fs';
import { makeStudio } from './studio-fixture.mjs';
const OUT = process.env.SHOTS_OUT || new URL('./shots/partner/', import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
const R = '#studio-root ';
const fx = await makeStudio({ port: +(process.env.SHOTS_PORT || 8898), inspect: false });
const page = await fx.open({ viewport: { width: 1440, height: 900 }, store: { ax_studio_ui: 'partner' } });
const shot = async n => { await page.waitForTimeout(500); await page.screenshot({ path: OUT + n + '.png' }); console.log('saved ' + n); };
await page.waitForSelector(R + '.stp-start', { timeout: 20000 }); await shot('1-start');
await page.fill(R + '#stp-what', 'Fuel tax credits are under attack: a crossbencher called the credit a subsidy for miners.\n\nPlease respond on social this week, regional focus. Mining directly employs more than 300,000 Australians.');
const val = await page.$eval(R + '#stp-camp', s => (Array.from(s.options).find(o => /Hands Off Our Fuel/.test(o.textContent)) || {}).value || '').catch(() => ''); if (val) await page.selectOption(R + '#stp-camp', val);
await shot('2-start-filled');
await page.click(R + '.stp-compose .stp-btn.go'); await page.waitForSelector(R + '.stp-embed .st-xplan', { timeout: 40000 }); await shot('3-plan');
await page.click(R + '.stp-embed .st-xplan-go'); await page.waitForSelector(R + '.stp-dir', { timeout: 40000 }); await shot('4-directions');
await page.locator(R + '.stp-dir .stp-btn').first().click(); await page.waitForSelector(R + '.stp-embed .st-pmode', { timeout: 60000 }); await page.waitForSelector(R + '.stp-art canvas', { timeout: 20000 }); await shot('5-pieces');
await page.evaluate(() => { const t = document.querySelector('#studio-root .st'); if (t) t.setAttribute('data-st-theme', 'light'); }); await shot('6-pieces-light');
await fx.close(); process.exit(0);

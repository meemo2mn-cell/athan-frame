// Reads today's prayer table from orlandparkprayercenter.org with a real browser and saves it into times.json.
// Runs on GitHub Actions (see .github/workflows/palos.yml). Usage: node scripts/oppc.mjs [url]
import { chromium } from 'playwright';
import fs from 'fs';

const URL = process.argv[2] || 'https://orlandparkprayercenter.org/';
const TZ = 'America/Chicago';
const today = process.env.TODAY || new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
const longDate = new Date(today + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
const to24 = s => { const m = s.match(/(\d{1,2}):(\d{2})\s*([AP])M/i); if (!m) return null; let h = +m[1] % 12; if (m[3].toUpperCase() === 'P') h += 12; return `${String(h).padStart(2, '0')}:${m[2]}`; };
const mins = s => +s.slice(0, 2) * 60 + +s.slice(3);

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let rows = null, pageText = '', err = '';
try {
  const page = await browser.newPage({ timezoneId: TZ, locale: 'en-US', viewport: { width: 1366, height: 900 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' });
  for (let a = 1; a <= 3 && !rows; a++) {
    try {
      await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.getByText('Iqamah', { exact: true }).first().waitFor({ timeout: 45000 });
      await page.waitForTimeout(1500);
      pageText = await page.evaluate(() => document.body.innerText);
      if (!pageText.includes(longDate)) throw new Error('date shown is not today (' + longDate + ')');
      rows = await page.evaluate(() => {
        const t = [...document.querySelectorAll('table')].find(x => /Iqamah/i.test(x.innerText));
        return t ? [...t.querySelectorAll('tr')].map(r => [...r.cells].map(c => c.innerText.trim())) : null;
      });
      if (!rows) throw new Error('prayer table not found');
    } catch (e) { rows = null; err = String(e.message || e).split('\n')[0]; await page.waitForTimeout(20000); }
  }
} finally { await browser.close(); }

const fail = why => {
  console.log('FAILED to read Orland Park Prayer Center:', why);
  fs.writeFileSync('oppc-debug.txt', [`Run: ${new Date().toISOString()}`, `Error: ${why}`, '--- page text ---', pageText.slice(0, 1500)].join('\n'));
  process.exit(1);
};
if (!rows) fail(err || 'unknown');
const get = n => rows.find(r => r[0] && r[0].toLowerCase().startsWith(n));
const pair = n => { const r = get(n); return r && to24(r[1] || '') ? [to24(r[1]), to24(r[2] || '') || to24(r[1])] : null; };
const day = { fajr: pair('fajr'), sunrise: get('sunrise') && to24(get('sunrise')[1]), dhuhr: pair('dhuhr'), asr: pair('asr'), maghrib: pair('maghrib'), isha: pair('isha') };
if (Object.values(day).some(v => !v)) fail('a prayer row is missing: ' + JSON.stringify(rows));
const seq = [day.fajr[0], day.sunrise, day.dhuhr[0], day.asr[0], day.maghrib[0], day.isha[0]].map(mins);
if (seq.some((x, i) => i && x <= seq[i - 1])) fail('times out of order: ' + JSON.stringify(day));
for (const p of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) { const g = mins(day[p][1]) - mins(day[p][0]); if (g < 0 || g > (p === 'isha' ? 180 : 120)) fail('iqamah gap looks wrong for ' + p); }
const jr = get('jumuah'), jum = jr ? (jr.slice(1).join(' ').match(/\d{1,2}:\d{2}\s*[ap]m/gi) || []).map(to24) : [];

const data = JSON.parse(fs.readFileSync('times.json', 'utf8'));
const o = data.masjids.oppc, now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
const yest = new Date(Date.parse(today + 'T12:00Z') - 864e5).toISOString().slice(0, 10);
const days = {}; for (const [k, v] of Object.entries(o.days || {})) if (k >= yest) days[k] = v;
days[today] = day;
Object.assign(o, { ok: true, note: '', checkedAt: now, lastOk: now, days, jumuah: jum.length ? jum : o.jumuah });
data.updatedAt = now;
fs.writeFileSync('times.json', JSON.stringify(data, null, 1));
console.log('Orland Park OK for', today, JSON.stringify(day), 'Jumuah', jum.join(', '));

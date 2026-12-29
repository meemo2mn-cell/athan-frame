// Reads Palos Islamic Center's monthly prayer grid with a real browser and saves it into times.json.
// Runs on GitHub Actions (see .github/workflows/palos.yml). Usage: node scripts/palos.mjs [url]
import { chromium } from 'playwright';
import fs from 'fs';

const URL = process.argv[2] || 'https://palosic.org/services/prayer/prayer-times/';
const TZ = 'America/Chicago';
const today = process.env.TODAY || new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()); // YYYY-MM-DD
const [Y, M, D] = today.split('-');
const mmdd = `${M}/${D}/${Y}`;

const to24 = s => {
  const m = s.match(/(\d{1,2}):(\d{2})\s*([AP])M/i);
  let h = +m[1] % 12; if (m[3].toUpperCase() === 'P') h += 12;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
};

// Each day: "MM/DD/YYYY", weekday, then 11 times:
// fajr athan, fajr iqamah, sunrise, dhuhr x2, asr x2, maghrib x2, isha x2
export function parse(text) {
  const out = {};
  const re = /(\d{2})\/(\d{2})\/(\d{4})/g;
  const marks = [...text.matchAll(re)];
  marks.forEach((m, i) => {
    const chunk = text.slice(m.index + 10, i + 1 < marks.length ? marks[i + 1].index : undefined);
    const t = chunk.match(/\d{1,2}:\d{2}\s*[AP]M/gi) || [];
    if (t.length < 11) return;
    const v = t.slice(0, 11).map(to24);
    out[`${m[3]}-${m[1]}-${m[2]}`] = {
      fajr: [v[0], v[1]], sunrise: v[2], dhuhr: [v[3], v[4]], asr: [v[5], v[6]],
      maghrib: [v[7], v[8]], isha: [v[9], v[10]],
    };
  });
  return out;
}

const mins = s => +s.slice(0, 2) * 60 + +s.slice(3);
function sane(d) {
  const seq = [d.fajr[0], d.sunrise, d.dhuhr[0], d.asr[0], d.maghrib[0], d.isha[0]].map(mins);
  if (seq.some((x, i) => i && x <= seq[i - 1])) return false;
  for (const p of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
    const gap = mins(d[p][1]) - mins(d[p][0]);
    if (gap < 0 || gap > (p === 'isha' ? 180 : 120)) return false;
  }
  return true;
}

async function grid(page, dateText) {
  await page.getByText(dateText, { exact: false }).first().waitFor({ timeout: 75000 });
  await page.waitForTimeout(1500);
  return parse(await page.evaluate(() => document.body.innerText));
}

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let days = {}, err = '', diag = [], lastText = '', lastTitle = '';
try {
  const page = await browser.newPage({ timezoneId: TZ, locale: 'en-US', viewport: { width: 1366, height: 900 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' });
  page.on('response', r => { if (r.url().startsWith(URL.split('/services')[0])) diag.push(r.status() + ' ' + r.url().slice(0, 120)); });
  for (let a = 1; a <= 4 && !days[today]; a++) {
    try {
      await page.goto(URL, { waitUntil: 'commit', timeout: 90000 }); // the site can be slow to finish loading; the date check below decides
      days = await grid(page, mmdd);
    } catch (e) {
      err = String(e.message || e).split('\n')[0];
      try { lastTitle = await page.title(); lastText = (await page.evaluate(() => document.body.innerText)).slice(0, 1500); } catch (_) {}
      await page.waitForTimeout(20000);
    }
  }
  if (days[today] && +D >= 24) {
    const nm = new Date(Date.UTC(+Y, +M, 1)); // next month
    const first = `${String(nm.getUTCMonth() + 1).padStart(2, '0')}/01/${nm.getUTCFullYear()}`;
    try {
      await page.getByRole('button', { name: /Next/ }).click();
      Object.assign(days, await grid(page, first));
    } catch (e) { console.log('Next month not available yet:', String(e.message || e).split('\n')[0]); }
  }
} finally { await browser.close(); }

const file = 'times.json';
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
const pic = data.masjids.pic;
const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
const keep = Object.keys(days).filter(k => k >= today && sane(days[k])).sort();

if (!days[today] || !keep.includes(today)) {
  console.log('FAILED to read today from Palos:', err || 'today missing or failed sanity check');
  fs.writeFileSync('palos-debug.txt', [`Run: ${new Date().toISOString()}`, `Error: ${err}`, `Title: ${lastTitle}`, 'Responses:', ...diag.slice(0, 30), '--- page text ---', lastText].join('\n'));
  process.exit(1); // leave times.json alone; the display keeps its saved monthly schedule
}
const yest = new Date(Date.parse(today + 'T12:00Z') - 86400e3).toISOString().slice(0, 10);
const merged = {};
for (const [k, v] of Object.entries(pic.days || {})) if (k >= yest) merged[k] = v;
for (const k of keep) merged[k] = days[k];
Object.assign(pic, { ok: true, note: '', checkedAt: now, lastOk: now, confirmedThrough: keep[keep.length - 1], days: merged });
data.updatedAt = now;
fs.writeFileSync(file, JSON.stringify(data, null, 1));
console.log(`Palos OK: ${keep.length} days saved, ${keep[0]} to ${keep[keep.length - 1]}`);

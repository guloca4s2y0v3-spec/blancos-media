// Publish a Reel to Instagram by uploading the file itself (resumable upload) — no public URL needed.
//   node tools/ig-file.mjs <video.mp4> <caption.txt> [--dry]   (--dry: upload + wait for processing, do NOT publish)
// Keys: env FB_PAGE_TOKEN, IG_USER_ID, or ../.instagram.env — never print them.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const API = 'https://graph.facebook.com/v23.0';
const ENVF = join(dirname(fileURLToPath(import.meta.url)), '..', '.instagram.env');
const env = n => process.env[n] || (existsSync(ENVF) && readFileSync(ENVF, 'utf8').match(new RegExp(`^${n}=(.+)$`, 'm'))?.[1].trim());
const token = env('FB_PAGE_TOKEN'), ig = env('IG_USER_ID');
if (!token || !ig) { console.log('нет FB_PAGE_TOKEN / IG_USER_ID'); process.exit(1); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(method, path, params) {
  const body = new URLSearchParams({ ...params, access_token: token });
  const res = method === 'GET' ? await fetch(`${API}${path}?${body}`) : await fetch(API + path, { method, body });
  const j = await res.json(); if (j.error) throw new Error(JSON.stringify(j.error).slice(0, 300)); return j;
}
const [file, capFile, flag] = process.argv.slice(2);
const caption = readFileSync(capFile, 'utf8').trim();
const data = readFileSync(file);
let cid;
for (let n = 1; n <= 4 && !cid; n++) {
  try {
    const c = await api('POST', `/${ig}/media`, { media_type: 'REELS', upload_type: 'resumable', caption, share_to_feed: 'true' });
    const up = await fetch(c.uri || `https://rupload.facebook.com/ig-api-upload/v23.0/${c.id}`, {
      method: 'POST', body: data,
      headers: { Authorization: `OAuth ${token}`, offset: '0', file_size: String(statSync(file).size) },
    });
    const uj = await up.json().catch(() => ({}));
    if (!up.ok || uj.success === false) throw new Error('upload ' + up.status + ' ' + JSON.stringify(uj).slice(0, 200));
    console.log(`загружено ${(data.length / 1e6).toFixed(1)} МБ, обработка…`);
    for (let i = 0; i < 120; i++) {
      const st = await api('GET', `/${c.id}`, { fields: 'status_code,status' });
      if (st.status_code === 'FINISHED') { cid = c.id; break; }
      if (st.status_code === 'ERROR' || st.status_code === 'EXPIRED') throw new Error(st.status);
      await sleep(10000);
    }
    if (!cid) throw new Error('timeout processing');
  } catch (e) { console.log(`попытка ${n}/4 не удалась: ${e.message}`); if (n < 4) await sleep(30000); }
}
if (!cid) { console.log('FAILED'); process.exit(1); }
if (flag === '--dry') { console.log('DRY OK: контейнер готов, не публикую'); process.exit(0); }
const pub = await api('POST', `/${ig}/media_publish`, { creation_id: cid });
const m = await api('GET', `/${pub.id}`, { fields: 'permalink' });
console.log('instagram:', m.permalink);

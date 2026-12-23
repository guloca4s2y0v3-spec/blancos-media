// Publish a Reel to Instagram @whyologymedia by a public video URL (Instagram downloads the file itself).
//   node tools/ig-url.mjs <video_url> <caption.txt>
// Keys: ../.instagram.env (FB_PAGE_TOKEN, IG_USER_ID) — never print them. Adapted from real madid/tools/ig-url.mjs.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const API = 'https://graph.facebook.com/v23.0';
const ENVF = join(dirname(fileURLToPath(import.meta.url)), '..', '.instagram.env');
const env = n => process.env[n] || readFileSync(ENVF, 'utf8').match(new RegExp(`^${n}=(.+)$`, 'm'))[1].trim();
const token = env('FB_PAGE_TOKEN'), ig = env('IG_USER_ID');
async function api(method, path, params) {
  const body = new URLSearchParams({ ...params, access_token: token });
  const res = method === 'GET' ? await fetch(`${API}${path}?${body}`) : await fetch(API + path, { method, body });
  const j = await res.json(); if (j.error) throw new Error(JSON.stringify(j.error).slice(0, 200)); return j;
}
const [url, capFile] = process.argv.slice(2);
const caption = readFileSync(capFile, 'utf8').trim();
let cid;
for (let n = 1; n <= 5 && !cid; n++) {
  try {
    const c = await api('POST', `/${ig}/media`, { media_type: 'REELS', video_url: url, caption, share_to_feed: 'true' });
    for (let i = 0; i < 90; i++) {
      const st = await api('GET', `/${c.id}`, { fields: 'status_code,status' });
      if (st.status_code === 'FINISHED') { cid = c.id; break; }
      if (st.status_code === 'ERROR' || st.status_code === 'EXPIRED') throw new Error(st.status);
      await new Promise(r => setTimeout(r, 10000));
    }
    if (!cid) throw new Error('timeout processing');
  } catch (e) { console.log(`attempt ${n}/5 failed: ${e.message}`); await new Promise(r => setTimeout(r, 30000)); }
}
if (!cid) { console.log('FAILED'); process.exit(1); }
const pub = await api('POST', `/${ig}/media_publish`, { creation_id: cid });
const m = await api('GET', `/${pub.id}`, { fields: 'permalink' });
console.log('instagram:', m.permalink);

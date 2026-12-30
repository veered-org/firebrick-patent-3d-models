// Patent look-up for Firebrick: a small fetch handler for a Cloudflare Worker (or any server with fetch).
//   GET api/patent?n=US6612440   the patent's title, abstract, text, reference numerals and list of drawing sheets (from Google Patents)
//   GET api/fig?u=...            one drawing sheet (only from Google's patent image store)
//     Google refuses most data-center addresses, Cloudflare's included; then a US patent comes from the USPTO scan and a foreign one has to be uploaded.
//   GET api/pdf?n=US6612440      the full PDF of a US patent or published application (from the USPTO)
//   GET api/model?n=6612440      a finished model, when the library has one
// Nothing is stored or logged here. Browsers cannot read these sites directly (no CORS), which is the only reason this exists.
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const FIGS = 'https://patentimages.storage.googleapis.com/';
const LIBRARY = 'https://patentlawny.com/catalogs/patent/3d/m/';

// "D745,738", "us 6,612,440 b1", "US 2020/0012345 A1", "EP1234567B1" -> {cc, num, kind, id}
export function parseNumber(s) {
  s = String(s || '').toUpperCase().replace(/U\.\s*S\./, 'US').replace(/PATENT|PAT\b|PUBLICATION|PUB\b|APPLICATION|NOS?\b|[\s,.\/#:_-]/g, '');
  let m = /^(?:US)?(D|RE|PP|H|T)(\d{1,7})(?:[A-Z]\d?)?$/.exec(s);
  if (m) return mk('US', m[1] + +m[2], '');
  m = /^(?:US)?((?:19|20)\d{2})(\d{7})(A\d)?$/.exec(s);          // published application
  if (m) return mk('US', m[1] + m[2], 'app');
  m = /^(?:US)?0*(\d{1,8})(?:[AB]\d?)?$/.exec(s);
  if (m) return mk('US', m[1], '');
  m = /^([A-Z]{2})([A-Z]?\d{4,14}[UXY]?)([A-Z]\d?)?$/.exec(s);
  if (m && m[1] !== 'US') return { cc: m[1], num: m[2], kind: m[3] || '', id: m[1] + m[2] + (m[3] || '') };
  return null;
}
const mk = (cc, num, kind) => ({ cc, num, kind, id: cc + num });

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const plain = h => h.replace(/<(?:br|\/p|\/div|\/heading|\/li)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '')
  .replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (a, d, x, n) => d ? cp(+d) : x ? cp(parseInt(x, 16)) : ENT[n] ?? ' ')
  .replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
const cp = n => n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ' ';
const section = (h, k) => { const i = h.indexOf(`<section itemprop="${k}"`); if (i < 0) return ''; const j = h.indexOf('</section>', i); return h.slice(i, j < 0 ? undefined : j).replace(/<h2>[\s\S]*?<\/h2>/, ''); };

export function readGoogle(h, p) {
  const title = plain((/<span itemprop="title">([\s\S]*?)<\/span>/.exec(h) || [])[1] || '');
  const figs = [], numerals = {};
  for (const li of h.split('<li itemprop="images"').slice(1)) {
    const u = (/itemprop="full" content="([^"]+)"/.exec(li) || [])[1];
    if (u && u.startsWith(FIGS) && !figs.includes(u)) figs.push(u);
  }
  for (const m of h.matchAll(/itemprop="callouts"[\s\S]{0,200}?itemprop="id" content="([^"]{1,8})"[\s\S]{0,120}?itemprop="label" content="([^"]{1,60})"/g)) numerals[m[1]] ??= plain(m[2]);
  return { id: p.id, cc: p.cc, num: p.num, title, abstract: plain(section(h, 'abstract')).slice(0, 2000), text: focus(plain(section(h, 'description'))), figs, numerals, pdf: p.cc === 'US', source: 'Google Patents' };
}
// the part of the text that explains the drawings
export function focus(t) { const i = t.search(/brief description (?:of|to) (?:the |several )?(?:views|drawing|figure|accompanying)|description of the drawings?|the drawings? (?:show|illustrate)/i); return (i > 0 && t.length > i + 800 ? t.slice(i) : t).slice(0, 14000); }

const json = (o, status = 200, age = 0) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': age ? `public, max-age=${age}` : 'no-store', 'X-Robots-Tag': 'noindex' } });
const pass = (r, type, age) => new Response(r.body, { headers: { 'Content-Type': type, 'Cache-Control': `public, max-age=${age}`, 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" } });
const get = (u, ms = 25000) => fetch(u, { headers: { 'User-Agent': UA, 'Accept-Language': 'en' }, signal: AbortSignal.timeout(ms), cf: { cacheTtl: 86400, cacheEverything: true } });

export async function api(request, what) {
  if (request.method !== 'GET') return json({ error: 'GET only' }, 405);
  // for the tool's own page, not for other sites
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return json({ error: 'Not available to other sites.' }, 403);
  const q = new URL(request.url).searchParams;
  try {
    if (what === 'fig') {
      const u = q.get('u') || '';
      if (!/^https:\/\/patentimages\.storage\.googleapis\.com\/[\w\/.-]+\.(png|jpg|jpeg|gif)$/i.test(u) || u.includes('..')) return json({ error: 'Not a patent drawing address.' }, 400);
      const r = await get(u), t = r.headers.get('content-type') || '';
      return r.ok && /^image\/(png|jpeg|gif)/.test(t) ? pass(r, t, 604800) : json({ error: 'The drawing could not be fetched.' }, 502);
    }
    const p = parseNumber(q.get('n'));
    if (!p) return json({ error: 'That does not look like a patent number. Try 6,612,440 or D745,738 or 2020/0012345.' }, 400);
    if (what === 'model') {
      if (p.cc !== 'US' || p.kind) return json({ none: true });
      const r = await get(LIBRARY + p.num + '.js', 10000), t = r.ok ? await r.text() : '';
      return t.includes('P3D.model(') && t.length < 60000 ? json({ code: t }, 200, 86400) : json({ none: true }, 200, 600);
    }
    if (what === 'patent') {
      let r = null; try { r = await get(`https://patents.google.com/patent/${p.id}/en`); } catch (e) { /* the PDF may still work */ }
      if (r && r.ok) { const d = readGoogle(await r.text(), p); if (d.title || d.figs.length) return json(d, 200, 86400); }
      if (r && r.status === 404 && p.cc !== 'US') return json({ error: `${p.id} was not found. Check the number and its two-letter country code.` }, 404);
      if (p.cc === 'US') return json({ id: p.id, cc: p.cc, num: p.num, title: '', abstract: '', text: '', figs: [], numerals: {}, pdf: true, source: 'USPTO' });
      return json({ error: `${p.id} has to be uploaded: only US patents can be fetched by number here. Get its PDF from Google Patents, then drop it on this page.`, link: `https://patents.google.com/patent/${p.id}/en` }, 422);
    }
    if (what === 'pdf') {
      if (p.cc !== 'US') return json({ error: 'Only US patents can be fetched as a PDF. Upload the PDF instead.' }, 400);
      const n = /^\d{1,7}$/.test(p.num) ? p.num.padStart(7, '0') : p.num;
      const r = await get('https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/' + n, 50000);
      if (r.ok && /pdf/.test(r.headers.get('content-type') || '')) return pass(r, 'application/pdf', 604800);
      return json({ error: r.status === 404 || r.status === 400 ? `US ${p.num} was not found at the USPTO. Check the number.` : 'The USPTO did not answer. Try again in a minute, or upload the PDF.' }, r.status === 404 || r.status === 400 ? 404 : 502);
    }
  } catch (e) {
    return json({ error: 'The patent office site took too long. Try again in a minute, or upload the PDF.' }, 504);
  }
  return json({ error: 'Unknown address.' }, 404);
}

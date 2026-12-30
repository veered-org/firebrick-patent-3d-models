import * as P from './prompt.js?v=1';
const $ = s => document.querySelector(s), API = new URL('../api/', location.href).href;
const SAMPLES = [['US3005282', 'Toy building brick'], ['US6612440', 'Banana protector'], ['US528671', 'Mouse trap']];
const PRICE = { 'claude-opus-5-6': [4, 5, .2, 20], 'claude-sonnet-5-6': [2, 2.5, .1, 10] }; // $ per million: input, cache write, cache read, output
let doc = null;    // the patent being worked on: {id,num,title,abstract,text,numerals,sheets:[{url,blob?,on}],extra:[]}
let cur = null;    // the model on the stage: {code,info,labels,sel:Set}
let frame = null, seq = 0, turn = 0, abort = null;
const calls = new Map();

/* ---------- small things ---------- */
const store = { get(k) { try { return localStorage.getItem('firebrick.' + k); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem('firebrick.' + k) : localStorage.setItem('firebrick.' + k, v); } catch { /* storage off or full */ } } };
function status(t, kind = '') { const s = $('#status'); s.hidden = !t; s.textContent = t || ''; s.className = kind; }
function busy(t) { $('#busy').hidden = !t; $('#btxt').textContent = t || ''; $('#go').disabled = $('#up').disabled = $('#build').disabled = $('#dofix').disabled = !!t; }
const commas = n => /^\d{4,8}$/.test(n) ? (+n).toLocaleString('en-US') : n.replace(/^(D|RE|PP)(\d+)$/, (a, k, d) => k + (+d).toLocaleString('en-US')).replace(/^(\d{4})(\d{7})$/, '$1/$2');
const label = d => !d.id ? 'Uploaded drawings' : d.cc === 'US' ? 'US ' + commas(d.num) : d.id;
const wait = ms => new Promise(r => setTimeout(r, ms));
function download(href, name) { const a = document.createElement('a'); a.href = href; a.download = name; document.body.append(a); a.click(); a.remove(); if (href.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(href), 60000); }
async function api(what, q) { let r; try { r = await fetch(API + what + '?' + new URLSearchParams(q), { signal: abort?.signal }); } catch (e) { if (e.name === 'AbortError') throw e; throw new Error('The patent look-up could not be reached. Check your connection, or upload the PDF.'); }
  if (/json/.test(r.headers.get('content-type') || '')) { const j = await r.json(); if (!r.ok || j.error) throw Object.assign(new Error(j.error || 'The patent look-up failed.'), { link: j.link }); return j; }
  if (!r.ok) throw new Error(r.status === 429 ? 'Too many look-ups just now. Wait a minute and try again.' : 'The patent look-up failed. Upload the PDF instead.'); return r.blob(); }

/* ---------- the sandboxed stage ---------- */
addEventListener('message', e => {
  if (!frame || e.source !== frame.contentWindow || !e.data) return; const m = e.data;
  if (m.ev === 'ready') frame.ready?.(); else if (m.ev === 'pick' && cur) pick(m.g, true); else if (m.ev === 'spin') press($('#spin'), m.on);
  else if (m.re && calls.has(m.re)) { const c = calls.get(m.re); calls.delete(m.re); clearTimeout(c.t); m.ok ? c.yes(m.v) : c.no(Object.assign(new Error(m.err), { why: m.why })); }
});
function call(what, o = {}, ms = 60000) { return new Promise((yes, no) => { const id = ++seq; calls.set(id, { yes, no, t: setTimeout(() => { calls.delete(id); no(new Error('The model took too long to draw (too heavy).')); }, ms) }); frame.contentWindow.postMessage({ ...o, do: what, id }, '*'); }); }
async function newFrame() { // a fresh frame for every model, so nothing is left over from the last one
  const src = new URL('vendor/engine.js?v=1', location.href).href, f = document.createElement('iframe');
  f.setAttribute('sandbox', 'allow-scripts'); f.title = '3D model. Drag to turn it.';
  f.srcdoc = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${src.split('?')[0]} 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:"><style>html,body,#stage{margin:0;height:100%;overflow:hidden;background:#fff}#stage{position:relative;cursor:grab;touch-action:none}canvas{display:block}.over{position:absolute;inset:0;pointer-events:none}</style><div id="stage"></div><script src="${src}"></` + 'script>';
  const old = frame; old?.remove(); calls.forEach(c => { clearTimeout(c.t); c.no(new Error('replaced')); }); calls.clear();
  frame = f; await new Promise((yes, no) => { const t = setTimeout(() => no(new Error('The 3D viewer did not start. Reload the page.')), 30000); f.ready = () => { clearTimeout(t); yes(); }; $('#stage').prepend(f); });
}
async function show(code, labels) { // put a model on the stage; throws if the script fails
  await newFrame(); const info = await call('load', { code });
  $('#empty').hidden = true; const same = labels && labels.length === info.groups.length;
  cur = { code, info, sel: new Set(), labels: info.groups.map((g, i) => same ? { ...labels[i] } : { name: g.name, ref: g.ref, on: true }) };
  await call('labels', { labels: cur.labels }); await call('options', { o: opts() });
  if (innerWidth < 720) { $('#style').value = 'num'; await call('options', { o: opts() }); }
  await call('view', { v: 'angled' }); panel(); return info;
}
const opts = () => ({ which: $('#which').value, style: $('#style').value, color: $('#color').value, fade: $('#fade').checked });

/* ---------- parts, labels, highlights ---------- */
const press = (b, on) => b.setAttribute('aria-pressed', on);
function panel() {
  const { info } = cur; $('#ttl').textContent = info.title || doc?.title || 'Model'; $('#num').textContent = doc ? label(doc) : info.num && 'US ' + info.num; $('#note').textContent = info.note;
  $('#noparts').hidden = true; $('#haveparts').hidden = false; document.querySelectorAll('#mid button:disabled,#mid select:disabled').forEach(b => b.disabled = false);
  $('#moves').hidden = !info.canEx && !info.canAct; $('#exl').hidden = !info.canEx; $('#acl').hidden = !info.canAct; $('#actxt').textContent = info.action; $('#ex').value = 0; $('#ac').value = info.start;
  press($('#spin'), false); $('#redo').hidden = !doc; $('#fixbox').hidden = !doc;
  const box = $('#parts'); box.textContent = '';
  cur.labels.forEach((l, i) => {
    const d = document.createElement('div'); d.className = 'part';
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'pick' }), r = Object.assign(document.createElement('input'), { type: 'text', className: 'ref', value: l.ref, maxLength: 8 }), n = Object.assign(document.createElement('input'), { type: 'text', value: l.name, maxLength: 80 }), c = Object.assign(document.createElement('input'), { type: 'checkbox', checked: l.on });
    b.setAttribute('aria-label', 'Highlight ' + l.name); press(b, false); r.setAttribute('aria-label', 'Numeral of ' + l.name); n.setAttribute('aria-label', 'Part name'); c.setAttribute('aria-label', 'Label ' + l.name);
    if (info.groups[i].ghost) n.title = 'Not claimed (drawn in broken lines)';
    b.onclick = () => pick(i); r.oninput = () => { l.ref = r.value.trim(); relabel(); }; n.oninput = () => { l.name = n.value.trim() || info.groups[i].name; relabel(); }; c.onchange = () => { l.on = c.checked; relabel(); };
    d.append(b, r, n, c); box.append(d);
  });
}
function clearStage() { frame?.remove(); frame = null; cur = null; $('#empty').hidden = false; $('#noparts').hidden = false; $('#haveparts').hidden = true; $('#moves').hidden = true; $('#ttl').textContent = 'Parts'; $('#num').textContent = $('#note').textContent = ''; document.querySelectorAll('#mid .tools button,#mid .tools select').forEach(b => b.disabled = true); }
function relabel() { call('labels', { labels: cur.labels }); remember(); }
function pick(i, scroll) { if (i == null) cur.sel.clear(); else cur.sel.has(i) ? cur.sel.delete(i) : cur.sel.add(i);
  [...$('#parts').children].forEach((d, j) => { const on = cur.sel.has(j); d.classList.toggle('on', on); press(d.firstChild, on); if (scroll && j === i && on) d.scrollIntoView({ block: 'nearest' }); });
  $('#clear').disabled = !cur.sel.size; call('select', { g: [...cur.sel] }); }
$('#clear').onclick = () => pick(null);
for (const id of ['which', 'style', 'fade']) $('#' + id).onchange = () => cur && call('options', { o: opts() });
$('#color').oninput = () => { $('#parts').style.setProperty('--hl', $('#color').value); cur && call('options', { o: opts() }); };
$('#views').onclick = e => { const v = e.target.dataset.v; if (v) { press($('#spin'), false); call('spin', { on: false }); call('view', { v }); } };
$('#zin').onclick = () => call('zoom', { f: .8 }); $('#zout').onclick = () => call('zoom', { f: 1.25 });
$('#spin').onclick = () => { const on = $('#spin').getAttribute('aria-pressed') !== 'true'; press($('#spin'), on); call('spin', { on }); };
$('#ex').oninput = () => call('explode', { t: +$('#ex').value }); $('#ac').oninput = () => call('act', { t: +$('#ac').value });

/* ---------- finding the patent ---------- */
$('#tries').append(...SAMPLES.map(([id, t]) => { const b = document.createElement('button'), i = document.createElement('img'); b.type = 'button'; i.src = `samples/${id}.jpg`; i.alt = ''; b.append(i, t); b.onclick = () => { $('#n').value = commas(id.slice(2)); open(); }; return b; }));
$('#find').onsubmit = e => { e.preventDefault(); open(); };
async function open(again) {
  const n = $('#n').value.trim(); if (!n) { $('#n').focus(); return; }
  const my = start('Looking up the patent…'); $('#make').hidden = true; $('#answer').value = '';
  try {
    const d = await api('patent', { n }); if (my !== turn) return; doc = { ...d, sheets: d.figs.map(u => ({ url: API + 'fig?u=' + encodeURIComponent(u), on: false })), extra: [] };
    history.replaceState(null, '', '?n=' + encodeURIComponent(d.id));
    if (!again) { // a model that already exists costs nothing: this browser's own, a sample, or the library
      const mine = JSON.parse(store.get('m.' + d.id) || 'null'); let code = mine?.code, from = 'Opened the model you built earlier.';
      if (!code && SAMPLES.some(s => s[0] === d.id)) { code = await (await fetch(`samples/${d.id}.js`)).text(); from = 'Opened a ready-made model.'; }
      if (!code) { busy('Checking for a ready-made model…'); code = (await api('model', { n }).catch(e => { if (e.name === 'AbortError') throw e; return {}; })).code; from = 'Opened a ready-made model.'; }
      if (my !== turn) return;
      if (code) try { await show(code, mine?.labels); if (my === turn) { finish(); status(from, 'good'); } return; } catch (e) { if (my !== turn) return; if (e.why === 'webgl') throw e; }
    }
    if (!doc.sheets.length && doc.pdf) { busy('Fetching the PDF from the USPTO…'); const b = await api('pdf', { n }); if (my !== turn) return; await readPdf(b, my); }
    if (my !== turn) return; if (!doc.sheets.length) throw new Error('No drawings were found for this patent. Upload its PDF instead.');
    if (!again) clearStage(); choose(again);
  } catch (e) { if (my === turn && !again) { clearStage(); } fail(e, my); }
}
function start(t) { turn++; abort?.abort(); abort = new AbortController(); status(''); busy(t); return turn; }
function finish() { busy(''); abort = null; }
function fail(e, my) { if (my !== turn) return; finish(); if (e.name === 'AbortError' || e.message === 'replaced') return;
  status(e.why === 'webgl' ? 'This browser cannot draw 3D (WebGL is off). Try another browser.' : e.message, 'bad');
  if (/^https:\/\/patents\.google\.com\//.test(e.link || '')) { const a = document.createElement('a'); a.href = e.link; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Open it on Google Patents'; $('#status').append(' ', a); } }
$('#stop').onclick = () => { turn++; abort?.abort(); finish(); if (doc?.sheets.length) $('#make').hidden = false; status('Stopped.'); };

/* ---------- uploads ---------- */
$('#up').onclick = () => $('#file').click(); $('#file').onchange = () => { const f = [...$('#file').files]; $('#file').value = ''; f.length && take(f); };
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('drop'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('drop'); const f = [...e.dataTransfer.files]; f.length && !$('#up').disabled && take(f); });
async function take(files) {
  const my = start('Reading the file…'); $('#make').hidden = true; $('#answer').value = '';
  try {
    const saved = files.find(f => /\.json$/i.test(f.name));
    if (saved) { let j = null; try { j = JSON.parse(await saved.text()); } catch { /* handled below */ } if (!j || typeof j.code !== 'string') throw new Error('That is not a saved Firebrick model.');
      doc = null; await show(j.code, Array.isArray(j.labels) ? j.labels.map(l => ({ name: String(l.name), ref: String(l.ref || ''), on: l.on !== false })) : null); finish(); status('Opened your saved model.', 'good'); return; }
    doc = { id: '', num: '', title: '', abstract: '', text: '', numerals: {}, sheets: [], extra: [] }; history.replaceState(null, '', location.pathname);
    for (const f of files) {
      if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') await readPdf(f, my);
      else if (/^image\/(png|jpeg|webp)$/.test(f.type)) doc.sheets.push({ url: URL.createObjectURL(f), on: true });
      else throw new Error('Use a PDF, PNG or JPG file.');
      if (my !== turn) return;
    }
    if (!doc.sheets.length) throw new Error('No pages were found in that file.'); clearStage(); choose();
  } catch (e) { fail(e, my); }
}
async function readPdf(blob, my) {
  const lib = await import('./vendor/pdf.min.js'); lib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.js', location.href).href; let pdf;
  try { pdf = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false, wasmUrl: new URL('vendor/wasm/', location.href).href }).promise; } catch (e) { throw new Error(e.name === 'PasswordException' ? 'That PDF is locked with a password.' : 'That PDF could not be read.'); }
  const N = Math.min(pdf.numPages, 60), texts = []; let any = false; const first = doc.sheets.length;
  for (let i = 1; i <= N; i++) {
    busy(`Reading page ${i} of ${N}…`); const page = await pdf.getPage(i), t = (await page.getTextContent()).items.map(x => x.str).join(' ').trim(); if (my !== turn) return;
    const v0 = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: 1500 / Math.max(v0.width, v0.height) }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height;
    await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: v }).promise;
    const typed = t.length > 200 ? t.length > 1100 : wordy(c); if (t.length > 200) any = true; if (typed) texts.push(t);
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .85)); doc.sheets.push({ url: URL.createObjectURL(b), on: !typed, words: typed, page: i });
  }
  const mine = doc.sheets.slice(first), t0 = mine.findIndex((s, i) => i > 0 && s.words);
  // in US scans the drawings come before the text, so one or two half-empty pages after the text began are its last pages, not drawings
  if (!any && t0 > 0) { const late = mine.filter((s, i) => i > t0 && s.on); if (late.length < 3) late.forEach(s => { s.on = false; s.words = true; }); }
  if (!mine.some(s => s.on)) mine.slice(0, 6).forEach(s => s.on = true);
  if (any && !doc.text) { const t = texts.join('\n'), i = t.search(/brief description (?:of|to)/i); doc.text = (i > 0 ? t.slice(i) : t).slice(0, 14000); }
  else if (!doc.text) doc.extra = mine.filter(s => s.words && s.page > 1).slice(0, 6).map(s => s.url); // a scan: let Claude read some text pages, for the part names
  mine.sort((a, b) => b.on - a.on || a.page - b.page); doc.sheets.splice(first, mine.length, ...mine);
}
// does a scanned page look like text? Text puts ink in nearly every square of a grid laid over the page; drawings leave most of them white.
// Measured on USPTO scans: full text pages 70 to 97% of the squares, drawing sheets 1 to 39%, front pages 28 to 47%.
function wordy(c) { const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data, gx = 20, gy = 32, ink = new Float32Array(gx * gy), n = new Uint32Array(gx * gy);
  for (let y = Math.ceil(h * .08); y < h * .92; y += 2) for (let x = Math.ceil(w * .08); x < w * .92; x += 2) { const k = Math.min(gy - 1, (y / h - .08) / .84 * gy | 0) * gx + Math.min(gx - 1, (x / w - .08) / .84 * gx | 0); ink[k] += 255 - d[(y * w + x) * 4]; n[k]++; }
  return ink.filter((v, k) => v / n[k] / 255 > .05).length / ink.length > .6; }

/* ---------- choosing drawings ---------- */
function choose(again) {
  finish(); if (!doc.sheets.some(s => s.on)) doc.sheets.slice(doc.sheets.length > 1 && doc.figs?.length && /D00000/.test(doc.sheets[0].url) ? 1 : 0).slice(0, 10).forEach(s => s.on = true);
  let k = 0; doc.sheets.forEach(s => { if (s.on && ++k > 10) s.on = false; });
  const box = $('#sheets'); box.textContent = '';
  doc.sheets.forEach((s, i) => { const l = document.createElement('label'), c = document.createElement('input'), m = document.createElement('img'); c.type = 'checkbox'; c.checked = s.on; c.setAttribute('aria-label', 'Use sheet ' + (i + 1)); m.src = s.url; m.alt = 'Sheet ' + (i + 1); m.loading = 'lazy'; l.className = s.on ? 'on' : ''; l.append(m, c);
    c.onchange = () => { if (c.checked && doc.sheets.filter(s => s.on).length >= 10) { c.checked = false; $('#shnote').textContent = '10 is the most. Untick one first.'; return; } s.on = c.checked; l.className = s.on ? 'on' : ''; }; box.append(l); });
  $('#shnote').textContent = 'Up to 10 are used. Pick the ones that show the object best.'; $('#make').hidden = false; $('#hint').value = '';
  status((doc.id ? label(doc) + (doc.title ? ': ' + doc.title : '') + '. ' : '') + (!doc.id ? 'Drawings ready. Check them, then build the model.' : again ? 'Build it again below.' : 'No model exists for it yet; build one below.'));
}
const loadImg = u => new Promise((y, n) => { const i = new Image(); i.onload = () => y(i); i.onerror = () => n(new Error('A drawing could not be loaded. Untick it and try again.')); i.src = u; });
async function jpeg(url, max) { const i = await loadImg(url), k = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, i.naturalWidth * k); c.height = Math.max(1, i.naturalHeight * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); return c; }
const block = d => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: d.split(',')[1] } });

/* ---------- asking Claude ---------- */
$('#key').value = store.get('key') || ''; $('#remember').checked = !!$('#key').value; $('#model').value = store.get('model') || 'claude-opus-5-6'; if (!$('#model').value) $('#model').selectedIndex = 0;
const price = () => { $('#price').textContent = $('#model').value.includes('opus') ? 'Takes 2 to 6 minutes and usually costs $0.30 to $1.00.' : 'Takes 2 to 6 minutes and usually costs $0.15 to $0.50.'; }; price(); $('#model').onchange = () => { store.set('model', $('#model').value); price(); };
let sysText = null;
async function system() { if (sysText) return sysText; const get = u => fetch(u).then(r => { if (!r.ok) throw new Error('A page file did not load. Reload the page.'); return r.text(); });
  const [h, ...ex] = await Promise.all([get('src/helpers.js?v=1'), ...SAMPLES.map(s => get(`samples/${s[0]}.js`))]); return sysText = P.system(h.slice(h.indexOf('\n', h.indexOf('manual starts here')) + 1, h.lastIndexOf('export {')), ex); }
async function material() { // the patent as Claude gets it; the cache mark makes the checking rounds cheap
  const on = doc.sheets.filter(s => s.on); if (!on.length) throw new Error('Tick at least one drawing.');
  const a = [{ type: 'text', text: P.about({ ...doc, hint: $('#hint').value.trim() }) + '\n\nIts drawing sheets follow (sheets may be printed sideways).' }];
  for (const s of on) a.push(block((await jpeg(s.url, 1200)).toDataURL('image/jpeg', .85)));
  if (doc.extra.length) { a.push({ type: 'text', text: 'Pages of its text follow, for the part names.' }); for (const u of doc.extra) a.push(block((await jpeg(u, 1500)).toDataURL('image/jpeg', .8))); }
  a[a.length - 1].cache_control = { type: 'ephemeral' }; return a;
}
function newClient(Claude) { const key = $('#key').value.trim(); if (!key) { $('#make').hidden = false; $('#key').focus(); throw new Error('Paste your Claude API key first, or use your Claude chat.'); }
  store.set('key', $('#remember').checked ? key : null); return new Claude({ apiKey: key, dangerouslyAllowBrowser: true }); }
async function ask(job, content, what) {
  const { Claude, client, model } = job; let n = 0; const t0 = Date.now(), tell = () => busy(`${what} ${Math.floor((Date.now() - t0) / 1000)} s${n ? ` · ${n} lines written` : ''}`), tm = setInterval(tell, 1000); tell();
  try {
    const s = client.beta.messages.stream({ model, max_tokens: 64000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', output_config: { effort: 'medium' }, system: [{ type: 'text', text: await system(), cache_control: { type: 'ephemeral' } }], messages: [{ role: 'user', content }] }, { signal: abort.signal });
    s.on('text', d => { n += d.split('\n').length - 1; }); const m = await s.finalMessage(), u = m.usage, p = PRICE[model];
    job.cost += ((u.input_tokens || 0) * p[0] + (u.cache_creation_input_tokens || 0) * p[1] + (u.cache_read_input_tokens || 0) * p[2] + (u.output_tokens || 0) * p[3]) / 1e6;
    if (m.stop_reason === 'refusal') throw new Error('Claude declined to model this patent.'); if (m.stop_reason === 'max_tokens') throw new Error('The answer was cut off. Try fewer drawings.');
    return m.content.filter(b => b.type === 'text').map(b => b.text).join('');
  } catch (e) {
    if (abort?.signal.aborted || e instanceof Claude.APIUserAbortError) throw Object.assign(new Error('stopped'), { name: 'AbortError' });
    if (e instanceof Claude.AuthenticationError) throw new Error('That API key was not accepted.');
    if (e instanceof Claude.PermissionDeniedError) throw new Error('That API key is not allowed to do this. Check its workspace and billing.');
    if (e instanceof Claude.RateLimitError) throw new Error('Your key has reached its rate limit. Wait a minute and try again.');
    if (e instanceof Claude.BadRequestError) throw new Error(/credit balance/i.test(e.message) ? 'This key has no credit left. Add some in the Claude Console under Billing.' : 'Claude could not take this request: ' + e.message.slice(0, 200));
    if (e instanceof Claude.APIConnectionError) throw new Error('Could not reach Anthropic. Check your connection.');
    if (e instanceof Claude.APIError) throw new Error('Anthropic had a problem (' + (e.status || 'error') + '). Try again in a minute.'); throw e;
  } finally { clearInterval(tm); }
}
async function newJob() { const { default: Claude } = await import('./vendor/claude.js?v=1'); return { Claude, client: newClient(Claude), model: $('#model').value, cost: 0 }; }
// up to two rounds of: draw it, let Claude compare its own render with the drawings, take the better version
async function improve(job, base, js, my, labels) {
  let best = null, err = '';
  for (let r = 0; r < 3; r++) {
    let pic = ''; err = ''; if (!js) err = 'there was no script in the answer'; else try { await show(js, labels); pic = await call('check'); } catch (e) { if (my !== turn) throw e; if (e.why === 'webgl') throw e; err = e.message; }
    if (my !== turn) throw Object.assign(new Error('stopped'), { name: 'AbortError' });
    if (r === 2 && !pic) break;
    const t = await ask(job, [...base, { type: 'text', text: P.yours(js) + (pic ? P.SIX : `It failed: ${err}\nFix it.`) }, ...(pic ? [block(pic)] : []), { type: 'text', text: P.CHECK(r === 2) }], pic ? 'Comparing the model with the drawings…' : 'Fixing the model…');
    if (my !== turn) throw Object.assign(new Error('stopped'), { name: 'AbortError' });
    const sc = pic ? P.readScore(t) : 0; if (pic && (!best || sc >= best.sc)) best = { sc, js }; const nx = P.readCode(t); if (sc >= 9 || !nx || r === 2) break; js = nx;
  }
  if (!best) throw new Error('Claude could not make a working model this time (' + err + '). Try again, or pick other drawings.');
  if (cur?.code !== best.js) await show(best.js, labels); return best;
}
$('#build').onclick = async () => {
  const my = start('Preparing the drawings…');
  try {
    const job = await newJob(), base = await material(), t = await ask(job, [...base, { type: 'text', text: P.FIRST }], 'Building the model…'); if (my !== turn) return;
    const skip = P.readSkip(t); if (skip) { finish(); status('There is no object to model here: ' + skip + '.', 'bad'); return; }
    done(job, await improve(job, base, P.readCode(t), my));
  } catch (e) { fail(e, my); if (my === turn) $('#make').hidden = false; }
};
$('#dofix').onclick = async () => {
  const want = $('#fix').value.trim(); if (!want) { $('#fix').focus(); return; } const before = { code: cur.code, labels: cur.labels }, my = start('Preparing…');
  try {
    if (!doc.sheets.some(s => s.on)) { if (doc.sheets.length) { choose(true); busy('Preparing…'); abort = new AbortController(); } else throw new Error('The drawings of this patent are not loaded. Choose “Build it again”.'); }
    const job = await newJob(), base = await material(), pic = await call('check');
    const t = await ask(job, [...base, { type: 'text', text: P.yours(cur.code) + P.SIX }, block(pic), { type: 'text', text: 'The person using the model asks for this change: ' + want + '\nKeep everything else as it is. Answer with the complete changed script in one ```js block.' }], 'Making the change…'); if (my !== turn) return;
    const js = P.readCode(t); if (!js) throw new Error('Claude did not send a changed model. Say it another way.'); try { await show(js, before.labels); } catch (e) { if (my !== turn) return; await show(before.code, before.labels); throw new Error('The changed model did not work, so the earlier one is back. Try again.'); }
    $('#fix').value = ''; remember(); finish(); status(`Changed. Cost: about $${job.cost.toFixed(2)}.`, 'good');
  } catch (e) { if (my === turn && cur?.code !== before.code) await show(before.code, before.labels).catch(() => {}); fail(e, my); }
};
function done(job, best) { finish(); remember(); $('#make').hidden = true; status(`Model ready. Claude rates the likeness ${best.sc} out of 10${best.sc < 7 ? '; look it over closely' : ''}. Cost: about $${job.cost.toFixed(2)}.`, 'good'); }
function remember() { if (doc?.id && cur) store.set('m.' + doc.id, JSON.stringify({ code: cur.code, labels: cur.labels })); }
$('#redo').onclick = () => { if (doc.id) { $('#n').value = doc.id; open(true); } else choose(true); };

/* ---------- without a key: through a Claude chat ---------- */
$('#savedraw').onclick = async () => { try { const pages = []; for (const s of doc.sheets.filter(s => s.on)) pages.push(await jpeg(s.url, 1600)); for (const u of doc.extra) pages.push(await jpeg(u, 1600)); if (!pages.length) throw new Error('Tick at least one drawing.'); download(URL.createObjectURL(pdfOf(pages)), (doc.id || 'patent') + '-drawings.pdf'); } catch (e) { status(e.message, 'bad'); } };
$('#copyask').onclick = async e => { try { const t = await system() + '\n\nTHE PATENT\n' + P.about({ ...doc, hint: $('#hint').value.trim() }) + '\n\nIts drawing sheets are attached (sheets may be printed sideways). ' + P.FIRST + ' Write the script in the chat itself, not as a file or artifact.'; await navigator.clipboard.writeText(t); const b = e.target, w = b.textContent; b.textContent = 'copied'; await wait(1500); b.textContent = w; } catch (x) { status('The instructions could not be copied: ' + x.message, 'bad'); } };
$('#useanswer').onclick = async () => { const t = $('#answer').value, js = P.readCode(t); if (!js) { const s = P.readSkip(t); status(s ? 'There is no object to model here: ' + s + '.' : 'No model was found in that text. Paste Claude’s whole answer.', 'bad'); return; }
  const my = start('Opening the model…'); try { await show(js); remember(); finish(); $('#make').hidden = true; status('Model ready. Compare it with the drawings.', 'good'); } catch (e) { if (my !== turn) return; finish(); $('#make').hidden = false; status(e.why === 'webgl' ? 'This browser cannot draw 3D (WebGL is off).' : 'That model has an error. Send this back to Claude and paste the new answer: ' + e.message, 'bad'); } };

/* ---------- saving ---------- */
const fname = () => ((doc?.id || cur.info.num || cur.info.title || 'patent') + '-3d').replace(/[^\w-]+/g, '-');
$('#save').onclick = () => download(URL.createObjectURL(new Blob([JSON.stringify({ firebrick: 1, id: doc?.id || '', title: cur.info.title, code: cur.code, labels: cur.labels })], { type: 'application/json' })), fname() + '.json');
const ratio = () => { const r = $('#stage').getBoundingClientRect(); return Math.min(2.2, Math.max(.6, r.width / r.height)); };
$('#jpg').onclick = () => saving(async () => { const six = $('#what').value === 'six'; download(six ? await call('sheet', { w: 3000, h: 2000, lab: true }) : await call('shot', { w: 2400, h: Math.round(2400 / ratio()) }), fname() + (six ? '-views' : '') + '.jpg'); });
$('#pdf').onclick = () => saving(async () => {
  const six = $('#what').value === 'six', pages = [await page(async (x, W, top, bottom) => { const h = bottom - top, w = W - 160, i = await loadImg(six ? await call('sheet', { w, h, lab: true }) : await call('shot', { w, h })); x.drawImage(i, 80, top, w, h); })];
  if ($('#plist').checked) pages.push(...await list()); download(URL.createObjectURL(pdfOf(pages)), fname() + (six ? '-views' : '') + '.pdf');
});
async function saving(f) { const b = [$('#jpg'), $('#pdf')]; b.forEach(x => x.disabled = true); try { await f(); } catch (e) { status('Could not save: ' + e.message, 'bad'); } finally { b.forEach(x => x.disabled = false); } }
async function page(draw) { // one landscape Letter page at 200 dpi
  await document.fonts?.load('600 40px Lexend').catch(() => {}); const c = document.createElement('canvas'), W = c.width = 2200, H = c.height = 1700, x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.textBaseline = 'alphabetic';
  const fit = (t, w) => { while (t.length > 5 && x.measureText(t).width > w) t = t.replace(/.…?$/, '') + '…'; return t; };
  x.fillStyle = '#1F2937'; x.font = '600 44px Lexend,Arial,sans-serif'; x.fillText(fit(cur.info.title || doc?.title || '3D model', 1500), 80, 112); x.font = '400 32px Lexend,Arial,sans-serif'; x.fillStyle = '#5B6474'; const n = doc ? label(doc) : cur.info.num && 'US ' + cur.info.num; x.textAlign = 'right'; x.fillText(n, W - 80, 112); x.textAlign = 'left'; x.fillStyle = '#B22222'; x.fillRect(80, 140, W - 160, 5);
  x.fillStyle = '#5B6474'; x.font = '400 22px Lexend,Arial,sans-serif'; x.fillText('Illustration made from the patent’s drawings with Firebrick, veered.org. Proportions are approximate; the patent itself controls.', 80, H - 60);
  await draw(x, W, 170, H - 110, fit); return c; }
async function list() { const all = cur.labels.map((l, i) => ({ ...l, i })), per = 44, out = []; // two columns of 22
  for (let k = 0; k < all.length; k += per) out.push(await page((x, W, top, b, fit) => { x.fillStyle = '#1F2937'; x.font = '600 34px Lexend,Arial,sans-serif'; x.fillText('Parts', 80, top + 50);
    all.slice(k, k + per).forEach((l, j) => { const X = 80 + (j / 22 | 0) * 1040, y = top + 120 + (j % 22) * 58, on = cur.sel.has(l.i); if (on) { x.fillStyle = $('#color').value; x.fillRect(X, y - 24, 24, 24); } x.font = '600 30px Lexend,Arial,sans-serif'; x.fillStyle = '#8E1919'; x.fillText(l.ref, X + 40, y); x.font = '400 30px Lexend,Arial,sans-serif'; x.fillStyle = '#1F2937'; x.fillText(fit(l.name + (cur.info.groups[l.i].ghost ? ' (not claimed)' : ''), 820), X + 170, y); }); })); return out; }
// a PDF whose pages are pictures: small enough to write by hand
function pdfOf(canvases) {
  const enc = new TextEncoder(), out = []; let n = 0; const at = [], put = b => { b = typeof b === 'string' ? enc.encode(b) : b; out.push(b); n += b.length; }, obj = (i, ...b) => { at[i] = n; put(`${i} 0 obj\n`); b.forEach(put); put('\nendobj\n'); };
  put('%PDF-1.4\n%\u00e2\u00e3\n'); obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, `<</Type/Pages/Count ${canvases.length}/Kids[${canvases.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`);
  canvases.forEach((c, i) => { const a = 3 + i * 3, land = c.width > c.height, w = land ? 792 : 612, h = land ? 612 : 792, k = Math.min(w / c.width, h / c.height), W = c.width * k, H = c.height * k, bin = atob(c.toDataURL('image/jpeg', .92).split(',')[1]), b = Uint8Array.from(bin, ch => ch.charCodeAt(0)), s = `q ${W.toFixed(2)} 0 0 ${H.toFixed(2)} ${((w - W) / 2).toFixed(2)} ${((h - H) / 2).toFixed(2)} cm /I Do Q`;
    obj(a, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]/Resources<</XObject<</I ${a + 1} 0 R>>>>/Contents ${a + 2} 0 R>>`); obj(a + 1, `<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${b.length}>>\nstream\n`, b, '\nendstream'); obj(a + 2, `<</Length ${s.length}>>\nstream\n${s}\nendstream`); });
  const x = n, N = at.length; put(`xref\n0 ${N}\n0000000000 65535 f \n` + at.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<</Size ${N}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`); return new Blob(out, { type: 'application/pdf' });
}

const q = new URLSearchParams(location.search).get('n'); if (q) { $('#n').value = q.slice(0, 40); open(); }

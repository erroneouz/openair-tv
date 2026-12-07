{
const $ = s => document.querySelector(s);
const killVideo = v => { if (v) { v._tok = null; v.pause(); v.removeAttribute('src'); v.load(); } };
const esc = v => String(v ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const D = Device.plan;
const COLORS = ['#ff7a3d', '#3d8bfd', '#22c55e', '#eab308', '#a855f7', '#ec4899'];
let CAT, byId = {}, ctyBy = {}, catBy = {}, prof = null, st = null, home = '', autoHome = '', GUIDE = {}, GIDX = null, gidxFail = 0, mini = null;

/* ---------- storage (per viewer, per profile) ---------- */
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('oa.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('oa.' + k, JSON.stringify(v)); } catch {} }
};
const blank = () => ({ plays: {}, rate: {}, fail: {}, list: [], slot: {}, set: {} });
const SET = () => Object.assign({ home: '', hideC: [], hideG: [], addC: [], lang: 'eng', prev: true, sound: true, guide: '' }, st.set);
let allCache = null;
// Default: English-language channels only. Countries ticked in Settings (addC) also show their other-language channels.
const visible = c => { const s = SET(); return !s.hideC.includes(c.c) && !c.g.some(g => s.hideG.includes(g)) && (s.lang !== 'eng' || c.la.includes('eng') || s.addC.includes(c.c)); };
const ALL = () => allCache || (allCache = CAT.channels.filter(visible));
const slotNow = () => ['night', 'morning', 'afternoon', 'evening'][Math.floor(new Date().getHours() / 6)];
const hm = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const save = () => prof && store.set('p.' + prof.id, st);
const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.remove('hide'); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.add('hide'), 2200); };

/* ---------- load the catalog with real progress ---------- */
async function load() {
  const r = await fetch('data/catalog.json');
  const total = +r.headers.get('Content-Length') || 0, rd = r.body.getReader(), parts = [];
  let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length;
    $('#lmsg').textContent = `Loading the world's channels… ${(got / 1048576).toFixed(1)} MB${total ? ' of ' + (total / 1048576).toFixed(1) : ''}`; }
  CAT = JSON.parse(await new Blob(parts).text());
  for (const c of CAT.channels) byId[c.i] = c;
  for (const c of CAT.countries) ctyBy[c.c] = c;
  for (const g of CAT.categories) catBy[g.i] = g;
  const lang = (navigator.languages || [navigator.language || 'en-US']).find(l => l.includes('-')) || 'en-US';
  autoHome = lang.split('-').pop().toUpperCase(); if (autoHome === 'GB') autoHome = 'UK'; if (!ctyBy[autoHome]) autoHome = 'US';
}

/* ---------- profiles ---------- */
function profiles() { return store.get('profiles', []); }
function showWho() {
  const ps = profiles();
  $('#profs').innerHTML = ps.map((p, k) => `<button class="prof" data-p="${esc(p.id)}"><span class="ava" style="background:${COLORS[k % 6]}">${esc(p.n[0].toUpperCase())}</span>${esc(p.n)}</button>`).join('')
    + `<button class="prof" id="addp"><span class="ava" style="background:#333">+</span>Add profile</button>`;
  $('#who').classList.remove('hide'); stopHero();
}
$('#profs').addEventListener('click', e => {
  const b = e.target.closest('.prof'); if (!b) return;
  if (b.id === 'addp') { $('#addf').classList.remove('hide'); $('#addn').focus(); return; }
  usePro(profiles().find(p => p.id === b.dataset.p));
});
$('#addf').addEventListener('submit', e => {
  e.preventDefault(); const n = $('#addn').value.trim(); if (!n) return;
  const ps = profiles(), p = { id: Date.now().toString(36), n }; ps.push(p); store.set('profiles', ps);
  $('#addn').value = ''; $('#addf').classList.add('hide'); usePro(p);
});
function usePro(p) {
  prof = p; st = Object.assign(blank(), store.get('p.' + p.id, {})); store.set('last', p.id);
  const k = profiles().findIndex(x => x.id === p.id);
  $('#me').textContent = p.n[0].toUpperCase(); $('#me').style.background = COLORS[k % 6];
  home = SET().home || autoHome; allCache = null; $('#who').classList.add('hide'); loadGuide(home).then(g => { if (g && (location.hash || '#home') === '#home' && !$('#q').value.trim()) { stopHover(); renderHome(); } }); route();
}
$('#me').addEventListener('click', showWho);

/* ---------- tiles and rows ---------- */
const flag = c => ctyBy[c.c]?.f || '';
function tile(c) {
  const p = st.plays[c.i], q = c.s[0][1];
  return `<button class="tile" data-id="${esc(c.i)}" aria-label="${esc(c.n)}"><div class="bg">${c.l ? `<img loading="lazy" decoding="async" src="${esc(c.l)}" alt="" referrerpolicy="no-referrer">` : ''}<span class="ini"${c.l ? ' hidden' : ''}>${esc(c.n.slice(0, 2).toUpperCase())}</span></div>
  <span class="flag">${esc(flag(c))}</span>${q ? `<span class="badge">${esc(q)}</span>` : ''}<span class="cap">${esc(c.n)}</span>${p ? `<span class="prog" style="width:${Math.min(100, 20 + p.s / 36)}%"></span>` : ''}</button>`;
}
function row(title, list, sub = '') {
  if (!list.length) return '';
  return `<section class="row"><h2>${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}</h2><div class="shelf"><button class="arrow l" aria-label="Previous">‹</button><div class="track">${list.map(tile).join('')}</div><button class="arrow r" aria-label="Next">›</button></div></section>`;
}
$('#main').addEventListener('error', e => { const i = e.target; if (i.tagName === 'IMG') { const b = i.parentElement; i.remove(); b?.querySelector('.ini')?.removeAttribute('hidden'); } }, true);
$('#main').addEventListener('click', e => {
  const a = e.target.closest('.arrow'); if (a) { const t = a.parentElement.querySelector('.track'); t.scrollBy({ left: (a.classList.contains('r') ? 1 : -1) * t.clientWidth * .9, behavior: 'smooth' }); return; }
  const t = e.target.closest('.tile,.prog-cell'); if (t) { const list = [...new Set([...t.closest('.track,.grid,.epg').querySelectorAll('[data-id]')].map(x => x.dataset.id))]; play(t.dataset.id, list); return; }
  const m = e.target.closest('[data-more]'); if (m) { renderGrid.n += 60; renderGrid(); }
  const ch = e.target.closest('[data-g]'); if (ch) { renderGrid.g = ch.dataset.g; renderGrid.n = 60; renderGrid(); }
  const ct = e.target.closest('[data-c]'); if (ct) location.hash = 'country-' + ct.dataset.c;
});
$('#main').addEventListener('contextmenu', e => { const t = e.target.closest('.tile'); if (t) { e.preventDefault(); info(t.dataset.id); } });
let press, press0; $('#main').addEventListener('pointerdown', e => { const t = e.target.closest('.tile'); if (t && e.pointerType === 'touch') press = setTimeout(() => { press = 'long'; navigator.vibrate?.(15); info(t.dataset.id); }, 550); });
$('#main').addEventListener('pointerdown', e => { press0 = [e.clientX, e.clientY]; });
const pressOff = () => { if (press !== 'long') clearTimeout(press); };
['pointerup', 'pointercancel'].forEach(ev => $('#main').addEventListener(ev, pressOff));
$('#main').addEventListener('pointermove', e => { if (press0 && Math.hypot(e.clientX - press0[0], e.clientY - press0[1]) > 10) pressOff(); });
addEventListener('scroll', pressOff, { passive: true }); $('#main').addEventListener('scroll', pressOff, { capture: true, passive: true });
$('#main').addEventListener('click', e => { if (press === 'long') { e.stopImmediatePropagation(); press = null; } }, true);

/* ---------- connection check: every tile shown asks its streams once; tiles with no answer are hidden ---------- */
const LIVE = (() => { try { return JSON.parse(sessionStorage.getItem('oa-live') || '{}'); } catch { return {}; } })();
const liveOk = id => { const r = LIVE[id]; return !r || Date.now() - r[1] > 20 * 6e4 ? null : r[0]; };
async function reach(url) {
  const go = mode => { const ac = new AbortController(), t = setTimeout(() => ac.abort(), 5000); return fetch(url, { mode, cache: 'no-store', signal: ac.signal }).finally(() => clearTimeout(t)); };
  try { return (await go('cors')).ok; }
  catch { if (!D.preferNative) return false; try { await go('no-cors'); return true; } catch { return false; } }   // native players do not need cross-site permission
}
const liveQ = [], liveBusy = new Set(); let liveRun = 0;
function liveHide(id) {
  document.querySelectorAll(`#main .tile[data-id="${CSS.escape(id)}"]`).forEach(t => {
    (t.closest('.tn') || t).hidden = true;
    const r = t.closest('.row'); if (r && ![...r.querySelectorAll('.tile')].some(x => !(x.closest('.tn') || x).hidden)) r.hidden = true;
  });
}
function livePump() {
  while (liveRun < 6 && liveQ.length) {
    const c = byId[liveQ.shift()]; if (!c) continue; liveRun++;
    (async () => { let ok = false; for (const u of c.s.map(s => s[0]).filter(okUrl)) if ((ok = await reach(u))) break; return ok; })()
      .then(ok => { LIVE[c.i] = [ok, Date.now()]; try { sessionStorage.setItem('oa-live', JSON.stringify(LIVE)); } catch {} if (!ok) liveHide(c.i); })
      .finally(() => { liveBusy.delete(c.i); liveRun--; livePump(); });
  }
}
function liveScan() {
  document.querySelectorAll('#main .tile[data-id]').forEach(t => {
    const id = t.dataset.id, ok = liveOk(id);
    if (ok === false) liveHide(id); else if (ok === null && !liveBusy.has(id)) { liveBusy.add(id); liveQ.push(id); }
  });
  livePump();
}
let liveT; new MutationObserver(() => { clearTimeout(liveT); liveT = setTimeout(liveScan, 50); }).observe($('#main'), { childList: true, subtree: true });

/* ---------- pages ---------- */
const playable = c => (st.fail[c.i] || 0) < 2;
function why(r) {
  if (r.why === 'cat') return 'Because you watch ' + (catBy[r.c.g.find(g => g)]?.n || 'this genre');
  if (r.why === 'cty') return 'Popular with you: ' + (ctyBy[r.c.c]?.n || '');
  if (r.why === 'home') return 'Live in ' + (ctyBy[home]?.n || 'your country');
  return 'Live now';
}
function renderHome() {
  const all = ALL(), picks = Reco.rank(all, st, byId, home, 'picks', 40);
  const top = picks[0]; hero(top);
  const cont = Object.entries(st.plays).filter(([id]) => byId[id]).sort((a, b) => b[1].t - a[1].t).slice(0, 20).map(e => byId[e[0]]);
  const seed = Reco.lastSeed(st, byId), aff = Reco.topAffinities(st, byId);
  const top10 = all.filter(c => c.c === home && !Reco.hidden(c, st)).map(c => ({ c, q: Reco.quality(c) + (guideFor(c) ? .3 : 0) - .6 * (st.fail[c.i] || 0) })).sort((a, b) => b.q - a.q).slice(0, 10).map(x => x.c);
  let h = row('Continue watching', cont) + rowTop('Top 10 in ' + (ctyBy[home]?.n || 'your country') + ' today', top10) + row('Top picks for ' + prof.n, picks.slice(1).map(r => r.c));
  const fresh = all.filter(c => c.a && Date.now() - Date.parse(c.a) < 14 * 864e5);
  h += row('New on OpenAir', Reco.rank(fresh, st, byId, home, 'rank', D.rowN).map(r => r.c), 'added in the last 14 days');
  h += personalRows(all, aff);
  if (seed) h += row('Because you watched ' + seed.n, Reco.similar(seed, all, st, D.rowN));
  if (st.list.length) h += row('My List', st.list.map(i => byId[i]).filter(Boolean));
  const homeList = Reco.rank(all.filter(c => c.c === home), st, byId, home, 'rank', D.rowN).map(r => r.c);
  h += row('Live in ' + (ctyBy[home]?.n || ''), homeList, ctyBy[home]?.f);
  const cats = [...new Set([...aff.cat, 'news', 'movies', 'sports', 'music', 'kids', 'documentary', 'entertainment', 'series', 'animation', 'comedy'])].slice(0, D.catRows);
  for (const g of cats) h += row((aff.cat.includes(g) ? 'More ' : '') + (catBy[g]?.n || g), Reco.rank(all.filter(c => c.g.includes(g)), st, byId, home, 'picks', D.rowN).map(r => r.c));
  const ctys = [...new Set([...aff.cty.filter(c => c !== home), ...(SET().lang === 'eng' ? ['UK', 'CA', 'AU', 'IE', 'NZ', 'IN', 'ZA', 'NG', 'PH'] : ['UK', 'FR', 'DE', 'IT', 'ES', 'IN', 'BR', 'JP', 'MX'])])].slice(0, D.ctyRows);
  for (const k of ctys) if (ctyBy[k]) h += row('From ' + ctyBy[k].n, Reco.rank(all.filter(c => c.c === k), st, byId, home, 'rank', D.rowN).map(r => r.c), ctyBy[k].f);
  h += row('Around the world', Reco.rank(all.filter(c => c.c !== home), st, byId, home, 'picks', D.rowN).map(r => r.c));
  $('#main').innerHTML = h;
}
function personalRows(all, aff) {
  let h = ''; const sl = slotNow(), names = { night: 'late-night', morning: 'morning', afternoon: 'afternoon', evening: 'evening' };
  for (const g of aff.cat.slice(0, 2)) {
    const o = st.slot[g] || {}, tot = Object.values(o).reduce((a, b) => a + b, 0), gn = (catBy[g]?.n || g).toLowerCase();
    const cty = aff.cty.find(k => all.some(c => c.c === k && c.g.includes(g)));
    const pool = all.filter(c => c.g.includes(g) && (!cty || c.c === cty));
    const title = tot > 600 && (o[sl] || 0) / tot > .4 ? `Your ${names[sl]} ${gn}` : cty ? `Your ${gn} from ${ctyBy[cty]?.n}` : `Your ${gn}`;
    h += row(title, Reco.rank(pool, st, byId, home, 'picks', D.rowN).map(r => r.c), 'from what you watch');
  }
  return h;
}
function rowTop(title, list) {
  if (!list.length) return '';
  return `<section class="row"><h2>${esc(title)}<small>ranked by stream quality and uptime</small></h2><div class="shelf"><button class="arrow l" aria-label="Previous">‹</button><div class="track top">${list.map((c, k) => `<div class="tn"><span class="num">${k + 1}</span>${tile(c)}</div>`).join('')}</div><button class="arrow r" aria-label="Next">›</button></div></section>`;
}
function renderCountries() {
  const n = {}; for (const c of ALL()) n[c.c] = (n[c.c] || 0) + 1;
  const list = CAT.countries.slice().sort((a, b) => a.n.localeCompare(b.n));
  $('#main').innerHTML = `<h1 class="ptitle">Browse by country</h1><div class="ctry">${list.map(c => `<button data-c="${esc(c.c)}"><span class="f">${esc(c.f)}</span><span>${esc(c.n)}<small>${n[c.c] || 0} channels</small></span></button>`).join('')}</div>`;
}
function renderGrid() {
  const g = renderGrid;
  let list = g.base.filter(playable); if (g.g && g.g !== 'all') list = list.filter(c => c.g.includes(g.g) || (g.g === 'other' && !c.g.length));
  list = Reco.rank(list, st, byId, home, 'rank', 1e5).map(r => r.c);
  const cats = ['all', ...new Set(g.base.flatMap(c => c.g))].filter(Boolean);
  $('#main').innerHTML = `<h1 class="ptitle">${esc(g.title)}</h1>${g.chips ? `<div class="chips">${cats.map(k => `<button class="chip${(g.g || 'all') === k ? ' on' : ''}" data-g="${esc(k)}">${esc(k === 'all' ? 'All' : catBy[k]?.n || k)}</button>`).join('')}</div>` : ''}
  ${list.length ? `<div class="grid">${list.slice(0, g.n).map(tile).join('')}</div>` : `<p class="empty">${esc(g.empty || 'Nothing here yet.')}</p>`}
  ${list.length > g.n ? `<button class="btn sec more" data-more>Show more (${list.length - g.n})</button>` : ''}`;
}
function grid(title, base, chips, empty) { Object.assign(renderGrid, { title, base, chips, empty, g: 'all', n: 60 }); renderGrid(); }
function renderCats() {
  $('#main').innerHTML = `<h1 class="ptitle">Categories</h1>` + CAT.categories.map(g => row(g.n, Reco.rank(ALL().filter(c => c.g.includes(g.i)), st, byId, home, 'picks', 24).map(r => r.c))).join('');
}
function search(q) {
  q = q.trim().toLowerCase(); if (!q) { route(); return; }
  const cty = CAT.countries.filter(c => c.n.toLowerCase().includes(q)).map(c => c.c);
  const cat = CAT.categories.filter(c => c.n.toLowerCase().includes(q)).map(c => c.i);
  const hits = ALL().filter(c => c.n.toLowerCase().includes(q) || cty.includes(c.c) || c.g.some(g => cat.includes(g)));
  stopHero(); $('#hero').classList.add('hide'); $('#main').className = 'flat';
  grid(`Results for "${q}"`, hits, false, 'No channels match. Try a country or a genre, like "news".');
}

/* ---------- billboard ---------- */
let hls0;
function stopHero() { if (hls0) { hls0.destroy(); hls0 = null; } const v = $('#hv'); killVideo(v); v.classList.remove('live'); }
function hero(r) {
  stopHero(); if (!r) return; const c = r.c; hero.c = c; hero.r = r;
  const hl = $('#hlogo'); hl.onerror = () => hl.hidden = true; hl.hidden = !c.l; if (c.l) hl.src = c.l;
  $('#hwhy').textContent = why(r); $('#htitle').textContent = c.n;
  $('#hmeta').textContent = [ctyBy[c.c]?.f + ' ' + (ctyBy[c.c]?.n || ''), c.g.map(g => catBy[g]?.n || g).join(' · '), c.s[0][1]].filter(Boolean).join('  •  ');
  const u = c.s.map(s => s[0]).find(okUrl); if (!u || !D.heroVideo || document.hidden) return;
  attach($('#hv'), u, h => hls0 = h, () => $('#hv').classList.add('live'), () => {});
}
$('#hplay').addEventListener('click', () => hero.c && play(hero.c.i, [...document.querySelectorAll('#main .row .tile')].map(t => t.dataset.id)));
$('#hinfo').addEventListener('click', () => hero.c && info(hero.c.i));

/* ---------- more info ---------- */
function info(id) {
  const c = byId[id]; if (!c) return; const inL = st.list.includes(id), r = st.rate[id] || 0;
  const mvKeep = $('#mv'); $('#mcard').innerHTML = `<button class="icon x" data-x aria-label="Close">✕</button>${c.l ? `<img src="${esc(c.l)}" alt="" referrerpolicy="no-referrer">` : ''}
  <h3>${esc(c.n)}</h3><div class="meta">${esc(flag(c))} ${esc(ctyBy[c.c]?.n || '')} • ${esc(c.g.map(g => catBy[g]?.n || g).join(', ') || 'General')} • ${c.s.length} stream${c.s.length > 1 ? 's' : ''}${c.s[0][2] ? ' • not 24/7' : ''}</div>
  <div class="btns"><button class="btn play" data-play>▶ Play</button><button class="btn sec" data-list>${inL ? '✓ In My List' : '+ My List'}</button></div>
  <div class="rate"><button class="btn sec" data-rate="1" aria-pressed="${r === 1}">${r === 1 ? '★ ' : ''}👍 More like this</button><button class="btn sec" data-rate="-1" aria-pressed="${r === -1}">👎 Not for me</button></div>
  ${/^https?:\/\//i.test(c.w || '') ? `<p class="meta"><a href="${esc(c.w)}" target="_blank" rel="noopener">Official website</a></p>` : ''}
  ${(st.fail[id] || 0) >= 2 ? '<p class="meta">This channel did not play for you twice, so it is hidden from rows. Playing it again resets that.</p>' : ''}`;
  const g = guideFor(c), now = Date.now(), cur = g?.find(p => p[0] <= now && p[1] > now), nxt = g?.find(p => p[0] > now);
  if (cur || nxt) $('#mcard').querySelector('h3').insertAdjacentHTML('afterend', `<p class="meta">${cur ? `<b>Now:</b> ${esc(cur[2])} <small>until ${hm(cur[1])}</small><br>` : ''}${nxt ? `<b>Next:</b> ${esc(nxt[2])} <small>${hm(nxt[0])}</small>` : ''}</p>`);
  const again = $('#modal').dataset.id === id, keep = again && mvKeep;
  $('#mcard').insertAdjacentElement('afterbegin', keep || Object.assign(document.createElement('video'), { id: 'mv', playsInline: true }));
  if (SET().prev && D.infoPreview && !again) { const u = c.s.map(s => s[0]).find(okUrl); if (u) { stopMini(); const v = $('#mv'); v.muted = !SET().sound; attach(v, u, h => mini = h, () => v.classList.add('on'), () => {}); } }
  $('#modal').classList.remove('hide'); $('#modal').dataset.id = id; $('#mcard [data-play]').focus();
}
$('#modal').addEventListener('click', e => {
  const id = $('#modal').dataset.id, close = () => { stopMini(); $('#modal').classList.add('hide'); $('#modal').dataset.id = ''; };
  if (e.target === $('#modal') || e.target.closest('[data-x]')) return close();
  if (e.target.closest('[data-play]')) { close(); return play(id, [id]); }
  if (e.target.closest('[data-list]')) { toggleList(id); return info(id); }
  const r = e.target.closest('[data-rate]'); if (r) { const v = +r.dataset.rate; st.rate[id] = st.rate[id] === v ? 0 : v; if (!st.rate[id]) delete st.rate[id]; save(); toast(v > 0 ? 'Got it: more like this' : 'Got it: fewer like this'); info(id); }
});
function toggleList(id) { const k = st.list.indexOf(id); k < 0 ? st.list.unshift(id) : st.list.splice(k, 1); save(); toast(k < 0 ? 'Added to My List' : 'Removed from My List'); }

/* ---------- player ---------- */
const okUrl = u => !(location.protocol === 'https:' && u.startsWith('http:'));
function attach(v, url, keep, onOk, onErr) {
  if (url.includes('.m3u8') && !D.preferNative && !window.Hls) {    // hls.js still downloading
    const tok = v._tok = {};   // cancelled if the video is stopped or reused before hls.js arrives
    return Device.hlsReady.then(() => { if (v._tok === tok && v.isConnected) attachNow(v, url, keep, onOk, onErr); });
  }
  attachNow(v, url, keep, onOk, onErr);
}
function attachNow(v, url, keep, onOk, onErr) {
  v._tok = null;
  if (!url.includes('.m3u8') || D.preferNative || !window.Hls?.isSupported()) {
    v.src = url; v.onloadeddata = onOk; v.onerror = onErr; v.play().catch(() => {}); return;
  }
  const h = new Hls(D.hls); keep(h);
  h.on(Hls.Events.MANIFEST_PARSED, () => v.play().catch(() => {}));
  h.on(Hls.Events.FRAG_BUFFERED, function once() { h.off(Hls.Events.FRAG_BUFFERED, once); onOk(); });
  h.on(Hls.Events.ERROR, (_, d) => { if (d.fatal) onErr(); });
  h.loadSource(url); h.attachMedia(v);
}
let P = { hls: null, id: null, list: [], k: 0, tick: null, timer: null };
function play(id, list) {
  if (CAST.on) { stopHero(); stopMini(); stopHover(); $('#modal').classList.add('hide'); return castPlay(id, list); }
  const c = byId[id]; if (!c) return; stopHero(); stopMini(); stopHover(); $('#modal').classList.add('hide'); $('#modal').dataset.id = '';
  P.list = list?.length ? list : [id]; P.id = id;
  if (location.hash !== '#watch-' + id) history.replaceState(null, '', '#watch-' + id);
  $('#player').classList.remove('hide'); $('#pname').textContent = flag(c) + ' ' + c.n;
  $('#plist').textContent = st.list.includes(id) ? '✓ My List' : '+ My List';
  const p = st.plays[id] = st.plays[id] || { n: 0, s: 0, t: 0 }; p.n++; p.t = Date.now(); save();
  tryStream(c, 0); idle(); devPlay(c); station(c);
}
function tryStream(c, k) {
  if (P.hls) { P.hls.destroy(); P.hls = null; } clearTimeout(P.timer); clearInterval(P.tick);
  const v = $('#pv'), urls = c.s.map(s => s[0]);
  while (k < urls.length && !okUrl(urls[k])) k++;
  if (k >= urls.length) return failed(c, urls.some(u => !okUrl(u)));
  $('#perr').innerHTML = '<div class="spin"></div>'; $('#perr').classList.remove('hide');
  $('#pstat').textContent = `stream ${k + 1} of ${urls.length}${c.s[k][1] ? ' • ' + c.s[k][1] : ''}`;
  const next = () => { if (P.id === c.i) tryStream(c, k + 1); };
  P.timer = setTimeout(next, 15000);
  attach(v, urls[k], h => P.hls = h, () => {
    clearTimeout(P.timer); $('#perr').classList.add('hide');
    if (st.fail[c.i]) { delete st.fail[c.i]; save(); }
    P.tick = setInterval(() => { if (!v.paused && P.id === c.i) { st.plays[c.i].s += 5; st.plays[c.i].t = Date.now(); const sl = slotNow(); for (const g of c.g.length ? c.g : ['general']) { const o = st.slot[g] = st.slot[g] || {}; o[sl] = (o[sl] || 0) + 5; } save(); } }, 5000);
  }, next);
}
function failed(c, mixed) {
  st.fail[c.i] = (st.fail[c.i] || 0) + 1; save();
  $('#perr').innerHTML = `<div><h3>${esc(c.n)} isn't playing right now</h3><p class="meta">${mixed ? 'Some of its streams are plain http, which browsers block on a secure page. ' : ''}Live channels go offline often. We'll show it less.</p><div class="btns" style="justify-content:center"><button class="btn play" id="eskip">Next channel ⏭</button><button class="btn sec" id="eback">Back to browse</button></div></div>`;
  $('#perr').classList.remove('hide'); $('#eskip').onclick = () => step(1); $('#eback').onclick = closePlayer;
}
function step(d) { if (P.list.length < 2) return toast('No other channel in this row'); const k = (P.list.indexOf(P.id) + d + P.list.length) % P.list.length; play(P.list[k], P.list); }
function closePlayer() {
  if (P.hls) { P.hls.destroy(); P.hls = null; } clearTimeout(P.timer); clearInterval(P.tick);
  killVideo($('#pv')); P.id = null; devStop(); clearInterval(station.t); $('#station').classList.add('hide');
  $('#player').classList.add('hide'); if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  history.replaceState(null, '', '#' + (closePlayer.back || 'home')); route();
}
$('#pback').onclick = closePlayer; $('#pnext').onclick = () => step(1); $('#pprev').onclick = () => step(-1);
$('#ptog').onclick = () => { const v = $('#pv'); v.paused ? v.play() : v.pause(); };
$('#pv').addEventListener('play', () => $('#ptog').textContent = '❚❚'); $('#pv').addEventListener('pause', () => $('#ptog').textContent = '▶');
$('#pmute').onclick = () => { const v = $('#pv'); v.muted = !v.muted; $('#pmute').textContent = v.muted ? 'Unmute' : 'Mute'; };
$('#plist').onclick = () => { toggleList(P.id); $('#plist').textContent = st.list.includes(P.id) ? '✓ My List' : '+ My List'; };
$('#pshare').onclick = () => { const u = location.href.split('#')[0] + '#watch-' + P.id;
  if (Device.can.share && Device.can.touch) return navigator.share({ title: byId[P.id]?.n + ' on OpenAir TV', url: u }).catch(() => {});
  navigator.clipboard?.writeText(u).then(() => toast('Link copied'), () => toast(u)); };
$('#pfs').onclick = () => { const e = $('#player'); (document.fullscreenElement ? document.exitFullscreen() : e.requestFullscreen?.() || $('#pv').webkitEnterFullscreen?.())?.catch?.(() => {}); };
document.addEventListener('fullscreenchange', () => { if (Device.type !== 'phone' || !Device.can.orientationLock) return; document.fullscreenElement ? screen.orientation.lock('landscape').catch(() => {}) : screen.orientation.unlock?.(); });
function idle() { $('#player').classList.remove('idle'); clearTimeout(idle.h); idle.h = setTimeout(() => $('#player').classList.add('idle'), 3000); }
['mousemove', 'touchstart', 'keydown'].forEach(ev => $('#player').addEventListener(ev, idle));
// TV remotes send GoBack/BrowserBack, or key codes 10009 (Samsung Tizen) and 461 (LG webOS), for Back.
const remoteBack = e => ['GoBack', 'BrowserBack', 'Back'].includes(e.key) || e.keyCode === 10009 || e.keyCode === 461;
document.addEventListener('keydown', e => {
  const back = remoteBack(e), key = back ? 'Escape' : e.key, inInput = e.target.tagName === 'INPUT';
  if (inInput && !(D.spatialNav && /^Arrow(Up|Down)$/.test(key))) { if (key === 'Escape') { e.target.value = ''; e.target.blur(); route(); } return; }
  if (!$('#modal').classList.contains('hide') && key === 'Escape') { e.preventDefault(); stopMini(); $('#modal').dataset.id = ''; return $('#modal').classList.add('hide'); }
  if (CAST.on && !$('#remote').classList.contains('hide')) {
    const r = { Escape: () => $('#rmin').click(), ArrowRight: () => castStep(1), ArrowUp: () => castStep(1), ChannelUp: () => castStep(1), ArrowLeft: () => castStep(-1), ArrowDown: () => castStep(-1), ChannelDown: () => castStep(-1), ' ': () => $('#rplay').click(), MediaPlayPause: () => $('#rplay').click(), m: () => $('#rmute').click(), '+': () => vol(.05), '=': () => vol(.05), '-': () => vol(-.05) }[key];
    if (r) { e.preventDefault(); r(); } return;
  }
  if ($('#player').classList.contains('hide')) {
    if (key === '/') { e.preventDefault(); openSearch(); }
    else if (key === 'Escape' && (back || D.spatialNav) && (location.hash || '#home') !== '#home') { e.preventDefault(); history.length > 1 ? history.back() : location.hash = 'home'; }
    else if (D.spatialNav && key.startsWith('Arrow')) {   // on TVs OK/Enter opens a dropdown; arrows move on
      e.preventDefault(); spatial(key.slice(5).toLowerCase()); }
    return;
  }
  const k = { Escape: closePlayer, Backspace: closePlayer, ArrowRight: () => step(1), ArrowDown: () => step(1), ArrowLeft: () => step(-1), ArrowUp: () => step(-1),
    ChannelUp: () => step(1), ChannelDown: () => step(-1), MediaTrackNext: () => step(1), MediaTrackPrevious: () => step(-1),
    ' ': () => $('#ptog').click(), MediaPlayPause: () => $('#ptog').click(), MediaPlay: () => $('#pv').play(), MediaPause: () => $('#pv').pause(),
    Enter: () => D.spatialNav && !e.target.closest('button') && $('#ptog').click(), m: () => $('#pmute').click(), f: () => $('#pfs').click() }[key];
  if (k) { e.preventDefault(); k(); }
});

/* ---------- D-pad navigation for TVs: move focus to the nearest control in the arrow's direction ---------- */
function spatial(dir) {
  const layer = !$('#modal').classList.contains('hide') ? $('#modal') : !$('#who').classList.contains('hide') ? $('#who') : document;
  const els = [...layer.querySelectorAll('button:not(.arrow),a[href],select,input')].filter(el => !el.closest('.hide,[hidden]') && el.getClientRects().length);
  const cur = els.includes(document.activeElement) ? document.activeElement : null;
  if (!cur) return (layer.querySelector('.tile,.prof,[data-play]') || els[0])?.focus();
  const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, horiz = dir === 'left' || dir === 'right';
  let best = null, bestS = Infinity;
  for (const el of els) {
    if (el === cur) continue;
    const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
    const main = { right: x - cx, left: cx - x, down: y - cy, up: cy - y }[dir];
    if (main <= 4) continue;
    const s = main + (horiz ? 3 : 0.6) * Math.abs(horiz ? y - cy : x - cx);
    if (s < bestS) { bestS = s; best = el; }
  }
  if (!best) return;
  best.focus({ preventScroll: true }); best.scrollIntoView({ block: horiz ? 'nearest' : 'center', inline: 'nearest', behavior: D.heroVideo ? 'smooth' : 'auto' });
}

/* ---------- search box, top bar, routing ---------- */
function openSearch() { $('#q').classList.add('open'); $('#q').focus(); }
$('#qb').onclick = () => $('#q').classList.contains('open') && $('#q').value ? search($('#q').value) : openSearch();
let qt; $('#q').addEventListener('input', e => { clearTimeout(qt); qt = setTimeout(() => search(e.target.value), 250); });
addEventListener('scroll', () => $('#bar').classList.toggle('solid', scrollY > 40), { passive: true });
function route() {
  if (!prof || !CAT) return;
  const h = location.hash.slice(1) || 'home';
  if (h.startsWith('watch-')) { const id = h.slice(6); if (byId[id]) { if ($('#player').classList.contains('hide') || P.id !== id) play(id, [id]); return; } }
  closePlayer.back = h; scrollTo(0, 0); stopHover();
  const isHome = h === 'home';
  $('#hero').classList.toggle('hide', !isHome); $('#main').className = isHome ? '' : 'flat'; if (!isHome) stopHero();
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.r === h || (h.startsWith('country-') && a.dataset.r === 'countries') || (h.startsWith('cat-') && a.dataset.r === 'categories')));
  if (isHome) renderHome();
  else if (h === 'countries') renderCountries();
  else if (h === 'categories') renderCats();
  else if (h === 'settings') renderSettings();
  else if (h === 'guide') renderGuide();
  else if (h === 'stations') renderStations();
  else if (h === 'birthday') $('#main').innerHTML = `<section class="bdpage"><img src="assets/birthday.jpg" alt=""><h1>Happy Birthday Darren <span aria-hidden="true">🎉</span></h1></section>`;
  else if (h === 'mylist') grid('My List', st.list.map(i => byId[i]).filter(Boolean), false, 'Add channels with + My List and they will wait for you here.');
  else if (h.startsWith('country-') && ctyBy[h.slice(8)]) { const c = ctyBy[h.slice(8)]; grid(c.f + ' ' + c.n, ALL().filter(x => x.c === c.c), true); }
  else { location.hash = 'home'; }
}
addEventListener('hashchange', () => { if (!location.hash.startsWith('#watch-') && !$('#player').classList.contains('hide')) { closePlayer(); return; } route(); });

/* ---------- stations: channels on air 24/7 get a station panel in the player and their own page ---------- */
const is247 = c => c.s.some(s => !s[2]);
station.closed = Device.type === 'phone';
function station(c) {
  const el = $('#station'); clearInterval(station.t);
  $('#pstn').classList.toggle('hide', !is247(c));
  if (!is247(c)) return el.classList.add('hide');
  el.classList.toggle('hide', station.closed);
  const cty = ctyBy[c.c]?.n || '', dial = Reco.rank(ALL().filter(x => x.c === c.c && x.i !== c.i && is247(x) && playable(x) && liveOk(x.i) !== false), st, byId, home, 'rank', 12).map(r => r.c);
  el.dataset.list = [c.i, ...dial.map(x => x.i)].join('\n');
  el.innerHTML = `<button class="icon x" data-sx aria-label="Close station panel">✕</button>
  <div class="shead">${c.l ? `<img src="${esc(c.l)}" alt="" referrerpolicy="no-referrer">` : ''}<div><h2>${esc(c.n)}</h2><p class="meta"><span class="live">LIVE 24/7</span> ${esc(flag(c))} ${esc(cty)} · <span id="sclock"></span></p></div></div>
  <div id="snow"></div><div id="slater"></div>
  ${dial.length ? `<h3>Also on air${cty ? ' in ' + esc(cty) : ''}</h3><div class="sdial">${dial.map(x => `<button class="sch" data-sid="${esc(x.i)}">${x.l ? `<img src="${esc(x.l)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<span>${esc(x.n)}</span></button>`).join('')}</div>` : ''}`;
  const draw = () => {
    if (P.id !== c.i) return clearInterval(station.t);
    const now = Date.now(), g = guideFor(c) || [], cur = g.find(p => p[0] <= now && p[1] > now), nxt = g.find(p => p[0] >= now && p !== cur);
    const later = g.filter(p => p[0] > now && p !== nxt && new Date(p[0]).toDateString() === new Date(now).toDateString()).slice(0, 12);
    $('#sclock').textContent = hm(now);
    $('#snow').innerHTML = cur ? `<div class="snow"><small>NOW · ${hm(cur[0])}–${hm(cur[1])}</small><b>${esc(cur[2])}</b><div class="sbar"><i style="width:${Math.round((now - cur[0]) / (cur[1] - cur[0]) * 100)}%"></i></div>${cur[3] ? `<p>${esc(cur[3])}</p>` : ''}${nxt ? `<small>NEXT · ${hm(nxt[0])} ${esc(nxt[2])}</small>` : ''}</div>`
      : `<p class="meta">${GUIDE[c.c] ? 'No programme guide for this station.' : 'Loading the programme guide…'}</p>`;
    $('#slater').innerHTML = later.length ? `<h3>Later today</h3><ol class="ssch">${later.map(p => `<li><time>${hm(p[0])}</time><span>${esc(p[2])}</span></li>`).join('')}</ol>` : '';
  };
  draw(); station.t = setInterval(draw, 3e4);
  if (!GUIDE[c.c]) loadGuide(c.c).then(draw);
}
$('#station').addEventListener('click', e => {
  if (e.target.closest('[data-sx]')) { station.closed = true; $('#station').classList.add('hide'); return; }
  const b = e.target.closest('[data-sid]'); if (b) play(b.dataset.sid, $('#station').dataset.list.split('\n'));
});
$('#pstn').onclick = () => { station.closed = $('#station').classList.toggle('hide'); };
function renderStations() {
  const all = ALL().filter(c => is247(c) && playable(c)), rank = l => Reco.rank(l, st, byId, home, 'rank', D.rowN).map(r => r.c);
  let h = `<h1 class="ptitle">Stations</h1><p class="empty" style="padding-top:0">${all.length} channels on air around the clock</p>`;
  if (ctyBy[home]) h += row('Stations in ' + ctyBy[home].n, rank(all.filter(c => c.c === home)), ctyBy[home].f);
  const count = k => { const n = {}; for (const c of all) for (const v of [].concat(k(c))) if (v) n[v] = (n[v] || 0) + 1; return Object.keys(n).sort((a, b) => n[b] - n[a]); };
  for (const g of count(c => c.g).slice(0, D.catRows)) h += row((catBy[g]?.n || g) + ' stations', rank(all.filter(c => c.g.includes(g))));
  for (const k of count(c => c.c).filter(k => k !== home && ctyBy[k]).slice(0, D.ctyRows)) h += row('Stations from ' + ctyBy[k].n, rank(all.filter(c => c.c === k)), ctyBy[k].f);
  $('#main').innerHTML = h;
}

/* ---------- TV guide data (built daily into data/guide/CC.json) ---------- */
const guideFor = c => GUIDE[c.c]?.ch?.[c.i] || null;
async function loadGuide(cc) {
  try {
    if (!GIDX) { if (Date.now() - gidxFail < 5 * 6e4) return null; gidxFail = Date.now(); const r = await fetch('data/guide/index.json?d=' + new Date().toDateString().replace(/ /g, '')); if (!r.ok) return null; GIDX = await r.json(); gidxFail = 0; }
    if (!cc || !GIDX[cc] || (GUIDE[cc] && Date.now() - GUIDE[cc].got < 30 * 6e4)) return GUIDE[cc] || null;
    const g = await (await fetch(`data/guide/${cc}.json?h=${Math.floor(Date.now() / 36e5)}`)).json();
    g.got = Date.now(); GUIDE[cc] = g; return g;
  } catch { return null; }
}

/* ---------- previews: hover on a tile, and inside More info ---------- */
function stopMini() { if (mini) { mini.destroy(); mini = null; } killVideo($('#mv')); }
let hov = { h: null, t: null, el: null };
function stopHover() { clearTimeout(hov.t); if (hov.h) hov.h.destroy(); const v = hov.el?.querySelector('.hv'); if (v) { killVideo(v); v.remove(); } hov = { h: null, t: null, el: null }; }
$('#main').addEventListener('pointerover', e => {
  if (e.pointerType !== 'mouse' || !SET().prev || !D.hoverPreview) return;
  const t = e.target.closest('.tile'); if (!t || t === hov.el) return;
  stopHover(); hov.el = t;
  hov.t = setTimeout(() => {
    const c = byId[t.dataset.id], u = c?.s.map(s => s[0]).find(okUrl); if (!u || hov.el !== t) return;
    const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, className: 'hv' });
    t.appendChild(v); attach(v, u, h => hov.h = h, () => v.classList.add('on'), () => v.remove());
  }, 900);
});
$('#main').addEventListener('pointerout', e => { if (hov.el && !hov.el.contains(e.relatedTarget)) stopHover(); });

/* ---------- settings ---------- */
function setSet(patch) {
  st.set = Object.assign(SET(), patch); save(); allCache = null; home = SET().home || autoHome;
}
function renderSettings() {
  const s = SET(), n = {}; for (const c of ALL()) n[c.c] = (n[c.c] || 0) + 1;
  const ctys = CAT.countries.slice().sort((a, b) => a.n.localeCompare(b.n));
  const gl = Object.keys(GIDX || {}).filter(k => ctyBy[k]).sort((a, b) => ctyBy[a].n.localeCompare(ctyBy[b].n));
  const opt = (v, t, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(t)}</option>`;
  $('#main').innerHTML = `<h1 class="ptitle">Settings for ${esc(prof.n)}</h1><div class="set">
  <section><h2>Region</h2><p class="meta">Sets the Top 10, "Live in" row and the default TV guide.</p>
   <select data-s="home" aria-label="Region">${opt('', `Automatic (${ctyBy[autoHome]?.n || autoHome})`, !s.home)}${ctys.map(c => opt(c.c, c.f + ' ' + c.n, s.home === c.c)).join('')}</select></section>
  <section><h2>TV guide region</h2><p class="meta">${gl.length} countries have a guide. Updated automatically every day.</p>
   <select data-s="guide" aria-label="TV guide region">${opt('', 'Same as region', !s.guide)}${gl.map(k => opt(k, ctyBy[k].f + ' ' + ctyBy[k].n, s.guide === k)).join('')}</select></section>
  <section><h2>Language</h2><p class="meta">English channels only is the default. Tick countries below to add their channels in every language.</p>
   <select data-s="lang" aria-label="Language">${opt('eng', 'English channels only', s.lang === 'eng')}${opt('all', 'All languages', s.lang !== 'eng')}</select></section>
  <section><h2>Playback</h2>
   <label class="sw"><input type="checkbox" data-s="prev"${s.prev ? ' checked' : ''}> Play previews when I hover or open a channel</label>
   <label class="sw"><input type="checkbox" data-s="sound"${s.sound ? ' checked' : ''}> Sound in "More info" previews</label></section>
  <section><h2>Genres</h2><p class="meta">Tap a genre to hide it everywhere: rows, search, guide and picks.</p><div class="chips flat">${CAT.categories.map(g => `<button class="chip${s.hideG.includes(g.i) ? '' : ' on'}" data-hg="${esc(g.i)}" aria-pressed="${!s.hideG.includes(g.i)}">${esc(g.n)}</button>`).join('')}</div></section>
  <section><h2>Countries</h2><p class="meta">${CAT.countries.length - s.hideC.length} of ${CAT.countries.length} shown.${s.lang === 'eng' ? ' Tick "all languages" to add a country\'s channels in every language.' : ''}</p>
   <div class="btns"><input type="search" id="cf" placeholder="Filter countries" aria-label="Filter countries"><button class="btn sec" data-all="1">Show all</button><button class="btn sec" data-all="0">Hide all</button></div>
   <div class="clist">${ctys.map(c => `<div class="cl" data-n="${esc(c.n.toLowerCase())}"><label><input type="checkbox" data-hc="${esc(c.c)}"${s.hideC.includes(c.c) ? '' : ' checked'}> ${esc(c.f)} ${esc(c.n)}</label>${s.lang === 'eng' ? `<label class="al"><input type="checkbox" data-al="${esc(c.c)}"${s.addC.includes(c.c) ? ' checked' : ''}> all languages</label>` : ''}<small>${n[c.c] || 0}</small></div>`).join('')}</div></section>
  <section><h2>This device</h2><p class="meta">Detected: ${esc(Device.label)}. Performance: ${esc({ low: 'light mode', mid: 'standard', high: 'full' }[Device.tier])}${Device.saveData ? ', data saver on' : ''}. Video: ${D.preferNative ? "device's own player" : 'web player'}.</p>
   <p class="meta">Using: ${esc([D.hoverPreview && 'hover previews', D.heroVideo && 'billboard video', D.spatialNav && 'TV remote navigation', Device.can.pip && 'picture in picture', (Device.can.airplay || Device.can.googleCast) && 'cast to a TV', Device.can.googleCast && 'remote on this device while casting', Device.can.wakeLock && 'screen stays on while watching', Device.can.mediaSession && 'lock-screen controls', Device.can.share && 'share sheet'].filter(Boolean).join(', ') || 'basic playback')}.</p>
   <div class="btns"><select data-dev="type" aria-label="Device type">${opt('', `Automatic (${{ phone: 'phone', tablet: 'tablet', desktop: 'computer', tv: 'TV' }[Device.detected]})`, !Device.override.type)}${[['phone', 'Phone'], ['tablet', 'Tablet'], ['desktop', 'Computer'], ['tv', 'TV']].map(([v, t]) => opt(v, t, Device.override.type === v)).join('')}</select>
   <select data-dev="saver" aria-label="Data saver">${opt('', 'Data saver: automatic', !Device.override.saver)}${opt('on', 'Data saver: on', Device.override.saver === 'on')}${opt('off', 'Data saver: off', Device.override.saver === 'off')}</select></div></section>
  <section><h2>Recommendations</h2><p class="meta">Everything OpenAir learns stays in this browser. ${Object.keys(st.plays).length} channels watched, ${Object.keys(st.rate).length} rated.</p>
   <button class="btn sec" data-reset>Reset what OpenAir learned</button></section>
  <section><h2>Channel list</h2><p class="meta">${CAT.channels.length.toLocaleString()} channels, built ${esc(CAT.built)} from iptv-org. Refreshed automatically every day.</p></section></div>`;
}
$('#main').addEventListener('change', e => {
  const dv = e.target.dataset.dev; if (dv) return Device.setOverride({ ...Device.override, [dv]: e.target.value || undefined });
  const k = e.target.dataset.s;
  if (k === 'home' || k === 'guide') { setSet({ [k]: e.target.value }); loadGuide(SET().guide || home); toast('Saved'); }
  else if (k === 'lang') { setSet({ lang: e.target.value }); toast('Saved'); renderSettings(); }
  else if (k) { setSet({ [k]: e.target.checked }); toast('Saved'); }
  const hc = e.target.dataset.hc;
  const al = e.target.dataset.al;
  if (hc) { const h = SET().hideC.filter(x => x !== hc); if (!e.target.checked) h.push(hc); setSet({ hideC: h }); }
  if (al) { const a = SET().addC.filter(x => x !== al), h = SET().hideC.filter(x => x !== al); if (e.target.checked) a.push(al); setSet({ addC: a, hideC: h }); e.target.closest('.cl').querySelector('[data-hc]').checked = true; }
  if (hc || al) { const cc = hc || al; e.target.closest('.cl').querySelector('small').textContent = ALL().filter(c => c.c === cc).length; }
});
$('#main').addEventListener('input', e => { if (e.target.id === 'cf') { const q = e.target.value.toLowerCase(); document.querySelectorAll('.clist .cl').forEach(l => l.hidden = !l.dataset.n.includes(q)); } });
$('#main').addEventListener('click', e => {
  const g = e.target.closest('[data-hg]');
  if (g) { const h = SET().hideG.filter(x => x !== g.dataset.hg); if (g.classList.contains('on')) h.push(g.dataset.hg); setSet({ hideG: h }); g.classList.toggle('on'); g.setAttribute('aria-pressed', g.classList.contains('on')); }
  const a = e.target.closest('[data-all]');
  if (a) { const all = a.dataset.all === '1'; setSet({ hideC: all ? [] : CAT.countries.map(c => c.c).filter(c => c !== home), addC: all ? CAT.countries.map(c => c.c) : [] }); renderSettings(); }
  const r = e.target.closest('[data-reset]');
  if (r) { if (r.dataset.sure) { Object.assign(st, { plays: {}, rate: {}, fail: {}, slot: {} }); save(); toast('Recommendations reset'); renderSettings(); } else { r.dataset.sure = 1; r.textContent = 'Tap again to confirm'; } }
});

/* ---------- TV guide page ---------- */
const PX = () => innerWidth < 600 ? 3 : 5;   // pixels per minute
async function renderGuide() {
  const cc = SET().guide || home;
  $('#main').innerHTML = `<h1 class="ptitle">TV guide</h1><p class="empty">Loading the guide…</p>`;
  const g = await loadGuide(cc); if (location.hash !== '#guide') return;
  const gl = Object.keys(GIDX || {}).filter(k => ctyBy[k]).sort((a, b) => ctyBy[a].n.localeCompare(ctyBy[b].n));
  const sel = `<select id="gsel" aria-label="Guide region">${gl.map(k => `<option value="${esc(k)}"${k === cc ? ' selected' : ''}>${esc(ctyBy[k].f + ' ' + ctyBy[k].n)}</option>`).join('')}</select>`;
  const chans = g ? Reco.rank(ALL().filter(c => c.c === cc && g.ch[c.i]), st, byId, home, 'rank', D.guideN).map(r => r.c) : [];
  if (!chans.length) { $('#main').innerHTML = `<h1 class="ptitle">TV guide</h1><div class="chips">${sel}</div><p class="empty">No guide for ${esc(ctyBy[cc]?.n || cc)} yet. Pick another region; the list grows as the daily update matches more channels.</p>`; return; }
  const px = PX(), T0 = Math.floor(Date.now() / 18e5) * 18e5 - 18e5, T1 = T0 + 12 * 36e5, W = (T1 - T0) / 6e4 * px;
  const x = t => Math.max(0, (t - T0) / 6e4 * px);
  let ticks = ''; for (let t = T0; t < T1; t += 18e5) ticks += `<span style="left:${x(t)}px">${hm(t)}</span>`;
  const rows = chans.map(c => {
    const ps = g.ch[c.i].filter(p => p[1] > T0 && p[0] < T1).map(p => { const l = x(p[0]), w = Math.max(px * 5, x(Math.min(p[1], T1)) - l); const on = p[0] <= Date.now() && p[1] > Date.now();
      return `<button class="pg${on ? ' on' : ''}" style="left:${l}px;width:${w - 3}px" data-pg="${esc(c.i)}|${p[0]}" title="${esc(p[2])}"><b>${esc(p[2])}</b><small>${hm(p[0])}</small></button>`; }).join('');
    return `<div class="er"><button class="en prog-cell" data-id="${esc(c.i)}">${c.l ? `<img src="${esc(c.l)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<span>${esc(c.n)}</span></button><div class="et" style="width:${W}px">${ps}</div></div>`;
  }).join('');
  $('#main').innerHTML = `<h1 class="ptitle">TV guide</h1><div class="chips">${sel}<button class="btn sec" id="gnow">Now</button><span class="meta">${chans.length} channels · times in your local time · updated ${hm(g.built)}</span></div>
  <div class="epg" id="epg"><div class="er eh"><div class="en"></div><div class="et" style="width:${W}px">${ticks}</div></div>${rows}<div id="nowl" style="left:calc(var(--ew) + ${x(Date.now())}px)"></div></div>`;
  const ep = $('#epg'), toNow = () => ep.scrollTo({ left: x(Date.now()) - 60 * px * .25, behavior: 'smooth' }); toNow(); $('#nowl').style.height = ep.scrollHeight + 'px';
  $('#gnow').onclick = toNow; $('#gsel').onchange = e => { setSet({ guide: e.target.value }); renderGuide(); };
  clearInterval(renderGuide.t); renderGuide.t = setInterval(() => { const n = $('#nowl'); if (!n) return clearInterval(renderGuide.t); n.style.left = `calc(var(--ew) + ${x(Date.now())}px)`; }, 6e4);
}
$('#main').addEventListener('click', e => {
  const b = e.target.closest('[data-pg]'); if (!b) return;
  const [id, t] = b.dataset.pg.split('|'), c = byId[id], p = guideFor(c)?.find(p => p[0] === +t); if (!p) return;
  const on = p[0] <= Date.now() && p[1] > Date.now();
  $('#mcard').innerHTML = `<button class="icon x" data-x aria-label="Close">✕</button><div class="meta">${esc(c.n)} · ${hm(p[0])}–${hm(p[1])}${on ? ' · <span class="live">ON NOW</span>' : ''}</div><h3>${esc(p[2])}</h3>${p[3] ? `<p>${esc(p[3])}</p>` : ''}<div class="btns"><button class="btn play" data-play>▶ ${on ? 'Watch now' : 'Watch channel'}</button></div>`;
  $('#modal').dataset.id = id; $('#modal').classList.remove('hide');
});

/* ---------- device integrations: lock-screen controls, wake lock, picture-in-picture, casting ---------- */
let wake = null;
const wakeOn = () => { if (Device.can.wakeLock && !wake && !document.hidden && P.id) navigator.wakeLock.request('screen').then(w => { wake = w; w.onrelease = () => wake = null; }).catch(() => {}); };
const wakeOff = () => { wake?.release().catch(() => {}); wake = null; };
$('#pv').addEventListener('playing', wakeOn); $('#pv').addEventListener('pause', wakeOff);
if (Device.can.mediaSession) {
  const ms = navigator.mediaSession, act = (a, f) => { try { ms.setActionHandler(a, f); } catch {} };
  act('play', () => $('#pv').play()); act('pause', () => $('#pv').pause()); act('stop', closePlayer);
  act('nexttrack', () => step(1)); act('previoustrack', () => step(-1));
}
function devPlay(c) {
  if (Device.can.mediaSession) {
    const now = guideFor(c)?.find(p => p[0] <= Date.now() && p[1] > Date.now());
    navigator.mediaSession.metadata = new MediaMetadata({ title: now ? now[2] : c.n, artist: now ? c.n : ctyBy[c.c]?.n || '', album: 'OpenAir TV', artwork: c.l ? [{ src: c.l }] : [] });
  }
}
function devStop() { wakeOff(); if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {}); if (Device.can.mediaSession) navigator.mediaSession.metadata = null; }
if (Device.can.pip) {
  $('#ppip').classList.remove('hide');
  $('#ppip').onclick = () => { const v = $('#pv');
    if (document.pictureInPictureElement) return document.exitPictureInPicture().catch(() => {});
    if (v.requestPictureInPicture) return v.requestPictureInPicture().catch(() => toast('Picture in picture is not available for this stream'));
    v.webkitSetPresentationMode?.(v.webkitPresentationMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture'); };
}
if (Device.can.airplay) {
  $('#pv').addEventListener('webkitplaybacktargetavailabilitychanged', e => $('#pcast').classList.toggle('hide', e.availability !== 'available'));
  $('#pcast').onclick = () => $('#pv').webkitShowPlaybackTargetPicker();
} else if (Device.can.googleCast) {
  $('#pcast').classList.remove('hide'); $('#pcast').onclick = castStart;
  $('#castb').classList.remove('hide'); $('#castb').onclick = () => CAST.on ? openRemote() : castStart();
}

/* ---------- Google Cast: the TV plays the stream itself; this device becomes the remote ----------
   The Cast library is only downloaded (from Google) the first time someone taps Cast, or to rejoin a session. */
const CAST = { on: false, id: null, list: [], k: 0, dev: '', rp: null, rc: null, ready: null };
function castInit() {
  return CAST.ready || (CAST.ready = new Promise((res, rej) => {
    window.__onGCastApiAvailable = ok => {
      if (!ok) return rej(new Error('Cast is not available in this browser'));
      const ctx = cast.framework.CastContext.getInstance(), F = cast.framework;
      ctx.setOptions({ receiverApplicationId: chrome.cast.media.DEFAULT_MEDIA_RECEIVER_APP_ID, autoJoinPolicy: chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED });
      CAST.rp = new F.RemotePlayer(); CAST.rc = new F.RemotePlayerController(CAST.rp);
      ctx.addEventListener(F.CastContextEventType.SESSION_STATE_CHANGED, e => {
        const S = F.SessionState;
        if (e.sessionState === S.SESSION_STARTED || e.sessionState === S.SESSION_RESUMED) castOn(e.session);
        else if (e.sessionState === S.SESSION_ENDED) castOff();
      });
      const E = F.RemotePlayerEventType;
      CAST.rc.addEventListener(E.IS_PAUSED_CHANGED, remoteUI); CAST.rc.addEventListener(E.VOLUME_LEVEL_CHANGED, remoteUI); CAST.rc.addEventListener(E.IS_MUTED_CHANGED, remoteUI);
      CAST.rc.addEventListener(E.PLAYER_STATE_CHANGED, () => {
        const ms = ctx.getCurrentSession()?.getMediaSession();
        if (CAST.rp.playerState === 'IDLE' && ms?.idleReason === 'ERROR' && CAST.id) castPlay(CAST.id, CAST.list, CAST.k + 1);   // that stream failed on the TV: try the next one
        remoteUI();
      });
      const cur = ctx.getCurrentSession(); if (cur) castOn(cur);
      res();
    };
    const s = document.createElement('script'); s.src = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';
    s.onerror = () => { CAST.ready = null; rej(new Error('Could not load Cast')); }; document.head.appendChild(s);
  }));
}
async function castStart() {
  try { await castInit(); } catch (e) { return toast(e.message); }
  cast.framework.CastContext.getInstance().requestSession().catch(e => { if (e !== 'cancel') toast('No TV found. Make sure it is on the same Wi-Fi.'); });
}
function castOn(session) {
  const first = !CAST.on; CAST.on = true; CAST.dev = session.getCastDevice()?.friendlyName || 'your TV'; store.set('casting', 1);
  $('#castb').classList.add('on'); $('#castb').setAttribute('aria-label', 'Casting to ' + CAST.dev);
  if (!first) return;
  if (P.id) { const id = P.id, list = P.list; closePlayer(); castPlay(id, list); }        // move what's playing here onto the TV
  else { const m = session.getMediaSession()?.media; if (m?.customData?.id && byId[m.customData.id]) { CAST.id = m.customData.id; CAST.list = [CAST.id]; } toast('Connected to ' + CAST.dev + '. Pick a channel to watch it there.'); remoteUI(); }
}
function castOff() { CAST.on = false; CAST.id = null; store.set('casting', 0); $('#castb').classList.remove('on'); $('#remote').classList.add('hide'); $('#rbar').classList.add('hide'); }
function castPlay(id, list, k = 0) {
  const c = byId[id], session = window.cast && cast.framework.CastContext.getInstance().getCurrentSession(); if (!c || !session) return;
  CAST.id = id; CAST.list = list?.length ? list : [id]; CAST.k = k;
  const urls = c.s.map(s => s[0]).filter(u => u.startsWith('https:'));   // TVs refuse plain-http streams from the cast player
  if (k >= urls.length) { toast(c.n + " can't be played on the TV right now"); return remoteUI(); }
  const mi = new chrome.cast.media.MediaInfo(urls[k], 'application/x-mpegURL');
  mi.streamType = chrome.cast.media.StreamType.LIVE; mi.customData = { id };
  mi.metadata = Object.assign(new chrome.cast.media.GenericMediaMetadata(), { title: c.n, subtitle: ctyBy[c.c]?.n || '', images: c.l ? [new chrome.cast.Image(c.l)] : [] });
  const rq = new chrome.cast.media.LoadRequest(mi); rq.autoplay = true;
  const p = st.plays[id] = st.plays[id] || { n: 0, s: 0, t: 0 }; if (!k) { p.n++; p.t = Date.now(); save(); }
  $('#rstat').textContent = 'Starting on ' + CAST.dev + '…'; openRemote();
  session.loadMedia(rq).then(remoteUI, () => castPlay(id, list, k + 1));
}
function castStep(d) { if (CAST.list.length < 2) return toast('No other channel in this row'); const k = (CAST.list.indexOf(CAST.id) + d + CAST.list.length) % CAST.list.length; castPlay(CAST.list[k], CAST.list); }
function openRemote() { if (!CAST.on) return; $('#remote').classList.remove('hide'); $('#rbar').classList.add('hide'); remoteUI(); $('#rplay').focus(); }
function remoteUI() {
  if (!CAST.on) return; const c = byId[CAST.id], rp = CAST.rp;
  $('#rdev').textContent = 'Casting to ' + CAST.dev;
  $('#rname').textContent = c ? flag(c) + ' ' + c.n : 'Nothing playing yet';
  const g = c && guideFor(c), now = g?.find(p => p[0] <= Date.now() && p[1] > Date.now()), nxt = g?.find(p => p[0] > Date.now());
  $('#rnow').textContent = now ? `Now: ${now[2]} (until ${hm(now[1])})${nxt ? ` · Next: ${nxt[2]}` : ''}` : '';
  const l = $('#rlogo'); l.hidden = !c?.l; if (c?.l) l.src = c.l;
  if (rp) { $('#rplay').textContent = rp.isPaused ? '▶' : '❚❚'; $('#rmute').textContent = rp.isMuted ? '🔇' : '🔈';
    $('#rvol').textContent = Math.round((rp.volumeLevel ?? 1) * 100) + '%';
    if (c && rp.playerState === 'PLAYING') $('#rstat').textContent = 'Playing on ' + CAST.dev; else if (rp.playerState === 'BUFFERING') $('#rstat').textContent = 'Loading on ' + CAST.dev + '…'; }
  $('#rbname').textContent = c ? c.n : CAST.dev;
  $('#rlist').innerHTML = CAST.list.length > 1 ? CAST.list.slice(0, 40).map(i => byId[i]).filter(Boolean).map(x => `<button class="rch${x.i === CAST.id ? ' on' : ''}" data-rch="${esc(x.i)}">${x.l ? `<img src="${esc(x.l)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<span>${esc(x.n)}</span></button>`).join('') : '';
}
const vol = d => { const rp = CAST.rp; if (!rp) return; rp.volumeLevel = Math.min(1, Math.max(0, Math.round(((rp.volumeLevel ?? 1) + d) * 20) / 20)); CAST.rc.setVolumeLevel(); };
$('#rplay').onclick = () => CAST.rc?.playOrPause(); $('#rmute').onclick = () => CAST.rc?.muteOrUnmute();
$('#rvup').onclick = () => vol(.05); $('#rvdn').onclick = () => vol(-.05);
$('#rnext').onclick = () => castStep(1); $('#rprev').onclick = () => castStep(-1);
$('#rstop').onclick = () => { cast.framework.CastContext.getInstance().endCurrentSession(true); };
$('#rmin').onclick = () => { $('#remote').classList.add('hide'); $('#rbar').classList.remove('hide'); };
$('#rbopen').onclick = openRemote;
$('#rlist').addEventListener('click', e => { const b = e.target.closest('[data-rch]'); if (b) castPlay(b.dataset.rch, CAST.list); });
if (Device.can.googleCast && store.get('casting')) castInit().catch(() => {});   // rejoin a session that was running when the page was last open
// Background tabs: stop previews (they cost CPU, battery and data); keep the screen-on lock only while visible.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stopHero(); stopHover(); stopMini(); }
  else { if (!$('#hero').classList.contains('hide') && hero.r && $('#player').classList.contains('hide')) hero(hero.r); if (!$('#pv').paused) wakeOn(); }
});

/* ---------- start ---------- */
load().then(() => {
  $('#load').remove();
  const ps = profiles(), last = ps.find(p => p.id === store.get('last'));
  if (!ps.length) { const p = { id: 'me', n: 'You' }; store.set('profiles', [p]); usePro(p); }
  else if (last && location.hash.startsWith('#watch-')) usePro(last);
  else showWho();
}).catch(err => { $('#lmsg').textContent = 'Could not load the channel list (' + err.message + '). Open this page from a web server, not as a file.'; });
}

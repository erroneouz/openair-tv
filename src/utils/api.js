/* api.js: network calls copied from app.js, made self-contained.
   The names below are its own copies of what app.js holds; they are filled in by the calls. */
const $ = s => (typeof document !== 'undefined' && document.querySelector(s)) || {};   // page element, or a stand-in when it is missing
const D = (typeof Device !== 'undefined' && Device.plan) || { preferNative: false };   // device plan when device.js is loaded
let CAT, byId = {}, ctyBy = {}, catBy = {}, autoHome = '', GIDX = null, gidxFail = 0;
const GUIDE = {};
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

async function reach(url) {
  const go = mode => { const ac = new AbortController(), t = setTimeout(() => ac.abort(), 5000); return fetch(url, { mode, cache: 'no-store', signal: ac.signal }).finally(() => clearTimeout(t)); };
  try { return (await go('cors')).ok; }
  catch { if (!D.preferNative) return false; try { await go('no-cors'); return true; } catch { return false; } }   // native players do not need cross-site permission
}

/* ---------- TV guide data (built daily into data/guide/CC.json) ---------- */
async function loadGuide(cc) {
  try {
    if (!GIDX) { if (Date.now() - gidxFail < 5 * 6e4) return null; gidxFail = Date.now(); const r = await fetch('data/guide/index.json?d=' + new Date().toDateString().replace(/ /g, '')); if (!r.ok) return null; GIDX = await r.json(); gidxFail = 0; }
    if (!cc || !GIDX[cc] || (GUIDE[cc] && Date.now() - GUIDE[cc].got < 30 * 6e4)) return GUIDE[cc] || null;
    const g = await (await fetch(`data/guide/${cc}.json?h=${Math.floor(Date.now() / 36e5)}`)).json();
    g.got = Date.now(); GUIDE[cc] = g; return g;
  } catch { return null; }
}


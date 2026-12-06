/* OpenAir recommendation engine: runs entirely in the viewer's browser, per profile.
   Signals (stored in localStorage under the profile):
     plays[id] = {n: times started, s: seconds watched, t: last watched (ms)}
     rate[id]  = +1 (thumbs up) | -1 (thumbs down)
     fail[id]  = number of times no stream would play
     list      = My List ids
   Model: each watched/rated channel adds weight to its country and its categories.
     weight = (log2(1 + minutes) + 0.5 * starts) * exp(-days / 14) + 3 * rating
   A candidate's score = 1.2 * category affinity + 1.0 * country affinity (both scaled 0..1)
     + 0.35 * home-country boost + 0.25 * quality prior + 0.15 * daily exploration noise
     - 0.6 * fails - 0.5 if watched in the last 6 h (for "picks", so new things surface).
   Diversity: greedy re-rank, at most 3 per country and 4 per category in each group of 12.
   Cold start (nothing watched): home country (from the browser language) + quality prior. */
const Reco = (() => {
  const DAY = 864e5;
  const hash = s => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };
  const quality = c => { const q = parseInt(c.s[0][1]) || 0; return (c.s[0][0].startsWith('https') ? .5 : 0) + (q >= 720 ? .3 : q >= 480 ? .15 : 0) + (c.s[0][2] ? 0 : .1) + Math.min(c.s.length, 4) * .025; };

  function weights(st, byId) {
    const cty = {}, cat = {}, now = Date.now();
    const add = (c, w) => { if (!c) return; cty[c.c] = (cty[c.c] || 0) + w; for (const g of c.g) cat[g] = (cat[g] || 0) + w; };
    for (const [id, p] of Object.entries(st.plays)) add(byId[id], (Math.log2(1 + p.s / 60) + .5 * p.n) * Math.exp(-(now - p.t) / DAY / 14));
    for (const [id, r] of Object.entries(st.rate)) add(byId[id], 3 * r);
    const norm = o => { const m = Math.max(1e-9, ...Object.values(o).map(Math.abs)); for (const k in o) o[k] /= m; return o; };
    return { cty: norm(cty), cat: norm(cat) };
  }

  function score(c, w, st, home, mode) {
    let s = 0, why = '';
    const ca = Math.max(0, ...c.g.map(g => w.cat[g] || 0)), co = w.cty[c.c] || 0;
    s += 1.2 * ca + 1.0 * co + (c.c === home ? .35 : 0) + .25 * quality(c) + .15 * hash(c.i + new Date().toDateString());
    s -= .6 * (st.fail[c.i] || 0);
    if (st.rate[c.i] === -1) s -= 5;
    const p = st.plays[c.i];
    if (mode === 'picks' && p && Date.now() - p.t < 6 * 36e5) s -= .5;
    if (ca >= co && ca > .2) why = 'cat'; else if (co > .2) why = 'cty'; else if (c.c === home) why = 'home';
    return { s, why };
  }

  function diversify(list, n) {
    const out = [], cc = {}, gc = {};
    for (const x of list) {
      const block = Math.floor(out.length / 12), kc = block + ':' + x.c.c, kg = block + ':' + (x.c.g[0] || '-');
      if ((cc[kc] || 0) >= 3 || (gc[kg] || 0) >= 4) continue;
      cc[kc] = (cc[kc] || 0) + 1; gc[kg] = (gc[kg] || 0) + 1; out.push(x);
      if (out.length >= n) break;
    }
    return out.length < n ? out.concat(list.filter(x => !out.includes(x)).slice(0, n - out.length)) : out;
  }

  // Ranked list of {c, s, why} over the candidates.
  function rank(cands, st, byId, home, mode = 'picks', n = 40) {
    const w = weights(st, byId);
    const r = cands.filter(c => (st.fail[c.i] || 0) < 2).map(c => ({ c, ...score(c, w, st, home, mode) })).sort((a, b) => b.s - a.s);
    return mode === 'picks' ? diversify(r, n) : r.slice(0, n);
  }

  // The channel the profile watched most recently, for "Because you watched".
  function lastSeed(st, byId) {
    const e = Object.entries(st.plays).filter(([id, p]) => byId[id] && p.s > 60).sort((a, b) => b[1].t - a[1].t)[0];
    return e ? byId[e[0]] : null;
  }

  // Channels like the seed: same categories weigh most, same country next, the rest by quality.
  // A channel is hidden from rows once it failed twice or got a thumbs down.
  const hidden = (c, st) => (st.fail[c.i] || 0) >= 2 || st.rate[c.i] === -1;

  function similar(seed, all, st, n = 30) {
    return all.filter(c => c.i !== seed.i && !hidden(c, st))
      .map(c => ({ c, s: c.g.filter(g => seed.g.includes(g)).length * 2 + (c.c === seed.c ? 1.5 : 0) + quality(c) + .1 * hash(c.i) }))
      .filter(x => x.s > 1.6).sort((a, b) => b.s - a.s).slice(0, n).map(x => x.c);
  }

  function topAffinities(st, byId) { const w = weights(st, byId); const top = o => Object.entries(o).filter(e => e[1] > .15).sort((a, b) => b[1] - a[1]).map(e => e[0]); return { cty: top(w.cty), cat: top(w.cat) }; }

  return { rank, similar, lastSeed, quality, topAffinities, hidden };
})();

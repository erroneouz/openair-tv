"""Build data/catalog.json from the iptv-org API (https://github.com/iptv-org/api).
Usage: python3 -I tools/build_data.py SRC_DIR   (SRC_DIR holds channels/streams/countries/categories/logos/feeds .json)
Keeps channels that have at least one stream, are not NSFW and not closed. Streams that need a custom
User-Agent or Referrer are dropped (a browser cannot set those headers)."""
import json, sys, os
src = sys.argv[1]
L = lambda f: json.load(open(os.path.join(src, f + '.json'), encoding='utf-8'))
ch, st, co, ca, lo, fe = L('channels'), L('streams'), L('countries'), L('categories'), L('logos'), L('feeds')
# languages per channel: its main feed's languages, else every feed's, else the country's
langs, allf = {}, {}
for f in fe:
    (langs if f.get('is_main') else allf).setdefault(f['channel'], []).extend(f.get('languages') or [])
clang = {x['code']: x.get('languages') or [] for x in co}
streams = {}
for s in st:
    if not s.get('channel') or s.get('user_agent') or s.get('referrer'): continue
    streams.setdefault(s['channel'], []).append([s['url'], s.get('quality') or '', 1 if 'Not 24/7' in (s.get('labels') or []) else 0])
logo = {}
for l in lo:
    if l.get('feed') is None and l['channel'] not in logo: logo[l['channel']] = l['url']
out = []
for c in ch:
    if c.get('is_nsfw') or c.get('closed') or c['id'] not in streams: continue
    ss = sorted(streams[c['id']], key=lambda x: (not x[0].startswith('https'), x[2], -int((x[1] or '0p').rstrip('pi') or 0)))
    out.append({'i': c['id'], 'n': c['name'], 'c': c.get('country') or '', 'g': c.get('categories') or [],
                'la': sorted(set(langs.get(c['id']) or allf.get(c['id']) or clang.get(c.get('country'), []))), 'l': logo.get(c['id'], ''), 'w': w if (w := c.get('website') or '').lower().startswith(('http://', 'https://')) else '', 's': ss[:4]})
# Second public playlist (SRC_DIR/extra.m3u8, optional): add channels the list above does not have.
# Known = same stream address, same channel id or same name. Video-site links are skipped (the player cannot play them).
xp = os.path.join(src, 'extra.m3u8')
if os.path.exists(xp):
    import re
    norm = lambda s: re.sub(r'[^a-z0-9]', '', s.lower())
    known_u = {s[0].strip() for o in out for s in o['s']}
    known_i = {o['i'].lower() for o in out}
    known_n = {norm(o['n']) for o in out}
    cname = {norm(x['name']): x['code'] for x in co}
    codes = {x['code'] for x in co}
    add, inf, added, skipped = {}, None, 0, 0
    for line in open(xp, encoding='utf-8', errors='ignore').read().splitlines():
        if line.startswith('#EXTINF'): inf = line; continue
        if not line.strip() or line.startswith('#') or not inf: continue
        u, a, inf = line.strip(), inf, None
        attr = lambda k: (re.search(k + r'="([^"]*)"', a) or [None, ''])[1].strip()
        name = re.sub(r'[ⒼⓈⓎ]', '', a.rsplit(',', 1)[-1]).strip()
        base = re.sub(r'\s*[\(\[].*', '', name).strip() or name
        tid = attr('tvg-id').split('@')[0]
        if u in known_u or (tid and tid.lower() in known_i) or norm(base) in known_n: continue
        if not u.lower().startswith(('http://', 'https://')) or re.search(r'youtube\.com|youtu\.be', u): skipped += 1; continue
        grp = attr('group-title'); cc = attr('tvg-country').upper()[:2]
        cc = cc if cc in codes else cname.get(norm(re.sub(r'^vod\s+', '', grp.split('/')[-1], flags=re.I)), '')
        key = tid.lower() or 'x-' + norm(base)
        if key in add: add[key]['s'].append([u, '', 0]); continue
        add[key] = {'i': tid or 'x-' + norm(base), 'n': base, 'c': cc, 'g': ['movies'] if grp.lower().startswith('vod') else [],
                    'la': sorted(set(clang.get(cc, []))), 'l': attr('tvg-logo'), 'w': '', 's': [[u, '', 0]]}
        known_u.add(u)
    for o in add.values(): o['s'] = o['s'][:4]; out.append(o); added += 1
    print(f"second playlist: added {added} channels, skipped {skipped} video-site links")
# first-seen dates: data/first_seen.json (id -> date). With no earlier file every channel is a baseline
# (no "new" flood on the first run). Channels first seen within 30 days carry "a" (added) for the "New" row.
today = __import__('datetime').date.today().isoformat()
fp = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'first_seen.json')
seen = json.load(open(fp)) if os.path.exists(fp) else None
base = seen is None; seen = seen or {}
for o in out:
    seen.setdefault(o['i'], '2000-01-01' if base else today)
    if seen[o['i']] >= (__import__('datetime').date.today() - __import__('datetime').timedelta(days=30)).isoformat(): o['a'] = seen[o['i']]
json.dump(seen, open(fp, 'w'), separators=(',', ':'), sort_keys=True)
used = {o['c'] for o in out}
cat = {'built': __import__('datetime').date.today().isoformat(),
       'countries': [{'c': x['code'], 'n': x['name'], 'f': x['flag'], 'l': x['languages']} for x in co if x['code'] in used],
       'categories': [{'i': x['id'], 'n': x['name']} for x in ca],
       'channels': out}
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'catalog.json')
json.dump(cat, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
https = sum(1 for o in out if o['s'][0][0].startswith('https'))
print(f"channels {len(out)} (https first stream {https}) countries {len(cat['countries'])} bytes {os.path.getsize(dst)}")

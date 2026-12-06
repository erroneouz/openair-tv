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

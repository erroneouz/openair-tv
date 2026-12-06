"""Build data/guide/<CC>.json (TV guide, now .. +HOURS) from epgshare01.online country XMLTV files.
Usage: python3 -I tools/build_guide.py [CC ...]   (default: every country file that exists upstream)
Matching: an XMLTV channel is joined to a catalog channel of the same country by normalised name
(display-name or id without its country suffix). Output per country: {"built", "ch": {catalog_id: [[start_ms, stop_ms, title, desc], ...]}}."""
import gzip, json, os, re, sys, time, unicodedata, urllib.request, xml.etree.ElementTree as ET
from datetime import datetime
HOURS = 30
BUDGET = int(os.environ.get('GUIDE_BUDGET', '0')) or 10 ** 9   # seconds; stop starting new countries after this
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
BASE = 'https://epgshare01.online/epgshare01/'
get = lambda u, t: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0 (OpenAirTV guide builder)'}), timeout=t).read()
cat = json.load(open(os.path.join(ROOT, 'data', 'catalog.json'), encoding='utf-8'))
CMAP = {'UK': 'UK', 'GB': 'UK'}
def norm(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    s = re.sub(r'\((.*?)\)', ' ', s); s = re.sub(r'\b(hd|sd|fhd|uhd|4k|tv|channel|east|west)\b', ' ', s)
    return re.sub(r'[^a-z0-9]', '', s)
def when(t):
    m = re.match(r'\s*(\d{14})\s*([+-]\d{4})?', t or '')
    return int(datetime.strptime(m.group(1) + (m.group(2) or '+0000'), '%Y%m%d%H%M%S%z').timestamp() * 1000)
def dump(obj, path):
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f: json.dump(obj, f, ensure_ascii=False, separators=(',', ':'))
    os.replace(tmp, path)
def files():
    html = get(BASE, 60).decode('utf-8', 'ignore')
    return sorted(set(re.findall(r'epg_ripper_([A-Z]{2})(\d)\.xml\.gz', html)))
def build(cc, srcs):
    chans = [c for c in cat['channels'] if c['c'] == cc]
    if not chans: return None
    by = {}
    for c in chans:
        k = norm(c['n'])
        if len(k) >= 2: by.setdefault(k, c['i'])
    now = time.time() * 1000; end = now + HOURS * 36e5; idmap = {}; taken = set(); out = {}
    for pre, n in srcs:
        url = f'{BASE}epg_ripper_{pre}{n}.xml.gz'
        try: data = gzip.decompress(get(url, 120))
        except Exception as e: print(cc, n, 'skip', e); continue
        for ev, el in ET.iterparse(__import__('io').BytesIO(data)):
            if el.tag == 'channel':
                xid = el.get('id', ''); names = [x.text or '' for x in el.findall('display-name')] + [re.sub(r'\.[a-z]{2,3}$', '', xid).replace('.', ' ')]
                for nm in names:
                    k = norm(nm)
                    if k in by and by[k] not in taken: idmap[xid] = by[k]; taken.add(by[k]); break
                el.clear()
            elif el.tag == 'programme':
                cid = idmap.get(el.get('channel'))
                if cid:
                    try: a, b = when(el.get('start')), when(el.get('stop'))
                    except Exception: a = b = 0
                    if b > now and a < end:
                        out.setdefault(cid, []).append([a, b, (el.findtext('title') or '').strip()[:120], (el.findtext('desc') or '').strip()[:240]])
                el.clear()
    for v in out.values(): v.sort()
    return out
if __name__ == '__main__':
    want = set(a.upper() for a in sys.argv[1:])
    groups = {}
    for pre, n in files():
        cc = CMAP.get(pre, pre)
        if not want or cc in want: groups.setdefault(cc, []).append((pre, n))
    gd = os.path.join(ROOT, 'data', 'guide'); os.makedirs(gd, exist_ok=True)
    ip = os.path.join(gd, 'index.json'); index = json.load(open(ip)) if os.path.exists(ip) else {}
    t0 = time.time()
    for cc, srcs in sorted(groups.items()):
        if time.time() - t0 > BUDGET: print('time budget reached, stopping before', cc); break
        g = build(cc, srcs)
        if not g: continue
        dump({'built': int(time.time() * 1000), 'ch': g}, os.path.join(gd, cc + '.json'))
        index[cc] = len(g); dump(index, ip); print(cc, 'channels with guide', len(g))

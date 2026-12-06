"""Build data/sports.json: today's and tomorrow's games (US Eastern dates) for the home-page headlines.
Usage: python3 -I tools/build_sports.py
Runs in the daily build, so viewers' browsers never contact the schedule source. Per game:
{"lg": league key, "t": start ms, "a"/"h": {"n": name, "ab": abbreviation, "c": hex colour}, "tv": [networks], "v": venue}."""
import json, os, urllib.request
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
LEAGUES = {  # key: (path, display name)
    'nfl': ('football/nfl', 'NFL'), 'cfb': ('football/college-football', 'College football'),
    'nba': ('basketball/nba', 'NBA'), 'wnba': ('basketball/wnba', 'WNBA'), 'nhl': ('hockey/nhl', 'NHL'),
    'mlb': ('baseball/mlb', 'MLB'), 'epl': ('soccer/eng.1', 'Premier League'), 'mls': ('soccer/usa.1', 'MLS'),
    'ucl': ('soccer/uefa.champions', 'Champions League'), 'cbb': ('basketball/mens-college-basketball', 'College basketball'),
}
URL = 'https://site.api.espn.com/apis/site/v2/sports/{}/scoreboard?dates={}&limit=200'
get = lambda u: json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=30))
def team(c):
    t = c.get('team') or {}
    return {'n': t.get('displayName') or t.get('name') or '?', 'ab': t.get('abbreviation') or '', 'c': (t.get('color') or '444444')[:6]}
today = datetime.now(ZoneInfo('America/New_York')).date()
games = []
for key, (path, _) in LEAGUES.items():
    for d in (today, today + timedelta(days=1)):
        try: data = get(URL.format(path, d.strftime('%Y%m%d')))
        except Exception as e: print(key, d, 'skip', e); continue
        for e in data.get('events', []):
            comp = (e.get('competitions') or [{}])[0]; cs = comp.get('competitors') or []
            home = next((c for c in cs if c.get('homeAway') == 'home'), None); away = next((c for c in cs if c.get('homeAway') == 'away'), None)
            if not home or not away: continue
            t = int(datetime.fromisoformat(e['date'].replace('Z', '+00:00')).timestamp() * 1000)
            tv = []
            for b in comp.get('broadcasts') or []:
                for n in b.get('names') or []:
                    if n not in tv: tv.append(n)
            games.append({'id': e.get('id'), 'lg': key, 't': t, 'a': team(away), 'h': team(home), 'tv': tv[:4],
                          'v': ((comp.get('venue') or {}).get('fullName') or '')[:60], 'note': ((comp.get('notes') or [{}])[0].get('headline') or '')[:60]})
games = list({g['lg'] + str(g['id']): g for g in games}.values()); games.sort(key=lambda g: (g['t'], g['lg']))
out = {'built': int(datetime.now(timezone.utc).timestamp() * 1000), 'leagues': {k: v[1] for k, v in LEAGUES.items()}, 'games': games}
dst = os.path.join(ROOT, 'data', 'sports.json'); tmp = dst + '.tmp'
with open(tmp, 'w', encoding='utf-8') as f: json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
os.replace(tmp, dst)
print('games', len(games), {k: sum(g['lg'] == k for g in games) for k in LEAGUES})

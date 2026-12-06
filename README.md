# OpenAir TV

A free-to-air live TV browser for the public channel list of [iptv-org/iptv](https://github.com/iptv-org/iptv).
Static site: `index.html`, `app.js`, `reco.js`, `data/catalog.json`. No server code, no accounts, no tracking.

- Profiles ("Who's watching?"), billboard with a live muted preview, rows, country and category browsing, search, My List, share links (`#watch-<channel id>`).
- Recommendations are computed in the viewer's browser (`reco.js`, explained at the top of the file). Nothing leaves the device.
- Player: hls.js; falls back through up to 4 streams per channel; channels that fail twice are hidden for that profile.

Run locally: `python3 -m http.server 8000` in this folder, open http://localhost:8000.
Refresh the channel list: download `channels streams countries categories logos` .json from https://iptv-org.github.io/api/ into a folder, then `python3 -I tools/build_data.py FOLDER`.

Notes: streams are third-party and go offline often. On an https host, plain-http streams are blocked by the browser and skipped.
The channel data comes from iptv-org (Unlicense); this project hosts no video.

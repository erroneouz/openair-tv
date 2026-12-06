/* Device profile, worked out before anything else loads, so the app can run lean on weak devices
   and switch on what each device is good at (TV remotes, AirPlay/Cast, picture-in-picture, ...).
   Device.type  'phone' | 'tablet' | 'desktop' | 'tv'      Device.os, Device.browser
   Device.tier  'low' | 'mid' | 'high'  (memory, CPU cores, network, data saver)
   Device.can   feature flags            Device.plan  what the app should do on this device
   A per-device override (Settings → This device) is kept in localStorage 'oa.device'. */
const Device = (() => {
  const ua = navigator.userAgent, uad = navigator.userAgentData, mq = q => matchMedia(q).matches;
  let ov = {}; try { ov = JSON.parse(localStorage.getItem('oa.device')) || {}; } catch {}

  const isTV = /SmartTV|SMART-TV|Tizen|Web0S|webOS|NetCast|HbbTV|BRAVIA|AFT[A-Z0-9]|Android TV|GoogleTV|CrKey|Roku|Viera|AQUOS|PhilipsTV|VIDAA|Xbox|PlayStation|Nintendo/i.test(ua);
  const iPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const mobile = uad?.mobile ?? /Mobi|iPhone|iPod|Android.+Mobile/i.test(ua);
  const coarse = mq('(pointer:coarse)'), hover = mq('(hover:hover)'), short = Math.min(screen.width, screen.height);
  const detected = isTV ? 'tv' : mobile && short < 600 ? 'phone' : iPad || /Android|Tablet/i.test(ua) || (coarse && !hover) ? 'tablet' : 'desktop';
  const type = ['phone', 'tablet', 'desktop', 'tv'].includes(ov.type) ? ov.type : detected;

  const os = /iPhone|iPad|iPod/.test(ua) || iPad ? 'iOS' : /Android/.test(ua) ? 'Android' : /Tizen/.test(ua) ? 'Tizen' : /Web0S|webOS/.test(ua) ? 'webOS'
    : /CrOS/.test(ua) ? 'ChromeOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Other';
  let browser = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox|FxiOS/.test(ua) ? 'Firefox'
    : /OPR\//.test(ua) ? 'Opera' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Browser';

  if (os === 'Tizen' || os === 'webOS') browser = 'TV browser';
  const v = document.createElement('video'), net = navigator.connection || {};
  const can = {
    nativeHls: !!v.canPlayType('application/vnd.apple.mpegurl'),
    mse: !!(window.MediaSource || window.ManagedMediaSource),
    pip: !!(document.pictureInPictureEnabled || v.webkitSupportsPresentationMode),
    airplay: !!window.WebKitPlaybackTargetAvailabilityEvent,
    // Google Cast sender: Chrome on Android, computers and Chromebooks (not iOS, not in-app web views, not on the TV itself)
    googleCast: /Chrome/.test(ua) && !/Edg\/|OPR\/|SamsungBrowser|CriOS|; wv\)/.test(ua) && !isTV,
    wakeLock: 'wakeLock' in navigator,
    share: !!navigator.share,
    mediaSession: 'mediaSession' in navigator,
    orientationLock: !!screen.orientation?.lock,
    fullscreen: !!(document.fullscreenEnabled || document.webkitFullscreenEnabled || v.webkitEnterFullscreen),
    vibrate: !!navigator.vibrate,
    touch: navigator.maxTouchPoints > 0,
    hover
  };

  const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory;   // deviceMemory: Chromium only
  const slowNet = /(^|-)2g$/.test(net.effectiveType || '') || (net.downlink && net.downlink < 1.5);
  const saveData = ov.saver === 'on' ? true : ov.saver === 'off' ? false : !!net.saveData || slowNet;
  const tier = (mem && mem <= 2) || cores <= 2 || saveData || (type === 'tv' && !(mem >= 4)) ? 'low'
    : (mem ?? 4) >= 8 && cores >= 8 && !slowNet ? 'high' : 'mid';
  const reduced = mq('(prefers-reduced-motion:reduce)');

  // Safari/iOS and TV browsers play HLS natively (less CPU and battery, AirPlay works); hls.js elsewhere.
  const preferNative = can.nativeHls && (os === 'iOS' || browser === 'Safari' || type === 'tv' || !can.mse);
  const low = tier === 'low';
  const plan = {
    hoverPreview: hover && type === 'desktop' && !low,
    heroVideo: !low,
    infoPreview: !saveData,
    preferNative,
    rowN: low ? 16 : 30,                 // tiles per row
    catRows: low ? 4 : 9, ctyRows: low ? 3 : 6,
    guideN: low ? 80 : tier === 'mid' ? 160 : 250,  // channels drawn in the TV guide
    spatialNav: type === 'tv',
    hls: {
      enableWorker: cores > 1, lowLatencyMode: !low, capLevelToPlayerSize: true,
      maxBufferLength: low ? 10 : tier === 'mid' ? 20 : 30, backBufferLength: low ? 10 : 30,
      startLevel: saveData ? 0 : -1, manifestLoadingMaxRetry: 1, levelLoadingMaxRetry: 1,
      ...(net.downlink ? { abrEwmaDefaultEstimate: net.downlink * 1e6 } : {})
    }
  };

  // hls.js (~400 KB) is only downloaded on devices that need it.
  const hlsReady = preferNative || !can.mse ? Promise.resolve(null) : new Promise(res => {
    const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js'; s.async = true;
    s.onload = () => res(window.Hls); s.onerror = () => res(null); document.head.appendChild(s);
  });

  const cl = document.documentElement.classList;
  cl.add('dev-' + type, 'tier-' + tier); if (saveData) cl.add('saver'); if (reduced) cl.add('reduced');

  return { type, detected, os, browser, tier, saveData, slowNet, cores, mem, can, plan, hlsReady, override: ov,
    label: `${{ phone: 'Phone', tablet: 'Tablet', desktop: 'Computer', tv: 'TV' }[type]} · ${os} · ${browser}`,
    setOverride(o) { try { localStorage.setItem('oa.device', JSON.stringify(o)); } catch {} location.reload(); } };
})();

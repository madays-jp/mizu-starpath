/* =====================================================================
   bgm.js — 『ことし何％』 BGM (2026-12-16)
   ---------------------------------------------------------------------
   This title shipped with no audio at all. One original track was
   composed for it: "いちねんのしずく" — calm piano lead + soft strings,
   F major, 80 BPM, 24.000 s seamless loop (audio/bgm-year.mp3, 96k
   embed; composition sources live in ~/workspace/year-bgm/).
   This file is the minimal audio foundation for the title: BGM only,
   no SE layer is added.

   Playback follows the house NativeAudio bridge pattern (putter golf /
   grid / tsubo):
     - Native (Capacitor @capacitor-community/native-audio): preload at
       script load and start immediately — the plugin is not gesture
       gated, so the BGM starts the moment the app opens, and it plays
       even in the iPhone silent mode.
     - Android fix (2026-12-14 rule): the Android plugin's loop() only
       sets looping and never starts playback, so on Android play() is
       called right after loop().
     - Web fallback (browser trial): HTMLAudio loop, started on the
       first pointer tap because of the browser autoplay policy.
   The single screen never changes, so the track simply plays from
   launch, pauses while the document is hidden, and resumes on return.
   Exposes window.YearBGM { active, nativeActive, webPlaying, state }
   for verification probes.
   ===================================================================== */
(function (global) {
  'use strict';

  var ASSET_ID = 'bgm-year';
  var FILE = 'audio/bgm-year.mp3';
  var VOLUME = 0.55;

  var plugin = null, ready = false, failed = false, playing = false, started = false;
  var webAudio = null, webStarted = false;

  function plug() {
    try {
      var C = global.Capacitor;
      if (C && C.Plugins && C.Plugins.NativeAudio) return C.Plugins.NativeAudio;
    } catch (e) {}
    return null;
  }
  function isAndroid() {
    try {
      var C = global.Capacitor;
      return !!(C && C.getPlatform && C.getPlatform() === 'android');
    } catch (e) { return false; }
  }
  function call(method, opts) {
    try {
      var p = plugin[method](opts || { assetId: ASSET_ID });
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }
  function setVol() { call('setVolume', { assetId: ASSET_ID, volume: VOLUME }); }

  /* Native start: loop() (+ play() on Android — see header). Guarded so
     repeated syncs never restart or double-start the track. */
  function startNative() {
    if (!plugin || !ready || failed || started) return;
    started = true; playing = true;
    call('loop');
    if (isAndroid()) call('play');
    setVol();
  }
  function pauseNative() {
    if (!plugin || !ready || failed || !playing) return;
    playing = false;
    call('pause');
  }
  function resumeNative() {
    if (!plugin || !ready || failed) return;
    if (!started) { startNative(); return; }
    if (playing) return;
    playing = true;
    call('resume');
    setVol();
  }
  function syncNative() {
    if (!plugin || !ready || failed) return;
    if (document.hidden) pauseNative(); else resumeNative();
  }

  /* ---------- web fallback: HTMLAudio, first tap starts it ---------- */
  function startWeb() {
    if (webStarted) return;
    try {
      if (!webAudio) {
        webAudio = new Audio(FILE);
        webAudio.loop = true;
        webAudio.volume = VOLUME;
        webAudio.preload = 'auto';
      }
      var p = webAudio.play();
      if (p && p.then) p.then(function () { webStarted = true; }, function () {});
      else webStarted = true;
    } catch (e) {}
  }
  function syncWeb() {
    if (!webAudio) return;
    if (document.hidden) { try { webAudio.pause(); } catch (e) {} }
    else if (webStarted) { try { webAudio.play(); } catch (e) {} }
  }

  document.addEventListener('visibilitychange', function () {
    if (plugin) syncNative(); else syncWeb();
  });
  global.addEventListener('pageshow', function () {
    if (plugin) syncNative();
  });

  plugin = plug();
  if (plugin) {
    var base = { assetId: ASSET_ID, audioChannelNum: 1, isUrl: false, volume: VOLUME };
    var withDir = Object.assign({}, base, { assetPath: 'public/' + FILE });
    var bare = Object.assign({}, base, { assetPath: FILE });
    plugin.preload(withDir).catch(function () { return plugin.preload(bare); })
      .then(function () {
        ready = true;
        syncNative(); /* starts at launch, no gesture needed */
      })
      .catch(function () {
        failed = true; ready = false; plugin = null;
        /* native preload failed: fall back to the web path */
        document.addEventListener('pointerdown', startWeb, { once: false });
      });
  } else {
    /* plain web: autoplay policy requires a gesture */
    document.addEventListener('pointerdown', startWeb, { once: false });
  }

  global.YearBGM = {
    active: function () { return (ready && playing) || webStarted; },
    nativeActive: function () { return !!plugin && ready && !failed; },
    webPlaying: function () {
      return !!(webAudio && webStarted && !webAudio.paused);
    },
    webTime: function () { return webAudio ? webAudio.currentTime : -1; },
    state: function () {
      return { ready: ready, failed: failed, playing: playing, started: started, webStarted: webStarted };
    }
  };
})(window);

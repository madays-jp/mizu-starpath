/* =====================================================================
   juice.js — ミズーシリーズ共通「気持ちよさキット」レベル1
   ---------------------------------------------------------------------
   依存なし（フレームワーク非依存）。各タイトルの www にこのファイルと
   audio/juice-*.wav を置き、<script src="juice.js"></script> を読み込む
   だけで使える。

   提供するもの:
     Juice.play('tap'|'pop'|'fail'|'fanfare'|'sparkle'|'coin')
       効果音。Capacitor NativeAudio があればそれを使い（消音モードでも
       鳴る経路）、無ければ Web Audio にフォールバックする。
       だるまさんがころんだで実証済みの方式。
     Juice.vibrate('success'|'fail'|'clear') または Juice.vibrate([..])
       成功=短く1回 / 失敗=弱く2回 / クリア=リズム打ち。
       未対応環境では無音で素通りする。
     Juice.pressifyAll('button', { soundExcept: '#tray button' })
       ボタン押下で沈み（scale）＋タップ音。イベント委譲なので
       後から生成されるボタンにも効く。
     Juice.shake(el)            小さな画面反応（壁ぶつかり等）
     Juice.sparkle(x, y)        座標に小さなキラキラ（はまった瞬間等）
     Juice.sparkleOn(el)        要素の中心にキラキラ

   設定: Juice.init({ base: 'audio/', volume: 0.9,
                      canPlay: function () { return !muted; } })
   ===================================================================== */
(function (global) {
  'use strict';

  var SOUND_FILES = {
    tap: 'juice-tap.wav',
    pop: 'juice-pop.wav',
    fail: 'juice-fail.wav',
    fanfare: 'juice-fanfare.wav',
    sparkle: 'juice-sparkle.wav',
    coin: 'juice-coin.wav'
  };
  var VIB_PATTERNS = {
    success: [35],
    fail: [25, 50, 25],
    clear: [45, 60, 45, 60, 90]
  };

  var cfg = { base: 'audio/', volume: 0.9, canPlay: null, pressSound: 'tap' };
  var inited = false;

  /* ---------------- style ---------------- */
  var styleDone = false;
  function injectStyle() {
    if (styleDone) return;
    styleDone = true;
    var css = [
      '.juice-pressable{transition:transform .07s ease-out !important;}',
      '.juice-pressing{transform:scale(.93) !important;}',
      '@keyframes juice-shake-kf{0%,100%{transform:translateX(0)}25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}',
      '.juice-shake{animation:juice-shake-kf .16s ease-in-out 2;}',
      '.juice-sparkles{position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:99990;}',
      '.juice-sparkles .juice-flash{position:absolute;left:-26px;top:-26px;width:52px;height:52px;border-radius:50%;',
      'background:radial-gradient(circle,rgba(255,236,160,.95) 0%,rgba(255,205,64,.55) 45%,rgba(255,205,64,0) 72%);',
      'animation:juice-flash-kf .45s ease-out forwards;}',
      '@keyframes juice-flash-kf{from{transform:scale(.35);opacity:1}to{transform:scale(1.25);opacity:0}}',
      '.juice-sparkles .juice-star{position:absolute;left:-7px;top:-7px;width:14px;height:14px;background:#ffd83d;',
      'clip-path:polygon(50% 0,63% 37%,100% 50%,63% 63%,50% 100%,37% 63%,0 50%,37% 37%);',
      'filter:drop-shadow(0 0 4px rgba(255,190,40,.9));animation:juice-star-kf .55s ease-out forwards;}',
      '@keyframes juice-star-kf{from{transform:translate(0,0) scale(.4) rotate(0deg);opacity:1}',
      'to{transform:translate(var(--dx),var(--dy)) scale(1.05) rotate(80deg);opacity:0}}',
      '@media (prefers-reduced-motion: reduce){.juice-shake{animation:none}.juice-sparkles{display:none}}'
    ].join('\n');
    var st = document.createElement('style');
    st.id = 'juice-kit-style';
    st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }

  /* ---------------- sound: NativeAudio path ---------------- */
  function nativePlugin() {
    try {
      var C = global.Capacitor;
      if (C && C.Plugins && C.Plugins.NativeAudio) return C.Plugins.NativeAudio;
    } catch (e) {}
    return null;
  }
  var plugin = null;
  var nativeReady = {};   // name -> true once preloaded
  var nativeFailed = {};  // name -> true (fall back to Web Audio)

  function nativePreloadAll() {
    plugin = nativePlugin();
    if (!plugin) return;
    Object.keys(SOUND_FILES).forEach(function (name) {
      var id = 'juice-' + name;
      var base = { assetId: id, isUrl: false, volume: cfg.volume };
      var withDir = Object.assign({}, base, { assetPath: 'public/' + cfg.base + SOUND_FILES[name] });
      var bare = Object.assign({}, base, { assetPath: cfg.base + SOUND_FILES[name] });
      plugin.preload(withDir)
        .catch(function () { return plugin.preload(bare); })
        .then(function () { nativeReady[name] = true; })
        .catch(function () { nativeFailed[name] = true; });
    });
  }

  /* ---------------- sound: Web Audio path ---------------- */
  var actx = null;
  var buffers = {};       // name -> AudioBuffer
  var bufferLoading = {}; // name -> Promise
  var bufferFailed = {};  // name -> true when fetch/decode can never work here

  function ensureCtx() {
    if (actx) {
      if (actx.state === 'suspended') { try { actx.resume(); } catch (e) {} }
      return actx;
    }
    try {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      actx = new AC();
      return actx;
    } catch (e) { return null; }
  }

  function loadBuffer(name) {
    if (buffers[name]) return Promise.resolve(buffers[name]);
    if (bufferLoading[name]) return bufferLoading[name];
    var ctx = ensureCtx();
    if (!ctx) return Promise.reject(new Error('no AudioContext'));
    bufferLoading[name] = fetch(cfg.base + SOUND_FILES[name])
      .then(function (r) { if (!r.ok) throw new Error('fetch ' + r.status); return r.arrayBuffer(); })
      .then(function (ab) { return ctx.decodeAudioData(ab); })
      .then(function (buf) { buffers[name] = buf; return buf; })
      .catch(function (err) {
        // e.g. a page CSP with connect-src 'none' blocks fetch entirely.
        // Remember the failure so later plays go straight to HTMLAudio
        // instead of re-trying a fetch that can never succeed.
        bufferFailed[name] = true;
        delete bufferLoading[name];
        throw err;
      });
    return bufferLoading[name];
  }

  function htmlPlay(name) {
    try {
      var a = new Audio(cfg.base + SOUND_FILES[name]);
      a.volume = cfg.volume;
      var p = a.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }

  function webPlay(name) {
    var ctx = ensureCtx();
    if (!ctx || bufferFailed[name]) { htmlPlay(name); return; }
    loadBuffer(name).then(function (buf) {
      if (!buf) { htmlPlay(name); return; }
      try {
        var src = ctx.createBufferSource();
        src.buffer = buf;
        var g = ctx.createGain();
        g.gain.value = cfg.volume;
        src.connect(g);
        g.connect(ctx.destination);
        src.start(0);
      } catch (e) { htmlPlay(name); }
    }).catch(function () { htmlPlay(name); });
  }

  /* ---------------- public API ---------------- */
  function allowed() {
    if (typeof document !== 'undefined' && document.hidden) return false;
    if (typeof cfg.canPlay === 'function') {
      try { return !!cfg.canPlay(); } catch (e) { return true; }
    }
    return true;
  }

  function play(name) {
    if (!SOUND_FILES[name]) return;
    if (!allowed()) return;
    if (plugin && nativeReady[name] && !nativeFailed[name]) {
      try {
        var p = plugin.play({ assetId: 'juice-' + name });
        if (p && p.catch) p.catch(function () { nativeFailed[name] = true; webPlay(name); });
        return;
      } catch (e) { nativeFailed[name] = true; }
    }
    webPlay(name);
  }

  function vibrate(kind) {
    var pattern = Array.isArray(kind) ? kind : VIB_PATTERNS[kind];
    if (!pattern) return;
    try {
      if (navigator && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
    } catch (e) {}
  }

  var pressWired = false;
  function pressifyAll(selector, opts) {
    opts = opts || {};
    injectStyle();
    if (pressWired) return;
    pressWired = true;
    var current = null;
    function release() {
      if (current) { current.classList.remove('juice-pressing'); current = null; }
    }
    document.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      var t = e.target;
      if (!t || !t.closest) return;
      var el = t.closest(selector);
      if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
      el.classList.add('juice-pressable');
      // one frame so the transition applies before the transform changes
      requestAnimationFrame(function () {
        release();
        current = el;
        el.classList.add('juice-pressing');
      });
      var silent = opts.soundExcept && t.closest(opts.soundExcept);
      if (!silent && cfg.pressSound) play(cfg.pressSound);
    }, { passive: true });
    document.addEventListener('pointerup', release, { passive: true });
    document.addEventListener('pointercancel', release, { passive: true });
    window.addEventListener('blur', release);
  }

  function shake(el) {
    if (!el) return;
    injectStyle();
    el.classList.remove('juice-shake');
    void el.offsetWidth; // restart the animation
    el.classList.add('juice-shake');
    setTimeout(function () { el.classList.remove('juice-shake'); }, 420);
  }

  function sparkle(x, y, count) {
    injectStyle();
    if (typeof document === 'undefined' || !document.body) return;
    var box = document.createElement('div');
    box.className = 'juice-sparkles';
    box.style.left = Math.round(x) + 'px';
    box.style.top = Math.round(y) + 'px';
    var flash = document.createElement('span');
    flash.className = 'juice-flash';
    box.appendChild(flash);
    var n = count || 7;
    for (var i = 0; i < n; i++) {
      var s = document.createElement('span');
      s.className = 'juice-star';
      var ang = (Math.PI * 2 * i) / n + Math.random() * 0.5;
      var dist = 26 + Math.random() * 30;
      s.style.setProperty('--dx', Math.round(Math.cos(ang) * dist) + 'px');
      s.style.setProperty('--dy', Math.round(Math.sin(ang) * dist) + 'px');
      s.style.animationDelay = (Math.random() * 0.06) + 's';
      if (i % 3 === 2) s.style.background = '#fff3b0';
      box.appendChild(s);
    }
    document.body.appendChild(box);
    setTimeout(function () { box.remove(); }, 800);
  }

  function sparkleOn(el, count) {
    if (!el || !el.getBoundingClientRect) return;
    var r = el.getBoundingClientRect();
    sparkle(r.left + r.width / 2, r.top + r.height / 2, count);
  }

  function init(opts) {
    if (opts) {
      if (opts.base) cfg.base = opts.base;
      if (typeof opts.volume === 'number') cfg.volume = opts.volume;
      if (typeof opts.canPlay === 'function') cfg.canPlay = opts.canPlay;
      if (opts.pressSound !== undefined) cfg.pressSound = opts.pressSound;
    }
    injectStyle();
    if (!inited) {
      inited = true;
      nativePreloadAll();
      if (!plugin) {
        // warm the Web Audio buffers on the first gesture so the first
        // real play is not delayed by fetch/decode
        var warm = function () {
          Object.keys(SOUND_FILES).forEach(function (name) {
            loadBuffer(name).catch(function () {});
          });
          document.removeEventListener('pointerdown', warm);
        };
        document.addEventListener('pointerdown', warm, { passive: true });
      }
    }
    return api;
  }

  var api = {
    init: init,
    play: play,
    vibrate: vibrate,
    pressifyAll: pressifyAll,
    shake: shake,
    sparkle: sparkle,
    sparkleOn: sparkleOn,
    version: '1.0.1'
  };

  global.Juice = api;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { init(); });
    } else {
      init();
    }
  }
})(window);

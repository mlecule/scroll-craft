/* ============================================================================
   scrollcraft: a scroll-driven interaction runtime
   ----------------------------------------------------------------------------
   Vanilla JS. Zero dependencies. Zero DOM generation.

   The engine does NOT build your page. You author real, semantic HTML and mark
   it up with data-sc-* attributes; the engine reads them and drives them from a
   single scroll value on a single rAF loop. That is deliberate: a runtime that
   generates its own DOM from a config object makes every site it touches look
   identical, which is the failure mode this replaces.

   ---------------------------------------------------------------------------
   ACTS: the unit of scroll time
   ---------------------------------------------------------------------------
     <section data-sc-act="pin" data-sc-span="2.5"> ... </section>

     data-sc-act   scrub | pin | pan | flow   (default: flow)
     data-sc-clip-map="travel" opts a pinned act OUT of full-life clip mapping.
                   By DEFAULT a scrub clip is mapped across the stage's entire
                   on-screen life, not across its pinned travel, because a pinned
                   stage is visible for a viewport BEFORE the pin begins (sliding
                   up into view) and a viewport AFTER it ends (sliding off the
                   top). Mapped to pinned travel, the clip sits on its first
                   frame through the whole entry and its last frame through the
                   whole exit: the reader watches a still photograph while the
                   page moves. Pair it with data-sc-dwell, which moves quickly at
                   the edges and settles in the middle, so the fast motion lands
                   on the two slides and the settle lands inside the pin where
                   the copy is. data-sc-runout is accepted and ignored; it named
                   the old opt-in for the exit half of this.
     data-sc-span  viewport-heights of scroll this act owns. Pinned devices only
                   (scrub/pin/pan). Default 1.5. The engine sets the outer
                   height and sticks the first .sc-stage / [data-sc-stage] child.

     Every act exposes a normalized progress p (0..1):
       pinned  p = (y - top) / (height - vh)
       flow    p = (y + vh - top) / (height + vh)
     and publishes it as --sc-p on the act element, so CSS can read it too.

   ---------------------------------------------------------------------------
   DEVICES: what p drives
   ---------------------------------------------------------------------------
     data-sc-scrub            on <video>. p scrubs currentTime. Blob-loaded, so
                              it seeks without needing HTTP range support.
     data-sc-sequence="a/{i}.webp:120:1"
                              on <canvas>. p scrubs an image sequence
                              (path template : frameCount : startIndex).
     data-sc-pan="0.6"        on a wide rail inside data-sc-act="pan". p drives
                              horizontal travel. Value = extra travel multiplier.
     data-sc-parallax="-0.2"  translateY by rate * act-progress * viewport.
                              Negative = moves up faster than scroll (recedes).
     data-sc-cue="0.1 0.5"    opacity/rise keyed to p. One value = enter+hold.
                              Two = enter..leave. Add a third for the hold point.
     data-sc-kinetic="lines"  lines | words | chars. Splits the element and
                              staggers its reveal across the cue window.
     data-sc-reveal="up"      up | down | left | right | iris. clip-path wipe.
     data-sc-count="0 4200"   number bloom across the cue window. Outside any
                              act it ticks up once on entry instead, over
                              data-sc-count-ms (default 1400).
     data-sc-in               flow-section reveal, fires once on entry via
                              IntersectionObserver (cheaper, and content that
                              re-hides on scroll-up is a defect, not an effect).
                              data-sc-stagger="60" on the parent staggers kids.
     data-sc-drift="#07090c"  page background interpolates toward this colour
                              while the act is on screen.

   ---------------------------------------------------------------------------
   WORLDFLIGHT: the page mode for one continuous flight
   ---------------------------------------------------------------------------
     <div data-sc-mode="worldflight" data-sc-seam="0.12">
       <div data-sc-world>
         <div data-sc-segment data-sc-w="1.4" data-sc-linger="0.3"
              data-sc-waypoint="Approach">
           <img class="sc-world__poster" src="p1.webp" alt="">
           <video data-sc-src="leg1.mp4" data-sc-src-mobile="leg1-m.mp4"></video>
         </div>
         ... more segments, in flight order ...
       </div>
       <div data-sc-world-copy>
         <div class="sc-world__scrim sc-scrim sc-scrim--band"></div>
         <div data-sc-copy data-sc-window="hero"> ... </div>
         <div data-sc-copy data-sc-window="0.34 0.56"> ... </div>
         <div data-sc-copy data-sc-window="finale"> ... </div>
       </div>
       <div data-sc-spacer aria-hidden="true"></div>
     </div>

   Acts cut the page into pinned blocks, which is the right shape for a page of
   chapters and the wrong shape for one continuous camera move: the reader hits
   the end of an act, the stage unsticks, a static page slides past, and the next
   act starts the whole thing again. Worldflight removes the seams by removing
   the blocks. There is ONE fixed stage for the entire page. The only element in
   document flow is a spacer, whose height the engine sets to the sum of the
   segment weights plus one viewport so the last flight can finish. Scroll drives
   the film timeline and the overlay opacity. Nothing else moves.

     data-sc-w        viewport-heights this segment owns. Default 1.3.
     data-sc-linger   dwell remap for this leg only (see lingerEase). Max 0.6.
     data-sc-seam     crossfade band, in viewport-heights of scroll. Default 0.12.
     data-sc-waypoint label published on --sc-seg / the sc:waypoint event, so a
                      page can draw its own route rail. The engine draws none.
     data-sc-window   on a copy block: "hero" | "finale" | "from to [in [out]]"
                      as fractions of the WHOLE track.

   Every clip stays mounted for the life of the page. Segments crossfade by
   opacity over the seam band; nothing ever swaps a src, because a src swap is a
   black frame and a black frame is the cut this mode exists to avoid.

   ---------------------------------------------------------------------------
   POINTER: interactivity that isn't scroll
   ---------------------------------------------------------------------------
     data-sc-tilt="8"         3D tilt toward the pointer, spring-damped, degrees.
     data-sc-magnet="0.35"    element drifts toward the pointer inside its bounds.
     data-sc-spotlight        publishes --sc-mx/--sc-my (0..1) for a light that
                              follows the pointer across the surface.
   All three are gated to (hover: hover) and (pointer: fine) and disabled under
   prefers-reduced-motion. Touch never fires them.

   ---------------------------------------------------------------------------
   REDUCED MOTION
   ---------------------------------------------------------------------------
   Fewer and gentler, not zero. Cues still fade (comprehension survives), but
   translation collapses, video clips are never fetched (the poster holds), and
   pointer devices are inert. A worldflight still tells its whole story: the
   posters cross-dissolve through the same seams and the same copy windows.

   ---------------------------------------------------------------------------
   SCOPED MODE: a section inside somebody else's page (WordPress, a page builder)
   ---------------------------------------------------------------------------
     <div class="sc-root"> ...your acts... </div>
     ScrollCraft.mount(el)              // auto-detected from the .sc-root class
     ScrollCraft.mount(el, { scoped: true })    // or explicit; scoped:false opts out
     ScrollCraft.mountAll()             // mounts every .sc-root on the page

   Classic mode owns the page: it writes --sc-canvas and --sc-seg on <html> and
   puts .sc-ready on <html>. Scoped mode touches nothing outside its own root. It
   writes those to the root element instead, pairs with scrollcraft.scoped.css
   (every rule contained under .sc-root), and does not read data-sc-lerp from
   <html>. Several scoped roots can share a page and run independently; mounting
   the same root twice returns the same instance. A change in one instance's
   height re-measures the others on the next frame.

   Not supported in scoped mode: data-sc-mode="worldflight" (one fixed stage for
   the whole page cannot share a page with other content). It is skipped with a
   console warning.

   ScrollCraft.diagnose(root) returns the problems a host page can cause, as
   [{ level, code, element, message }]. Today: an ancestor with overflow
   hidden/auto/scroll silently stops pinned acts from sticking. Scoped mount runs
   it and warns once per problem; pass { diagnose: false } to silence it.

   ---------------------------------------------------------------------------
   THE PLAYHEAD
   ---------------------------------------------------------------------------
   Every scrub clip on the page, act or worldflight, is driven by one smoothed
   playhead. Scroll only ever writes a TARGET; a standalone rAF loop walks the
   current time toward it at a fixed fraction per frame (data-sc-lerp, default
   0.18; 1.0 under reduced motion, which is no smoothing at all). Writes are
   gated by a deadband and skipped while the decoder is still seeking. Without
   the smoothing a trackpad flick reads as a stutter, because wheel events do
   not arrive at a constant rate and a 1:1 write reproduces every gap in them.

   ---------------------------------------------------------------------------
   ENGINE 1.0 (additive: every attribute above behaves exactly as before)
   ---------------------------------------------------------------------------
     One runtime for the whole document. Every instance shares ONE listener per
     event type and ONE requestAnimationFrame loop, which sleeps whenever no
     instance has work (no scrolling, every playhead arrived, no pointer motion).
     A scoped instance more than three viewports from the screen is suspended: it
     ignores scroll and costs nothing until it comes back. An instance whose root
     leaves the document destroys itself.

     ScrollCraft.mountLazy(el) / mountAll(scope, { lazy: true })
                              reserve the pinned height now (no layout shift),
                              mount two viewports before the section is visible.
     api.seek(p)              render every act at p (0..1) with no scrolling:
                              the engine-driven editor preview. seek(null) returns
                              control to the scroll position.
     api.refresh()            re-read data-sc-span after a breakpoint change.
     ScrollCraft.prune()      destroy instances / cancel lazy mounts whose root is
                              gone, now.
     ScrollCraft.setMotion('off' | 'auto')
                              the page-level "pause animations" switch; 'off' is
                              identical to prefers-reduced-motion. The system
                              setting is followed live (no reload).
     ScrollCraft.version, .apiVersion, .stats()

     data-sc-ease="smooth|linear|in|out|in-out|expo|back"
                              per-element easing for a cue (its fade in/out), a
                              reveal, a counter or a motion. Default smooth, which
                              is the pre-1.0 curve. back overshoots (translation).
     data-sc-fx="rise|fade|scale|zoom|slide-left|slide-right"
                              the entrance a cue uses. Default rise (as before).
     data-sc-scale="1 1.15"   scale across the act, with data-sc-motion-at="0 1"
     data-sc-rotate="-6 6"    and data-sc-ease. Keep it off elements that also
                              carry data-sc-parallax (both write transform).
     Clips are not fetched under Save-Data / 2G / prefers-reduced-data unless
     the <video> has data-sc-load="always".
   ========================================================================== */

(function (global) {
  'use strict';

  var reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');
  // `reduce` is the EFFECTIVE preference: the system setting, or a page-level
  // "motion off" override (ScrollCraft.setMotion). It is live: the change
  // listener near the bottom of this file updates it, so toggling the operating
  // system setting while a page is open takes effect without a reload.
  var motionOverride = null;
  var reduce = reduceMQ.matches;
  var fineMQ = matchMedia('(hover: hover) and (pointer: fine)');
  var smallMQ = matchMedia('(max-width: 860px)');
  var coarse = matchMedia('(hover: none) and (pointer: coarse)').matches;
  var isMobile = function () { return coarse || smallMQ.matches; };
  // Reduced data: the visitor asked the browser to save data (Save-Data header /
  // navigator.connection.saveData), is on a 2G-class link, or sets the
  // prefers-reduced-data media feature. A scrub clip is megabytes, so it is
  // not fetched; the poster and the copy carry the section. A clip can opt out
  // with data-sc-load="always".
  var lowData = function () {
    try {
      var c = navigator.connection;
      if (c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) return true;
      return matchMedia('(prefers-reduced-data: reduce)').matches;
    } catch (e) { return false; }
  };

  // Clip gate. A clip for a section that is already on screen when the page
  // loads (a hero) used to start downloading immediately, in parallel with the
  // poster that paints the first frame (the LCP element), and slow the poster
  // down. The gate holds clip fetches until the visitor scrolls (every way of
  // moving the page, keyboard and touch included, ends in a scroll event) or the
  // page has been loaded and idle for a few seconds, whichever comes first. After that the gate is open
  // for good and clips load as before. Posters, copy and reduced-data behaviour
  // are unaffected; a clip that is never reached is never fetched.
  var clipGate = { open: false, waiting: [], timer: 0 };
  var CLIP_GATE_IDLE_MS = 3000;
  var openClipGate = function () {
    if (clipGate.open) return;
    clipGate.open = true;
    if (clipGate.timer) clearTimeout(clipGate.timer);
    window.removeEventListener('scroll', openClipGate, true);
    var q = clipGate.waiting; clipGate.waiting = [];
    for (var i = 0; i < q.length; i++) q[i]();
  };
  (function () {
    var arm = function () { clipGate.timer = setTimeout(openClipGate, CLIP_GATE_IDLE_MS); };
    window.addEventListener('scroll', openClipGate, { capture: true, passive: true });
    if (document.readyState === 'complete') arm(); else window.addEventListener('load', arm, { once: true });
  })();

  var clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };
  var clamp01 = function (x) { return clamp(x, 0, 1); };
  var smooth = function (x) { x = clamp01(x); return x * x * (3 - 2 * x); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };

  // Per-layer easing (data-sc-ease). `smooth` is the default and is the curve
  // every pre-1.0 page was built with, so an element with no data-sc-ease is
  // computed by exactly the same arithmetic as before. `back` overshoots 1 by
  // design: opacity is clamped, the translation is not.
  var EASES = {
    smooth: smooth,
    linear: clamp01,
    'in': function (x) { x = clamp01(x); return x * x * x; },
    out: function (x) { x = clamp01(x); var u = 1 - x; return 1 - u * u * u; },
    'in-out': function (x) { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; },
    expo: function (x) { x = clamp01(x); return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x); },
    back: function (x) { x = clamp01(x); var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }
  };
  var easeFn = function (name) {
    return name && Object.prototype.hasOwnProperty.call(EASES, name) ? EASES[name] : smooth;
  };
  var FX = { rise: 1, fade: 1, scale: 1, zoom: 1, 'slide-left': 1, 'slide-right': 1 };

  // ---- shared runtime -------------------------------------------------------
  // Before 1.0 every mount() registered its own window listeners (nine of them)
  // and started two self-rescheduling rAF loops that ran for the life of the
  // page. N sections cost 9N listeners and 2N rAF callbacks per frame even when
  // nobody was scrolling. Now there is ONE listener per event type for the whole
  // document and ONE rAF loop that runs only while some instance has work.
  var Hub = (function () {
    var subs = {}, disp = {};
    function dispatcher(type) {
      return function (e) {
        var list = (subs[type] || []).slice();
        // One instance throwing must not stop the others (separate listeners
        // used to guarantee that).
        for (var i = 0; i < list.length; i++) {
          try { list[i](e); } catch (err) { if (global.console && console.error) console.error('ScrollCraft:', err); }
        }
      };
    }
    return {
      on: function (type, fn) {
        var l = subs[type] || (subs[type] = []);
        if (!l.length) {
          disp[type] = disp[type] || dispatcher(type);
          addEventListener(type, disp[type], { passive: true });
        }
        l.push(fn);
      },
      off: function (type, fn) {
        var l = subs[type];
        if (!l) return;
        var i = l.indexOf(fn);
        if (i !== -1) l.splice(i, 1);
        if (!l.length && disp[type]) removeEventListener(type, disp[type], { passive: true });
      },
      // How many real window listeners this runtime currently holds.
      active: function () {
        var n = 0;
        for (var t in subs) if (subs[t] && subs[t].length) n++;
        return n;
      }
    };
  })();

  // The frame loop. A job is { awake, needLayout, layoutWrite(), layoutRead(), step(now) }.
  // step() returns true when the job needs another frame. Layout is batched
  // across jobs (all writes, then all reads) so N instances cost one forced
  // layout, not N.
  var Sched = (function () {
    var jobs = [], raf = 0, frames = 0;
    function frame(now) {
      raf = 0;
      frames++;
      var run = [], i, j;
      for (i = 0; i < jobs.length; i++) if (jobs[i].awake) run.push(jobs[i]);
      for (i = 0; i < run.length; i++) { j = run[i]; if (j.needLayout) { try { j.layoutWrite(); } catch (e) { fail(e); } } }
      for (i = 0; i < run.length; i++) { j = run[i]; if (j.needLayout) { j.needLayout = false; try { j.layoutRead(); } catch (e) { fail(e); } } }
      var again = false;
      for (i = 0; i < run.length; i++) {
        j = run[i];
        var keep = false;
        try { keep = !!j.step(now); } catch (e) { fail(e); }
        j.awake = keep;
        if (keep) again = true;
      }
      if (again && !raf) raf = requestAnimationFrame(frame);
    }
    function fail(e) { if (global.console && console.error) console.error('ScrollCraft:', e); }
    return {
      add: function (job) { jobs.push(job); },
      remove: function (job) { var i = jobs.indexOf(job); if (i !== -1) jobs.splice(i, 1); },
      wake: function (job) {
        if (job) job.awake = true;
        if (!raf) raf = requestAnimationFrame(frame);
      },
      get frames() { return frames; },
      get scheduled() { return !!raf; },
      get jobs() { return jobs.length; }
    };
  })();

  // Monotone dwell remap. Settles the camera mid-act (where the copy peaks) and
  // moves quicker at the edges. f(0)=0 and f(1)=1 always, so seam frames between
  // consecutive clips are untouched and the chain stays invisible.
  function dwell(x, L) {
    if (!L) return x;
    L = clamp01(L);
    var c = x - 0.5;
    return (1 - L) * x + L * (4 * c * c * c + 0.5);
  }

  // Same curve, capped harder, and used per worldflight segment. Above ~0.6 the
  // derivative at the midpoint gets low enough that the camera visibly stops
  // dead mid-leg, which reads as a stall rather than a hold. The endpoints are
  // fixed by construction: f(0)=0, f(1)=1, so the first and last frames of every
  // leg are still exactly the frames the seam law matched, and the chain between
  // legs stays invisible no matter how much dwell a leg asks for.
  function lingerEase(x, L) {
    if (!L) return x;
    L = clamp(L, 0, 0.6);
    var c = x - 0.5;
    return (1 - L) * x + L * (4 * c * c * c + 0.5);
  }

  // The lerp is a mechanism, not a taste knob. It is exposed so a page whose
  // clips are unusually short (where 0.18 lags behind the pointer) can tighten
  // it, and it is never read as 0: a 0 lerp is a playhead that never moves.
  function lerpRate(el) {
    var v = parseFloat(el && el.getAttribute && el.getAttribute('data-sc-lerp'));
    return isNaN(v) || v <= 0 ? 0 : clamp(v, 0.02, 1);
  }

  // ---- colour -------------------------------------------------------------
  function parseColor(str) {
    str = (str || '').trim();
    var m = str.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (m) {
      var h = m[1];
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    m = str.match(/rgba?\(([^)]+)\)/i);
    if (m) {
      var p = m[1].split(/[,\s/]+/).filter(Boolean).map(parseFloat);
      return [p[0], p[1], p[2]];
    }
    return null;
  }
  function mixColor(a, b, t) {
    return 'rgb(' + Math.round(lerp(a[0], b[0], t)) + ',' +
                    Math.round(lerp(a[1], b[1], t)) + ',' +
                    Math.round(lerp(a[2], b[2], t)) + ')';
  }

  // ---- text splitting -----------------------------------------------------
  // Wraps each unit in a masked span so the reveal can slide from behind a clean
  // edge instead of just fading. Lines are measured after layout, so this must
  // run once fonts are ready or the line boxes are wrong.
  function splitText(el, mode) {
    if (el.__scSplit) return el.__scSplit;
    var text = el.textContent;
    var units = [];

    if (mode === 'chars' || mode === 'words') {
      var parts = mode === 'chars' ? Array.from(text) : text.split(/(\s+)/);
      el.textContent = '';
      parts.forEach(function (t) {
        if (/^\s+$/.test(t)) { el.appendChild(document.createTextNode(t)); return; }
        var mask = document.createElement('span');
        mask.className = 'sc-split';
        var inner = document.createElement('span');
        inner.className = 'sc-split__i';
        inner.textContent = t;
        mask.appendChild(inner);
        el.appendChild(mask);
        units.push(inner);
      });
    } else {
      // lines: wrap every word, measure offsetTop, regroup words into line spans
      var words = text.split(/\s+/).filter(Boolean);
      el.textContent = '';
      var probes = words.map(function (w, i) {
        var s = document.createElement('span');
        s.textContent = w;
        el.appendChild(s);
        if (i < words.length - 1) el.appendChild(document.createTextNode(' '));
        return s;
      });
      var lines = [], cur = null, lastTop = null;
      probes.forEach(function (s) {
        var top = s.offsetTop;
        if (lastTop === null || Math.abs(top - lastTop) > 1) { cur = []; lines.push(cur); lastTop = top; }
        cur.push(s.textContent);
      });
      el.textContent = '';
      lines.forEach(function (words, li) {
        var mask = document.createElement('span');
        mask.className = 'sc-split sc-split--line';
        var inner = document.createElement('span');
        inner.className = 'sc-split__i';
        inner.textContent = words.join(' ');
        mask.appendChild(inner);
        el.appendChild(mask);
        // Whitespace between the line spans. Without it the line boxes abut in
        // the text layer, so selecting and copying the heading yields
        // "even whenbreakfast" and a screen reader hears the same.
        if (li < lines.length - 1) el.appendChild(document.createTextNode(' '));
        units.push(inner);
      });
    }
    el.classList.add('sc-is-split');
    el.__scSplit = units;
    return units;
  }

  // ---- number formatting --------------------------------------------------
  function formatNum(v, template) {
    var decimals = 0;
    var dot = template.indexOf('.');
    if (dot > -1) decimals = template.length - dot - 1;
    var s = v.toFixed(decimals);
    if (/,/.test(template) || Math.abs(v) >= 10000) {
      var bits = s.split('.');
      bits[0] = bits[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      s = bits.join('.');
    }
    return s;
  }

  // =========================================================================
  function describeEl(el) {
    var cls = typeof el.className === 'string' && el.className.trim()
      ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : '';
    return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + cls;
  }

  // What a host page can do to a section. Pure reads, safe to call any time.
  function diagnose(root) {
    var issues = [];
    if (!root || root.nodeType !== 1) return issues;
    var pinned = root.querySelector('[data-sc-act="scrub"], [data-sc-act="pin"], [data-sc-act="pan"]');
    if (!pinned) return issues;
    var scrolls = function (v) { return v === 'hidden' || v === 'auto' || v === 'scroll' || v === 'overlay'; };
    // Stop at <body>: its overflow propagates to the viewport, so it is not a
    // scroll container for sticky purposes. overflow:clip is fine too, because
    // clip never creates a scroll container.
    for (var el = root.parentElement; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      var cs = getComputedStyle(el);
      if (scrolls(cs.overflowX) || scrolls(cs.overflowY)) {
        issues.push({
          level: 'error', code: 'sticky-ancestor-overflow', element: el,
          message: 'Pinned acts cannot stick: ' + describeEl(el) + ' has overflow:' +
            (scrolls(cs.overflowY) ? cs.overflowY : cs.overflowX) +
            '. Set it to visible (overflow:clip is also fine).'
        });
      }
    }
    return issues;
  }

  // If a scoped mount throws part-way (a theme quirk, a bad attribute, a bug),
  // layout() may already have written inline opacity:0 onto cues. Undo that so
  // the visitor gets the plain content, and stop any half-built loop.
  var failSafeAbort = null;
  function restoreVisible(root) {
    var els = root.querySelectorAll('[data-sc-cue], [data-sc-reveal], [data-sc-parallax], [data-sc-in], [data-sc-stagger] > *, .sc-split__i, [data-sc-act]');
    for (var i = 0; i < els.length; i++) {
      var st = els[i].style;
      st.removeProperty('opacity'); st.removeProperty('transform'); st.removeProperty('clip-path');
      st.removeProperty('pointer-events');
      if (els[i].hasAttribute('data-sc-act')) st.removeProperty('height');
    }
    root.classList.remove('sc-ready');
  }

  function mount(root, opts) {
    var el0 = typeof root === 'string' ? document.querySelector(root) : root;
    try {
      return mountInner(root, opts);
    } catch (e) {
      if (failSafeAbort) { try { failSafeAbort(); } catch (e2) { /* ignore */ } failSafeAbort = null; }
      var optsScoped = opts && opts.scoped === true;
      if (el0 && el0.nodeType === 1 && (optsScoped || (!(opts && opts.scoped === false) && el0.classList.contains('sc-root')))) {
        restoreVisible(el0);
      }
      throw e;
    }
  }

  function mountInner(root, opts) {
    root = typeof root === 'string' ? document.querySelector(root) : (root || document);
    opts = opts || {};

    // Scoped mode: see the header. Auto-detected from the .sc-root class, and
    // never inferred for the classic call mount(document.body).
    var isEl = !!(root && root.nodeType === 1);
    if (opts.scoped === true && !isEl) throw new Error('ScrollCraft.mount: scoped mode needs an element');
    var scoped = isEl && (opts.scoped === true || (opts.scoped !== false && root.classList.contains('sc-root')));
    if (scoped && root.__scApi && !root.__scApi.dead) return root.__scApi;   // idempotent per root
    var scopeEl = scoped ? root : document.documentElement;

    // Teardown for client-side routers (issue #6). mount() registers window
    // listeners, starts two self-rescheduling rAF loops, and pushes onto
    // ScrollCraft.instances, so without destroy() every re-mount leaves the old
    // instance running for the life of the tab. `on` records what it registered
    // and the two loops keep their live handle, so destroy() can undo exactly
    // what this mount did and nothing else: its window listeners, both rAF
    // loops, both IntersectionObservers, and every clip blob it created. A page
    // that never calls destroy() behaves exactly as before.
    var scListeners = [];
    var scDead = false;
    // The instance's one scheduler job (see Sched). step() is defined below.
    var job = { awake: false, needLayout: false, dirty: false, inRange: true, layoutWrite: null, layoutRead: null, step: null };
    failSafeAbort = function () {
      scDead = true;
      for (var fi = 0; fi < scListeners.length; fi++) Hub.off(scListeners[fi][0], scListeners[fi][1]);
      scListeners.length = 0;
      Sched.remove(job);
    };
    // Window events go through the shared Hub: one real listener per type for
    // the whole document, however many instances are mounted.
    function on(type, fn) {
      Hub.on(type, fn);
      scListeners.push([type, fn]);
    }
    function off(type, fn) {
      Hub.off(type, fn);
      for (var oi = scListeners.length - 1; oi >= 0; oi--) {
        if (scListeners[oi][0] === type && scListeners[oi][1] === fn) scListeners.splice(oi, 1);
      }
    }

    var acts = [];
    var worlds = [];
    var drifts = [];
    var playheads = [];
    var scrollEls = [];
    var vh = innerHeight, vw = innerWidth;
    var y = 0, needsLayout = true;
    var progressBar = root.querySelector('[data-sc-progress]');
    var docEl = document.documentElement;

    // One rate for the page, overridable per clip. Read from the mount root, the
    // document element, or the option bag, in that order.
    var LERP = lerpRate(root.nodeType === 1 ? root : null) ||
               (scoped ? 0 : lerpRate(docEl)) ||
               (opts.lerp > 0 ? clamp(opts.lerp, 0.02, 1) : 0) ||
               0.18;

    // Every scrub clip on the page lives here, whatever drives it. tick() walks
    // this one list, so an act clip and a worldflight leg get the same playhead.
    function makeClip(v, host) {
      var rec = {
        el: v, host: host || v,
        ready: false, loading: false, painted: false,
        cur: 0, target: 0, live: false, stuckAt: 0,
        lerp: lerpRate(v) || LERP
      };
      v.muted = true; v.playsInline = true; v.preload = 'none';
      v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
      playheads.push(rec);
      return rec;
    }

    // ---- collect acts -----------------------------------------------------
    Array.prototype.forEach.call(root.querySelectorAll('[data-sc-act]'), function (el) {
      var device = el.getAttribute('data-sc-act') || 'flow';
      var pinned = device === 'scrub' || device === 'pin' || device === 'pan';
      var act = {
        el: el,
        device: device,
        pinned: pinned,
        span: parseFloat(el.getAttribute('data-sc-span')) || (pinned ? 1.5 : 0),
        dwell: parseFloat(el.getAttribute('data-sc-dwell')) || 0,
        clipTravel: pinned && el.getAttribute('data-sc-clip-map') === 'travel',
        p: 0, raw: 0, top: 0, height: 0, live: false,
        forced: null,
        cues: [], parallax: [], reveals: [], counts: [], motions: [],
        video: null, seq: null, rail: null
      };

      if (pinned) {
        act.stage = el.querySelector('[data-sc-stage]') || el.querySelector('.sc-stage');
        if (act.stage) act.stage.classList.add('sc-stage');
        el.classList.add('sc-act--pinned');
      }

      // scrub video
      var v = el.querySelector('video[data-sc-scrub]');
      if (v) act.video = makeClip(v, el);

      // image sequence
      var cv = el.querySelector('canvas[data-sc-sequence]');
      if (cv) {
        var spec = cv.getAttribute('data-sc-sequence').split(':');
        act.seq = {
          el: cv, ctx: cv.getContext('2d', { alpha: false }),
          tpl: spec[0], count: parseInt(spec[1], 10) || 1, start: parseInt(spec[2], 10) || 0,
          frames: [], loaded: 0, drawn: -1
        };
      }

      // horizontal rail
      act.rail = el.querySelector('[data-sc-pan]');
      if (act.rail) act.railExtra = parseFloat(act.rail.getAttribute('data-sc-pan')) || 0;

      // cues
      Array.prototype.forEach.call(el.querySelectorAll('[data-sc-cue]'), function (c) {
        var nums = (c.getAttribute('data-sc-cue') || '').trim().split(/\s+/).map(parseFloat);
        // from [to [rampIn [rampOut]]]
        // rampIn/rampOut are fractions OF THE WINDOW, defaulting to 0.3 each.
        // That leaves a ~40% plateau at full opacity in the middle. Without a
        // plateau a cue is a triangle: it touches opacity 1 for a single
        // instant, so the reader has to stop on exactly the right pixel to see
        // the line at full strength, and every heading reads as slightly faded.
        var cue = {
          el: c,
          from: isNaN(nums[0]) ? 0 : nums[0],
          to: nums.length > 1 && !isNaN(nums[1]) ? nums[1] : null,
          rIn: nums.length > 2 && !isNaN(nums[2]) ? clamp01(nums[2]) : 0.3,
          rOut: nums.length > 3 && !isNaN(nums[3]) ? clamp01(nums[3]) : null,
          rise: parseFloat(c.getAttribute('data-sc-rise')),
          kinetic: c.getAttribute('data-sc-kinetic'),
          ease: easeFn(c.getAttribute('data-sc-ease')),
          fx: FX[c.getAttribute('data-sc-fx')] ? c.getAttribute('data-sc-fx') : 'rise',
          units: null, state: -1
        };
        if (cue.rOut === null) cue.rOut = (nums.length > 2 && !isNaN(nums[2])) ? 0.3 : 0.3;
        if (isNaN(cue.rise)) cue.rise = 1;
        act.cues.push(cue);
      });

      // parallax
      Array.prototype.forEach.call(el.querySelectorAll('[data-sc-parallax]'), function (c) {
        act.parallax.push({ el: c, rate: parseFloat(c.getAttribute('data-sc-parallax')) || 0 });
      });

      // reveals
      Array.prototype.forEach.call(el.querySelectorAll('[data-sc-reveal]'), function (c) {
        var nums = (c.getAttribute('data-sc-reveal-at') || '0 0.5').trim().split(/\s+/).map(parseFloat);
        act.reveals.push({ el: c, dir: c.getAttribute('data-sc-reveal') || 'up', from: nums[0] || 0, to: nums[1] || 0.5,
          ease: easeFn(c.getAttribute('data-sc-ease')) });
      });

      // scale / rotate motions (1.0): data-sc-scale="from to", data-sc-rotate="from deg to deg",
      // over data-sc-motion-at="from to" (default the whole act), eased by data-sc-ease.
      // Use a different element from data-sc-parallax: both write `transform`.
      Array.prototype.forEach.call(el.querySelectorAll('[data-sc-scale],[data-sc-rotate]'), function (c) {
        var pair = function (name, d0, d1) {
          var n = (c.getAttribute(name) || '').trim().split(/\s+/).map(parseFloat);
          return [isNaN(n[0]) ? d0 : n[0], isNaN(n[1]) ? (isNaN(n[0]) ? d1 : n[0]) : n[1]];
        };
        var sc = pair('data-sc-scale', 1, 1), ro = pair('data-sc-rotate', 0, 0);
        var at = (c.getAttribute('data-sc-motion-at') || '0 1').trim().split(/\s+/).map(parseFloat);
        act.motions.push({
          el: c, s0: clamp(sc[0], 0.05, 6), s1: clamp(sc[1], 0.05, 6), r0: clamp(ro[0], -180, 180), r1: clamp(ro[1], -180, 180),
          from: isNaN(at[0]) ? 0 : clamp01(at[0]), to: isNaN(at[1]) ? 1 : clamp01(at[1]),
          ease: easeFn(c.getAttribute('data-sc-ease'))
        });
      });

      // counters
      Array.prototype.forEach.call(el.querySelectorAll('[data-sc-count]'), function (c) {
        var nums = (c.getAttribute('data-sc-count') || '').trim().split(/\s+/);
        var at = (c.getAttribute('data-sc-count-at') || '0.1 0.55').trim().split(/\s+/).map(parseFloat);
        // Strip separators before parsing so the author can write the target
        // exactly as it should render. Without this, "0 3,500" parses the target
        // as 3 (the comma stops parseFloat) and "0 3500" renders "3500", because
        // formatNum only adds separators above 10,000. So any real figure between
        // 1,000 and 9,999 could not be shown the way it is written everywhere
        // else on the page. The template still drives the formatting.
        var num = function (s) { return parseFloat(String(s).replace(/,/g, '')) || 0; };
        act.counts.push({
          el: c, a: num(nums[0]), b: num(nums[1]),
          tpl: nums[1] || '0', from: at[0], to: at[1], last: null,
          ease: easeFn(c.getAttribute('data-sc-ease'))
        });
      });

      acts.push(act);

      var d = el.getAttribute('data-sc-drift');
      if (d) { var rgb = parseColor(d); if (rgb) drifts.push({ act: act, rgb: rgb }); }
    });

    // ---- collect worldflights --------------------------------------------
    var wfEls = root.querySelectorAll('[data-sc-mode="worldflight"]');
    if (scoped && wfEls.length && global.console && console.warn) {
      console.warn('ScrollCraft: data-sc-mode="worldflight" is not supported in scoped mode and was skipped. Use a standalone page for a continuous world.');
    }
    Array.prototype.forEach.call(scoped ? [] : wfEls, function (el) {
      var W = {
        el: el,
        stage: el.querySelector('[data-sc-world]') || el.querySelector('.sc-world'),
        copyLayer: el.querySelector('[data-sc-world-copy]') || el.querySelector('.sc-world__copy'),
        spacer: el.querySelector('[data-sc-spacer]') || el.querySelector('.sc-world__spacer'),
        seam: 0, segs: [], copies: [], total: 0, top: 0, index: -1, checked: false
      };
      var seam = parseFloat(el.getAttribute('data-sc-seam'));
      // A seam wider than the shortest leg would have three clips dissolving at
      // once and no leg ever fully present. Cap it well under that.
      W.seam = isNaN(seam) || seam <= 0 ? 0.12 : clamp(seam, 0.02, 0.4);
      if (W.stage) W.stage.classList.add('sc-world');
      if (W.copyLayer) W.copyLayer.classList.add('sc-world__copy');
      if (W.spacer) W.spacer.classList.add('sc-world__spacer');

      Array.prototype.forEach.call(el.querySelectorAll('[data-sc-segment]'), function (s) {
        var seg = {
          el: s,
          w: parseFloat(s.getAttribute('data-sc-w')) || 1.3,
          linger: clamp(parseFloat(s.getAttribute('data-sc-linger')) || 0, 0, 0.6),
          label: s.getAttribute('data-sc-waypoint') || '',
          poster: s.querySelector('[data-sc-poster]') || s.querySelector('.sc-world__poster') || s.querySelector('img'),
          c0: 0, c1: 0, local: 0, op: -1, z: -1, clip: null
        };
        s.classList.add('sc-world__seg');
        if (seg.poster) seg.poster.classList.add('sc-world__poster');
        var v = s.querySelector('video');
        if (v) {
          // Mark it as a scrub clip whether or not the author did. Everything
          // downstream, the stylesheet and the verification harness included,
          // finds scrub media by this attribute.
          v.setAttribute('data-sc-scrub', '');
          seg.clip = makeClip(v, s);
        }
        W.segs.push(seg);
      });

      var run = 0;
      W.segs.forEach(function (s) { s.c0 = run; run += Math.max(s.w, 0.1); s.c1 = run; });
      W.total = Math.max(run, 0.001);

      Array.prototype.forEach.call(el.querySelectorAll('[data-sc-copy]'), function (cEl) {
        var spec = (cEl.getAttribute('data-sc-window') || '').trim();
        var q = { el: cEl, from: 0, to: 1, rIn: 0.3, rOut: 0.3, state: -1 };
        var first = W.segs[0], last = W.segs[W.segs.length - 1];
        if (spec === 'hero') {
          // Present the instant the reader lands. A hero that fades IN has to
          // fade in from nothing over an empty first screen, which is the one
          // moment on the page where there is nothing else to look at.
          q.from = 0;
          q.to = first ? (0.62 * first.w) / W.total : 0.3;
          q.rIn = 0; q.rOut = 0.65;
        } else if (spec === 'finale') {
          q.from = last ? (last.c0 + 0.4 * last.w) / W.total : 0.7;
          q.to = 1; q.rIn = 0.55; q.rOut = 0;
        } else {
          var n = spec.split(/\s+/).map(parseFloat);
          q.from = isNaN(n[0]) ? 0 : clamp01(n[0]);
          q.to = (n.length > 1 && !isNaN(n[1])) ? clamp01(n[1]) : clamp01(q.from + 0.18);
          if (n.length > 2 && !isNaN(n[2])) q.rIn = clamp01(n[2]);
          if (n.length > 3 && !isNaN(n[3])) q.rOut = clamp01(n[3]);
        }
        if (q.to <= q.from) q.to = clamp01(q.from + 0.05);
        W.copies.push(q);
      });

      worlds.push(W);
    });

    // ---- flow reveals (fire once) ----------------------------------------
    // `cio` is assigned inside the counters IIFE below; it is declared here so
    // destroy() can disconnect it. An IntersectionObserver holds a strong ref to
    // every observed target, and unobserve only runs on first intersection, so a
    // never-revealed element in a removed subtree is retained for the life of the
    // tab, once per re-mount.
    var io = null, cio = null;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          var el = e.target;
          el.classList.add('sc-in');
          var stagger = parseFloat(el.getAttribute('data-sc-stagger'));
          if (!isNaN(stagger)) {
            Array.prototype.forEach.call(el.children, function (kid, i) {
              kid.style.transitionDelay = (i * stagger) + 'ms';
              kid.classList.add('sc-in');
            });
          }
          io.unobserve(el);
        });
      }, { rootMargin: '0px 0px -12% 0px', threshold: 0.01 });
      Array.prototype.forEach.call(root.querySelectorAll('[data-sc-in]'), function (el) { io.observe(el); });
    } else {
      Array.prototype.forEach.call(root.querySelectorAll('[data-sc-in]'), function (el) { el.classList.add('sc-in'); });
    }

    // ---- entry counters (fire once) --------------------------------------
    // A [data-sc-count] outside any pinned act is not scrubbed by scroll; it
    // ticks up once when it enters view, over data-sc-count-ms (default 1400).
    // Same formatting rules as the act counter: write the target as it should
    // render. Reduced motion writes the final value and never animates.
    (function () {
      var ease = function (t) { return 1 - Math.pow(1 - t, 3); };
      var num = function (s) { return parseFloat(String(s).replace(/,/g, '')) || 0; };
      var spec = function (c) { return (c.getAttribute('data-sc-count') || '').trim().split(/\s+/); };
      var els = Array.prototype.filter.call(root.querySelectorAll('[data-sc-count]'), function (c) {
        return !c.closest('[data-sc-act]');
      });
      if (!els.length) return;
      function run(c) {
        var nums = spec(c);
        var a = num(nums[0]), b = num(nums[1]), tpl = nums[1] || '0';
        var ms = parseFloat(c.getAttribute('data-sc-count-ms')) || 1400;
        if (reduce || ms <= 0) { c.textContent = formatNum(b, tpl); return; }
        var t0 = null, last = null;
        function frame(now) {
          if (scDead) return;
          if (t0 === null) t0 = now;
          var t = Math.min((now - t0) / ms, 1);
          var out = formatNum(a + (b - a) * ease(t), tpl);
          if (out !== last) { c.textContent = out; last = out; }
          if (t < 1) requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      }
      els.forEach(function (c) { var n = spec(c); c.textContent = formatNum(num(n[0]), n[1] || '0'); });
      if ('IntersectionObserver' in window) {
        cio = new IntersectionObserver(function (entries) {
          entries.forEach(function (e) {
            if (!e.isIntersecting) return;
            run(e.target); cio.unobserve(e.target);
          });
        }, { rootMargin: '0px 0px -10% 0px', threshold: 0.5 });
        els.forEach(function (c) { cio.observe(c); });
      } else {
        els.forEach(run);
      }
    })();

    // ---- layout -----------------------------------------------------------
    // layout() is split in two so the shared scheduler can batch many instances:
    // every instance writes its heights first, then every instance measures, so
    // N sections cost one forced layout instead of N.
    function layout() {
      // layout() and read() are both on the returned api, so a framework's
      // updated() arriving after destroyed() enters them directly.
      if (scDead) return;
      layoutWrite();
      layoutRead();
    }
    function layoutWrite() {
      if (scDead) return;
      vh = innerHeight; vw = innerWidth;
      acts.forEach(function (a) {
        if (a.pinned) a.el.style.height = (a.span * 100) + 'vh';
      });
      // The spacer is the whole document flow of a worldflight. Its height is
      // the sum of the leg weights plus one viewport: without that extra screen
      // the track runs out at the moment the last leg reaches p=1, so the last
      // leg's final second is a place the reader can never actually stop.
      // Set in pixels, not vh, because .sc-world is sized in svh on phones and a
      // vh/svh mismatch would put the track and the stage on different rulers.
      worlds.forEach(function (W) {
        if (W.spacer) W.spacer.style.height = Math.round((W.total + 1) * vh) + 'px';
      });
    }
    function layoutRead() {
      if (scDead) return;
      acts.forEach(function (a) {
        var r = a.el.getBoundingClientRect();
        a.top = r.top + scrollY;
        a.height = r.height;
      });
      if (acts.length) {
        acts.forEach(function (a) {
          if (a.seq && a.seq.el) {
            var box = a.seq.el.getBoundingClientRect();
            var dpr = Math.min(devicePixelRatio || 1, 2);
            a.seq.el.width = Math.round(box.width * dpr);
            a.seq.el.height = Math.round(box.height * dpr);
            a.seq.drawn = -1;
          }
        });
      }
      // A pinned act whose stage is not actually sticky fails silently: the
      // stage just scrolls by, the copy cues correctly against a frame nobody
      // can see, and every automated check passes. Any author rule that sets
      // `position` on the stage causes it. Say so.
      acts.forEach(function (a) {
        if (!a.pinned || !a.stage || a.stageChecked) return;
        a.stageChecked = true;
        var pos = getComputedStyle(a.stage).position;
        if (pos !== 'sticky' && pos !== '-webkit-sticky') {
          console.warn('[scrollcraft] act "' + (a.el.id || a.device) + '" will not pin: its stage computes ' +
            'position:' + pos + ', not sticky. Something is overriding .sc-stage.', a.stage);
        }
      });

      worlds.forEach(function (W) {
        W.top = W.el.getBoundingClientRect().top + scrollY;
        if (W.checked) return;
        W.checked = true;
        if (!W.stage) {
          console.warn('[scrollcraft] worldflight has no [data-sc-world] stage; nothing will fly.', W.el);
          return;
        }
        if (!W.spacer) {
          console.warn('[scrollcraft] worldflight has no [data-sc-spacer]; the page has no scroll track.', W.el);
        }
        // The same silent failure as an unpinned act, one level worse: a stage
        // that is not fixed scrolls away and takes the whole page with it, while
        // every progress number still reads correctly.
        var wp = getComputedStyle(W.stage).position;
        if (wp !== 'fixed') {
          console.warn('[scrollcraft] worldflight stage computes position:' + wp + ', not fixed. ' +
            'Something is overriding .sc-world, and the flight will scroll off screen.', W.stage);
        }
      });

      needsLayout = false;
      read();
    }

    // ---- video ------------------------------------------------------------
    function loadVideo(a) { loadClip(a.video); }
    function loadClip(V) {
      // Under reduced motion the clip is never fetched. The poster holds the
      // frame and the copy still cues, so the page reads without the decode.
      if (reduce || !V || V.loading) return;
      if (lowData() && V.el.getAttribute('data-sc-load') !== 'always') return;
      if (!clipGate.open) {
        if (!V.queued) { V.queued = true; clipGate.waiting.push(function () { V.queued = false; if (!scDead) loadClip(V); }); }
        return;
      }
      var src = V.el.getAttribute('data-sc-src') ||
                (isMobile() && V.el.getAttribute('data-sc-src-mobile')) ||
                V.el.currentSrc || V.el.src;
      if (isMobile() && V.el.getAttribute('data-sc-src-mobile')) src = V.el.getAttribute('data-sc-src-mobile');
      if (!src) return;
      V.loading = true;
      fetch(src).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); })
        .then(function (blob) {
          // A fetch in flight when destroy() ran resolves anyway. Without this
          // it attaches loadedmetadata/seeked to a detached element, calls
          // read(), arms primeClip's 2s timer and assigns a blob URL nothing
          // will ever revoke, all after teardown reported success.
          if (scDead) return;   // the Blob is unreferenced from here and is collected
          // Listeners and preload BEFORE src. Assigning src starts the load, so
          // attaching afterwards and then calling load() restarts it and aborts
          // the first request (visible as ERR_ABORTED on the blob URL).
          V.el.addEventListener('loadedmetadata', function () {
            V.ready = true;
            // Force one seek even when the target is already 0. The reveal is
            // gated on a 'seeked' event, and the raf loop only seeks when the
            // time actually needs to change, so a clip sitting at the very top
            // of its act would never seek, never fire 'seeked', and never
            // replace its poster until the reader scrolled it off zero.
            try { V.el.currentTime = Math.max(V.target * (V.el.duration || 1), 0.001); } catch (e) {}
            read();
            // Prime the decoder the moment the clip can be primed, without
            // waiting for a gesture. A muted inline play() is allowed with no
            // user activation on every platform except a restricted one (Low
            // Power Mode, data saver), and there the rejection is harmless: the
            // gesture listeners below retry on the next real touch.
            primeClip(V);
          });
          // Reveal only once a real frame has painted. iOS keeps a seeked-but-
          // never-played muted video blank, so hiding the poster on metadata
          // alone flashes an empty stage.
          var reveal = function () {
            if (V.painted || V.failed) return;
            V.painted = true;
            V.host.classList.add('sc-has-clip');
            V.el.classList.add('sc-has-clip');
          };
          V.el.addEventListener('seeked', reveal, { once: true });
          // A clip the browser cannot decode (corrupt file, a codec it lacks, a
          // browser that refuses blob media) must leave the cover picture up. The
          // timer below would otherwise reveal a dead, black <video> over it.
          // Release the blob, stop scrubbing this clip, and let the poster stay.
          V.el.addEventListener('error', function () {
            if (scDead || V.failed) return;
            V.failed = true; V.ready = false; V.painted = false;
            V.host.classList.remove('sc-has-clip');
            V.el.classList.remove('sc-has-clip');
            if (V.objectURL) {
              try { V.el.removeAttribute('src'); V.el.load(); } catch (e) {}
              try { URL.revokeObjectURL(V.objectURL); } catch (e) {}
              V.objectURL = null;
            }
          });
          // Never let visibility depend only on an event that may not arrive.
          // On iOS a clip that has not been played can accept a seek and never
          // fire 'seeked', which leaves the element at opacity 0 for the life of
          // the page: the poster stays up, the act looks frozen, and every later
          // act is fine because by then the reader has touched the screen and
          // the decoder is live. Reveal on a timer as well. A stage that is
          // briefly blank is a smaller fault than one that never shows its clip.
          setTimeout(reveal, 2500);
          V.el.preload = 'auto';
          V.el.muted = true;            // as a property, not only an attribute
          V.el.playsInline = true;
          V.objectURL = URL.createObjectURL(blob);
          V.el.src = V.objectURL;
        })
        .catch(function () { V.loading = false; });
    }

    // ---- image sequence ---------------------------------------------------
    function loadSeq(a) {
      var S = a.seq;
      if (!S || S.frames.length) return;
      for (var i = 0; i < S.count; i++) {
        (function (i) {
          var img = new Image();
          img.decoding = 'async';
          img.src = S.tpl.replace('{i}', String(S.start + i))
                         .replace('{ii}', String(S.start + i).padStart(2, '0'))
                         .replace('{iii}', String(S.start + i).padStart(3, '0'))
                         .replace('{iiii}', String(S.start + i).padStart(4, '0'));
          img.onload = function () { S.loaded++; if (S.loaded === 1) S.drawn = -1; };
          S.frames[i] = img;
        })(i);
      }
    }
    function drawSeq(a) {
      var S = a.seq;
      if (!S || !S.frames.length) return;
      var idx = clamp(Math.round(a.p * (S.count - 1)), 0, S.count - 1);
      if (idx === S.drawn) return;
      var img = S.frames[idx];
      if (!img || !img.complete || !img.naturalWidth) return;
      var cw = S.el.width, ch = S.el.height;
      // cover fit
      var scale = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
      var w = img.naturalWidth * scale, h = img.naturalHeight * scale;
      S.ctx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
      S.drawn = idx;
    }

    // ---- worldflight ------------------------------------------------------
    // t is the position along the flight, measured in viewport-heights of
    // scroll, so every number here is in the same unit the author wrote the
    // weights in. There is no per-segment geometry to read: the stage never
    // moves, so nothing needs measuring on scroll.
    function readWorld(W) {
      if (!W.segs.length) return;
      var S = W.seam;
      var t = clamp((y - W.top) / Math.max(vh, 1), 0, W.total);
      var pr = t / W.total;
      var i, s;

      // The current leg is the last one whose crossfade has begun.
      var k = 0;
      for (i = 0; i < W.segs.length; i++) if (t >= W.segs[i].c0 - S / 2) k = i;

      for (i = 0; i < W.segs.length; i++) {
        s = W.segs[i];
        var local = clamp01((t - s.c0) / Math.max(s.w, 0.001));
        s.local = local;

        // Fetch a leg only while it is within reach. Loading the whole flight up
        // front is tens of megabytes before the first frame paints; loading it
        // on arrival means arriving at a poster.
        if (s.clip && t > s.c0 - 1.6 && t < s.c1 + 1.6) loadClip(s.clip);

        // Opacity. The incoming leg fades UP over the outgoing one, which holds
        // at full strength underneath until it is completely covered. Fading
        // both halves of a crossfade is what puts the page ground through the
        // middle of the seam and reads as a flash.
        var op;
        if (i > k) op = 0;
        else if (i === k) op = i === 0 ? 1 : smooth((t - (s.c0 - S / 2)) / S);
        else op = t < s.c1 + S / 2 ? 1 : 0;

        var z = i === k ? 120 : Math.round(100 + op * 10);
        if (op !== s.op) {
          s.el.style.opacity = op.toFixed(3);
          // A leg at zero must stop compositing entirely. Six full-bleed video
          // layers all painting at opacity 0 costs the same as painting them.
          s.el.style.visibility = op > 0.002 ? 'visible' : 'hidden';
          s.op = op;
        }
        if (z !== s.z) { s.el.style.zIndex = String(z); s.z = z; }

        if (s.clip) {
          s.clip.live = op > 0.002;
          s.clip.target = lingerEase(local, s.linger);
        }
        // Until a real frame has painted, the poster carries the move. A still
        // that sits perfectly still while the page scrolls announces itself as a
        // placeholder; a slow push in reads as the camera already flying.
        if (s.poster && !reduce && !(s.clip && s.clip.painted) && op > 0.002) {
          s.poster.style.transform = 'scale(' + (1.03 + local * 0.14).toFixed(4) + ')';
        }
      }

      for (var c = 0; c < W.copies.length; c++) {
        var q = W.copies[c];
        var win = Math.max(q.to - q.from, 0.001);
        var inEnd = q.from + win * q.rIn;
        var outStart = q.to - win * q.rOut;
        var vis;
        // A hero declares rIn 0, so inEnd sits exactly on `from` and the ramp
        // branch is skipped: the block is simply present from the first pixel.
        if (pr < q.from) vis = 0;
        else if (pr < inEnd) vis = smooth((pr - q.from) / Math.max(inEnd - q.from, 0.001));
        else if (pr <= outStart) vis = 1;
        else vis = smooth(1 - (pr - outStart) / Math.max(q.to - outStart, 0.001));
        vis = clamp01(vis);

        // The ONLY transform on the copy side, and it is capped at 4vh across
        // the whole window. Anything larger stops reading as a parallax layer
        // over a moving world and starts reading as a second page scrolling at a
        // different speed, which is the exact cheapness this mode replaces.
        var wp = clamp01((pr - q.from) / win);
        q.el.style.opacity = vis.toFixed(3);
        q.el.style.transform = reduce ? 'none'
          : 'translate3d(0,' + ((0.5 - wp) * 4).toFixed(2) + 'vh,0)';
        var on = vis > 0.5;
        if (on !== (q.state === 1)) { q.state = on ? 1 : 0; q.el.style.pointerEvents = on ? 'auto' : 'none'; }
      }

      // Publish the route, draw none of it. A gauge, a map, a leg counter and a
      // set of chapter dots are all the same two numbers, and a runtime that
      // ships one of them ships it to every page that uses this mode.
      var cur = W.segs[k];
      W.el.style.setProperty('--sc-seg', String(k));
      W.el.style.setProperty('--sc-segp', cur.local.toFixed(4));
      docEl.style.setProperty('--sc-seg', String(k));
      docEl.style.setProperty('--sc-segp', cur.local.toFixed(4));
      if (k !== W.index) {
        W.index = k;
        try {
          W.el.dispatchEvent(new CustomEvent('sc:waypoint', {
            bubbles: true,
            detail: { index: k, count: W.segs.length, label: cur.label, el: cur.el, progress: pr }
          }));
        } catch (e) {}
      }
    }

    // ---- per-frame scroll read -------------------------------------------
    function read() {
      if (scDead) return;
      y = scrollY || pageYOffset;
      var driftA = null, driftB = null, driftT = 0;
      var maxY = Math.max((document.documentElement.scrollHeight || 0) - vh, 1);

      for (var i = 0; i < acts.length; i++) {
        var a = acts[i];
        var raw;
        if (a.forced !== null) {
          // api.seek(): an editor or a test positions the act directly.
          raw = a.forced;
        } else if (a.pinned) {
          var travel = Math.max(a.height - vh, 1);
          raw = clamp01((y - a.top) / travel);
        } else {
          raw = clamp01((y + vh - a.top) / (a.height + vh));
        }
        a.raw = raw;
        a.p = a.dwell ? dwell(raw, a.dwell) : raw;

        // Clip time is NOT cue time. Cues belong to the pin, so they keep using
        // `p`. The clip belongs to the stage, and the stage is on screen for one
        // viewport before the pin starts and one after it ends. Driving the clip
        // from `p` therefore parks it on frame one for the whole entry slide and
        // on its last frame for the whole exit slide, which is a still
        // photograph moving up the screen under the reader's hand.
        //
        // So map the clip across the stage's entire visible life instead. Both
        // ends are clamped to scroll that actually exists: an act at the top of
        // the document has no entry slide and must still start on frame one, and
        // an act near the bottom must still reach its last frame while the page
        // can still scroll.
        a.vp = a.p;
        if (a.pinned && !a.clipTravel && a.forced === null) {
          var startY = a.top - Math.min(vh, a.top);
          var endY = Math.min(a.top + a.height, maxY);
          var vraw = clamp01((y - startY) / Math.max(endY - startY, 1));
          a.vp = a.dwell ? dwell(vraw, a.dwell) : vraw;
        }
        a.live = a.forced !== null || ((y > a.top - vh * 1.25) && (y < a.top + a.height + vh * 1.25));
        var pStr = a.p.toFixed(4);
        if (pStr !== a.pStr) { a.el.style.setProperty('--sc-p', pStr); a.pStr = pStr; }

        // Fetch earlier than we drive. A 1080p clip is megabytes, and a reader
        // who scrolls briskly will otherwise arrive at a stage that is still
        // downloading and see a poster where the camera move should be.
        var warm = a.forced !== null || ((y > a.top - vh * 3) && (y < a.top + a.height + vh * 1.5));
        if (warm) {
          if (a.video) loadVideo(a);
          if (a.seq) loadSeq(a);
        }
        if (a.live && a.seq) drawSeq(a);
        if (a.video) { a.video.live = a.live; if (a.video.ready) a.video.target = a.vp; }

        // horizontal rail
        if (a.rail) {
          var over = a.rail.scrollWidth - vw;
          if (over > 0) {
            var extra = over * (a.railExtra || 0);
            a.rail.style.transform = 'translate3d(' + (-(over + extra) * a.p).toFixed(2) + 'px,0,0)';
          }
        }

        if (!a.live) {
          // An act that scrolls out of range must release its cues rather than
          // freezing them at whatever they last were. A "hold" cue left at
          // opacity 1 keeps its element hit-testable and paintable long after
          // its act is gone, which shows up as a stray headline over a later
          // section. Zero once, then leave it alone.
          if (a.parked !== true) {
            for (var z = 0; z < a.cues.length; z++) {
              var pq = a.cues[z];
              pq.el.style.opacity = '0';
              pq.el.style.pointerEvents = 'none';
              pq.state = 0;
              pq.lastO = null; pq.lastT = null;
              if (pq.units) for (var zu = 0; zu < pq.units.length; zu++) pq.units[zu].style.opacity = '0';
            }
            a.parked = true;
          }
          continue;
        }
        a.parked = false;

        // cues
        for (var c = 0; c < a.cues.length; c++) {
          var q = a.cues[c];
          var vis, E = q.ease;
          if (q.to === null) {
            vis = E((a.p - q.from) / 0.18);
          } else {
            var win = Math.max(q.to - q.from, 0.001);
            var inEnd = q.from + win * q.rIn;        // full opacity from here
            var outStart = q.to - win * q.rOut;      // starts leaving here
            if (a.p < inEnd) vis = E((a.p - q.from) / Math.max(inEnd - q.from, 0.001));
            else if (a.p <= outStart) vis = 1;       // the plateau
            else vis = Math.min(E(1 - (a.p - outStart) / Math.max(q.to - outStart, 0.001)), 1);
          }
          // `back` easing overshoots 1: the translation keeps the overshoot,
          // opacity does not.
          var visT = vis;
          vis = clamp01(vis);

          if (q.kinetic) {
            if (!q.units) q.units = splitText(q.el, q.kinetic);
            var n = q.units.length;
            // Stagger across the reveal window. 0.62 spread leaves the tail of
            // the window for the last unit to finish, so the line lands together
            // rather than trickling.
            for (var u = 0; u < n; u++) {
              var uStart = (u / Math.max(n, 1)) * 0.62;
              var uv = clamp01((vis - uStart) / (1 - 0.62 + 0.001));
              uv = smooth(uv);
              q.units[u].style.opacity = uv.toFixed(3);
              q.units[u].style.transform = reduce ? 'none'
                : 'translate3d(0,' + ((1 - uv) * 100).toFixed(2) + '%,0)';
            }
            q.el.style.opacity = '1';
            q.lastO = null; q.lastT = null;
          } else {
            // Only write what changed: an unchanged opacity or transform costs a
            // style invalidation for nothing, and a plateau is most of a cue.
            var oStr = vis.toFixed(3);
            if (oStr !== q.lastO) { q.el.style.opacity = oStr; q.lastO = oStr; }
            var tStr;
            if (reduce) tStr = 'none';
            else if (q.fx === 'fade') tStr = 'none';
            else if (q.fx === 'scale') tStr = 'scale(' + (0.92 + 0.08 * visT).toFixed(4) + ')';
            else if (q.fx === 'zoom') tStr = 'scale(' + (1 + (1 - visT) * 0.12).toFixed(4) + ')';
            else if (q.fx === 'slide-left') tStr = 'translate3d(' + (-(1 - visT) * 8 * q.rise).toFixed(2) + 'vw,0,0)';
            else if (q.fx === 'slide-right') tStr = 'translate3d(' + ((1 - visT) * 8 * q.rise).toFixed(2) + 'vw,0,0)';
            else tStr = 'translate3d(0,' + ((1 - visT) * 2.4 * q.rise).toFixed(2) + 'vh,0)';
            if (tStr !== q.lastT) { q.el.style.transform = tStr; q.lastT = tStr; }
          }
          var on = vis > 0.5;
          if (on !== (q.state === 1)) { q.state = on ? 1 : 0; q.el.style.pointerEvents = on ? 'auto' : 'none'; }
        }

        // parallax
        if (!reduce) {
          for (var pz = 0; pz < a.parallax.length; pz++) {
            var pp = a.parallax[pz];
            pp.el.style.transform = 'translate3d(0,' + (pp.rate * (a.p - 0.5) * 100).toFixed(2) + 'px,0)';
          }
        }

        // scale / rotate motions
        for (var mo = 0; mo < a.motions.length; mo++) {
          var M2 = a.motions[mo];
          var mt = M2.ease((a.p - M2.from) / Math.max(M2.to - M2.from, 0.001));
          var mStr = reduce ? 'none'
            : 'translate3d(0,0,0) scale(' + lerp(M2.s0, M2.s1, mt).toFixed(4) + ') rotate(' + lerp(M2.r0, M2.r1, mt).toFixed(3) + 'deg)';
          if (mStr !== M2.last) { M2.el.style.transform = mStr; M2.last = mStr; }
        }

        // reveals
        for (var rv = 0; rv < a.reveals.length; rv++) {
          var R = a.reveals[rv];
          var t = R.ease((a.p - R.from) / Math.max(R.to - R.from, 0.001));
          var pct = ((1 - t) * 100).toFixed(2);
          R.el.style.clipPath =
            R.dir === 'down' ? 'inset(' + pct + '% 0 0 0)' :
            R.dir === 'left' ? 'inset(0 ' + pct + '% 0 0)' :
            R.dir === 'right' ? 'inset(0 0 0 ' + pct + '%)' :
            R.dir === 'iris' ? 'circle(' + (t * 78).toFixed(2) + '% at 50% 50%)' :
                               'inset(0 0 ' + pct + '% 0)';
        }

        // counters
        for (var ct = 0; ct < a.counts.length; ct++) {
          var K = a.counts[ct];
          var kt = K.ease((a.p - K.from) / Math.max(K.to - K.from, 0.001));
          var val = lerp(K.a, K.b, kt);
          var out = formatNum(val, K.tpl);
          if (out !== K.last) { K.el.textContent = out; K.last = out; }
        }
      }

      for (var w = 0; w < worlds.length; w++) readWorld(worlds[w]);

      // background drift
      for (var d = 0; d < drifts.length; d++) {
        var D = drifts[d];
        if (D.act.raw > 0 && D.act.raw < 1) {
          driftA = D; driftT = smooth(D.act.raw / 0.35);
          driftB = drifts[d - 1] || D;
          break;
        }
        if (D.act.raw >= 1) { driftA = D; driftB = D; driftT = 1; }
      }
      if (driftA) {
        scopeEl.style.setProperty('--sc-canvas', mixColor(driftB.rgb, driftA.rgb, driftT));
      }

      if (progressBar) {
        var max = Math.max(document.body.scrollHeight - vh, 1);
        progressBar.style.transform = 'scaleX(' + clamp01(y / max).toFixed(4) + ')';
      }
      // A new target was just written: let the (otherwise sleeping) clip loop walk to it.
      if (playheads.length) Sched.wake(job);
    }

    // ---- video seek loop --------------------------------------------------
    // Split from read() on purpose: seeking is asynchronous and rate-limited by
    // the decoder, while read() must stay cheap enough to run on every scroll
    // event. The lerp here is also what turns a jittery wheel into a glide.
    function tick() {
      if (scDead) return false;
      var busy = false;
      // Deadband. A phone decoder cannot service a seek every frame, so asking
      // for one costs more than it shows; 20ms of clip is under a frame of
      // footage anyway.
      var eps = isMobile() ? 0.02 : 0.008;
      for (var i = 0; i < playheads.length; i++) {
        var V = playheads[i];
        if (!V.ready) continue;
        // Never queue a seek while the decoder is still resolving the last one.
        // On a phone a fast flick otherwise piles seeks up and freezes the clip.
        // But a seek that never completes would freeze the clip for the life of
        // the page through this very guard, so a seek stuck past 700ms is
        // re-issued rather than waited on forever.
        if (V.el.seeking) {
          var nw = performance.now();
          if (!V.stuckAt) V.stuckAt = nw;
          else if (nw - V.stuckAt > 700) {
            V.stuckAt = nw;
            try { V.el.currentTime = V.el.currentTime + 0.001; } catch (e) {}
          }
          busy = true;      // keep the loop alive until the decoder lands
          continue;
        }
        V.stuckAt = 0;
        // An offscreen clip that has already arrived stops costing anything.
        if (!V.live && Math.abs(V.cur - V.target) < 0.002) continue;
        V.cur += (V.target - V.cur) * (reduce ? 1 : V.lerp);
        var dur = V.el.duration || 1;
        var t = clamp(V.cur, 0, 0.999) * dur;
        if (Math.abs(V.el.currentTime - t) > eps) { try { V.el.currentTime = t; busy = true; } catch (e) {} }
        // Still walking toward the target? Then the loop must run again. Once the
        // playhead has arrived the loop goes to sleep and costs nothing until the
        // next scroll writes a new target (read() wakes it).
        if (Math.abs(V.cur - V.target) >= 0.0005) busy = true;
      }
      return busy;
    }

    // iOS will not paint a muted video that has never been handed a user
    // gesture, so a clip can be loaded, seeked and still show nothing.
    //
    // This used to fire once, on the first touch, across every playhead. That
    // loses a race it cannot win. The first act's clip is still being fetched
    // when the reader's first touch arrives (they touch the screen in order to
    // scroll, and the clip is megabytes) so play() is called on a video with
    // no source, does nothing, and the one shot is spent. Every later act loads
    // long after that touch, with user activation already granted, and works
    // without ever needing this. That is the exact shape of the bug: the hero
    // frozen, everything below it fine.
    //
    // So: keep listening, prime each clip once it actually has a source, and
    // stop only when they are all done. And force a seek afterwards, because a
    // primed decoder still shows the stale frame until something asks it for a
    // different time, and the deadband in tick() will not ask if the playhead is
    // already where it should be.
    var primedCount = 0;
    function primeClip(V) {
      // priming guards the retry: play() is a promise, and calling it again
      // while the last one is unsettled produces "interrupted by pause" and can
      // leave the element playing.
      if (V.primed || V.priming || !V.el.src) return;
      V.priming = true;
      var done = function () {
        V.priming = false;
        if (!V.primed) { V.primed = true; primedCount++; }
        try { V.el.pause(); } catch (e) {}
        // repaint: nudge past the deadband so the next tick writes for real
        try {
          var dur = V.el.duration || 1;
          V.cur = clamp(V.cur, 0, 0.999);
          V.el.currentTime = clamp(V.cur * dur + 0.05, 0, dur * 0.999);
        } catch (e) {}
      };
      var fail = function () { V.priming = false; };
      // A play() promise is allowed to stay pending forever (iOS does this to a
      // video it has decided not to start). If that happened here, `priming`
      // would jam and no gesture could ever retry, so the flag is released on a
      // timer as well. A late resolution after the release still lands in
      // done(), which is idempotent.
      setTimeout(function () { if (V.priming) fail(); }, 2000);
      var pr;
      try { pr = V.el.play(); } catch (e) { fail(); return; }
      if (pr && pr.then) pr.then(done, fail);
      else done();
    }
    function prime() {
      for (var i = 0; i < playheads.length; i++) primeClip(playheads[i]);
      if (playheads.length && primedCount >= playheads.length) {
        off('touchstart', prime);
        off('touchend', prime);
        off('pointerdown', prime);
        off('click', prime);
        off('scroll', prime);
      }
    }
    // touchend and click are here because the HTML spec's list of activation-
    // triggering events includes touchend but NOT touchstart. A restricted
    // device (Low Power Mode) that rejects the touchstart prime for lacking
    // activation gets a second, valid chance the moment the finger lifts.
    // An instance with no scrub clip has nothing to prime, so it registers none
    // of these (before 1.0 every instance held all five for its whole life).
    if (playheads.length) {
      on('touchstart', prime);
      on('touchend', prime);
      on('pointerdown', prime);
      on('click', prime);
      on('scroll', prime);
    }

    // ---- pointer devices --------------------------------------------------
    var tilts = [], magnets = [], spots = [];
    var pointerTick = null;
    function initPointer() {
      if (reduce || !fineMQ.matches) return;
      Array.prototype.forEach.call(root.querySelectorAll('[data-sc-tilt]'), function (el) {
        tilts.push({ el: el, max: parseFloat(el.getAttribute('data-sc-tilt')) || 6, x: 0, ty: 0, tx: 0, y: 0 });
      });
      Array.prototype.forEach.call(root.querySelectorAll('[data-sc-magnet]'), function (el) {
        magnets.push({ el: el, k: parseFloat(el.getAttribute('data-sc-magnet')) || 0.3, x: 0, y: 0, tx: 0, ty: 0 });
      });
      Array.prototype.forEach.call(root.querySelectorAll('[data-sc-spotlight]'), function (el) {
        spots.push(el);
      });
      if (!tilts.length && !magnets.length && !spots.length) return;

      on('pointermove', function (e) {
        if (e.pointerType !== 'mouse') return;
        for (var i = 0; i < tilts.length; i++) {
          var T = tilts[i], r = T.el.getBoundingClientRect();
          if (r.bottom < -200 || r.top > vh + 200) { T.tx = 0; T.ty = 0; continue; }
          var nx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
          var ny = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
          var inside = Math.abs(nx) < 1.6 && Math.abs(ny) < 1.6;
          T.tx = inside ? clamp(ny, -1, 1) * -T.max : 0;
          T.ty = inside ? clamp(nx, -1, 1) * T.max : 0;
        }
        for (var m = 0; m < magnets.length; m++) {
          var M = magnets[m], mr = M.el.getBoundingClientRect();
          var dx = e.clientX - (mr.left + mr.width / 2);
          var dy = e.clientY - (mr.top + mr.height / 2);
          var near = Math.abs(dx) < mr.width && Math.abs(dy) < mr.height * 2.5;
          M.tx = near ? dx * M.k : 0;
          M.ty = near ? dy * M.k : 0;
        }
        for (var s = 0; s < spots.length; s++) {
          var sr = spots[s].getBoundingClientRect();
          spots[s].style.setProperty('--sc-mx', clamp01((e.clientX - sr.left) / sr.width).toFixed(3));
          spots[s].style.setProperty('--sc-my', clamp01((e.clientY - sr.top) / sr.height).toFixed(3));
        }
        wakeJob();
      }, { passive: true });

      pointerTick = function () {
        if (scDead) return false;
        var moving = false;
        // Interpolate toward the target rather than tracking the pointer
        // directly. Direct tracking reads as artificial because it carries no
        // momentum; the lerp gives it weight.
        for (var i = 0; i < tilts.length; i++) {
          var T = tilts[i];
          T.x += (T.tx - T.x) * 0.09; T.y += (T.ty - T.y) * 0.09;
          if (Math.abs(T.x) > 0.001 || Math.abs(T.y) > 0.001) {
            T.el.style.transform = 'perspective(1100px) rotateX(' + T.x.toFixed(3) + 'deg) rotateY(' + T.y.toFixed(3) + 'deg)';
          }
          if (Math.abs(T.x - T.tx) > 0.0005 || Math.abs(T.y - T.ty) > 0.0005) moving = true;
        }
        for (var m = 0; m < magnets.length; m++) {
          var M = magnets[m];
          M.x += (M.tx - M.x) * 0.12; M.y += (M.ty - M.y) * 0.12;
          M.el.style.transform = 'translate3d(' + M.x.toFixed(2) + 'px,' + M.y.toFixed(2) + 'px,0)';
          if (Math.abs(M.x - M.tx) > 0.0005 || Math.abs(M.y - M.ty) > 0.0005) moving = true;
        }
        return moving;
      };
      wakeJob();
    }

    // ---- wiring -----------------------------------------------------------
    // One scroll listener for the whole document (the Hub); this instance only
    // marks itself dirty, and the shared frame loop reads it. An instance that is
    // far outside the viewport (job.inRange === false) ignores scroll entirely.
    var wasConnected = !!root.isConnected;
    function wakeJob() { Sched.wake(job); }
    on('scroll', function () {
      if (scDead || !job.inRange) return;
      job.dirty = true;
      Sched.wake(job);
    });
    job.layoutWrite = layoutWrite;
    job.layoutRead = layoutRead;
    job.step = function () {
      if (scDead) return false;
      // Reliable cleanup: a section removed from the document (a router, a page
      // builder re-render, a deleted widget) destroys itself instead of waiting
      // for someone to call destroy().
      if (wasConnected && !root.isConnected) { api.destroy(); return false; }
      if (job.dirty) { job.dirty = false; read(); }
      var busy = tick();
      if (pointerTick && pointerTick()) busy = true;
      if (job.suspendPending) { job.suspendPending = false; job.inRange = false; }
      return busy;
    };

    // Keyboard focus on a pinned or panning act. The browser's own
    // scroll-into-view parks the focused element barely on screen, which is
    // exactly the scroll position at which its cue has not opened yet, so focus
    // lands on a control nobody can see and every automated opacity check still
    // passes. Centring the act instead is a position where the cue is lit by
    // definition. behavior:'instant' on purpose: scrollcraft.css sets
    // scroll-behavior:smooth, so the default animates the jump and focus sits
    // off screen for the whole of a multi-screen glide.
    on('focusin', function (e) {
      var el = e.target;
      if (!el || !el.closest) return;
      var act = el.closest('[data-sc-act]');
      if (!act || !root.contains(act)) return;
      var cue = el.closest('[data-sc-cue]');
      if (!cue) return;
      if (parseFloat(getComputedStyle(cue).opacity || '1') > 0.85) return;
      el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      // A pinned act's stage is sticky, so scrollIntoView alone cannot reach a
      // cue that is keyed late in the act: the element is already "on screen"
      // and the page barely moves. Take the reader to the middle of the cue's
      // window instead, so keyboard focus never lands on something invisible.
      if (parseFloat(getComputedStyle(cue).opacity || '1') > 0.85) return;
      var A = null, Q = null;
      for (var ai = 0; ai < acts.length && !Q; ai++) {
        if (acts[ai].el !== act) continue;
        A = acts[ai];
        for (var qi = 0; qi < A.cues.length; qi++) if (A.cues[qi].el === cue) { Q = A.cues[qi]; break; }
      }
      if (!A || !Q || !A.pinned || A.dwell) return;
      // A cue with no end fades in over 0.18 and then holds, so land just past
      // the fade; a windowed cue is fullest in the middle of its window.
      var at = Q.to === null ? Q.from + 0.2 : Q.from + (Q.to - Q.from) / 2;
      var target = A.top + clamp01(at) * Math.max(A.height - vh, 1);
      window.scrollTo({ top: Math.round(target), behavior: 'instant' });
    });

    var lastW = innerWidth;
    on('resize', function () {
      // Ignore URL-bar-only height changes on phones. Relaying out on those
      // makes the page jump under the reader's thumb for no reason.
      if (scDead) return;
      if (innerWidth === lastW && isMobile()) { vh = innerHeight; return; }
      lastW = innerWidth;
      // Batched with every other instance in the next frame (all writes, then
      // all reads). A suspended instance re-measures when it comes back.
      if (!job.inRange) { job.relayoutOnEnter = true; return; }
      job.needLayout = true;
      job.dirty = true;
      Sched.wake(job);
      settle();
    });

    if (document.fonts && document.fonts.ready) {
      // Line splitting measures line boxes, so it has to wait for the real face.
      document.fonts.ready.then(function () {
        if (scDead) return;
        acts.forEach(function (a) { a.cues.forEach(function (q) { if (q.kinetic && q.units) { q.el.__scSplit = null; q.units = null; } }); });
        job.needLayout = true; job.dirty = true; Sched.wake(job);
        settle();
      });
    }

    layout();
    initPointer();
    Sched.add(job);
    Sched.wake(job);
    // Scoped mode hides cues only once .sc-ready is present (see scope-css.mjs),
    // so write the first frame of inline styles BEFORE adding it. Otherwise a
    // visitor sees the content flash in and vanish for one frame. Classic mode
    // keeps its original order.
    if (scoped) { try { read(); } catch (e) { /* stay visible */ } }
    scopeEl.classList.add('sc-ready');

    var api = { layout: layout, read: read, acts: acts, worlds: worlds, clips: playheads, lerp: LERP,
                scoped: scoped, dead: false, diagnose: function () { return diagnose(root); },
                root: root, job: job };
    // Position every act of this instance directly, with no scrolling: the
    // engine-driven preview an editor needs. seek(0.4) renders p = 0.4 (clamped);
    // seek(null) hands the acts back to the scroll position. Returns the p used.
    api.seek = function (p) {
      var v = (p === null || p === undefined || isNaN(+p)) ? null : clamp01(+p);
      for (var si = 0; si < acts.length; si++) acts[si].forced = v;
      job.inRange = true;
      job.dirty = true;
      Sched.wake(job);
      return v;
    };
    // Re-read data-sc-span (a responsive breakpoint changed it) and re-measure.
    // Cheaper than destroy + mount: nothing is torn down, no clip is re-fetched.
    api.refresh = function () {
      if (scDead) return;
      for (var ri = 0; ri < acts.length; ri++) {
        var ra = acts[ri];
        if (ra.pinned) ra.span = parseFloat(ra.el.getAttribute('data-sc-span')) || 1.5;
      }
      job.needLayout = true; job.dirty = true; Sched.wake(job);
    };
    // The effective motion preference changed (system setting or setMotion).
    // Forget every cached write so the next read repaints in the new mode.
    api.motionChanged = function () {
      if (scDead) return;
      for (var mi = 0; mi < acts.length; mi++) {
        var ma = acts[mi];
        for (var mc = 0; mc < ma.cues.length; mc++) { ma.cues[mc].lastO = null; ma.cues[mc].lastT = null; }
        for (var mm = 0; mm < ma.motions.length; mm++) ma.motions[mm].last = null;
        if (reduce) for (var mp = 0; mp < ma.parallax.length; mp++) ma.parallax[mp].el.style.transform = '';
      }
      job.dirty = true; job.inRange = true; Sched.wake(job);
    };
    // Far outside the viewport an instance is asleep: no scroll reads, no frames.
    // One observer per scoped instance; classic whole-page mounts never suspend.
    var rangeIO = null;
    if (scoped && opts.suspend !== false && 'IntersectionObserver' in window) {
      rangeIO = new IntersectionObserver(function (entries) {
        if (scDead) return;
        var e = entries[entries.length - 1];
        if (wasConnected && !root.isConnected) { api.destroy(); return; }
        if (e.isIntersecting) {
          if (!job.inRange) {
            job.inRange = true; job.dirty = true;
            if (job.relayoutOnEnter) { job.relayoutOnEnter = false; job.needLayout = true; }
            Sched.wake(job);
          }
        } else if (job.inRange && !job.suspendPending) {
          job.dirty = true; job.suspendPending = true;   // one last read parks the cues
          Sched.wake(job);
        }
      }, { rootMargin: '300% 0px 300% 0px', threshold: 0 });
      rangeIO.observe(root);
    }
    api.isSuspended = function () { return !job.inRange; };
    // Idempotent: a second call is a no-op, because a framework's teardown hook
    // can run after the element is already gone.
    api.destroy = function () {
      if (scDead) return;
      scDead = true;
      api.dead = true;
      for (var i = 0; i < scListeners.length; i++) {
        Hub.off(scListeners[i][0], scListeners[i][1]);
      }
      scListeners.length = 0;
      Sched.remove(job);
      job.awake = false;
      if (rangeIO) { rangeIO.disconnect(); rangeIO = null; }
      // Both observers, or every element they still watch stays reachable.
      if (io) { io.disconnect(); io = null; }
      if (cio) { cio.disconnect(); cio = null; }
      // A blob URL is a document-lifetime reference to a whole decoded clip, so
      // an unreleased one is the largest thing a re-mount can leak. Detaching
      // the source needs the removeAttribute + load() pair: revoking alone
      // leaves the element holding the resource.
      for (var v = 0; v < playheads.length; v++) {
        var V = playheads[v];
        try { V.el.pause(); } catch (e) {}
        if (V.objectURL) {
          try { V.el.removeAttribute('src'); V.el.load(); } catch (e) {}
          URL.revokeObjectURL(V.objectURL);
          V.objectURL = null;
        }
      }
      var at = global.ScrollCraft.instances.indexOf(api);
      if (at !== -1) global.ScrollCraft.instances.splice(at, 1);
      // Document-global, while the instance is not: only the last one out drops
      // it, or a second stage on the page loses its no-transition guard.
      if (scoped) {
        scopeEl.classList.remove('sc-ready');
        if (root.__scApi === api) root.__scApi = null;
      } else if (!global.ScrollCraft.instances.some(function (i) { return !i.scoped; })) {
        document.documentElement.classList.remove('sc-ready');
      }
    };
    failSafeAbort = null;
    global.ScrollCraft.instances.push(api);
    if (scoped) {
      root.__scApi = api;
      if (opts.diagnose !== false && global.console && console.warn) {
        diagnose(root).forEach(function (i) { console.warn('ScrollCraft: ' + i.message, i.element); });
      }
    }
    settle();
    return api;
  }

  // Several instances share one document, so one instance's layout can move
  // another's acts. A single frame after any layout-changing event, every live
  // instance re-measures, batched (all writes, then all reads) by the shared
  // scheduler. Cheap, idempotent, and a no-op for a lone instance.
  var settling = false;
  function settle() {
    if (settling || global.ScrollCraft.instances.length < 2) return;
    settling = true;
    requestAnimationFrame(function () {
      settling = false;
      var list = global.ScrollCraft.instances.slice();
      for (var i = 0; i < list.length; i++) {
        var j = list[i].job;
        if (list[i].dead || !j) continue;
        if (!j.inRange) { j.relayoutOnEnter = true; continue; }
        j.needLayout = true; j.dirty = true; Sched.wake(j);
      }
    });
  }

  // ---- lazy mounting --------------------------------------------------------
  // mountLazy() does the cheap thing now and the expensive thing later. Now: it
  // reserves the height the pinned act will have (one style write, no layout
  // read), so the page below does not move when the section really mounts: no
  // layout shift. Later: one shared IntersectionObserver mounts the section a
  // couple of viewports before it can be seen. Sections far down a long page
  // therefore cost nothing at load.
  var pending = [];
  var lazyIO = null;
  function reserve(root) {
    var els = root.querySelectorAll('[data-sc-act="pin"],[data-sc-act="scrub"],[data-sc-act="pan"]');
    for (var i = 0; i < els.length; i++) {
      var span = parseFloat(els[i].getAttribute('data-sc-span')) || 1.5;
      els[i].style.height = (span * 100) + 'vh';
    }
  }
  function lazyObserver() {
    if (lazyIO) return lazyIO;
    lazyIO = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (!entries[i].isIntersecting) continue;
        var h = entries[i].target.__scLazy;
        if (h) h.mountNow();
      }
    }, { rootMargin: '200% 0px 200% 0px', threshold: 0 });
    return lazyIO;
  }
  function mountLazy(root, opts) {
    root = typeof root === 'string' ? document.querySelector(root) : root;
    if (!root || root.nodeType !== 1) throw new Error('ScrollCraft.mountLazy: needs an element');
    if (root.__scApi && !root.__scApi.dead) return root.__scApi;
    if (root.__scLazy) return root.__scLazy;
    if (!('IntersectionObserver' in window)) return mount(root, opts);
    reserve(root);
    var h = {
      lazy: true, mounted: false, dead: false, api: null, root: root,
      mountNow: function () {
        if (h.dead || h.mounted) return h.api;
        h.mounted = true;
        release();
        try { h.api = mount(root, opts); }
        catch (e) { if (global.console && console.error) console.error('ScrollCraft: a section failed to mount and was left as plain content.', e); }
        return h.api;
      },
      destroy: function () {
        if (h.dead) return;
        h.dead = true;
        release();
        if (h.api && !h.api.dead) h.api.destroy();
      }
    };
    function release() {
      if (lazyIO) lazyIO.unobserve(root);
      var at = pending.indexOf(h);
      if (at !== -1) pending.splice(at, 1);
      if (root.__scLazy === h) root.__scLazy = null;
    }
    root.__scLazy = h;
    pending.push(h);
    lazyObserver().observe(root);
    return h;
  }

  // Mount every scoped root on the page (or under `scope`). Already-mounted
  // roots return their existing instance. { lazy: true } defers each mount until
  // the section is near the viewport (see mountLazy).
  function mountAll(scope, opts) {
    var nodes = (scope && scope.querySelectorAll ? scope : document).querySelectorAll('.sc-root');
    var out = [];
    // One broken section must not stop the others from mounting.
    for (var i = 0; i < nodes.length; i++) {
      try { out.push(opts && opts.lazy ? mountLazy(nodes[i], opts) : mount(nodes[i], opts)); }
      catch (e) { if (global.console && console.error) console.error('ScrollCraft: a section failed to mount and was left as plain content.', e); }
    }
    return out;
  }

  // Destroy every instance whose section has left the document and cancel every
  // lazy mount whose section has too. Instances also do this themselves on their
  // next frame; this is for a caller that wants it done now. Returns the count.
  function prune() {
    var n = 0;
    global.ScrollCraft.instances.slice().forEach(function (api) {
      if (api.root && api.root.nodeType === 1 && !api.root.isConnected && api.root !== document.documentElement) {
        try { api.destroy(); n++; } catch (e) { /* already gone */ }
      }
    });
    pending.slice().forEach(function (h) {
      if (!h.root.isConnected) { h.destroy(); n++; }
    });
    return n;
  }

  // Page-level motion override: 'off' behaves exactly like the system's
  // prefers-reduced-motion for this page (the accessible "pause animations"
  // switch); 'auto' (or null) returns control to the system setting.
  function applyMotion() {
    var next = reduceMQ.matches || motionOverride === 'off';
    if (next === reduce) return;
    reduce = next;
    global.ScrollCraft.reduce = reduce;
    global.ScrollCraft.instances.slice().forEach(function (api) { if (api.motionChanged) api.motionChanged(); });
    try { document.documentElement.classList.toggle('sc-motion-off', motionOverride === 'off'); } catch (e) {}
    try { document.dispatchEvent(new CustomEvent('sc:motion', { detail: { reduce: reduce } })); } catch (e) {}
  }
  function setMotion(mode) {
    motionOverride = mode === 'off' ? 'off' : null;
    applyMotion();
    try { document.documentElement.classList.toggle('sc-motion-off', motionOverride === 'off'); } catch (e) {}
    return motionOverride === null ? 'auto' : 'off';
  }
  // Live: a change to the system setting while the page is open.
  if (reduceMQ.addEventListener) reduceMQ.addEventListener('change', applyMotion);
  else if (reduceMQ.addListener) reduceMQ.addListener(applyMotion);

  // The instance list is not an API for the page. It is how the verification
  // harness reads the real playhead records: a screenshot taken mid-lerp is a
  // frame the page never actually holds, so the harness has to be able to ask
  // whether the playhead has arrived rather than guess with a timeout.
  global.ScrollCraft = {
    version: '1.1.0', apiVersion: 1,
    mount: mount, mountAll: mountAll, mountLazy: mountLazy, prune: prune, setMotion: setMotion,
    diagnose: diagnose, reduce: reduce, instances: [], pending: pending,
    // Runtime counters, for tests and benchmarks: real window listeners held by
    // the whole runtime, frames run by the shared loop, and live jobs.
    stats: function () { return { listenerTypes: Hub.active(), frames: Sched.frames, scheduled: Sched.scheduled, jobs: Sched.jobs, pending: pending.length }; }
  };
})(window);

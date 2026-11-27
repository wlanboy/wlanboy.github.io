(function () {
  const NS = "http://www.w3.org/2000/svg";
  const DATA = window.CONSTELLATIONS || [];
  const CROSS = window.CROSS_EDGES || [];

  function starColor(hue, mag) {
    const L = mag === 1 ? 0.93 : mag === 2 ? 0.80 : 0.64;
    const C = mag === 1 ? 0.14 : mag === 2 ? 0.12 : 0.09;
    return `oklch(${L} ${C} ${hue})`;
  }
  function hash(str) { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return h; }
  function jitter(id, spread) { return ((hash(id) >>> 0) % 1000) / 1000 * spread - spread / 2; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  // Keep the always-on radial label short enough to never outrun its card at any orbit angle;
  // the full name is always available in the detail panel and as an accessible label.
  function truncateLabel(label) { return label.length > 17 ? label.slice(0, 16) + '…' : label; }
  function starById(id) {
    for (const c of DATA) { const s = c.stars.find(s => s.id === id); if (s) return { star: s, cluster: c }; }
    return null;
  }

  const RING_R = { 1: 50, 2: 88, 3: 124 };
  const GOLDEN_ANGLE = 137.50776;
  const PLANET_R = { 1: 6.5, 2: 5, 3: 3.8 };
  // degrees/sec, signed for direction; slow ambient drift so labels stay legible
  const RING_SPEED = { 1: 360 / 150, 2: -(360 / 230), 3: 360 / 360 };

  const grid = document.getElementById('grid');
  const detail = document.getElementById('detail');
  const detailBody = document.getElementById('detailBody');
  const beamLayer = document.getElementById('beamLayer');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let totalStars = 0;
  DATA.forEach(c => totalStars += c.stars.length);
  document.getElementById('stats').textContent =
    `${DATA.length} systeme · ${totalStars} nodes · ${CROSS.length} cross-links`;

  // ---- background dust ----
  (function dust() {
    const svg = document.getElementById('dust');
    let seed = 1337;
    function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed % 10000) / 10000; }
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 130; i++) {
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', (rnd() * 100) + '%');
      c.setAttribute('cy', (rnd() * 100) + '%');
      c.setAttribute('r', (rnd() * 1 + 0.3).toFixed(2));
      c.setAttribute('fill', 'oklch(0.85 0.02 250)');
      c.setAttribute('opacity', (rnd() * 0.5 + 0.08).toFixed(2));
      frag.appendChild(c);
    }
    svg.appendChild(frag);
  })();

  // ---- build systems ----
  const systems = [];

  DATA.forEach(c => {
    const wrap = document.createElement('div');
    wrap.className = 'system';
    wrap.style.setProperty('--hue', c.hue);

    const sys = { id: c.id, el: wrap, hue: c.hue, elapsed: 0, frozen: false, pinned: false, visible: true, planets: [] };

    // Golden-angle distribution across ALL stars in the system (not per-ring) so
    // labels on different rings never cluster at similar angles and collide.
    const clusterPhase = (hash(c.id) >>> 0) % 360;
    let ringsMarkup = '';
    c.stars.forEach((s, i) => {
      const m = s.mag;
      const baseAngle = (i * GOLDEN_ANGLE + clusterPhase) % 360 + jitter(s.id, 6);
      const col = starColor(c.hue, m);
      ringsMarkup += `<g class="planet" data-id="${s.id}" tabindex="0" role="button" aria-label="${esc(s.label)}">
        <g class="planet-body">
          <circle class="planet-hit" r="11"/>
          <circle class="planet-halo" r="${PLANET_R[m] + 3}" style="fill:${col}"/>
          <circle class="planet-core" r="${PLANET_R[m]}" style="fill:${col}"/>
        </g>
        <text class="planet-label">${esc(truncateLabel(s.label))}</text>
      </g>`;
      sys.planets.push({ baseAngle, r: RING_R[m], speed: RING_SPEED[m], star: s });
    });

    wrap.innerHTML = `
      <svg class="orbit-svg" viewBox="-220 -220 440 440" overflow="visible">
        <defs>
          <radialGradient id="glow-${c.id}" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="oklch(0.95 0.06 ${c.hue})"/>
            <stop offset="45%" stop-color="oklch(0.8 0.16 ${c.hue} / 0.5)"/>
            <stop offset="100%" stop-color="oklch(0.8 0.16 ${c.hue} / 0)"/>
          </radialGradient>
        </defs>
        <circle class="sun-glow" r="60" fill="url(#glow-${c.id})"/>
        <circle class="ring-guide" r="${RING_R[1]}"/>
        <circle class="ring-guide" r="${RING_R[2]}"/>
        <circle class="ring-guide" r="${RING_R[3]}"/>
        <circle class="sun" r="20"/>
        ${ringsMarkup}
      </svg>
      <div class="system-label"><span class="cat">${esc(c.catalog)}</span><span class="name">${esc(c.name)}</span></div>
      <div class="system-hint">hover · klick</div>
    `;
    grid.appendChild(wrap);

    // wire up live element refs by id (DOM order follows c.stars, not ring grouping)
    const planetEls = wrap.querySelectorAll('.planet');
    sys.planets.forEach(entry => {
      const g = wrap.querySelector(`.planet[data-id="${entry.star.id}"]`);
      entry.bodyEl = g.querySelector('.planet-body');
      entry.labelEl = g.querySelector('.planet-label');
    });

    wrap.addEventListener('mouseenter', () => { sys.frozen = true; });
    wrap.addEventListener('mouseleave', () => { if (!sys.pinned) { sys.frozen = false; wake(); } });

    planetEls.forEach(pEl => {
      const activate = () => selectStar(pEl.dataset.id, wrap, sys);
      pEl.addEventListener('click', activate);
      pEl.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); } });
    });

    systems.push(sys);
  });

  // One transform per planet body (hit area, halo and core move together) plus one
  // for the label. text-anchor only gets written when the label actually flips sides.
  const DEG = Math.PI / 180;
  function layoutSystem(sys) {
    for (const p of sys.planets) {
      const angle = (p.baseAngle + sys.elapsed * p.speed) * DEG;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      p.bodyEl.style.transform = `translate(${(cos * p.r).toFixed(2)}px,${(sin * p.r).toFixed(2)}px)`;
      const lr = p.r + 11;
      p.labelEl.style.transform = `translate(${(cos * lr).toFixed(2)}px,${(sin * lr).toFixed(2)}px)`;
      const anchor = cos >= 0 ? 'start' : 'end';
      if (p.lastAnchor !== anchor) { p.labelEl.setAttribute('text-anchor', anchor); p.lastAnchor = anchor; }
    }
  }

  // ---- animation loop ----
  // The orbits drift by only ~3 screen px per second, so 30 updates per second look
  // just as smooth as 60–144 and halve (or better) the style/paint work. The loop
  // stops completely when no system is both visible and unfrozen; wake() restarts it.
  const FRAME_MS = 1000 / 30;
  let rafId = 0;
  let lastT = 0;
  const isActive = sys => sys.visible && !sys.frozen;

  function tick(t) {
    rafId = 0;
    if (t - lastT >= FRAME_MS - 2) {
      const dt = Math.min(0.1, (t - lastT) / 1000);
      lastT = t;
      for (const sys of systems) {
        if (!isActive(sys)) continue;
        sys.elapsed += dt;
        layoutSystem(sys);
      }
    }
    if (systems.some(isActive)) rafId = requestAnimationFrame(tick);
  }
  function wake() {
    if (reduceMotion || rafId || !systems.some(isActive)) return;
    lastT = performance.now();
    rafId = requestAnimationFrame(tick);
  }

  // Draw every system once at its start position, then animate only what is on screen.
  systems.forEach(layoutSystem);
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => {
      for (const e of entries) {
        const sys = systems.find(s => s.el === e.target);
        if (sys) sys.visible = e.isIntersecting;
      }
      wake();
    }, { rootMargin: '80px' });
    systems.forEach(sys => io.observe(sys.el));
  }
  wake();

  // ---- selection / detail panel ----
  let pinnedSystem = null;
  let selectedPlanetEl = null;

  function selectStar(id, systemEl, sys) {
    if (pinnedSystem && pinnedSystem.sys !== sys) { pinnedSystem.sys.pinned = false; pinnedSystem.sys.frozen = pinnedSystem.el.matches(':hover'); wake(); }
    sys.pinned = true; sys.frozen = true;
    pinnedSystem = { el: systemEl, sys };

    if (selectedPlanetEl) selectedPlanetEl.classList.remove('selected');
    selectedPlanetEl = systemEl.querySelector(`.planet[data-id="${id}"]`);
    if (selectedPlanetEl) selectedPlanetEl.classList.add('selected');

    const found = starById(id);
    if (!found) return;
    const { star, cluster } = found;

    const intra = new Set();
    cluster.lines.forEach(([a, b]) => { if (a === id) intra.add(b); else if (b === id) intra.add(a); });
    const intraStars = [...intra].map(sid => cluster.stars.find(s => s.id === sid)).filter(Boolean);

    const crossOut = CROSS.filter(e => e.from === id || e.to === id).map(e => {
      const otherId = e.from === id ? e.to : e.from;
      const other = starById(otherId);
      return { edge: e, other, otherId };
    }).filter(x => x.other);

    detailBody.innerHTML = `
      <div style="--hue:${cluster.hue}">
        <div class="d-cat">${esc(cluster.catalog)} · ${esc(cluster.name)}</div>
        <div class="d-name">${esc(star.label)}</div>
        <div class="d-meta">mag ${star.mag} · id ${esc(star.id)}</div>
        <div class="d-sec">
          <div class="d-h">Beschreibung</div>
          <div class="d-desc">${esc(star.desc || '')}</div>
        </div>
        <div class="d-sec">
          <div class="d-h">Im System verbunden</div>
          ${intraStars.length ? `<ul class="pills">${intraStars.map(s => `<li data-target="${esc(s.id)}" tabindex="0" role="button">${esc(s.label)}</li>`).join('')}</ul>` : '<div class="d-empty">keine</div>'}
        </div>
        <div class="d-sec">
          <div class="d-h">Cross-Domain</div>
          ${crossOut.length ? `<ul class="xlist">${crossOut.map(x => `
            <li data-target="${esc(x.otherId)}" tabindex="0" role="button">
              <div class="xrel">${esc(x.edge.label)}</div>
              <div class="xtgt"><span class="xdot" style="background:oklch(0.85 0.12 ${x.other.cluster.hue})"></span>${esc(x.other.star.label)} <span style="opacity:.5">· ${esc(x.other.cluster.name)}</span></div>
            </li>`).join('')}</ul>` : '<div class="d-empty">keine</div>'}
        </div>
      </div>
    `;
    const sysRect = systemEl.getBoundingClientRect();
    // The panel opens on the same side as the system it belongs to.
    const isLeftHalf = sysRect.left + sysRect.width / 2 <= window.innerWidth / 2;
    detail.classList.toggle('detail-left', isLeftHalf);
    detail.classList.add('open');
  }

  // Pills and cross-domain entries both jump to their node. Within the
  // same system the node opens directly; a visible other system gets the beam; a system
  // off screen is scrolled into view first.
  function goToStar(targetId) {
    const targetPlanet = document.querySelector(`.planet[data-id="${CSS.escape(targetId)}"]`);
    if (!targetPlanet) return;
    const targetSystemEl = targetPlanet.closest('.system');
    const targetSys = systems.find(s => s.el === targetSystemEl);
    if (!targetSys) return;
    const sourceCore = selectedPlanetEl?.querySelector('.planet-core');
    const r = targetSystemEl.getBoundingClientRect();
    const onScreen = r.bottom > 0 && r.top < window.innerHeight;
    if (!sourceCore || targetSys === pinnedSystem?.sys) {
      selectStar(targetId, targetSystemEl, targetSys);
    } else if (onScreen) {
      const hue = getComputedStyle(selectedPlanetEl.closest('.system')).getPropertyValue('--hue');
      fireBeam(sourceCore, targetPlanet.querySelector('.planet-core'), hue, () => selectStar(targetId, targetSystemEl, targetSys));
    } else {
      targetSystemEl.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      selectStar(targetId, targetSystemEl, targetSys);
    }
  }
  detailBody.addEventListener('click', e => {
    const el = e.target.closest('[data-target]');
    if (!el) return;
    e.preventDefault();
    goToStar(el.dataset.target);
  });
  detailBody.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const el = e.target.closest('li[data-target]');
    if (!el) return;
    e.preventDefault();
    goToStar(el.dataset.target);
  });

  document.getElementById('closeDetail').addEventListener('click', closeDetail);
  window.addEventListener('keydown', e => { if (e.key === 'Escape') closeDetail(); });
  function closeDetail() {
    detail.classList.remove('open');
    if (pinnedSystem) { pinnedSystem.sys.pinned = false; pinnedSystem.sys.frozen = pinnedSystem.el.matches(':hover'); pinnedSystem = null; }
    if (selectedPlanetEl) { selectedPlanetEl.classList.remove('selected'); selectedPlanetEl = null; }
    wake();
  }

  function fireBeam(fromEl, toEl, hue, onDone) {
    beamLayer.setAttribute('viewBox', `0 0 ${window.innerWidth} ${window.innerHeight}`);
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('class', 'beam-path');
    path.style.setProperty('--hue', hue);
    beamLayer.appendChild(path);
    const dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('class', 'beam-dot');
    dot.setAttribute('r', '4');
    dot.style.setProperty('--hue', hue);
    beamLayer.appendChild(dot);

    const targetSystem = toEl.closest('.system');
    const targetPlanet = toEl.closest('.planet');
    targetSystem?.classList.add('pulse-target');
    targetPlanet?.classList.add('pulse-planet');
    setTimeout(() => { targetSystem?.classList.remove('pulse-target'); targetPlanet?.classList.remove('pulse-planet'); }, 1600);

    const start = performance.now();
    const dur = reduceMotion ? 1 : 1400;
    function frame(t) {
      const rf = fromEl.getBoundingClientRect();
      const rt = toEl.getBoundingClientRect();
      const x1 = rf.left + rf.width / 2, y1 = rf.top + rf.height / 2;
      const x2 = rt.left + rt.width / 2, y2 = rt.top + rt.height / 2;
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      const dx = x2 - x1, dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      const bow = Math.min(90, len * 0.16);
      const cx = mx + nx * bow, cy = my + ny * bow;
      path.setAttribute('d', `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`);
      const elapsed = t - start;
      const lin = Math.min(1, elapsed / dur);
      // ease-in-out, then evaluate the quadratic Bézier directly instead of
      // getTotalLength()/getPointAtLength(), which re-measure the path every frame
      const p = lin < 0.5 ? 2 * lin * lin : 1 - Math.pow(-2 * lin + 2, 2) / 2;
      const u = 1 - p;
      dot.setAttribute('cx', u * u * x1 + 2 * u * p * cx + p * p * x2);
      dot.setAttribute('cy', u * u * y1 + 2 * u * p * cy + p * p * y2);
      const fadeOut = elapsed > dur ? Math.max(0, 1 - (elapsed - dur) / 500) : 1;
      path.style.opacity = fadeOut; dot.style.opacity = fadeOut;
      if (elapsed < dur + 500) requestAnimationFrame(frame);
      else { path.remove(); dot.remove(); onDone && onDone(); }
    }
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', () => {
    beamLayer.setAttribute('viewBox', `0 0 ${window.innerWidth} ${window.innerHeight}`);
  });

  // ---- search ----
  // Matches label, id, description and system name. All space-separated terms must hit.
  // The view stays untouched: hits only show up in the result list, and picking one
  // scrolls to its system and opens the node like a click would.
  const searchInput = document.getElementById('search');
  const searchResults = document.getElementById('searchResults');
  const searchCount = document.getElementById('searchCount');
  if (searchInput) {
    const norm = s => String(s || '').toLowerCase();
    const index = [];
    DATA.forEach(c => {
      const sys = systems.find(s => s.id === c.id);
      c.stars.forEach(s => index.push({
        star: s, cluster: c, sys,
        label: norm(s.label) + ' ' + norm(s.id),
        text: norm(s.desc) + ' ' + norm(c.name) + ' ' + norm(c.catalog)
      }));
    });

    let hits = [];
    let active = -1;

    function setActive(i) {
      const items = searchResults.querySelectorAll('li[data-id]');
      if (!items.length) { active = -1; return; }
      active = (i + items.length) % items.length;
      items.forEach((li, n) => li.classList.toggle('active', n === active));
      items[active].scrollIntoView({ block: 'nearest' });
    }

    function runSearch() {
      const terms = norm(searchInput.value).trim().split(/\s+/).filter(Boolean);
      active = -1;
      if (!terms.length) {
        hits = [];
        searchResults.hidden = true;
        searchResults.innerHTML = '';
        searchCount.textContent = '';
        return;
      }

      hits = index
        .filter(e => terms.every(t => e.label.includes(t) || e.text.includes(t)))
        .map(e => ({ e, rank: terms.every(t => e.label.includes(t)) ? 0 : 1 }))
        .sort((a, b) => a.rank - b.rank || a.e.star.mag - b.e.star.mag)
        .map(x => x.e);

      searchCount.textContent = `${hits.length} treffer`;
      searchResults.innerHTML = hits.length
        ? hits.map(h => `<li role="option" data-id="${esc(h.star.id)}"><span class="xdot" style="background:oklch(0.85 0.12 ${h.cluster.hue})"></span>${esc(h.star.label)}<span class="sr-sys">${esc(h.cluster.name)}</span></li>`).join('')
        : '<li class="sr-empty">nichts gefunden</li>';
      searchResults.hidden = false;
    }

    function openHit(id) {
      const h = hits.find(x => x.star.id === id);
      if (!h) return;
      searchResults.hidden = true;
      h.sys.el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      selectStar(h.star.id, h.sys.el, h.sys);
    }

    searchInput.addEventListener('input', runSearch);
    searchInput.addEventListener('focus', () => { if (hits.length || searchInput.value.trim()) searchResults.hidden = false; });
    searchInput.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); searchResults.hidden = false; setActive(active + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        const items = searchResults.querySelectorAll('li[data-id]');
        const li = items[active] || items[0];
        if (li) openHit(li.dataset.id);
      } else if (e.key === 'Escape') {
        if (!searchResults.hidden) { e.stopPropagation(); searchResults.hidden = true; }
        else if (searchInput.value) { e.stopPropagation(); searchInput.value = ''; runSearch(); }
      }
    });
    // mousedown instead of click so the list does not vanish on blur first
    searchResults.addEventListener('mousedown', e => {
      const li = e.target.closest('li[data-id]');
      if (!li) return;
      e.preventDefault();
      openHit(li.dataset.id);
    });
    document.addEventListener('click', e => {
      if (!e.target.closest('.search')) searchResults.hidden = true;
    });
  }
})();

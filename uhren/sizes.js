/* Größenvergleich: Draufsicht und Seitenansicht, für alle Uhren im selben Maßstab (1 Einheit = 1 mm) */
// Nutzt esc(), shortName() und brandColor() aus script.js.

const SIZE_PAD = 3;
const SIZE_GAP = 7;
const LUG_RATIO = 0.48;   // Bandbreite, wenn kein Bandanstoß angegeben ist
const SHAPES = new Set(['rund', 'eckig', 'achteckig']);

function parseMm(value) {
  const m = /(\d+(?:[.,]\d+)?)\s*mm/.exec(value ?? '');
  return m ? parseFloat(m[1].replace(',', '.')) : null;
}

function round2(v) {
  return +v.toFixed(2);
}

function fmtMm(v) {
  return `${v.toLocaleString('de-DE')} mm`;
}

function watchSize(w) {
  const t = w.tech ?? {};
  const d = parseMm(t['Durchmesser']);
  if (!d) return null;
  const l2l = parseMm(t['Lug-to-Lug']);
  return {
    d,
    l2l,
    h: parseMm(t['Höhe']),
    strapWidth: parseMm(t['Bandanstoß']) ?? d * LUG_RATIO,
    length: l2l ?? d,
    shape: SHAPES.has(t['Form']) ? t['Form'] : 'rund',
  };
}

// Umriss in der Draufsicht. Bei eckig und achteckig ist der Durchmesser die Breite über die Flächen.
function caseOutline(cls, cx, cy, { d, shape }) {
  const r = d / 2;
  if (shape === 'eckig') {
    return `<rect class="${cls}" x="${round2(cx - r)}" y="${round2(cy - r)}" width="${round2(d)}" height="${round2(d)}" rx="${round2(d * 0.16)}"/>`;
  }
  if (shape === 'achteckig') {
    const R = r / Math.cos(Math.PI / 8);
    const points = Array.from({ length: 8 }, (_, i) => {
      const a = Math.PI / 8 + i * Math.PI / 4;
      return `${round2(cx + R * Math.cos(a))},${round2(cy + R * Math.sin(a))}`;
    });
    return `<polygon class="${cls}" points="${points.join(' ')}" stroke-linejoin="round"/>`;
  }
  return `<circle class="${cls}" cx="${round2(cx)}" cy="${round2(cy)}" r="${round2(r)}"/>`;
}

function sizeFrame(sizes) {
  const valid = sizes.filter(Boolean);
  const maxH = Math.max(0, ...valid.map(s => s.h ?? 0));
  const frame = {
    width: Math.max(...valid.map(s => Math.max(s.d, s.length))) + SIZE_PAD * 2,
    topHeight: Math.max(...valid.map(s => Math.max(s.d, s.length))),
    maxH,
    largest: valid.reduce((a, b) => (b.d > a.d ? b : a)),
  };
  frame.height = SIZE_PAD * 2 + frame.topHeight + (maxH ? SIZE_GAP + maxH : 0);
  return frame;
}

// Draufsicht: Bandanstoß, Gehäuse, gestrichelt die größte Uhr im Vergleich
function sizeTopView(size, frame) {
  const cx = frame.width / 2;
  const cy = SIZE_PAD + frame.topHeight / 2;

  let svg = '';
  if (size.l2l) {
    svg += `<rect class="size-lugs" x="${round2(cx - size.strapWidth / 2)}" y="${round2(cy - size.l2l / 2)}"
      width="${round2(size.strapWidth)}" height="${round2(size.l2l)}" rx="2"/>`;
  }
  svg += caseOutline('size-case', cx, cy, size);
  svg += caseOutline('size-dial', cx, cy, { d: size.d * 0.72, shape: size.shape === 'eckig' ? 'eckig' : 'rund' });
  if (frame.largest.d - size.d > 0.05) {
    svg += caseOutline('size-ref', cx, cy, frame.largest);
  }
  return svg;
}

// Seitenansicht auf gemeinsamer Grundlinie
function sizeSideView(size, frame) {
  if (!frame.maxH) return '';
  const cx = frame.width / 2;
  const base = frame.height - SIZE_PAD;
  const x1 = round2(SIZE_PAD);
  const x2 = round2(frame.width - SIZE_PAD);

  let svg = '';
  if (size.h) {
    svg += `<rect class="size-case" x="${round2(cx - size.length / 2)}" y="${round2(base - size.h)}"
      width="${round2(size.length)}" height="${round2(size.h)}" rx="${round2(Math.min(3, size.h / 3))}"/>`;
  }
  if (size.h && frame.maxH - size.h > 0.05) {
    svg += `<line class="size-ref" x1="${x1}" x2="${x2}"
      y1="${round2(base - frame.maxH)}" y2="${round2(base - frame.maxH)}"/>`;
  }
  return svg + `<line class="size-base" x1="${x1}" x2="${x2}" y1="${round2(base)}" y2="${round2(base)}"/>`;
}

function sizeSvg(w, size, frame) {
  const label = [
    `Ø ${fmtMm(size.d)}`,
    size.l2l ? `Lug-to-Lug ${fmtMm(size.l2l)}` : null,
    size.h ? `Höhe ${fmtMm(size.h)}` : null,
  ].filter(Boolean).join(', ');

  return `<svg class="size-svg" viewBox="0 0 ${round2(frame.width)} ${round2(frame.height)}" role="img"
    aria-label="${esc(shortName(w))}: ${esc(label)}"><title>${esc(shortName(w))}: ${esc(label)}</title>${sizeTopView(size, frame)}${sizeSideView(size, frame)}</svg>`;
}

function sizeRowHtml(items) {
  const sizes = items.map(watchSize);
  if (sizes.filter(Boolean).length < 2) return '';
  const frame = sizeFrame(sizes);

  let html = `<tr class="is-size"><th scope="row">Größe<span class="ct-hint">maßstabsgetreu</span></th>`;
  items.forEach((w, i) => {
    const size = sizes[i];
    const missing = !size ? 'Keine Maße' : [!size.l2l && 'Lug-to-Lug', !size.h && 'Höhe'].filter(Boolean).join(', ');
    html += `<td style="--brand-color:${brandColor(w.brand)}">
      ${size ? sizeSvg(w, size, frame) : ''}
      ${missing ? `<span class="ct-hint">${size ? `fehlt: ${missing}` : missing}</span>` : ''}
    </td>`;
  });
  return html + `</tr>`;
}

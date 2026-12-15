/* AXIOM Creative Studio - the one renderer, and the measurement it draws with.
 *
 * A composition is a layout document (layers in per cent of the stage, the Ad
 * Lab model) plus the version's copy and its bitmaps: the rendered imagery,
 * image regions and the exact marks. This file draws that document onto a
 * canvas. The preview on screen, the image the art director inspects and the
 * export PNG are the same function at different sizes.
 *
 * Text is laid out once, by layoutText(), with the resolved font, weight,
 * size, tracking, padding, emphasis and line spacing; draw() paints what
 * layoutText() measured and validate() judges what layoutText() measured, so
 * there is no second, approximate measure that can disagree with the pixels.
 * layoutRules() turns measured boxes into structured issues by layer id; the
 * worker carries a byte-identical copy (between the RULES markers) and
 * re-derives the verdict from the boxes a browser reports, so a client cannot
 * simply claim "passed". repair() makes the smallest geometric correction it
 * can - grow a box, restack a column, widen, move a mark, a bounded type step -
 * and never edits, clips or truncates words. Nothing here calls a model. */
(function () {
  'use strict';
  const RENDERER = 'studio-render/3';
  /* The validation contract: the shape of the evidence a browser files and the rules it is judged by. The worker refuses
   * a report from another contract and folds the number into the composition signature, so a measurement filed under an
   * older contract cannot certify a tile under the new rules - it reads as stale and is measured again.
   *   1  boxes, text contrast, mark contrast as an average over the mark's bounding box
   *   2  mark readability per pixel (visible strokes against the ground below them, padding excluded, cover by later
   *      layers counted), mark constraints (clear space, placement region, minimum size), double styling */
  const CONTRACT = 2;
  const FAMILIES = { display: '"Bricolage Grotesque", sans-serif', body: '"Instrument Sans", sans-serif', mono: '"Spline Sans Mono", monospace' };
  const APP_FAMILY = { display: 'Bricolage Grotesque', body: 'Instrument Sans', mono: 'Spline Sans Mono' };
  const GENERIC = { display: 'sans-serif', body: 'sans-serif', mono: 'monospace' };
  const roleKind = l => (l.font === 'body' ? 'body' : l.font === 'mono' ? 'mono' : 'display');
  function kitFamily(layout, l) { const kit = (layout && layout.fonts) || {}; const k = roleKind(l); return k === 'body' ? kit.body : k === 'mono' ? '' : kit.display; }
  /* A layer may name its own family (the editor's font picker): a plain family name, nothing that could be read as CSS. The
     chain is the layer's family, then the kit's family for its role, then the app's family, then the generic one. */
  const SAFE_FAMILY = /^[A-Za-z0-9][A-Za-z0-9 \-']{0,48}$/;
  const layerFamily = l => (l && l.family && SAFE_FAMILY.test(String(l.family)) ? String(l.family) : '');
  function fontFor(layout, l) { const own = layerFamily(l); const want = kitFamily(layout, l); return (own ? '"' + own.replace(/"/g, '') + '", ' : '') + (want && want !== own ? '"' + String(want).replace(/"/g, '') + '", ' : '') + (FAMILIES[roleKind(l)] || FAMILIES.display); }
  /** The case a layer sets on its words (presentation only: the copy itself is never changed). caps emphasis is upper case. */
  function applyCase(t, l) { const c = l.case || (l.emphasis === 'caps' ? 'upper' : ''); if (c === 'upper') return t.toUpperCase(); if (c === 'lower') return t.toLowerCase(); if (c === 'title') return t.toLowerCase().replace(/(^|[\s\-"(\u2018\u201c])([a-z])/g, (m, a, b) => a + b.toUpperCase()); return t; }
  /** The words a text layer shows: its role's copy, or its own text; nothing when hidden or when the words are baked into a full artwork. */
  function displayedText(layout, l, copy) {
    if (!l || l.type !== 'text' || l.hidden) return '';
    const baked = Array.isArray(layout && layout.baked) ? layout.baked : [];
    if (l.role && baked.indexOf(l.role) >= 0) return '';
    // a part of approved words split across layers shows its own words (the worker holds the parts to the copy)
    const t = l.part != null && l.text ? l.text : l.role && l.role !== 'free' && copy && copy[l.role] != null ? copy[l.role] : l.text;
    return String(t == null ? '' : t);
  }
  /* break one over-long word: after / . - ? & = first, otherwise between characters */
  function breakWord(ctx, word, maxW) {
    const out = []; let rest = word;
    while (rest && ctx.measureText(rest).width > maxW) {
      let cut = 0;
      for (let i = 1; i <= rest.length; i++) { if (ctx.measureText(rest.slice(0, i)).width > maxW) break; cut = i; }
      cut = Math.max(1, cut);
      const soft = rest.slice(0, cut).search(/[\/.\-?&=_][^\/.\-?&=_]*$/);
      const at = soft > 0 && soft + 1 < cut ? soft + 1 : cut;
      out.push(rest.slice(0, at)); rest = rest.slice(at);
    }
    if (rest) out.push(rest);
    return out;
  }
  /** Greedy word wrap with the context's own measurements; explicit line breaks are kept, an unbreakable word is broken and reported. */
  function wrapText(ctx, text, maxW) {
    // paras[i] is the paragraph line i belongs to, so paragraph spacing can open a gap between paragraphs and nowhere else
    const lines = [], paras = []; let broken = false, at = 0;
    String(text || '').replace(/\r/g, '').split('\n').forEach(par => {
      const words = par.split(/[ \t]+/).filter(Boolean); let cur = '';
      if (!words.length) { lines.push(''); paras.push(at++); return; }
      words.forEach(w0 => {
        const parts = ctx.measureText(w0).width > maxW ? (broken = true, breakWord(ctx, w0, maxW)) : [w0];
        parts.forEach((w, pi) => { const t = cur ? cur + (pi ? '' : ' ') + w : w; if (cur && ctx.measureText(t).width > maxW) { lines.push(cur); paras.push(at); cur = w; } else cur = t; });
      });
      lines.push(cur); paras.push(at++);
    });
    while (lines.length > 1 && lines[lines.length - 1] === '') { lines.pop(); paras.pop(); }
    return { lines, broken, paras };
  }
  function wrap(ctx, text, maxW) { return wrapText(ctx, text, maxW).lines; }
  /** Lay out one text layer at W x H: the lines, the box, and the space it really occupies (padding, emphasis and rotation included). */
  /* S30 (RM-7): the direction of the words by their first strong character - Arabic and Hebrew set right to left, so the full
     stop and the other neutral marks land where a reader of the script expects them */
  const RTL_RX = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
  const STRONG_RX = /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF\u0900-\u0DFF\u0E00-\u0E7F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/;
  function dirOf(text) { const m = String(text || '').match(STRONG_RX); return m && RTL_RX.test(m[0]) ? 'rtl' : 'ltr'; }
  function layoutText(ctx, layout, l, copy, W, H) {
    let text = displayedText(layout, l, copy); if (!text) return null;
    text = applyCase(text, l);
    const dir = dirOf(text); if ('direction' in ctx) ctx.direction = dir;
    const x = l.x / 100 * W, y = l.y / 100 * H, w = l.w / 100 * W, h = (l.h || 0) / 100 * H;
    const px = l.size / 100 * W; const font = (l.italic ? 'italic ' : '') + (l.weight || 600) + ' ' + px + 'px ' + fontFor(layout, l);
    ctx.font = font; if ('letterSpacing' in ctx) ctx.letterSpacing = l.letterSpacing ? (l.letterSpacing * px) + 'px' : '0px';
    const padX = l.bg ? px * 0.8 : 0, padY = l.bg ? px * 0.45 : 0;
    const avail = Math.max(10, w - padX * 2);
    const wr = wrapText(ctx, text, avail); const lines = wr.lines; const lh = px * (l.lineHeight || 1.12);
    // S30 (RM-4): each line is measured for its ink as well as its advance - marks above and below the line (Arabic harakat, Thai
    // and Vietnamese tone marks, stacked diacritics) reach past the line box, and what they touch is a collision too
    ctx.textBaseline = 'top'; const prevAlign = ctx.textAlign; ctx.textAlign = 'left';
    const mets = lines.map(s => ctx.measureText(s)); ctx.textAlign = prevAlign;
    const widths = mets.map(m => m.width); const maxLineW = widths.length ? Math.max.apply(null, widths) : 0;
    // where each line sits inside the box: one line height apart, plus the paragraph gap before each new paragraph
    const gap = l.paraSpacing ? Math.max(0, Math.min(3, +l.paraSpacing || 0)) * px : 0;
    const lineY = lines.map((s0, i) => i * lh + (wr.paras[i] || 0) * gap);
    const contentH = (lines.length ? lineY[lines.length - 1] + lh : 0) + padY * 2;
    const align = l.align || 'left';
    const tx = align === 'center' ? x + w / 2 : align === 'right' ? x + w - padX : x + padX;
    const bw = l.bg ? (align === 'center' || lines.length > 1 ? w : Math.min(w, maxLineW + padX * 2)) : 0;
    const bx = l.bg ? (align === 'center' ? x + (w - bw) / 2 : align === 'right' ? x + w - bw : x) : 0;
    let minX = Infinity, maxX = -Infinity, bottom = y + contentH, inkL = Infinity;
    widths.forEach((lw, i) => { const lx = align === 'center' ? tx - lw / 2 : align === 'right' ? tx - lw : tx; const m = mets[i];
      const il = m && isFinite(m.actualBoundingBoxLeft) ? lx - m.actualBoundingBoxLeft : lx, ir = m && isFinite(m.actualBoundingBoxRight) ? lx + m.actualBoundingBoxRight : lx + lw;
      if (lines[i]) inkL = Math.min(inkL, il);
      minX = Math.min(minX, lx, il); maxX = Math.max(maxX, lx + lw, ir); });
    let inkTop = Infinity, inkBottom = -Infinity;
    mets.forEach((m, i) => { if (!m || !isFinite(m.actualBoundingBoxAscent)) return; const by0 = y + padY + lineY[i]; inkTop = Math.min(inkTop, by0 - m.actualBoundingBoxAscent); inkBottom = Math.max(inkBottom, by0 + m.actualBoundingBoxDescent); });
    if (isFinite(inkBottom)) bottom = Math.max(bottom, inkBottom);
    if (l.bg) { minX = Math.min(minX, bx); maxX = Math.max(maxX, bx + bw); }
    if (l.emphasis === 'highlight') { minX -= px * 0.15; maxX += px * 0.15; }
    if (l.emphasis === 'underline' && lines.length) bottom = Math.max(bottom, y + padY + lineY[lines.length - 1] + px * 1.02 + Math.max(1.5, px * 0.08));
    // an outline is ink: the words occupy their stroke too
    const sk = l.stroke && typeof l.stroke === 'object' && +l.stroke.width > 0 ? Math.min(px * 0.3, +l.stroke.width / 100 * W) : 0;
    if (sk) { minX -= sk; maxX += sk; bottom += sk; }
    let top = y - (l.emphasis === 'highlight' ? px * 0.05 : 0) - sk; if (isFinite(inkTop)) top = Math.min(top, inkTop - sk);
    if (l.emphasis === 'box') { const sw = Math.max(1.5, px * 0.08) / 2; const x0 = l.bg ? bx : x, x1 = l.bg ? bx + bw : x + w; minX = Math.min(minX, x0 - sw); maxX = Math.max(maxX, x1 + sw); top = Math.min(top, y - sw); bottom = Math.max(bottom, y + contentH + sw); }
    if (!isFinite(minX)) { minX = x; maxX = x; }
    let occ = { x: minX, y: top, w: maxX - minX, h: bottom - top };
    if (l.rotate) {
      // the axis-aligned bounds of the occupied box turned about the layer's centre, as draw() turns it
      const cx = x + w / 2, cy = y + h / 2, a = l.rotate * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
      const pts = [[occ.x, occ.y], [occ.x + occ.w, occ.y], [occ.x, occ.y + occ.h], [occ.x + occ.w, occ.y + occ.h]].map(([px0, py0]) => [cx + (px0 - cx) * cs - (py0 - cy) * sn, cy + (px0 - cx) * sn + (py0 - cy) * cs]);
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); occ = { x: Math.min.apply(null, xs), y: Math.min.apply(null, ys), w: Math.max.apply(null, xs) - Math.min.apply(null, xs), h: Math.max.apply(null, ys) - Math.min.apply(null, ys) };
    }
    // where the ink of the words starts (the first glyph's side bearing included): what a reader sees as the block's left edge
    // a plate, a highlight or a box outline is what the eye lines up, not the letters inside it
    if (l.bg) inkL = Math.min(inkL, bx); else if (l.emphasis === 'highlight' && isFinite(inkL)) inkL -= px * 0.15; else if (l.emphasis === 'box') inkL = Math.min(inkL, x - Math.max(1.5, px * 0.08) / 2);
    const caps = /\p{L}/u.test(text) && text === text.toUpperCase();
    return { text, dir, lines, widths, lineY, px, lh, padX, padY, contentH, font, tx, bx, bw, align, inkL: isFinite(inkL) ? inkL : null, caps, occupied: occ, overflowH: !!(h && contentH > h + 0.5), overflowW: maxLineW > avail + 0.5, broken: wr.broken };
  }
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); ctx.closePath(); }
  /** Cover the box with the image. focus {x, y} (per cent of the image) is the point kept in view as the crop moves toward it,
   *  zoom (1-3) enlarges the image inside the box; the centre at 1 is the plain cover crop. */
  /* The image-to-canvas transform, in one place and documented, because the preview, the export, the hit-testing, the
   * framing controls and the subject check all have to agree on where a pixel of the photograph lands:
   *   scale   s  = max(boxW / imgW, boxH / imgH) * zoom          (cover: the image always fills the box; zoom 1-3 enlarges it)
   *   drawn   w, h = imgW * s, imgH * s
   *   origin  x0 = boxX - (w - boxW) * fx / 100,  y0 = boxY - (h - boxH) * fy / 100
   * so the image point at (fx%, fy%) of the image sits at (fx%, fy%) of the box: a focus of (50, 50) is the plain centred
   * crop, (0, 0) pins the top-left corner, (100, 100) the bottom-right. Because fx and fy are clamped to 0..100 and zoom
   * to 1 or more, the box is always fully covered: there is no pan that shows an empty edge. The same focus therefore keeps
   * the subject at the same relative place in a 1:1, a 4:5 and a 9:16 crop of the same photograph. */
  function coverTransform(iw, ih, box, focus) {
    const bx = box.x || 0, by = box.y || 0, bw = box.w, bh = box.h;
    const f = focus || {}; const zoom = Math.max(1, Math.min(3, +f.zoom || 1)); const fx = f.x == null ? 50 : Math.max(0, Math.min(100, +f.x)), fy = f.y == null ? 50 : Math.max(0, Math.min(100, +f.y));
    const s = Math.max(bw / (iw || 1), bh / (ih || 1)) * zoom; const w = (iw || 1) * s, h = (ih || 1) * s;
    return { s, w, h, x: bx - (w - bw) * fx / 100, y: by - (h - bh) * fy / 100, box: { x: bx, y: by, w: bw, h: bh }, focus: { x: fx, y: fy, zoom } };
  }
  /** A point of the image (per cent) to the canvas, and back, under the transform. */
  function imageToCanvas(t, px, py) { return { x: t.x + px / 100 * t.w, y: t.y + py / 100 * t.h }; }
  function canvasToImage(t, cx, cy) { return { x: (cx - t.x) / t.w * 100, y: (cy - t.y) / t.h * 100 }; }
  /** The focus after the image is dragged by (dx, dy) canvas pixels inside its box: the origin moves with the drag, the
   *  focus follows from the origin, clamped so the box stays covered. A drag along an axis with no overflow changes nothing. */
  function panFocus(iw, ih, box, focus, dx, dy) {
    const t = coverTransform(iw, ih, box, focus); const ox = t.w - t.box.w, oy = t.h - t.box.h;
    const fx = ox > 0.5 ? Math.max(0, Math.min(100, t.focus.x - dx * 100 / ox)) : t.focus.x; const fy = oy > 0.5 ? Math.max(0, Math.min(100, t.focus.y - dy * 100 / oy)) : t.focus.y;
    return { x: Math.round(fx * 10) / 10, y: Math.round(fy * 10) / 10, zoom: t.focus.zoom };
  }
  /** r60: is this layout a painted Full AI piece (the picture is the whole tile, nothing is composed over it)? The worker
   *  marks it when the painting lands: finished, every painted role named, no live layers. A Full AI plan not yet painted
   *  still has its layers and is drawn as the plan. */
  function paintedWhole(layout) { return !!(layout && layout.finished && Array.isArray(layout.baked) && !(Array.isArray(layout.layers) && layout.layers.length)); }
  function cover(ctx, img, W, H, box, focus) {
    const t = coverTransform(img.naturalWidth, img.naturalHeight, box ? box : { x: 0, y: 0, w: W, h: H }, focus);
    ctx.save(); ctx.beginPath(); ctx.rect(t.box.x, t.box.y, t.box.w, t.box.h); ctx.clip();
    ctx.drawImage(img, t.x, t.y, t.w, t.h); ctx.restore();
  }
  function contain(ctx, img, x, y, w, h) {
    const s = Math.min(w / img.naturalWidth, h / img.naturalHeight); const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }
  /* ---------------------------------------------------------------- effects, image treatment and icons (the editor's vocabulary)
   * Every effect is a property of the layer and is drawn here, so the preview, the validation and the export agree. A mark (a
   * logo or a wordmark) is drawn exactly as its file: none of these ever reaches it. */
  const BLENDS = { multiply: 1, screen: 1, overlay: 1, darken: 1, lighten: 1, 'color-dodge': 1, 'color-burn': 1, 'hard-light': 1, 'soft-light': 1, difference: 1, exclusion: 1, hue: 1, saturation: 1, color: 1, luminosity: 1 };
  /** A drop shadow in per cent of the stage width: {x, y, blur, color}. */
  function shadowOn(ctx, sh, W) {
    if (!sh || typeof sh !== 'object') return; const b = Math.max(0, Math.min(20, +sh.blur || 0)), ox = Math.max(-10, Math.min(10, +sh.x || 0)), oy = Math.max(-10, Math.min(10, +sh.y || 0));
    if (!b && !ox && !oy) return; ctx.shadowColor = sh.color || 'rgba(0,0,0,.45)'; ctx.shadowBlur = b / 100 * W; ctx.shadowOffsetX = ox / 100 * W; ctx.shadowOffsetY = oy / 100 * W;
  }
  function shadowOff(ctx) { ctx.shadowColor = 'rgba(0,0,0,0)'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; }
  /** A shape's fill: its colour, or a linear gradient from fill to fill2 along dir (down, up, left, right). */
  function shapeFill(ctx, l, x, y, w, h) {
    if (!l.fill2) return l.fill || 'rgba(0,0,0,.5)';
    const d = l.dir || 'down'; const g = d === 'up' ? ctx.createLinearGradient(0, y + h, 0, y) : d === 'right' ? ctx.createLinearGradient(x, 0, x + w, 0) : d === 'left' ? ctx.createLinearGradient(x + w, 0, x, 0) : ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, l.fill || '#000000'); g.addColorStop(1, l.fill2); return g;
  }
  /* Icons: line drawings on a 24-unit grid (paths, rectangles, circles, lines), stroked in the layer's colour. Drawn from the
     same markup the editor shows in its icon picker, so what is picked is what is drawn. */
  const ICONS = {
    'arrow-right': '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
    'arrow-up-right': '<path d="M7 17L17 7"/><path d="M8 7h9v9"/>',
    'arrow-down': '<path d="M12 5v14"/><path d="M6 13l6 6 6-6"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    'check-circle': '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
    cross: '<path d="M6 6l12 12"/><path d="M18 6L6 18"/>',
    alert: '<path d="M12 3.5l9 16H3z"/><path d="M12 10v4"/><path d="M12 17.2v.3"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><path d="M12 7.5v.3"/>',
    star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.7 1-5.9-4.3-4.1 5.9-.8z"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.6 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
    pin: '<path d="M12 21s-6.5-6.2-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 14.8 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.4"/>',
    phone: '<path d="M6.5 3.5h3l1.5 4.5-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4.5 1.5v3a2 2 0 0 1-2 2A16.5 16.5 0 0 1 4.5 5.5a2 2 0 0 1 2-2z"/>',
    mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7l8 6 8-6"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17"/><path d="M8 3v4"/><path d="M16 3v4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    dollar: '<path d="M12 3v18"/><path d="M16.5 7.5c-.8-1.4-2.5-2-4.5-2-2.5 0-4.5 1.2-4.5 3.2 0 4.6 9 2.4 9 7 0 2-2 3.3-4.5 3.3-2.1 0-3.9-.8-4.7-2.3"/>',
    percent: '<path d="M18.5 5.5l-13 13"/><circle cx="7" cy="7" r="2.4"/><circle cx="17" cy="17" r="2.4"/>',
    chart: '<path d="M4 20h16"/><rect x="5.5" y="11" width="3" height="7"/><rect x="10.5" y="7" width="3" height="11"/><rect x="15.5" y="4" width="3" height="14"/>',
    'trend-up': '<path d="M3.5 17l6-6 4 4 7-7.5"/><path d="M15 7.5h5.5V13"/>',
    'trend-down': '<path d="M3.5 7l6 6 4-4 7 7.5"/><path d="M15 16.5h5.5V11"/>',
    users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5c.6-3.3 3-5 6-5s5.4 1.7 6 5"/><circle cx="17" cy="9.5" r="2.5"/><path d="M16.5 14.6c2.3.2 4 1.6 4.5 4.4"/>',
    user: '<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6"/>',
    home: '<path d="M3.5 11L12 4l8.5 7"/><path d="M5.5 9.5v11h13v-11"/><path d="M10 20.5v-6h4v6"/>',
    building: '<rect x="5" y="3.5" width="14" height="17" rx="1"/><path d="M9 8h2"/><path d="M13 8h2"/><path d="M9 12h2"/><path d="M13 12h2"/><path d="M10.5 20.5v-4h3v4"/>',
    truck: '<rect x="2.5" y="6.5" width="11" height="9"/><path d="M13.5 9.5h4l3 3.5v2.5h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    fuel: '<rect x="4.5" y="3.5" width="9" height="17" rx="1.5"/><path d="M4.5 9.5h9"/><path d="M13.5 8.5l3 2v6.5a1.5 1.5 0 0 0 3 0V8l-2.5-2.5"/>',
    leaf: '<path d="M5 19c0-8 5.5-13.5 14.5-14-.5 9-6 14.5-14 14.5z"/><path d="M5 19c3-4 6-6.5 9.5-8.5"/>',
    bolt: '<path d="M13 3L5 13.5h6l-1 7.5 8-10.5h-6z"/>',
    flame: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.1 0-3.5 2.7-5.6 3.7-8.9 1.3 1.6 2 3 2 4.6 1.2-1.1 2-2.9 2-4.9 2.8 2.1 5.3 5.4 5.3 9.2 0 3.5-2.6 6.1-6.5 6.1z"/>',
    shield: '<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6z"/>',
    flag: '<path d="M5.5 21V4"/><path d="M5.5 4.5h11l-2 3.8 2 3.7h-11"/>',
    megaphone: '<path d="M3.5 10v4h3l9 5V5l-9 5z"/><path d="M6.5 14l1.5 5.5h2.5L9 14"/><path d="M18.5 9.5a3 3 0 0 1 0 5"/>',
    quote: '<path d="M10 7.5c-3 .8-4.5 3-4.5 6v3h4.5v-4.5H7.5"/><path d="M18.5 7.5c-3 .8-4.5 3-4.5 6v3h4.5v-4.5H16"/>',
    play: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5l5.5 3.5-5.5 3.5z"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    'map': '<path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z"/><path d="M9 4.5v13"/><path d="M15 6.5v13"/>',
    hardhat: '<path d="M3.5 17.5h17"/><path d="M5 17.5c0-4.4 3.1-8 7-8s7 3.6 7 8"/><path d="M10 9.7V6.5h4v3.2"/>',
    pickaxe: '<path d="M4 8.5C7.5 5 12.5 3.8 17 5"/><path d="M15.5 3.5l5 5"/><path d="M17 7L5 19"/>',
  };
  const iconPaths = {};
  /** The icon as one Path2D in its 24-unit box. */
  function iconPath(name) {
    if (iconPaths[name]) return iconPaths[name]; const src = ICONS[name]; if (!src || typeof Path2D === 'undefined') return null;
    const p = new Path2D(); const num = (el, k) => { const m = el.match(new RegExp('\\b' + k + '="([-\\d.]+)"')); return m ? +m[1] : 0; };
    (src.match(/<(path|rect|circle|line)\b[^>]*>/g) || []).forEach(el => {
      if (/^<path/.test(el)) { const d = (el.match(/\bd="([^"]+)"/) || [])[1]; if (d) p.addPath(new Path2D(d)); }
      else if (/^<rect/.test(el)) { const x = num(el, 'x'), y = num(el, 'y'), w = num(el, 'width'), h = num(el, 'height'), r = num(el, 'rx'); p.moveTo(x + r, y); if (p.roundRect) p.roundRect(x, y, w, h, r); else p.rect(x, y, w, h); }
      else if (/^<circle/.test(el)) { const cx = num(el, 'cx'), cy = num(el, 'cy'), r = num(el, 'r'); p.moveTo(cx + r, cy); p.arc(cx, cy, r, 0, Math.PI * 2); }
      else if (/^<line/.test(el)) { p.moveTo(num(el, 'x1'), num(el, 'y1')); p.lineTo(num(el, 'x2'), num(el, 'y2')); }
    });
    iconPaths[name] = p; return p;
  }
  function drawIcon(ctx, l, x, y, w, h, W) {
    const p = iconPath(l.icon); if (!p) return; const s = Math.min(w, h) / 24;
    ctx.save(); ctx.translate(x + (w - 24 * s) / 2, y + (h - 24 * s) / 2); ctx.scale(s, s);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(0.5, Math.min(4, +l.strokeWidth || 2));
    if (l.iconFill) { ctx.fillStyle = l.iconFill; ctx.fill(p); }
    ctx.strokeStyle = l.fill || '#ffffff'; ctx.stroke(p); ctx.restore();
  }
  /* Image treatment: adjustments (brightness, contrast, saturation, warmth, tint, sharpness, blur), flip, corner radius and a
     circle mask are applied to the image in its own box before it is placed, so a shadow falls from the shape that is really
     drawn. Results are kept in a small cache, since the validation draws the same tile several times. */
  const ADJ = ['brightness', 'contrast', 'saturation', 'warmth', 'tint', 'sharpness'];
  function imageTreated(l) { const a = l.adjust || {}; return !!(ADJ.some(k => +a[k]) || l.flipX || l.flipY || l.mask === 'circle' || +l.radius > 0 || (l.shadow && typeof l.shadow === 'object') || (l.stroke && +l.stroke.width > 0)); }
  const treatCache = new Map(); const imgIds = new WeakMap(); let imgN = 0;
  function treatedImage(img, l, w, h, W) {
    if (!imgIds.has(img)) imgIds.set(img, ++imgN);
    const a = l.adjust || {}; const key = [imgIds.get(img), w, h, l.fit || 'contain', JSON.stringify(l.focus || null), JSON.stringify(a), l.flipX ? 1 : 0, l.flipY ? 1 : 0, l.mask || '', +l.radius || 0, W].join('|');
    if (treatCache.has(key)) return treatCache.get(key);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    if (l.mask === 'circle') { x.beginPath(); x.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); x.clip(); }
    else if (+l.radius > 0) { roundRect(x, 0, 0, w, h, Math.min(Math.min(w, h) / 2, +l.radius / 100 * W)); x.clip(); }
    if (l.flipX || l.flipY) { x.translate(l.flipX ? w : 0, l.flipY ? h : 0); x.scale(l.flipX ? -1 : 1, l.flipY ? -1 : 1); }
    const pct = (k, lo, hi) => Math.max(lo, Math.min(hi, +a[k] || 0));
    const f = []; const br = pct('brightness', -100, 100), ct = pct('contrast', -100, 100), sa = pct('saturation', -100, 100), ti = pct('tint', -100, 100);
    if (br) f.push('brightness(' + (1 + br / 100) + ')'); if (ct) f.push('contrast(' + (1 + ct / 100) + ')'); if (sa) f.push('saturate(' + (1 + sa / 100) + ')'); if (ti) f.push('hue-rotate(' + Math.round(ti * 0.6) + 'deg)');
    if (f.length) x.filter = f.join(' ');
    if (l.fit === 'cover') cover(x, img, w, h, { x: 0, y: 0, w, h }, l.focus); else contain(x, img, 0, 0, w, h);
    x.filter = 'none';
    // warmth: an orange or blue light laid over the image's own pixels only (source-atop keeps transparent areas clear)
    const wa = pct('warmth', -100, 100); if (wa) { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = Math.abs(wa) / 100 * 0.32; x.fillStyle = wa > 0 ? '#ff8a2a' : '#2a7dff'; x.fillRect(0, 0, w, h); x.restore(); }
    // sharpness: an unsharp mask (a 3x3 kernel) over the pixels; negative values soften
    const sh = pct('sharpness', -100, 100);
    if (sh) {
      try {
        const id = x.getImageData(0, 0, w, h), d = id.data, o = new Uint8ClampedArray(d.length); const k = sh / 100 * (sh > 0 ? 0.9 : 0.2);
        for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) { const i = (yy * w + xx) * 4; const up = yy > 0 ? i - w * 4 : i, dn = yy < h - 1 ? i + w * 4 : i, lf = xx > 0 ? i - 4 : i, rt = xx < w - 1 ? i + 4 : i;
          for (let ch = 0; ch < 3; ch++) { const lap = 4 * d[i + ch] - d[up + ch] - d[dn + ch] - d[lf + ch] - d[rt + ch]; o[i + ch] = d[i + ch] + k * lap; } o[i + 3] = d[i + 3]; }
        id.data.set(o); x.putImageData(id, 0, 0);
      } catch (e) { /* pixels not readable here: the image is drawn without sharpening */ }
    }
    if (treatCache.size > 16) treatCache.delete(treatCache.keys().next().value);
    treatCache.set(key, c); return c;
  }
  const isMark = l => l && l.type === 'img' && (l.role === 'logo' || l.role === 'wordmark');
  const markImage = (images, l) => images[l.id] || (l.role === 'logo' ? images.logo : null);
  /** Draw layout + copy at W x H. images: {bg, logo, <layer id>} as loaded Image elements or null.
   *  opts.only 'ground' draws everything except the words and the marks (what they sit on, for contrast). */
  function draw(ctx, W, H, layout, copy, images, opts) {
    layout = layout || {}; copy = copy || {}; images = images || {}; opts = opts || {};
    const ground = opts.only === 'ground';
    // layersOnly: draw just these layers on a clear stage (no base, no imagery) - the occlusion pass asks what a set of
    // later layers paints over the words and marks beneath them
    const subset = Array.isArray(opts.layersOnly) ? opts.layersOnly : null;
    // belowIndex: the base and the layers before that index only - what is really behind a layer, for its readability
    const all = Array.isArray(layout.layers) ? layout.layers : [];
    const layers = subset || (typeof opts.belowIndex === 'number' ? all.slice(0, Math.max(0, opts.belowIndex)) : all);
    const pal = layout.palette || {};
    ctx.save(); ctx.clearRect(0, 0, W, H);
    // r60: a Full AI piece is one painted picture that is the whole tile: words, mark and footer are in it. It is drawn whole over
    // the stage, never fitted to the photograph region or the framing of the plan it was briefed from (15 December 2026: a plan
    // with a footer band kept its 84% region, so the painting lost its top and bottom and a band of ground showed beneath it)
    const painted = paintedWhole(layout) && !!images.bg;
    const ib = !painted && layout.image && layout.image.w > 0 && layout.image.h > 0 ? { x: layout.image.x / 100 * W, y: layout.image.y / 100 * H, w: layout.image.w / 100 * W, h: layout.image.h / 100 * H } : null;
    const bgFill = layout.bg && typeof layout.bg === 'object' ? (() => { const d = layout.bg.dir || 'down'; const g = d === 'right' ? ctx.createLinearGradient(0, 0, W, 0) : d === 'left' ? ctx.createLinearGradient(W, 0, 0, 0) : d === 'up' ? ctx.createLinearGradient(0, H, 0, 0) : ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, layout.bg.from || '#0f171d'); g.addColorStop(1, layout.bg.to || layout.bg.from || '#0f171d'); return g; })() : layout.bg || null;
    const planNoBg = layout.v === 5 && !(layout.regions || []).some(r => r.role === 'background');
    if (!subset) {
      // S29 (PM2): a tile with no imagery always has an opaque ground; without one it exported transparent behind its words and mark
      if (ib || bgFill || planNoBg || layout.noImagery) { ctx.fillStyle = bgFill || pal.primary || '#0f171d'; ctx.fillRect(0, 0, W, H); }
      if (painted) { ctx.fillStyle = '#0f171d'; ctx.fillRect(0, 0, W, H); contain(ctx, images.bg, 0, 0, W, H); }
      else if (images.bg && !layout.noImagery) cover(ctx, images.bg, W, H, ib, layout.imageFocus);
      else if (!planNoBg && !layout.noImagery) { const g = ib ? ctx.createLinearGradient(0, ib.y, 0, ib.y + ib.h) : ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1b2a33'); g.addColorStop(1, pal.primary && layout.template !== 'plain' ? pal.primary : '#0f171d'); ctx.fillStyle = g; if (ib) ctx.fillRect(ib.x, ib.y, ib.w, ib.h); else ctx.fillRect(0, 0, W, H); }
    }
    const overflow = [];
    const sketch = s => { ctx.setLineDash([W * 0.01, W * 0.008]); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = Math.max(1, W * 0.003); ctx.strokeRect(s.x + 1, s.y + 1, s.w - 2, s.h - 2); ctx.setLineDash([]); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = '500 ' + Math.max(10, W * 0.018) + 'px ' + FAMILIES.mono; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillText(s.label, s.x + s.w / 2, s.y + s.h / 2); };
    layers.forEach(l => {
      if (l.hidden) return;
      // the ground pass leaves out the marks and the glyphs, but keeps a text layer's plate and highlight band: they are
      // what the glyphs sit on, drawn with their real alpha, so the contrast is measured against what is really there
      if (ground && isMark(l)) return;
      const glyphs = !(ground && l.type === 'text');
      const x = l.x / 100 * W, y = l.y / 100 * H, w = l.w / 100 * W, h = (l.h || 0) / 100 * H;
      ctx.save(); ctx.globalAlpha = l.opacity == null ? 1 : l.opacity;
      // the layer's blend with what is below it (the same in every pass: the ground under a word is what it blends into)
      if (l.blend && BLENDS[l.blend]) ctx.globalCompositeOperation = l.blend;
      if (l.rotate) { ctx.translate(x + w / 2, y + h / 2); ctx.rotate(l.rotate * Math.PI / 180); ctx.translate(-(x + w / 2), -(y + h / 2)); }
      if (l.type === 'shape') {
        if (l.blur > 0) ctx.filter = 'blur(' + (Math.min(20, +l.blur) / 100 * W) + 'px)';
        shadowOn(ctx, l.shadow, W);
        if (l.gradient) {
          const d = l.dir || 'up'; const g = d === 'down' ? ctx.createLinearGradient(0, y + h, 0, y) : d === 'left' ? ctx.createLinearGradient(x + w, 0, x, 0) : d === 'right' ? ctx.createLinearGradient(x, 0, x + w, 0) : ctx.createLinearGradient(0, y, 0, y + h);
          g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.45, l.fill || 'rgba(0,0,0,.7)'); g.addColorStop(1, l.fill || 'rgba(0,0,0,.7)'); ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
        }
        else if (l.shape === 'icon') drawIcon(ctx, l, x, y, w, h, W);
        else {
          ctx.fillStyle = shapeFill(ctx, l, x, y, w, h);
          if (l.shape === 'rule') { ctx.beginPath(); ctx.rect(x, y, w, Math.max(1, h || W * 0.004)); }
          else if (l.shape === 'circle') { ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); }
          else if (l.shape === 'triangle') { ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); }
          // S23: an arrow - a shaft along the middle of its box and a head at the right end; turn the layer to point it elsewhere
          else if (l.shape === 'arrow') { const hh = Math.max(2, h); const t = Math.max(1, Math.min(hh * 0.32, w * 0.2)); const hd = Math.min(w * 0.4, hh * 1.1); const cy = y + hh / 2; ctx.beginPath(); ctx.moveTo(x, cy - t / 2); ctx.lineTo(x + w - hd, cy - t / 2); ctx.lineTo(x + w - hd, y); ctx.lineTo(x + w, cy); ctx.lineTo(x + w - hd, y + hh); ctx.lineTo(x + w - hd, cy + t / 2); ctx.lineTo(x, cy + t / 2); ctx.closePath(); }
          else roundRect(ctx, x, y, w, h, l.radius === 0 ? 0 : l.radius ? l.radius / 100 * W : l.shape === 'pill' ? Math.min(w, h) / 2 : Math.max(2, W * 0.004));
          ctx.fill();
          if (l.stroke && +l.stroke.width > 0) { shadowOff(ctx); ctx.filter = 'none'; ctx.strokeStyle = l.stroke.color || '#ffffff'; ctx.lineWidth = Math.max(0.5, +l.stroke.width / 100 * W); ctx.stroke(); }
        }
      }
      else if (l.type === 'img') {
        const img = isMark(l) ? markImage(images, l) : images[l.id];
        // a mark is drawn exactly as its file: no adjustment, flip, mask or effect ever reaches it
        if (img && !isMark(l) && imageTreated(l)) {
          const off = treatedImage(img, l, Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), W);
          if (l.blur > 0) ctx.filter = 'blur(' + (Math.min(20, +l.blur) / 100 * W) + 'px)';
          shadowOn(ctx, l.shadow, W); ctx.drawImage(off, x, y, w, h); shadowOff(ctx); ctx.filter = 'none';
          if (l.stroke && +l.stroke.width > 0) { ctx.strokeStyle = l.stroke.color || '#ffffff'; ctx.lineWidth = Math.max(0.5, +l.stroke.width / 100 * W); if (l.mask === 'circle') { ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); } else roundRect(ctx, x, y, w, h, l.radius ? l.radius / 100 * W : 0); ctx.stroke(); }
        }
        else if (img) { if (l.fit === 'cover') cover(ctx, img, W, H, { x, y, w, h }, l.focus); else contain(ctx, img, x, y, w, h); }
        else if (isMark(l)) { ctx.fillStyle = 'rgba(255,255,255,.9)'; roundRect(ctx, x, y, w, h, 2); ctx.fill(); ctx.fillStyle = '#333'; ctx.font = '600 ' + Math.max(10, h * 0.32) + 'px ' + FAMILIES.mono; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillText(l.role === 'wordmark' ? 'WORDMARK MISSING' : 'LOGO MISSING', x + w / 2, y + h / 2); }
        else sketch({ x, y, w, h, label: (l.name || l.id || 'image') + ' - sketch' });
      } else if (l.type === 'text') {
        const t = layoutText(ctx, layout, l, copy, W, H);
        if (!t) { ctx.restore(); return; }
        ctx.textBaseline = 'top'; ctx.textAlign = t.align; if ('direction' in ctx) ctx.direction = t.dir;
        if (t.overflowH) overflow.push(l.role || l.id);
        const ly = i => y + t.padY + t.lineY[i];
        if (l.blur > 0) ctx.filter = 'blur(' + (Math.min(20, +l.blur) / 100 * W) + 'px)';
        // a drop shadow falls from the plate when the words have one, otherwise from the words themselves
        if (l.bg) { shadowOn(ctx, l.shadow, W); ctx.fillStyle = l.bg; roundRect(ctx, t.bx, y, t.bw, t.contentH, t.px * 0.35); ctx.fill(); shadowOff(ctx); }
        if (l.emphasis === 'highlight') { ctx.fillStyle = l.emphasisColor || 'rgba(255,214,0,.85)'; t.lines.forEach((s, i) => { const lw = t.widths[i]; const lx = t.align === 'center' ? t.tx - lw / 2 : t.align === 'right' ? t.tx - lw : t.tx; ctx.fillRect(lx - t.px * 0.15, ly(i) - t.px * 0.05, lw + t.px * 0.3, t.lh); }); }
        if (glyphs) {
          if (l.emphasis === 'underline') { ctx.fillStyle = l.emphasisColor || l.color || '#fff'; t.lines.forEach((s, i) => { const lw = t.widths[i]; const lx = t.align === 'center' ? t.tx - lw / 2 : t.align === 'right' ? t.tx - lw : t.tx; ctx.fillRect(lx, ly(i) + t.px * 1.02, lw, Math.max(1.5, t.px * 0.08)); }); }
          // a box outline follows the plate when there is one, so a chip never sits inside a wider second rectangle
          if (l.emphasis === 'box') { ctx.strokeStyle = l.emphasisColor || l.color || '#fff'; ctx.lineWidth = Math.max(1.5, t.px * 0.08); if (l.bg) ctx.strokeRect(t.bx, y, t.bw, t.contentH); else ctx.strokeRect(x, y, w, t.contentH); }
          const ink = l.emphasis === 'highlight' ? (l.emphasisColor ? l.color || '#fff' : '#111') : (l.color || '#fff');
          // a glow is the words drawn twice in a soft light of their own; an outline is stroked beneath the fill, so it sits outside the letters
          if (l.glow && +l.glow.blur > 0) { ctx.save(); ctx.fillStyle = ink; ctx.shadowColor = l.glow.color || 'rgba(255,255,255,.85)'; ctx.shadowBlur = Math.min(40, +l.glow.blur) / 100 * W; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; t.lines.forEach((s, i) => ctx.fillText(s, t.tx, ly(i))); t.lines.forEach((s, i) => ctx.fillText(s, t.tx, ly(i))); ctx.restore(); }
          if (l.stroke && +l.stroke.width > 0) { ctx.save(); ctx.lineJoin = 'round'; ctx.miterLimit = 2; ctx.strokeStyle = l.stroke.color || '#000000'; ctx.lineWidth = Math.min(t.px * 0.3, +l.stroke.width / 100 * W) * 2; if (!l.bg) shadowOn(ctx, l.shadow, W); t.lines.forEach((s, i) => ctx.strokeText(s, t.tx, ly(i))); ctx.restore(); }
          ctx.fillStyle = ink; if (!l.bg && !(l.stroke && +l.stroke.width > 0)) shadowOn(ctx, l.shadow, W);
          t.lines.forEach((s, i) => ctx.fillText(s, t.tx, ly(i)));
          // a strike is part of the words themselves: drawn through each line's middle, after the letters, in the emphasis colour
          if (l.emphasis === 'strike') { shadowOff(ctx); ctx.fillStyle = l.emphasisColor || l.color || '#fff'; t.lines.forEach((s, i) => { const lw = t.widths[i]; const lx = t.align === 'center' ? t.tx - lw / 2 : t.align === 'right' ? t.tx - lw : t.tx; ctx.fillRect(lx - t.px * 0.04, ly(i) + t.px * 0.52, lw + t.px * 0.08, Math.max(2, t.px * 0.1)); }); }
        }
      }
      ctx.restore();
    });
    if (!ground && !subset && layout.frame && layout.frame.of > 1) { ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.font = '500 ' + Math.max(10, W * 0.02) + 'px ' + FAMILIES.mono; ctx.textBaseline = 'top'; ctx.textAlign = 'right'; ctx.fillText(layout.frame.index + 1 + ' / ' + layout.frame.of, W - W * 0.025, H * 0.015); ctx.restore(); }
    ctx.restore();
    return { overflow };
  }
  function stageSize(layout, width) {
    const st = (layout && layout.stage) || { w: 1080, h: 1080 }; const w = width || st.w;
    return { w, h: Math.round(w * st.h / st.w) };
  }
  function render(layout, copy, images, width, canvas) {
    const { w, h } = stageSize(layout, width);
    canvas = canvas || document.createElement('canvas');
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const r = draw(canvas.getContext('2d'), w, h, layout, copy, images);
    return { canvas, w, h, overflow: r.overflow };
  }
  function toBlob(layout, copy, images) {
    const { canvas } = render(layout, copy, images, null);
    return new Promise(res => canvas.toBlob(b => res(b), 'image/png'));
  }
  function loadImage(url) {
    // a decode that never settles (a stalled blob, a browser that drops the event) fails after 15 s instead of holding the measurement forever
    return new Promise((res, rej) => { if (!url) return res(null); const im = new Image(); const timer = setTimeout(() => { im.onload = null; im.onerror = null; rej(new Error('image decode timed out: ' + String(url).slice(0, 80))); }, 15000); im.onload = () => { clearTimeout(timer); res(im); }; im.onerror = () => { clearTimeout(timer); rej(new Error('image failed: ' + String(url).slice(0, 80))); }; im.src = url; });
  }

  /* ---------------------------------------------------------------- fonts: load, wait, and say what was actually used */
  let probeCtx = null;
  function pctx() { if (!probeCtx) probeCtx = document.createElement('canvas').getContext('2d'); return probeCtx; }
  /** Is a family really rendering, not a fallback? Measured against three generic families, as a browser would substitute. */
  function familyAvailable(name, weight) {
    if (!name) return false; const c = pctx(); const s = 'mmmmmmmmmmlli1WQ@#&%BRgy'; const wt = (weight || 400) + ' ';
    // measured at the weight the words use: a family whose bold face has loaded but whose regular has not is available for the bold words only
    return ['monospace', 'serif', 'sans-serif'].some(base => { c.font = wt + '72px ' + base; const w0 = c.measureText(s).width; c.font = wt + '72px "' + String(name).replace(/"/g, '') + '", ' + base; return Math.abs(c.measureText(s).width - w0) > 0.5; });
  }
  /* The font catalogue the editor offers (Google Fonts; the weights each family really has) and the loader. A face is fetched
     as one stylesheet per family, weight and style, so a weight a family does not have fails alone and is reported as a
     fallback by the validation instead of breaking every other face in the same request. Brand fonts not on Google Fonts are
     not fetched: they render only where installed, and the validation says so. */
  const FONT_CATALOGUE = [
    ['Inter', 'sans', [400, 500, 600, 700, 800, 900], 1], ['Manrope', 'sans', [400, 500, 600, 700, 800], 0], ['DM Sans', 'sans', [400, 500, 600, 700, 800, 900], 1],
    ['Work Sans', 'sans', [400, 500, 600, 700, 800, 900], 1], ['Archivo', 'sans', [400, 500, 600, 700, 800, 900], 1], ['Barlow', 'sans', [400, 500, 600, 700, 800, 900], 1],
    ['Montserrat', 'sans', [400, 500, 600, 700, 800, 900], 1], ['Poppins', 'sans', [400, 500, 600, 700, 800, 900], 1], ['Raleway', 'sans', [400, 500, 600, 700, 800, 900], 1],
    ['Outfit', 'sans', [400, 500, 600, 700, 800, 900], 0], ['Sora', 'sans', [400, 500, 600, 700, 800], 0], ['Space Grotesk', 'sans', [400, 500, 600, 700], 0],
    ['IBM Plex Sans', 'sans', [400, 500, 600, 700], 1], ['Public Sans', 'sans', [400, 500, 600, 700, 800, 900], 1], ['Source Sans 3', 'sans', [400, 500, 600, 700, 800, 900], 1],
    ['Bricolage Grotesque', 'sans', [400, 500, 600, 700, 800], 0], ['Instrument Sans', 'sans', [400, 500, 600, 700], 1], ['Figtree', 'sans', [400, 500, 600, 700, 800, 900], 1],
    ['Barlow Condensed', 'display', [400, 500, 600, 700, 800, 900], 1], ['Oswald', 'display', [400, 500, 600, 700], 0], ['Bebas Neue', 'display', [400], 0],
    ['Anton', 'display', [400], 0], ['Archivo Black', 'display', [400], 0], ['League Spartan', 'display', [400, 500, 600, 700, 800, 900], 0], ['Big Shoulders Display', 'display', [400, 500, 600, 700, 800, 900], 0],
    ['Playfair Display', 'serif', [400, 500, 600, 700, 800, 900], 1], ['Fraunces', 'serif', [400, 500, 600, 700, 800, 900], 1], ['Libre Baskerville', 'serif', [400, 700], 0],
    ['Merriweather', 'serif', [400, 700, 900], 1], ['Lora', 'serif', [400, 500, 600, 700], 1], ['Source Serif 4', 'serif', [400, 500, 600, 700, 800, 900], 1],
    ['DM Serif Display', 'serif', [400], 1], ['Roboto Slab', 'serif', [400, 500, 600, 700, 800, 900], 0], ['IBM Plex Serif', 'serif', [400, 500, 600, 700], 1], ['Instrument Serif', 'serif', [400], 1],
    ['Spline Sans Mono', 'mono', [400, 500, 600, 700], 1], ['IBM Plex Mono', 'mono', [400, 500, 600, 700], 1], ['JetBrains Mono', 'mono', [400, 500, 600, 700, 800], 1],
    ['Caveat', 'script', [400, 500, 600, 700], 0], ['Permanent Marker', 'script', [400], 0],
  ].map(([name, kind, weights, italic]) => ({ name, kind, weights, italic: !!italic }));
  const fontEntry = name => FONT_CATALOGUE.find(f => f.name.toLowerCase() === String(name || '').toLowerCase()) || null;
  /** The nearest weight a family has (a family with only 400 draws every weight at 400 rather than faking a bold). */
  function fontWeight(name, want) { const f = fontEntry(name); if (!f) return want; return f.weights.reduce((b, w) => Math.abs(w - want) < Math.abs(b - want) ? w : b, f.weights[0]); }
  const faceLinks = {};
  /** Fetch one face of a family from Google Fonts (a stylesheet link, once); resolves true when the stylesheet arrived. */
  function loadFace(name, weight, italic) {
    if (typeof document === 'undefined' || !SAFE_FAMILY.test(String(name || ''))) return Promise.resolve(false);
    if (APP_FAMILY.display === name || APP_FAMILY.body === name || APP_FAMILY.mono === name) return Promise.resolve(true);
    const f = fontEntry(name); const wt = f ? fontWeight(name, weight || 400) : (weight || 400); const it = !!italic && (!f || f.italic);
    const key = name + '|' + wt + '|' + (it ? 1 : 0); if (faceLinks[key]) return faceLinks[key];
    faceLinks[key] = new Promise(res => {
      const link = document.createElement('link'); link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(name).replace(/%20/g, '+') + (it ? ':ital,wght@1,' + wt : ':wght@' + wt) + '&display=swap';
      const t = setTimeout(() => res(false), 6000); link.onload = () => { clearTimeout(t); res(true); }; link.onerror = () => { clearTimeout(t); res(false); };
      document.head.appendChild(link);
    });
    return faceLinks[key];
  }
  /** Load every face the layout's words need and wait (bounded); report, per role, the family asked for and the family used. */
  async function ensureFonts(layout, copy, opts) {
    opts = opts || {}; const timeout = opts.timeout || 4000;
    const wait = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);
    const layers = ((layout && layout.layers) || []).filter(l => l.type === 'text' && displayedText(layout, l, copy || {}));
    const faces = new Set(); layers.forEach(l => { [layerFamily(l), kitFamily(layout, l), APP_FAMILY[roleKind(l)]].filter(Boolean).forEach(f => faces.add((l.italic ? 'italic ' : '') + (l.weight || 600) + ' 40px "' + f + '"')); });
    // the faces a layer names are fetched first (their @font-face rules must exist before the browser can load them); a kit's
    // family only when the catalogue knows it is on Google Fonts - a brand's own face renders where installed and is reported
    const fetches = []; layers.forEach(l => { const kf = kitFamily(layout, l); [layerFamily(l), kf && fontEntry(kf) ? kf : ''].filter(Boolean).forEach(f => fetches.push(loadFace(f, l.weight || 600, l.italic))); });
    if (fetches.length) await wait(Promise.all(fetches), timeout);
    if (typeof document !== 'undefined' && document.fonts && document.fonts.load) { await wait(Promise.all(Array.from(faces).map(f => document.fonts.load(f).catch(() => []))), timeout); if (document.fonts.ready) await wait(document.fonts.ready, timeout); }
    const roles = {}; const fallback = [];
    // a layer with its own family is reported on its own: the family it asked for, and the one that drew it
    layers.filter(l => layerFamily(l)).forEach(l => {
      const k = roleKind(l); const asked = layerFamily(l); const wt = l.weight || 600;
      const used = [asked, kitFamily(layout, l), APP_FAMILY[k]].filter(Boolean).find(f => familyAvailable(f, wt)) || GENERIC[k];
      roles['layer:' + (l.id || l.role)] = { requested: asked, used, fallback: used !== asked, weights: [wt] };
      if (used !== asked) fallback.push((l.role || l.id) + ': asked "' + asked + '", rendered in ' + (used === GENERIC[k] ? 'the browser\'s generic ' + used : '"' + used + '"'));
    });
    const kinds = {}; layers.filter(l => !layerFamily(l)).forEach(l => { const k = roleKind(l); (kinds[k] = kinds[k] || { l, weights: new Set() }).weights.add(l.weight || 600); });
    Object.keys(kinds).forEach(k => {
      const l = kinds[k].l; const weights = Array.from(kinds[k].weights);
      const asked = kitFamily(layout, l) || APP_FAMILY[k]; const chain = [kitFamily(layout, l), APP_FAMILY[k]].filter(Boolean);
      // the family that draws every weight these words use; one weight missing is a fallback for those words
      const used = chain.find(f => weights.every(w => familyAvailable(f, w))) || GENERIC[k];
      roles[k] = { requested: asked, used, fallback: used !== asked, weights };
      if (used !== asked) fallback.push(k + ': asked "' + asked + '", rendered in ' + (used === GENERIC[k] ? 'the browser\'s generic ' + used : '"' + used + '"'));
    });
    return { roles, fallback, ok: !fallback.length };
  }

  /* ---------------------------------------------------------------- measurement: every layer's assigned and occupied box at the output size */
  function measure(layout, copy, images, W, H) {
    layout = layout || {}; copy = copy || {}; images = images || {};
    const c = (typeof document !== 'undefined' ? document.createElement('canvas') : null); const ctx = c.getContext('2d');
    const seen = {}; const boxes = [];
    (layout.layers || []).forEach((l, i) => {
      const id = String(l.id || ('layer' + i)); const dup = !!seen[id]; seen[id] = true;
      const num = v => typeof v === 'number' && isFinite(v);
      const valid = num(l.x) && num(l.y) && num(l.w) && l.w > 0 && (l.h == null || (num(l.h) && l.h >= 0)) && (l.type !== 'text' || (num(l.size) && l.size > 0));
      const b = { id, role: l.role || '', type: l.type, shape: l.shape || '', hidden: !!l.hidden, locked: !!l.locked, dup, valid, overlaps: Array.isArray(l.overlaps) ? l.overlaps.map(String) : [], rotate: l.rotate || 0, opacity: l.opacity == null ? 1 : Math.max(0, Math.min(1, +l.opacity || 0)), ax: (l.x || 0) / 100 * W, ay: (l.y || 0) / 100 * H, aw: (l.w || 0) / 100 * W, ah: (l.h || 0) / 100 * H };
      b.x = b.ax; b.y = b.ay; b.w = b.aw; b.h = b.ah;
      if (!valid || l.hidden) { boxes.push(b); return; }
      if (l.type === 'text') {
        const t = layoutText(ctx, layout, l, copy, W, H);
        if (!t) { b.empty = true; boxes.push(b); return; }
        Object.assign(b, { x: t.occupied.x, y: t.occupied.y, w: t.occupied.w, h: t.occupied.h, lines: t.lines.length, chars: t.text.length, text: t.text.slice(0, 160), px: t.px, contentH: t.contentH, overflowH: t.overflowH, overflowW: t.overflowW, broken: t.broken, color: l.color || '#fff', bg: l.bg || '', emphasis: l.emphasis || '', align: t.align, ls: +l.letterSpacing || 0, caps: t.caps });
        if (t.inkL != null && !l.rotate) b.inkL = t.inkL;
      } else if (l.type === 'img') {
        const img = isMark(l) ? markImage(images, l) : images[l.id];
        b.mark = isMark(l); b.asset = img ? 'loaded' : (isMark(l) ? 'missing' : 'sketch'); b.src = l.src || '';
        // a mark is its visible pixels, not its box: the contained image's drawn rectangle, then the bounds of its opaque pixels,
        // become the box the rules judge (collisions, safe areas, clear space, size); the layer box stays in ax/ay/aw/ah
        if (b.mark && img) {
          const s = Math.min(b.aw / (img.naturalWidth || 1), b.ah / (img.naturalHeight || 1)); const dw = (img.naturalWidth || 1) * s, dh = (img.naturalHeight || 1) * s; const dx = b.ax + (b.aw - dw) / 2, dy = b.ay + (b.ah - dh) / 2;
          const m = markStats(img);
          if (m && m.bounds) { b.vx = dx + m.bounds.x * dw; b.vy = dy + m.bounds.y * dh; b.vw = m.bounds.w * dw; b.vh = m.bounds.h * dh; b.markFill = Math.round(m.fill * 100) / 100; }
          else { b.vx = dx; b.vy = dy; b.vw = dw; b.vh = dh; }
          b.x = b.vx; b.y = b.vy; b.w = b.vw; b.h = b.vh;
          b.multicolour = !!(m && m.colours > 1);
        }
        // the placement constraints the mark carries (its campaign rule, or the house defaults), in stage pixels, from the
        // same helper the worker's judge uses
        if (b.mark) Object.assign(b, markConstraints(l.rule, b, W, H));
        if (l.rotate && (b.mark || b.type === 'img')) {
          // the axis-aligned bounds of the drawn rectangle turned about the layer's centre, as draw() turns it
          const cx = b.ax + b.aw / 2, cy = b.ay + b.ah / 2, a = l.rotate * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
          const pts = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].map(([px0, py0]) => [cx + (px0 - cx) * cs - (py0 - cy) * sn, cy + (px0 - cx) * sn + (py0 - cy) * cs]);
          const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); b.x = Math.min.apply(null, xs); b.y = Math.min.apply(null, ys); b.w = Math.max.apply(null, xs) - b.x; b.h = Math.max.apply(null, ys) - b.y;
        }
      }
      boxes.push(b);
    });
    return boxes;
  }

  /* ---------------------------------------------------------------- the rules: a byte-identical copy lives in the worker */
  /* RULES:BEGIN */
  /* The one safe-area table: the Instagram story interface (top 14%, bottom 20%, 6% sides, hard) and the feed margin (3%,
     advisory). The rules judge by it, the editor draws its guides from it, the worker places marks inside it. */
  function safeAreaOf(format, channel) {
    return format === '9:16' && channel === 'instagram' ? { top: 0.14, bottom: 0.2, side: 0.06, hard: true } : { top: 0.03, bottom: 0.03, side: 0.03, hard: false };
  }
  /* A mark's placement constraints, in stage pixels, from the rule it carries (a campaign rule taught in the Brand view, or a
     rule set on the layer) and the house defaults: clear space around the visible mark (a share of its ink height, default a
     half), the minimum visible width (per cent of the stage, default 6), a permitted region (per cent of the stage) when one is
     set, and whether each is mandatory (a blocking matter) or preferred (a warning). The basis says where the rule came from. */
  function markConstraints(rule, b, W, H) {
    rule = rule && typeof rule === 'object' ? rule : {};
    var vh = typeof b.vh === 'number' && b.vh > 0 ? b.vh : (b.ah || 0);
    var cs = typeof rule.clearSpace === 'number' && rule.clearSpace >= 0 && rule.clearSpace <= 3 ? rule.clearSpace : 0.5;
    var mw = typeof rule.minWidth === 'number' && rule.minWidth >= 2 && rule.minWidth <= 60 ? rule.minWidth : 6;
    var reg = rule.region && typeof rule.region === 'object' && typeof rule.region.x === 'number' && typeof rule.region.w === 'number' && rule.region.w > 0 && typeof rule.region.h === 'number' && rule.region.h > 0
      ? { x: rule.region.x / 100 * W, y: (rule.region.y || 0) / 100 * H, w: rule.region.w / 100 * W, h: rule.region.h / 100 * H } : null;
    return { clearWant: Math.round(cs * vh * 10) / 10, clearShare: cs, minWant: Math.round(mw / 100 * W), region: reg, ruleMandatory: !!rule.mandatory, ruleBasis: rule.basis || (rule.corner || reg ? 'rule' : 'default'), ruleCorner: rule.corner || '' };
  }
  function layoutRules(boxes, o) {
    o = o || {}; var W = o.W || 1080, H = o.H || 1080; var out = [];
    var add = function (code, severity, layers, detail) { out.push({ code: code, severity: severity, layers: layers, detail: detail }); };
    var tol = Math.max(1, W * 0.0015);
    var safe = safeAreaOf(o.format, o.channel);
    if (o.unresolved && o.unresolved.length) add('pixels_unmeasured', o.production ? 'blocking' : 'warning', [], 'the ' + o.unresolved.join(' and ') + ' analysis could not read the pixels (a blocked or tainted canvas); what it would have found is unknown, so this measurement is unresolved, not passed');
    var live = [], i, j;
    for (i = 0; i < boxes.length; i++) {
      var b = boxes[i];
      if (b.dup) add('duplicate_id', 'blocking', [b.id], 'two layers share the id ' + b.id + '; edits, locks and checks cannot tell them apart');
      if (b.valid === false) { add('invalid_geometry', 'blocking', [b.id], 'the ' + (b.role || b.type) + ' layer has missing or impossible geometry'); continue; }
      if (b.hidden || b.empty) continue;
      if (b.type === 'text' || b.mark) live.push(b);
      if (b.type === 'text') {
        if (b.overflowH) add('text_overflow', 'blocking', [b.id], 'the ' + (b.role || 'text') + ' needs ' + Math.round(b.contentH) + ' px over ' + b.lines + ' lines; its box is ' + Math.round(b.ah) + ' px, so it runs into whatever sits below');
        if (b.overflowW) add('text_too_wide', 'blocking', [b.id], 'a line of the ' + (b.role || 'text') + ' is wider than its box even when broken');
        if (b.broken) add('word_broken', 'warning', [b.id], 'a word or address in the ' + (b.role || 'text') + ' is too long for the box and is broken across lines');
        var pct = b.px / W * 100;
        if (pct < 1.8) add('unreadable_type', 'blocking', [b.id], 'the ' + (b.role || 'text') + ' is ' + pct.toFixed(1) + '% of the width: under 6 px when a feed shows the tile at about 360 px');
        else if (pct < 2.4) add('small_type', 'warning', [b.id], 'the ' + (b.role || 'text') + ' is ' + pct.toFixed(1) + '% of the width, under the 2.4% feed minimum');
        /* tracking, judged against the type: display words tighten a little (-10 to -20 thousandths of an em), capitals open
           up (+80 to +200); past that the letters of a heavy headline collide and the word spaces close, and spaced lower case
           reads letter by letter. Capitals are allowed twice the room, since spaced capitals are a convention. */
        if (typeof b.ls === 'number' && b.ls) {
          var lsT = Math.round(b.ls * 1000), who = 'the ' + (b.role || 'text') + ' is tracked at ' + (lsT > 0 ? '+' : '') + lsT + '/1000 em';
          if (b.ls < -0.05) add('tracking_tight', 'blocking', [b.id], who + ': its letters collide and the words run together');
          else if (b.ls < -0.025) add('tracking_tight', 'warning', [b.id], who + ': tight enough that letters touch; display type usually sits at -10 to -20');
          var lim = b.caps ? [0.2, 0.4] : [0.1, 0.2];
          if (b.ls > lim[1]) add('tracking_loose', 'blocking', [b.id], who + ': the letters stand apart and the words fall to pieces' + (b.caps ? '' : ' (spaced lower case reads letter by letter)'));
          else if (b.ls > lim[0]) add('tracking_loose', 'warning', [b.id], who + ': wider than ' + (b.caps ? 'capitals' : 'lower case') + ' usually take (up to +' + Math.round(lim[0] * 1000) + ')');
        }
        if (typeof b.contrast === 'number') { var large = pct >= 4; var want = large ? 3 : 4.5; if (b.contrast < 1.6) add('unreadable_contrast', 'blocking', [b.id], 'the ' + (b.role || 'text') + ' has a contrast of ' + b.contrast.toFixed(2) + ':1 against what is behind it'); else if (b.contrast < want) add('low_contrast', 'warning', [b.id], 'the ' + (b.role || 'text') + ' has a contrast of ' + b.contrast.toFixed(2) + ':1 against what is behind it (' + want + ':1 wanted)');
          // the mean can hide a bright or dark patch under part of the words: the worst tenth of the ground is judged too
          if (typeof b.contrastMin === 'number' && b.contrast >= 1.6) { if (b.contrastMin < 1.6) add('patchy_contrast', 'blocking', [b.id], 'part of the ' + (b.role || 'text') + ' sits on a patch of the ground where its contrast falls to ' + b.contrastMin.toFixed(2) + ':1 (the average is ' + b.contrast.toFixed(2) + ':1): those words vanish'); else if (b.contrastMin < want * 0.75) add('patchy_contrast', 'warning', [b.id], 'the ground under the ' + (b.role || 'text') + ' is uneven: its contrast falls to ' + b.contrastMin.toFixed(2) + ':1 on the worst patch (average ' + b.contrast.toFixed(2) + ':1)'); } }
      }
      if (b.mark) {
        if (b.asset !== 'loaded') add('mark_unloaded', o.production ? 'blocking' : 'warning', [b.id], 'the ' + b.role + ' image did not load; a placeholder is drawn in its place');
        // the mark is judged by its visible pixels: a box far larger than its ink misleads every placement, and ink under the
        // minimum width (6% of the stage, or the rule's own) is not an identity a feed can read
        if (typeof b.vw === 'number' && b.asset === 'loaded') {
          var minW = typeof b.minWant === 'number' ? b.minWant : W * 0.06;
          if (typeof b.markFill === 'number' && b.markFill < 0.25 && b.vw < b.aw * 0.6) add('mark_padding', 'warning', [b.id], 'the visible ' + b.role + ' is ' + Math.round(b.vw) + ' px wide inside a ' + Math.round(b.aw) + ' px box (' + Math.round(b.markFill * 100) + '% of the box is ink): size, clear space and collisions are judged by the ink, not the box');
          if (b.vw < minW) add('mark_small', b.ruleMandatory && typeof b.minWant === 'number' ? 'blocking' : 'warning', [b.id], 'the visible ' + b.role + ' is ' + Math.round(b.vw) + ' px wide, under ' + Math.round(minW / W * 100) + '% of the stage' + (b.ruleBasis === 'rule' ? ' (the campaign rule\'s minimum)' : '') + ': too small to read in a feed');
          // the permitted region, when the rule names one: the ink must lie inside it
          if (b.region && (b.x < b.region.x - tol || b.y < b.region.y - tol || b.x + b.w > b.region.x + b.region.w + tol || b.y + b.h > b.region.y + b.region.h + tol)) add('mark_outside_region', b.ruleMandatory ? 'blocking' : 'warning', [b.id], 'the ' + b.role + ' sits outside the placement region the ' + (b.ruleMandatory ? 'rule' : 'preference') + ' allows (' + Math.round(b.region.x / W * 100) + ',' + Math.round(b.region.y / H * 100) + ' to ' + Math.round((b.region.x + b.region.w) / W * 100) + ',' + Math.round((b.region.y + b.region.h) / H * 100) + '% of the stage)');
        }
        /* readability per pixel (contract 2): the mark's visible strokes against the ground actually behind each of them, the
           layer's opacity composited in, transparent padding excluded, strokes covered by a later layer counted as lost. A
           wordmark is lettering: a stroke under 2:1 locally is lost and under 3:1 weak; a graphic symbol survives less (1.6 / 2.5).
           The judgment is on the share of ink lost and on its extent (a quarter of the mark's length unreadable in one stretch
           is a mark a reader cannot complete), never on one average that a split ground can satisfy. */
        if (b.asset === 'loaded') {
          if (typeof b.inkLost === 'number') {
            var wm = b.role === 'wordmark'; var wantM = wm ? 3 : 2.5;
            var where = b.inkWhere ? ' - the ' + b.inkWhere + ' of the ' + b.role : '';
            var split = b.inkBoundary ? ': it crosses a light/dark boundary' : '';
            var worst = typeof b.inkLocal === 'number' ? '; worst local contrast ' + b.inkLocal.toFixed(2) + ':1' : '';
            var covered = typeof b.inkCovered === 'number' && b.inkCovered >= 0.05 ? ', ' + Math.round(b.inkCovered * 100) + '% painted over by later layers' : '';
            if (b.inkLost >= 0.12 || (typeof b.inkRun === 'number' && b.inkRun >= 0.25)) add('mark_unreadable', 'blocking', [b.id], Math.round(b.inkLost * 100) + '% of the ' + b.role + '\'s visible strokes do not read against what is behind them' + split + where + worst + covered + ' (measured per pixel, not an average)');
            else if (b.inkLost >= 0.04 || (typeof b.inkWeak === 'number' && b.inkWeak >= 0.3) || (typeof b.inkLocal === 'number' && b.inkLocal < wantM)) add('mark_low_contrast', 'warning', [b.id], 'parts of the ' + b.role + ' read weakly: ' + Math.round((b.inkWeak || 0) * 100) + '% of its strokes under ' + wantM + ':1' + (b.inkLost ? ', ' + Math.round(b.inkLost * 100) + '% lost' : '') + split + where + worst + '; another approved variant or a quieter ground may read better');
          } else if (o.unresolved && o.unresolved.length) { /* said once by pixels_unmeasured */ }
          else add('mark_unmeasured', o.production ? 'blocking' : 'warning', [b.id], 'the ' + b.role + '\'s readability was not measured per pixel (an older measurement, or one made without its image): unknown, not passed');
        }
      }
      if (b.type === 'text' && b.bg && b.emphasis === 'box') add('double_styling', 'warning', [b.id], 'the ' + (b.role || 'text') + ' has both a filled plate and a box outline: one device is enough (the outline is drawn around the plate, never wider)');
      if (b.type === 'img' && !b.mark && b.asset !== 'loaded') add('imagery_sketch', o.production ? 'blocking' : 'warning', [b.id], 'image region ' + b.id + ' is still a sketch: its image has not been made or did not load');
      if (b.type === 'text' || b.mark) {
        if (typeof b.opacity === 'number') { if (b.opacity < 0.05) add('invisible', 'blocking', [b.id], 'the ' + (b.role || b.type) + ' is drawn at ' + Math.round(b.opacity * 100) + '% opacity: it is not visible'); else if (b.opacity < 0.5) add('faint', 'warning', [b.id], 'the ' + (b.role || b.type) + ' is drawn at ' + Math.round(b.opacity * 100) + '% opacity'); }
        if (typeof b.occluded === 'number') {
          var cov = (b.occludedBy || []).filter(function (id) { return b.overlaps.indexOf(String(id)) < 0; });
          if (cov.length || !(b.occludedBy && b.occludedBy.length)) { var cl = [b.id].concat(cov); if (b.occluded >= 0.2) add('occluded', 'blocking', cl, Math.round(b.occluded * 100) + '% of the ' + (b.role || b.type) + ' is painted over by ' + (cov.length ? 'a later layer (' + cov.join(', ') + ')' : 'later layers')); else if (b.occluded >= 0.05) add('occluded', 'warning', cl, Math.round(b.occluded * 100) + '% of the ' + (b.role || b.type) + ' is painted over by ' + (cov.length ? cov.join(', ') : 'later layers')); }
        }
        if (b.x < -0.5 || b.y < -0.5 || b.x + b.w > W + 0.5 || b.y + b.h > H + 0.5) add('off_canvas', 'blocking', [b.id], 'the ' + (b.role || b.type) + ' runs off the edge of the stage');
        else if (b.x < W * safe.side - 0.5 || b.x + b.w > W * (1 - safe.side) + 0.5 || b.y < H * safe.top - 0.5 || b.y + b.h > H * (1 - safe.bottom) + 0.5) add('safe_area', safe.hard ? 'blocking' : 'warning', [b.id], 'the ' + (b.role || b.type) + ' sits ' + (safe.hard ? 'under the story interface (top ' + Math.round(safe.top * 100) + '%, bottom ' + Math.round(safe.bottom * 100) + '%)' : 'inside the ' + Math.round(safe.side * 100) + '% margin'));
      }
    }
    for (i = 0; i < live.length; i++) for (j = i + 1; j < live.length; j++) {
      var a = live[i], c = live[j];
      // the same words shown twice (a free element that repeats the headline or the support, word for word or with a dash in
      // front): a reader sees them twice, whatever the boxes do; judged on the displayed words, punctuation and case aside
      if (a.type === 'text' && c.type === 'text' && a.text && c.text) {
        var na = String(a.text).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), nc = String(c.text).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        var sh = na.length <= nc.length ? na : nc, lg = sh === na ? nc : na;
        // near-equal only (the shorter is at least seven tenths of the longer): a headline that quotes a phrase of the support is not a repeat
        if (sh.length >= 12 && sh.length >= lg.length * 0.7 && lg.indexOf(sh) >= 0) add('duplicate_text', 'blocking', [a.id, c.id], 'the ' + (a.role || 'text') + ' and the ' + (c.role || 'text') + ' show the same words' + (sh === lg ? '' : ' (one repeats the other)') + ': a reader sees them twice');
      }
      if (a.overlaps.indexOf(c.id) >= 0 || c.overlaps.indexOf(a.id) >= 0) continue;
      var iw = Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x), ih = Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y);
      if (iw > tol && ih > tol) {
        var kind = a.type === 'text' && c.type === 'text' ? 'text' : a.mark && c.mark ? 'marks' : 'text_mark';
        add('collision', 'blocking', [a.id, c.id], 'the ' + (a.role || a.type) + ' and the ' + (c.role || c.type) + ' overlap by ' + Math.round(iw) + ' x ' + Math.round(ih) + ' px' + (kind === 'text_mark' ? ' (words over a mark)' : kind === 'marks' ? ' (two marks)' : ''));
      } else if ((a.mark || c.mark) && (a.type === 'text' || c.type === 'text' || (a.mark && c.mark))) {
        // clear space around a mark's ink: the separation from any words, URL, CTA or other mark, judged against the share of
        // the mark's own height its rule asks for (mandatory: blocking; preferred or the house default: a warning)
        var mk = a.mark ? a : c, ot = a.mark ? c : a; var want = typeof mk.clearWant === 'number' ? mk.clearWant : 0;
        if (want > 0) {
          var gx = Math.max(ot.x - (mk.x + mk.w), mk.x - (ot.x + ot.w)), gy = Math.max(ot.y - (mk.y + mk.h), mk.y - (ot.y + ot.h)); var gap = Math.max(gx, gy);
          if (gap < want - tol) add('mark_clear_space', mk.ruleMandatory ? 'blocking' : 'warning', [mk.id, ot.id], 'the ' + (ot.role || ot.type) + ' sits ' + Math.round(Math.max(0, gap)) + ' px from the ' + mk.role + '\'s visible edge; the ' + (mk.ruleBasis === 'rule' ? 'campaign rule' : 'house default') + ' asks for ' + Math.round(want) + ' px of clear space (' + Math.round((mk.clearShare || 0.5) * 100) + '% of the mark\'s height)');
        }
      }
    }
    /* left edges that nearly line up: left-set blocks stacked in one column whose ink starts within 3% of the stage of each
       other but not on one edge. The edge most of them share is the column's; a block off it by more than 0.6% reads as a
       mistake, not a decision (a deliberate indent is wider than 3%). Judged at the ink, so a big headline's side bearing counts. */
    var lefts = [], g, k;
    for (i = 0; i < live.length; i++) { var lb = live[i]; if (lb.type === 'text' && (!lb.align || lb.align === 'left') && !lb.rotate) lefts.push({ b: lb, e: typeof lb.inkL === 'number' ? lb.inkL : lb.x, grp: -1 }); }
    var near = function (p, q) { var gapV = Math.max(p.b.y, q.b.y) - Math.min(p.b.y + p.b.h, q.b.y + q.b.h); return Math.abs(p.e - q.e) <= W * 0.03 && gapV <= H * 0.08; };
    var groups = [];
    for (i = 0; i < lefts.length; i++) { if (lefts[i].grp >= 0) continue; g = [lefts[i]]; lefts[i].grp = groups.length;
      for (k = 0; k < g.length; k++) for (j = 0; j < lefts.length; j++) if (lefts[j].grp < 0 && near(g[k], lefts[j])) { lefts[j].grp = groups.length; g.push(lefts[j]); }
      groups.push(g); }
    var tolE = W * 0.006;
    groups.forEach(function (gr) {
      if (gr.length < 2) return;
      var best = null, bestN = 0;
      gr.forEach(function (p) { var n = gr.filter(function (q) { return Math.abs(q.e - p.e) <= tolE; }).length; if (n > bestN || (n === bestN && p.e < best.e)) { best = p; bestN = n; } });
      var on = gr.filter(function (q) { return Math.abs(q.e - best.e) <= tolE; });
      gr.forEach(function (q) { if (Math.abs(q.e - best.e) <= tolE) return; var d = Math.round(q.e - best.e);
        add('edges_ragged', 'warning', [q.b.id], 'the ' + (q.b.role || 'text') + ' starts ' + Math.abs(d) + ' px ' + (d > 0 ? 'right' : 'left') + ' of the edge the ' + on.map(function (x) { return x.b.role || x.b.id; }).join(' and ') + ' share' + (on.length > 1 ? '' : 's') + ': a near miss reads as a mistake'); out[out.length - 1].to = Math.round(best.e * 10) / 10; });
    });
    if (o.imageryMissing) add('imagery_missing', o.production ? 'blocking' : 'warning', [], 'the composition expects imagery that is not on file yet');
    // a likely subject of the photograph under the words or a panel: a warning that carries its confidence (saliency, not detection)
    (o.subjects || []).forEach(function (s) { if (s && typeof s.covered === 'number' && s.covered >= 0.35 && s.by && s.by.length) add('subject_covered', 'warning', s.by.slice(0, 4), Math.round(s.covered * 100) + '% of a likely subject of the photograph (' + (s.id || 'subject') + ', confidence ' + Math.round((s.confidence || 0) * 100) + '%: a colour-and-edge estimate, not detection) is under ' + s.by.join(', ') + '; reframe the photograph or move the words'); else if (s && typeof s.cropped === 'number' && s.cropped >= 0.5) add('subject_cropped', 'warning', [], Math.round(s.cropped * 100) + '% of a likely subject of the photograph (' + (s.id || 'subject') + ', confidence ' + Math.round((s.confidence || 0) * 100) + '%) falls outside the crop'); });
    if (o.fonts && o.fonts.fallback && o.fonts.fallback.length) add('font_fallback', 'warning', [], 'fonts not available where this was drawn: ' + o.fonts.fallback.join('; '));
    var rank = { blocking: 0, warning: 1, info: 2 };
    out.sort(function (x, y) { return rank[x.severity] - rank[y.severity]; });
    return out;
  }
  /* RULES:END */

  /* ---------------------------------------------------------------- contrast against what is actually behind each word and mark */
  const lum = (r, g, b) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  /** A CSS colour as [r, g, b, a] (0-255, alpha 0-1), through the canvas parser; alpha is kept, never dropped. */
  function colourRGBA(css) {
    const c = pctx(); c.fillStyle = '#000'; c.fillStyle = css || '#fff'; const v = String(c.fillStyle);
    if (/^#/.test(v)) { const n = parseInt(v.slice(1, 7), 16); const a = v.length === 9 ? parseInt(v.slice(7, 9), 16) / 255 : 1; return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a]; }
    const m = v.match(/[\d.]+/g) || [255, 255, 255]; return [+m[0], +m[1], +m[2], m.length > 3 ? Math.max(0, Math.min(1, +m[3])) : 1];
  }
  function colourLum(css) { const c = colourRGBA(css); return lum(c[0], c[1], c[2]); }
  /** The composited pixels under a box: mean colour and luminance, and the brightest and darkest sampled patch (local
   *  readability, which an average can hide). */
  function regionStats(data, W, H, r) {
    const x0 = Math.max(0, Math.floor(r.x)), y0 = Math.max(0, Math.floor(r.y)), x1 = Math.min(W, Math.ceil(r.x + r.w)), y1 = Math.min(H, Math.ceil(r.y + r.h));
    const step = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 4000))); let n = 0, s = 0, sr = 0, sg = 0, sb = 0, lo = 1, hi = 0; const ls = [];
    for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) { const k = (y * W + x) * 4; const L = lum(data[k], data[k + 1], data[k + 2]); s += L; sr += data[k]; sg += data[k + 1]; sb += data[k + 2]; if (L < lo) lo = L; if (L > hi) hi = L; ls.push(L); n++; }
    // the darkest and brightest tenth of the ground (percentiles, so one stray pixel does not decide): local readability
    ls.sort((a, b) => a - b); const p10 = n ? ls[Math.floor((n - 1) * 0.1)] : 0, p90 = n ? ls[Math.floor((n - 1) * 0.9)] : 0;
    return n ? { lum: s / n, rgb: [sr / n, sg / n, sb / n], lo, hi, p10, p90, n } : { lum: 0, rgb: [0, 0, 0], lo: 0, hi: 0, p10: 0, p90: 0, n: 0 };
  }
  function regionLum(data, W, H, r) { return regionStats(data, W, H, r).lum; }
  /** The visible pixels of a mark: mean colour and luminance over the pixels that are not transparent, and how much of the
   *  box they fill (a mark with wide transparent padding is smaller than its box). */
  /* canvases that are drawn only to be read back (measurement, never shown or exported) are kept in memory rather than on the
     GPU: reading pixels back from a GPU canvas dominated every repair and variation (S21: about 2.5 s an arrangement) */
  const RF = { willReadFrequently: true };
  function markStats(img) {
    if (!img) return null; const c = document.createElement('canvas'); const w = Math.min(160, img.naturalWidth || 160), h = Math.max(1, Math.round(w * (img.naturalHeight || 1) / (img.naturalWidth || 1))); c.width = w; c.height = h;
    const x = c.getContext('2d', RF); x.drawImage(img, 0, 0, w, h); let d; try { d = x.getImageData(0, 0, w, h).data; } catch (e) { return null; }
    let n = 0, s = 0, sr = 0, sg = 0, sb = 0; let minX = w, minY = h, maxX = -1, maxY = -1; const hues = {};
    for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 128) { s += lum(d[k], d[k + 1], d[k + 2]); sr += d[k]; sg += d[k + 1]; sb += d[k + 2]; n++; const px = (k / 4) % w, py = Math.floor(k / 4 / w); if (px < minX) minX = px; if (px > maxX) maxX = px; if (py < minY) minY = py; if (py > maxY) maxY = py; hues[(d[k] >> 6) * 16 + (d[k + 1] >> 6) * 4 + (d[k + 2] >> 6)] = (hues[(d[k] >> 6) * 16 + (d[k + 1] >> 6) * 4 + (d[k + 2] >> 6)] || 0) + 1; }
    // distinct colour families with a real share of the ink: a multicolour mark is never averaged into one misleading value
    const colours = n ? Object.keys(hues).filter(k => hues[k] >= n * 0.08).length : 0;
    return n ? { lum: s / n, rgb: [sr / n, sg / n, sb / n], fill: n / (w * h), colours, bounds: { x: minX / w, y: minY / h, w: (maxX - minX + 1) / w, h: (maxY - minY + 1) / h } } : null;
  }
  /* ---------------------------------------------------------------- mark readability, per pixel
   * The earlier estimate compared the mark's mean colour with the mean luminance under its box, which a mark straddling a
   * light panel and a dark footer passes with ease while half its lettering disappears. This reads the mark as drawn - the
   * same contain/cover, scale, rotation and opacity as draw(), so every sample is a real stroke pixel in its real place -
   * against the ground actually behind that pixel (the base imagery and only the layers below the mark, with their alpha), and
   * counts a stroke painted over by a later layer as lost. Padding is not ink and is never sampled. The result is a share and
   * a distribution, not an average: how much ink is lost, how much reads weakly, the worst local contrast (a tenth-percentile,
   * so one noisy pixel does not decide), the longest unreadable stretch along the mark, which part of the mark it is, and
   * whether the ground under the ink is split light/dark. Thresholds: a wordmark is lettering, so a stroke under 2:1 is lost
   * and under 3:1 weak; a graphic symbol survives less (1.6 and 2.5). The rules decide; this only measures.
   * opts.only: measure one mark (by id). Returns false when the pixels could not be read (an unresolved state, never a pass). */
  function markReadability(layout, copy, images, boxes, W, H, opts) {
    opts = opts || {}; const layers = Array.isArray(layout.layers) ? layout.layers : [];
    const marks = boxes.filter(b => b.mark && b.asset === 'loaded' && !b.hidden && b.valid !== false && (!opts.only || b.id === opts.only));
    if (!marks.length) return true;
    const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    let ok = true;
    marks.forEach(b => {
      const i = layers.findIndex((l, k) => String(l.id || ('layer' + k)) === b.id); const l = layers[i]; if (!l) return;
      const x0 = Math.max(0, Math.floor(b.x)), y0 = Math.max(0, Math.floor(b.y)), x1 = Math.min(W, Math.ceil(b.x + b.w)), y1 = Math.min(H, Math.ceil(b.y + b.h));
      if (x1 <= x0 || y1 <= y0) { b.inkN = 0; b.inkLost = 1; b.inkWeak = 1; b.inkLocal = 1; b.inkRun = 1; b.inkWhere = 'whole'; b.inkBoundary = false; b.inkCovered = 0; return; }
      const cw = x1 - x0, ch = y1 - y0;
      // the ground below the mark, the mark alone at full alpha, and what later layers paint over it
      // each drawn only over the mark's own box (the stage translated into a canvas of that size): the same pixels where they are
      // read, without painting three full stages for every candidate place a repair tries (S21: this dominated variations)
      const crop = () => { const c = mk(cw, ch); const x = c.getContext('2d', RF); x.translate(-x0, -y0); return { c, x }; };
      const G = crop(); draw(G.x, W, H, layout, copy, images, { only: 'ground', belowIndex: i });
      const M = crop(); draw(M.x, W, H, layout, copy, images, { layersOnly: [Object.assign({}, l, { opacity: 1, hidden: false })] });
      const later = layers.slice(i + 1).filter(x => !x.hidden && b.overlaps.indexOf(String(x.id)) < 0).filter(x => { const lx = x.x / 100 * W, ly = x.y / 100 * H, lw = x.w / 100 * W, lh = (x.h || 0) / 100 * H; const pad = x.rotate ? Math.max(lw, lh) : 0; return Math.min(lx + lw + pad, b.x + b.w) - Math.max(lx - pad, b.x) > 0 && Math.min(ly + lh + pad, b.y + b.h) - Math.max(ly - pad, b.y) > 0; });
      let C = null; if (later.length) { C = crop(); draw(C.x, W, H, layout, copy, images, { layersOnly: later }); }
      let g, m, c; try { g = G.x.getImageData(0, 0, cw, ch).data; m = M.x.getImageData(0, 0, cw, ch).data; c = C ? C.x.getImageData(0, 0, cw, ch).data : null; } catch (e) { ok = false; b.inkUnresolved = true; return; }
      const op = b.opacity == null ? 1 : b.opacity; const wm = b.role === 'wordmark'; const lostBar = wm ? 2 : 1.6, weakBar = wm ? 3 : 2.5;
      const step = Math.max(1, Math.floor(Math.sqrt((cw * ch) / 24000)));
      const N = 12; const rowN = new Array(N).fill(0), rowLost = new Array(N).fill(0), colN = new Array(N).fill(0), colLost = new Array(N).fill(0);
      let n = 0, lost = 0, weak = 0, cov = 0, sum = 0; const ratios = []; const grounds = [];
      for (let yy = 0; yy < ch; yy += step) for (let xx = 0; xx < cw; xx += step) {
        const k = (yy * cw + xx) * 4; const a = m[k + 3]; if (a < 128) continue;
        n++; const ri = Math.min(N - 1, Math.floor(yy / ch * N)), ci = Math.min(N - 1, Math.floor(xx / cw * N)); rowN[ri]++; colN[ci]++;
        const gl = lum(g[k], g[k + 1], g[k + 2]); grounds.push(gl);
        if (c && c[k + 3] >= 128) { cov++; lost++; rowLost[ri]++; colLost[ci]++; ratios.push(1); continue; }
        const fa = (a / 255) * op; const fr = fa * m[k] + (1 - fa) * g[k], fg = fa * m[k + 1] + (1 - fa) * g[k + 1], fb = fa * m[k + 2] + (1 - fa) * g[k + 2];
        const r = ratio(lum(fr, fg, fb), gl); ratios.push(r); sum += r;
        if (r < lostBar) { lost++; rowLost[ri]++; colLost[ci]++; } else if (r < weakBar) weak++;
      }
      if (!n) { b.inkN = 0; b.inkLost = 1; b.inkWeak = 0; b.inkLocal = 1; b.inkRun = 1; b.inkWhere = 'whole'; b.inkBoundary = false; b.inkCovered = 0; return; }
      ratios.sort((p, q) => p - q); grounds.sort((p, q) => p - q);
      const p10 = ratios[Math.floor((ratios.length - 1) * 0.1)]; const gp10 = grounds[Math.floor((grounds.length - 1) * 0.1)], gp90 = grounds[Math.floor((grounds.length - 1) * 0.9)];
      // the longest stretch of lost bands along either axis, and which part of the mark it is
      // a band is unreadable when most of its ink is lost (0.6, so a mark whose every column loses exactly half is judged by its
      // rows, where the loss is concentrated); the axis that carries the loss is the one whose bands differ most
      const run = (ns, ls) => { let best = 0, cur = 0, start = -1, bs = -1, lo = 1, hi = 0; for (let k = 0; k < N; k++) { if (ns[k] > 0) { const f = ls[k] / ns[k]; if (f < lo) lo = f; if (f > hi) hi = f; } const bad = ns[k] > 0 && ls[k] / ns[k] >= 0.6; if (bad) { if (!cur) start = k; cur++; if (cur > best) { best = cur; bs = start; } } else cur = 0; } return { len: best / N, at: bs, spread: Math.max(0, hi - lo) }; };
      const rr = run(rowN, rowLost), rc = run(colN, colLost); const rmax = Math.max(rr.len, rc.len);
      let where = ''; if (rmax >= 2 / N) { if (rr.spread >= rc.spread) where = rr.at + rr.len * N / 2 < N / 2 ? 'upper part' : 'lower part'; else where = rc.at + rc.len * N / 2 < N / 2 ? 'left part' : 'right part'; }
      if (lost / n >= 0.85) where = 'whole mark';
      b.inkN = n; b.inkLost = Math.round(lost / n * 1000) / 1000; b.inkWeak = Math.round(weak / n * 1000) / 1000; b.inkCovered = Math.round(cov / n * 1000) / 1000;
      b.inkLocal = Math.round(p10 * 100) / 100; b.inkMean = Math.round((sum / Math.max(1, n - cov)) * 100) / 100; b.inkRun = Math.round(rmax * 1000) / 1000; b.inkWhere = where;
      b.inkBoundary = gp90 - gp10 >= 0.35; b.inkGround = [Math.round(gp10 * 1000) / 1000, Math.round(gp90 * 1000) / 1000];
      b.contrast = b.inkMean; b.contrastMin = b.inkLocal;
    });
    return ok;
  }
  /* ---------------------------------------------------------------- the region behind a mark: evidence, not knowledge
   * When a footer or panel is a live shape its box is known. When it is painted into the bitmap, the only evidence is the
   * pixels: this scans the ground below the mark for the contiguous band of rows around the mark's lower edge whose mean
   * luminance stays close and whose spread stays small (a flat footer), and returns that band with a confidence that says how
   * far to trust it. It is offered to a person as a candidate placement region, never applied on its own. */
  function markRegion(layout, copy, images, id, opts) {
    opts = opts || {}; const { w: W, h: H } = stageSize(layout, opts.width);
    const boxes = measure(layout, copy, images, W, H); const b = boxes.find(x => x.id === id && x.mark); if (!b || b.asset !== 'loaded') return null;
    const layers = layout.layers || []; const i = layers.findIndex((l, k) => String(l.id || ('layer' + k)) === id);
    const G = document.createElement('canvas'); G.width = W; G.height = H; draw(G.getContext('2d', RF), W, H, layout, copy, images, { only: 'ground', belowIndex: i });
    let d; try { d = G.getContext('2d').getImageData(0, 0, W, H).data; } catch (e) { return { unresolved: true }; }
    const rowStat = y => { let s = 0, s2 = 0, n = 0; for (let x = 0; x < W; x += 4) { const k = (y * W + x) * 4; const L = lum(d[k], d[k + 1], d[k + 2]); s += L; s2 += L * L; n++; } const mu = s / n; return { mu, sd: Math.sqrt(Math.max(0, s2 / n - mu * mu)) }; };
    // anchor on the row just under the mark's ink, then grow up and down while the band stays flat and alike
    const yA = Math.min(H - 1, Math.max(0, Math.round(b.y + b.h) + 2)); const ref = rowStat(yA); if (ref.sd > 0.09) return { x: 0, y: 0, w: 0, h: 0, confidence: 0, note: 'no flat band under the mark: the ground there is textured' };
    let top = yA, bot = yA; const alike = st => Math.abs(st.mu - ref.mu) <= 0.06 && st.sd <= 0.09;
    while (top > 0 && alike(rowStat(top - 1))) top--; while (bot < H - 1 && alike(rowStat(bot + 1))) bot++;
    const h = bot - top + 1; const conf = Math.round(Math.max(0, Math.min(0.9, (h / Math.max(1, b.h)) * 0.3 + (ref.sd < 0.03 ? 0.4 : 0.2))) * 100) / 100;
    return { x: 0, y: Math.round(top / H * 1000) / 10, w: 100, h: Math.round(h / H * 1000) / 10, lum: Math.round(ref.mu * 1000) / 1000, confidence: conf, px: { x: 0, y: top, w: W, h }, note: h >= b.h * 1.2 ? 'a flat ' + (ref.mu < 0.25 ? 'dark' : ref.mu > 0.6 ? 'light' : 'mid-tone') + ' band of ' + h + ' px under the mark (confidence ' + Math.round(conf * 100) + '%: pixel evidence, not a known shape)' : 'the flat band under the mark is shorter than the mark itself (confidence ' + Math.round(conf * 100) + '%)' };
  }
  function markLum(img) { const m = markStats(img); return m ? m.lum : null; }
  const blend = (fg, a, bg) => [0, 1, 2].map(i => a * fg[i] + (1 - a) * bg[i]);
  /** Contrast against what is actually behind each word and mark: the ground pass draws everything but the glyphs and
   *  the marks (plates, panels, scrims, imagery, with their real alpha and order); the foreground is composited with its
   *  colour's alpha and the layer's opacity before it is compared, so a transparent plate is not a ground and a faint word
   *  is a faint word. */
  function contrastOf(layout, copy, images, boxes, W, H) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', RF);
    draw(x, W, H, layout, copy, images, { only: 'ground' });
    // only the area the words and marks occupy is read back (their union), and each box is sampled within it (S21)
    const want = boxes.filter(b => !b.hidden && !b.empty && b.valid !== false && (b.type === 'text' || (b.mark && b.asset === 'loaded')));
    if (!want.length) return true;
    const ux = Math.max(0, Math.floor(Math.min.apply(null, want.map(b => b.x)))), uy = Math.max(0, Math.floor(Math.min.apply(null, want.map(b => b.y))));
    const uw = Math.max(1, Math.min(W, Math.ceil(Math.max.apply(null, want.map(b => b.x + b.w)))) - ux), uh = Math.max(1, Math.min(H, Math.ceil(Math.max.apply(null, want.map(b => b.y + b.h)))) - uy);
    let sub; try { sub = x.getImageData(ux, uy, uw, uh).data; } catch (e) { return false; }
    const regionStatsIn = (bx) => regionStats(sub, uw, uh, { x: bx.x - ux, y: bx.y - uy, w: bx.w, h: bx.h });
    const byId = {}; (layout.layers || []).forEach(l => { byId[String(l.id)] = l; });
    boxes.forEach(b => {
      const l = byId[b.id]; if (!l || b.hidden || b.empty || b.valid === false) return;
      const op = b.opacity == null ? 1 : b.opacity;
      if (b.type === 'text') {
        const g = regionStatsIn(b); const fgc = colourRGBA(l.emphasis === 'highlight' ? (l.emphasisColor ? l.color || '#fff' : '#111') : (l.color || '#fff'));
        const a = fgc[3] * op; const eff = blend(fgc, a, g.rgb); const fl = lum(eff[0], eff[1], eff[2]);
        b.contrast = Math.round(ratio(fl, g.lum) * 100) / 100; b.alpha = Math.round(a * 100) / 100;
        // the worst local contrast: against the brightest and the darkest tenth of the ground, whichever the words lose to
        b.contrastMin = Math.round(Math.min(ratio(fl, g.p10), ratio(fl, g.p90)) * 100) / 100;
        // an outline is part of the letters: words outlined thickly enough in a colour that stands off their fill read against
        // the outline whatever the ground does, so the better of the two is the words' contrast (and the record says why)
        if (l.stroke && +l.stroke.width > 0 && b.px) { const swPx = Math.min(b.px * 0.3, +l.stroke.width / 100 * W); if (swPx >= Math.max(1.5, b.px * 0.05)) { const sc = colourRGBA(l.stroke.color || '#000000'); const r = Math.round(ratio(fl, lum(sc[0], sc[1], sc[2])) * 100) / 100; if (r > b.contrastMin) { b.contrastVia = 'outline'; b.contrastMin = r; b.contrast = Math.max(b.contrast, r); } } }
        b.groundLum = Math.round(g.lum * 1000) / 1000; b.groundRange = [Math.round(g.p10 * 1000) / 1000, Math.round(g.p90 * 1000) / 1000];
      } else if (b.mark && b.asset === 'loaded') {
        // marks are read per pixel by markReadability(); only the ground's mean is noted here for the record
        const g = regionStatsIn(b); b.alpha = Math.round(op * 100) / 100; b.groundLum = Math.round(g.lum * 1000) / 1000;
      }
    });
    return true;
  }
  /** What later layers paint over each word and mark: the layers after it (its named overlaps excepted) are drawn alone on
   *  a clear stage and the alpha under its occupied box is sampled; the covered share and the covering layers are recorded. */
  function occlusionOf(layout, copy, images, boxes, W, H) {
    const layers = Array.isArray(layout.layers) ? layout.layers : []; if (layers.length < 2) return true;
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', RF);
    const idx = {}; layers.forEach((l, i) => { idx[String(l.id || ('layer' + i))] = i; });
    for (const b of boxes) {
      if (!(b.type === 'text' || b.mark) || b.hidden || b.empty || b.valid === false) continue;
      const i = idx[b.id]; if (i == null) continue;
      const later = layers.slice(i + 1).filter(l => !l.hidden && b.overlaps.indexOf(String(l.id)) < 0);
      if (!later.length) continue;
      // only layers whose own box meets this one can cover it (a cheap geometric filter before the pixels are read)
      const near = later.filter(l => { const lx = l.x / 100 * W, ly = l.y / 100 * H, lw = l.w / 100 * W, lh = (l.h || 0) / 100 * H; const pad = l.rotate ? Math.max(lw, lh) : 0; return Math.min(lx + lw + pad, b.x + b.w) - Math.max(lx - pad, b.x) > 0 && Math.min(ly + lh + pad, b.y + b.h) - Math.max(ly - pad, b.y) > 0; });
      if (!near.length) continue;
      const x0 = Math.max(0, Math.floor(b.x)), y0 = Math.max(0, Math.floor(b.y)), x1 = Math.min(W, Math.ceil(b.x + b.w)), y1 = Math.min(H, Math.ceil(b.y + b.h));
      if (x1 <= x0 || y1 <= y0) continue;
      // only the box's own pixels are read back (S21: whole-stage reads per word dominated the variations)
      draw(x, W, H, layout, copy, images, { layersOnly: near }); let data; const bw = x1 - x0; try { data = x.getImageData(x0, y0, bw, y1 - y0).data; } catch (e) { return false; }
      const step = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 6000))); let n = 0, cov = 0;
      for (let yy = y0; yy < y1; yy += step) for (let xx = x0; xx < x1; xx += step) { n++; if (data[((yy - y0) * bw + (xx - x0)) * 4 + 3] >= 128) cov++; }
      if (n) { b.occluded = Math.round(cov / n * 1000) / 1000; b.occludedBy = near.map(l => String(l.id)); }
    }
    return true;
  }
  /* ---------------------------------------------------------------- subjects: where the photograph's attention probably is
   * No face or object model runs here (none is available offline, and none is claimed). The estimate is colour-and-edge
   * saliency over a coarse grid: cells that differ most from the image's mean colour and carry the most edge energy are
   * grouped into regions. It is evidence with a confidence, never a fact: the rules treat a covered subject as a warning
   * that names the confidence, and the framing suggestion offers, never applies. */
  function subjects(img) {
    if (!img || !(img.naturalWidth > 0)) return { regions: [], method: 'none', confidence: 0 };
    const N = 48; const c = document.createElement('canvas'); c.width = N; c.height = N; const x = c.getContext('2d', RF);
    let d; try { x.drawImage(img, 0, 0, N, N); d = x.getImageData(0, 0, N, N).data; } catch (e) { return { regions: [], method: 'unavailable', confidence: 0, unresolved: true }; }
    const L = new Float32Array(N * N); const R = new Float32Array(N * N), G = new Float32Array(N * N), B = new Float32Array(N * N); let mr = 0, mg = 0, mb = 0;
    for (let i = 0; i < N * N; i++) { R[i] = d[i * 4]; G[i] = d[i * 4 + 1]; B[i] = d[i * 4 + 2]; L[i] = 0.2126 * R[i] + 0.7152 * G[i] + 0.0722 * B[i]; mr += R[i]; mg += G[i]; mb += B[i]; }
    mr /= N * N; mg /= N * N; mb /= N * N;
    const score = new Float32Array(N * N); let max = 0;
    for (let yy = 0; yy < N; yy++) for (let xx = 0; xx < N; xx++) {
      const i = yy * N + xx; const col = Math.sqrt((R[i] - mr) ** 2 + (G[i] - mg) ** 2 + (B[i] - mb) ** 2) / 441;
      const gx = xx > 0 && xx < N - 1 ? Math.abs(L[i + 1] - L[i - 1]) : 0, gy = yy > 0 && yy < N - 1 ? Math.abs(L[i + N] - L[i - N]) : 0; const edge = Math.min(1, (gx + gy) / 160);
      score[i] = col * 0.6 + edge * 0.4; if (score[i] > max) max = score[i];
    }
    if (max < 0.08) return { regions: [], method: 'colour-and-edge saliency (no face or object model)', confidence: 0.2, note: 'no part of the image stands out from the rest' };
    // cells above the bar, grouped into connected regions (4-neighbour), the three strongest kept
    const bar = max * 0.55; const seen = new Uint8Array(N * N); const regs = [];
    for (let i = 0; i < N * N; i++) {
      if (seen[i] || score[i] < bar) continue; const stack = [i]; seen[i] = 1; let minX = N, minY = N, maxX = -1, maxY = -1, sum = 0, n = 0;
      while (stack.length) { const k = stack.pop(); const kx = k % N, ky = Math.floor(k / N); sum += score[k]; n++; if (kx < minX) minX = kx; if (kx > maxX) maxX = kx; if (ky < minY) minY = ky; if (ky > maxY) maxY = ky; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([ox, oy]) => { const nx = kx + ox, ny = ky + oy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) return; const j = ny * N + nx; if (!seen[j] && score[j] >= bar) { seen[j] = 1; stack.push(j); } }); }
      if (n < 4) continue;
      regs.push({ x: minX / N * 100, y: minY / N * 100, w: (maxX - minX + 1) / N * 100, h: (maxY - minY + 1) / N * 100, score: sum / n, cells: n });
    }
    regs.sort((a, b) => b.score * b.cells - a.score * a.cells);
    const top = regs.slice(0, 3).map((r, i) => ({ id: 's' + (i + 1), x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10, w: Math.round(r.w * 10) / 10, h: Math.round(r.h * 10) / 10, score: Math.round(r.score * 100) / 100, kind: 'salient' }));
    // confidence: how much the strongest region stands out from the rest, capped well under certainty - this is not detection
    const conf = top.length ? Math.max(0.25, Math.min(0.6, 0.25 + (top[0].score - bar) * 1.5)) : 0.2;
    return { regions: top, method: 'colour-and-edge saliency (no face or object model)', confidence: Math.round(conf * 100) / 100 };
  }
  /** Where the photograph's subjects land on the stage under the current framing, and how much of each the words, panels and
   *  marks cover. Returns [{id, x, y, w, h, covered, by, confidence}] in stage pixels, or [] when there is no photograph. */
  function subjectCoverage(layout, images, boxes, W, H, subj) {
    if (!images || !images.bg || layout.noImagery) return [];
    const sj = subj || subjects(images.bg); if (!sj.regions.length) return [];
    const ib = layout.image && layout.image.w > 0 && layout.image.h > 0 ? { x: layout.image.x / 100 * W, y: layout.image.y / 100 * H, w: layout.image.w / 100 * W, h: layout.image.h / 100 * H } : { x: 0, y: 0, w: W, h: H };
    const t = coverTransform(images.bg.naturalWidth, images.bg.naturalHeight, ib, layout.imageFocus);
    const covers = (boxes || []).filter(b => !b.hidden && !b.empty && b.valid !== false && (b.type === 'text' || b.mark || (b.type === 'shape' && b.opacity >= 0.5 && b.role !== 'overlay')));
    return sj.regions.map(r => {
      const p0 = imageToCanvas(t, r.x, r.y), p1 = imageToCanvas(t, r.x + r.w, r.y + r.h);
      // the part of the subject that is inside the image box at all (the crop may cut it)
      const sx = Math.max(ib.x, p0.x), sy = Math.max(ib.y, p0.y), ex = Math.min(ib.x + ib.w, p1.x), ey = Math.min(ib.y + ib.h, p1.y);
      const vis = Math.max(0, ex - sx) * Math.max(0, ey - sy); const whole = (p1.x - p0.x) * (p1.y - p0.y);
      let cov = 0; const by = [];
      covers.forEach(b => { const iw = Math.min(ex, b.x + b.w) - Math.max(sx, b.x), ih = Math.min(ey, b.y + b.h) - Math.max(sy, b.y); if (iw > 0 && ih > 0) { cov += iw * ih; by.push(b.id); } });
      return { id: r.id, x: Math.round(sx), y: Math.round(sy), w: Math.round(Math.max(0, ex - sx)), h: Math.round(Math.max(0, ey - sy)), cropped: whole > 0 ? Math.round((1 - vis / whole) * 100) / 100 : 0, covered: vis > 0 ? Math.round(Math.min(1, cov / vis) * 100) / 100 : 0, by, confidence: sj.confidence, score: r.score };
    });
  }
  /** A framing (focus and zoom of the photograph) that keeps the likely subjects clear of the words and marks, without moving
   *  a layer: a small grid of focus points and two zooms is measured with the same transform; the best is offered, never applied.
   *  Returns null when there is no photograph or no subject to protect, or when nothing beats the current framing. */
  function frameSuggest(layout, copy, images, opts) {
    opts = opts || {}; if (!images || !images.bg || layout.noImagery) return null;
    const sj = subjects(images.bg); if (!sj.regions.length) return null;
    const { w: W, h: H } = stageSize(layout, opts.width); const boxes = measure(layout, copy, images, W, H);
    // what covers the subject and what the crop cuts off both count; a crop that loses more than half of a subject is no way to keep it clear
    const cost = focus => { const L2 = Object.assign({}, layout, { imageFocus: focus }); const cov = subjectCoverage(L2, images, boxes, W, H, sj); return cov.reduce((s, c) => s + (c.covered + c.cropped + (c.cropped > 0.5 ? 1 : 0)) * (c.score || 1), 0); };
    const cur = layout.imageFocus || { x: 50, y: 50, zoom: 1 }; const now = cost(cur);
    let best = null;
    [1, 1.25].forEach(zoom => [20, 35, 50, 65, 80].forEach(fy => [20, 35, 50, 65, 80].forEach(fx => { const f = { x: fx, y: fy, zoom }; const c = cost(f); const dist = Math.abs(fx - (cur.x == null ? 50 : cur.x)) + Math.abs(fy - (cur.y == null ? 50 : cur.y)) + Math.abs(zoom - (cur.zoom || 1)) * 40; if (!best || c < best.cost - 1e-6 || (Math.abs(c - best.cost) < 1e-6 && dist < best.dist)) best = { focus: f, cost: c, dist }; })));
    if (!best || best.cost >= now - 0.02) return { focus: null, before: now, after: now, subjects: sj, note: 'no framing on the grid keeps the subjects clearer than the current one; move the words instead' };
    return { focus: best.focus, before: Math.round(now * 100) / 100, after: Math.round(best.cost * 100) / 100, subjects: sj, note: 'focus ' + best.focus.x + ', ' + best.focus.y + ' at zoom ' + best.focus.zoom + ' keeps the likely subject' + (sj.regions.length === 1 ? '' : 's') + ' clearer of the words (confidence ' + Math.round(sj.confidence * 100) + '%: a saliency estimate, not detection)' };
  }
  /** Does the composition expect imagery that is not there? */
  function imageryMissing(layout, images) {
    if (layout.noImagery) return false;
    if (images && images.bg) return false;
    if (layout.v === 5) return (layout.regions || []).some(r => r.role === 'background');
    return !(layout.style === 'typographic' && !layout.image) && !!(layout.layers || []).length;
  }
  /** The whole technical validation at the output size: measured boxes, contrast, fonts, assets, and the issues by layer. */
  function validate(layout, copy, images, opts) {
    opts = opts || {}; layout = layout || {}; copy = copy || {}; images = images || {};
    const { w: W, h: H } = stageSize(layout, opts.width);
    const boxes = measure(layout, copy, images, W, H);
    // an analysis that could not run (pixels unreadable: a tainted canvas, a blocked getImageData) is an unresolved state the rules
    // report, never a quiet pass; an analysis the caller switched off is not unresolved, it was not asked for
    const unresolved = [];
    const contrasted = opts.contrast === false ? false : contrastOf(layout, copy, images, boxes, W, H);
    if (opts.contrast !== false && contrasted === false) unresolved.push('contrast');
    // the marks, per pixel (contract 2); switched off with the contrast pass, since both read the pixels
    if (opts.contrast !== false && markReadability(layout, copy, images, boxes, W, H) === false) unresolved.push('mark readability');
    if (opts.occlusion !== false && occlusionOf(layout, copy, images, boxes, W, H) === false) unresolved.push('occlusion');
    const missing = imageryMissing(layout, images);
    // the photograph's likely subjects under this framing, and what covers them: an estimate with a confidence, a warning at most
    let subj = []; if (opts.subjects !== false) { try { subj = subjectCoverage(layout, images, boxes, W, H); } catch (e) { subj = []; } }
    const issues = layoutRules(boxes, { W, H, format: opts.format || layout.format, channel: opts.channel, production: opts.production !== false, fonts: opts.fonts, imageryMissing: missing, unresolved, subjects: subj });
    return { renderer: RENDERER, contract: CONTRACT, W, H, ok: !issues.some(i => i.severity === 'blocking'), issues, boxes, fonts: opts.fonts || null, contrast: contrasted, unresolved: unresolved.length ? unresolved : undefined, subjects: subj.length ? subj : undefined, imageryMissing: missing, production: opts.production !== false, at: Date.now() };
  }
  /* P52 (Phase 5): a measured design-quality score, read from the boxes validate() measured - never a model's opinion and never
     an approval. Seven measures, each 0-100 with its value and why: alignment to shared edges, consistent margins, the type scale,
     contrast, hierarchy (the headline against the support), whitespace balance, and the mark against its rule. A measure that
     does not apply (no support, no rule) is left out, not guessed. */
  function designScore(val, layout) {
    if (!val || !Array.isArray(val.boxes)) return null;
    const W = val.W, H = val.H; const L = (layout && layout.layers) || [];
    const vis = val.boxes.filter(b => b.valid && !b.hidden && !b.empty && b.w > 0 && b.h > 0 && b.type !== 'shape' && !(b.type === 'img' && !b.mark));
    const texts = vis.filter(b => b.type === 'text'); const out = [];
    const add = (key, label, score, value, why) => out.push({ key, label, score: Math.max(0, Math.min(100, Math.round(score))), value, why });
    if (vis.length >= 2) {
      const tol = 0.012 * W; const edges = b => [b.x, b.x + b.w / 2, b.x + b.w];
      const aligned = vis.filter(b => vis.some(o => o !== b && edges(b).some(e => edges(o).some(f => Math.abs(e - f) <= tol)))).length;
      add('alignment', 'Alignment', aligned / vis.length * 100, aligned + ' of ' + vis.length + ' elements share an edge or centre', 'elements that line up with another read as one design; a stray one reads as a mistake');
    }
    const leftTexts = texts.filter(b => !b.align || b.align === 'left');
    if (texts.length >= 2) {
      const lm = texts.map(b => b.x), rm = texts.map(b => W - b.x - b.w); const minL = Math.min.apply(null, lm), minR = Math.min.apply(null, rm);
      const lefts = (leftTexts.length >= 2 ? leftTexts : texts).map(b => b.x); const spread = Math.max.apply(null, lefts) - Math.min.apply(null, lefts);
      const sym = Math.max(minL, minR) > 0 ? Math.min(minL, minR) / Math.max(minL, minR) : 1;
      add('margins', 'Margins', (Math.max(0, 1 - spread / (0.08 * W)) * 0.6 + sym * 0.4) * 100, 'left ' + Math.round(minL / W * 100) + '%, right ' + Math.round(minR / W * 100) + '%; text starts within ' + Math.round(spread / W * 100) + '% of each other', 'one margin held by every block, and the same breathing room on both sides');
    }
    const sizes = Array.from(new Set(texts.map(b => Math.round((b.px || 0) * 10) / 10).filter(x => x > 0))).sort((a, b) => b - a);
    if (sizes.length >= 2) {
      const ratios = sizes.slice(1).map((s2, i) => sizes[i] / s2); const good = ratios.filter(r => r >= 1.15 && r <= 2.6).length;
      add('type_scale', 'Type scale', good / ratios.length * 100, sizes.length + ' sizes, steps ' + ratios.map(r => r.toFixed(2)).join(', '), 'each step between sizes clear enough to read as a level (1.15 to 2.6 times), none so close that two levels blur');
    }
    const withC = texts.filter(b => typeof b.contrast === 'number');
    if (withC.length) { const ok45 = withC.filter(b => b.contrast >= (b.px >= 24 ? 3 : 4.5)).length; add('contrast', 'Contrast', ok45 / withC.length * 100, ok45 + ' of ' + withC.length + ' text blocks meet WCAG AA (worst ' + Math.min.apply(null, withC.map(b => b.contrast)).toFixed(1) + ':1)', 'measured against the ground behind each block'); }
    const hl = texts.find(b => b.role === 'headline'); const sp = texts.find(b => b.role === 'support');
    if (hl && sp && hl.px && sp.px) { const r = hl.px / sp.px; add('hierarchy', 'Hierarchy', r >= 1.6 ? 100 : r >= 1.3 ? 70 : r >= 1.1 ? 40 : 10, 'headline ' + r.toFixed(1) + ' times the support', 'the headline is read first when it is clearly larger than what follows'); }
    if (vis.length) {
      const area = vis.reduce((n, b) => n + Math.min(b.w, W) * Math.min(b.h, H), 0) / (W * H);
      let cx = 0, cy = 0, wsum = 0; vis.forEach(b => { const a = b.w * b.h; cx += (b.x + b.w / 2) * a; cy += (b.y + b.h / 2) * a; wsum += a; });
      const off = wsum ? Math.hypot(cx / wsum / W - 0.5, cy / wsum / H - 0.5) : 0;
      const fill = area < 0.08 ? area / 0.08 : area > 0.65 ? Math.max(0, 1 - (area - 0.65) / 0.35) : 1; const bal = Math.max(0, 1 - Math.max(0, off - 0.18) / 0.35);
      add('whitespace', 'Whitespace', (fill * 0.6 + bal * 0.4) * 100, Math.round(area * 100) + '% of the stage carries words and marks; weight ' + Math.round(off * 100) + '% off centre', 'room around the message, and the weight placed on purpose rather than piled in one corner');
    }
    const marks = vis.filter(b => b.mark);
    const ruled = marks.map(b => ({ b, l: L.find(x => String(x.id) === b.id) })).filter(x => x.l && x.l.rule && x.l.rule.corner);
    if (ruled.length) {
      const inCorner = x => { const c = x.l.rule.corner; const midx = x.b.x + x.b.w / 2, midy = x.b.y + x.b.h / 2; return (c[0] === 't' ? midy < H / 2 : midy >= H / 2) && (c[1] === 'l' ? midx < W / 2 : midx >= W / 2); };
      const okN = ruled.filter(inCorner).length; add('mark_rule', 'Mark placement', okN / ruled.length * 100, okN + ' of ' + ruled.length + ' marks where the campaign rule puts them', 'the rule is the client\'s, not a taste');
    }
    if (!out.length) return null;
    return { score: Math.round(out.reduce((n, m) => n + m.score, 0) / out.length), measures: out, note: 'Measured from the composition as drawn: not a model\'s opinion, and never an approval.' };
  }
  /** The state of a validation in four words a designer can act on, with the technical, assessment and approval parts kept apart:
   *  blocked (required corrections remain), review (warnings or unmeasured checks remain), passed (every applicable check passed).
   *  Approval is a person's and is added by the page from the asset's record, never here. */
  function qualityOf(val) {
    if (!val) return { state: 'unknown', word: 'Not measured', blocking: 0, warnings: 0, unresolved: 0, top: null };
    const blocking = val.issues.filter(i => i.severity === 'blocking'), warnings = val.issues.filter(i => i.severity === 'warning');
    const unresolved = (val.unresolved || []).length;
    const state = blocking.length ? 'blocked' : (warnings.length || unresolved) ? 'review' : 'passed';
    return { state, word: state === 'blocked' ? 'Blocked' : state === 'review' ? 'Needs review' : 'Checks passed', blocking: blocking.length, warnings: warnings.length, unresolved, top: blocking[0] || warnings[0] || null };
  }

  /* ---------------------------------------------------------------- repair: the smallest geometric correction, never the words */
  const LAYOUT_CODES = { text_overflow: 1, collision: 1, off_canvas: 1, safe_area: 1, text_too_wide: 1 };
  const MIN_SIZE = { headline: 3.2, support: 2.4, cta: 2.2 };
  /* a mark's readability as one comparable score: the share of its ink that reads, then the worst local contrast */
  const inkScore = b => (b && typeof b.inkLost === 'number') ? (1 - b.inkLost) * 10 + Math.min(10, b.inkLocal || 0) / 10 : (b && typeof b.contrast === 'number' ? Math.min(10, b.contrast) / 10 : 0);
  const markBad = i => /^mark_(unreadable|low_contrast)$/.test(i.code);
  function swapMarks(L, copy, images, opts, byId, steps) {
    const v0 = validate(L, copy, images, opts);
    v0.boxes.filter(b => b.mark && v0.issues.some(i => markBad(i) && i.layers.indexOf(b.id) >= 0)).forEach(b => {
      const l = byId[b.id]; const vars = (opts.variants || {})[b.id] || []; if (!l || l.locked || l.hidden || !vars.length) return;
      let best = null; vars.forEach(vr => { if (!vr.img) return; const imgs = Object.assign({}, images, { [b.id]: vr.img }); const t = validate(Object.assign({}, L, { layers: L.layers.map(x => x === l ? Object.assign({}, l, { src: vr.src }) : x) }), copy, imgs, opts); const tb = t.boxes.find(x => x.id === b.id); const s = inkScore(tb); if (tb && (!best || s > best.s)) best = { vr, s, b: tb, clear: !t.issues.some(i => markBad(i) && i.layers.indexOf(b.id) >= 0) }; });
      // the variant that reads best, taken only when it reads materially better than the one in place
      if (best && best.vr.src !== l.src && best.s > inkScore(b) + 0.4) { l.src = best.vr.src; l.variant = best.vr.variant; images[b.id] = best.vr.img; steps.push('switched the ' + l.role + ' to its approved ' + best.vr.variant + ' variant (' + Math.round((b.inkLost || 0) * 100) + '% of its strokes lost before, ' + Math.round((best.b.inkLost || 0) * 100) + '% after' + (best.clear ? '' : '; still not fully readable') + ')'); }
    });
  }
  /** Only the marks: each approved variant is measured against what is actually behind the mark and the best one is taken.
   *  Nothing else moves; the mark is never redrawn or recoloured, only exchanged for another approved file. */
  function markVariants(layout0, copy, images, opts) {
    opts = opts || {}; const L = JSON.parse(JSON.stringify(layout0 || {})); const byId = {}; (L.layers || []).forEach((l, i) => { byId[String(l.id || ('layer' + i))] = l; });
    const steps = []; const imgs = Object.assign({}, images || {}); if (opts.variants && !(opts.locks && opts.locks.layout)) swapMarks(L, copy || {}, imgs, opts, byId, steps);
    return { layout: L, changed: steps.length > 0, steps, images: imgs };
  }
  const PENDING_CODES = { imagery_missing: 1, mark_unloaded: 1, imagery_sketch: 1, pixels_unmeasured: 1, mark_unmeasured: 1 };
  /** Repair, with its completion judged on the complete final validation (never on the geometry checks alone). The result says
   *  what it did (steps), what the tile measured before and after, and what remains by kind - geometry, readability (words or
   *  marks), brand constraints (clear space, placement region, size, a mark not on file), pending matters no layout can fix
   *  (imagery not made, a mark not loaded), and checks that could not be measured - so a defect the engine cannot solve is named
   *  as remaining, never folded into "fixed". outcome: complete (nothing blocking remains), partial (fewer or different
   *  blockers remain), blocked (it changed nothing or nothing improved while blockers remain), nothing (there was nothing to fix). */
  function repair(layout0, copy, images, opts) {
    opts = opts || {}; copy = copy || {}; images = images || {};
    const L = JSON.parse(JSON.stringify(layout0 || {})); const { w: W, h: H } = stageSize(L, opts.width);
    const vopts = Object.assign({}, opts, { contrast: false });
    const before = validate(layout0, copy, images, opts);
    const layoutIssues = r => r.issues.filter(i => LAYOUT_CODES[i.code] && i.severity === 'blocking');
    const blockingOf = r => r.issues.filter(i => i.severity === 'blocking');
    const codesOf = r => blockingOf(r).map(i => i.code + ':' + i.layers.join(',')).sort().join('|');
    const steps = [];
    const result = (conflict) => {
      const after = validate(L, copy, images, opts); const changed = JSON.stringify(L) !== JSON.stringify(layout0);
      const blk = blockingOf(after); const b0 = blockingOf(before);
      const kinds = { geometry: blk.filter(i => LAYOUT_CODES[i.code]).length, readability: blk.filter(i => /contrast|^mark_unreadable$|^occluded$|^invisible$/.test(i.code)).length, brand: blk.filter(i => /^mark_(clear_space|outside_region|small|missing)$/.test(i.code)).length, pending: blk.filter(i => PENDING_CODES[i.code]).length };
      kinds.other = blk.length - kinds.geometry - kinds.readability - kinds.brand - kinds.pending;
      const outcome = !changed ? (before.ok ? 'nothing' : 'blocked') : after.ok ? 'complete' : (blk.length < b0.length || codesOf(after) !== codesOf(before)) ? 'partial' : 'blocked';
      return { layout: L, changed, steps, before, after, ok: after.ok, outcome, counts: { before: b0.length, after: blk.length }, kinds, remaining: { blocking: blk, warnings: after.issues.filter(i => i.severity === 'warning'), unresolved: after.unresolved || [] }, conflict: conflict || (blk.length ? 'unresolved' : '') };
    };
    if (opts.locks && opts.locks.layout) return Object.assign(result('The layout is locked on this asset; unlock it to let the Studio move anything.'), { layout: layout0, changed: false });
    // unreadable words are always fixed; merely low contrast only when the person asked (opts.fixContrast), since a deliberate
    // brand colour (a gold kicker) may sit just under the bar and is not the repair's to change on its own
    const contrastIssues = r => r.issues.filter(i => i.code === 'unreadable_contrast' || (i.code === 'patchy_contrast' && i.severity === 'blocking') || (opts.fixContrast && (i.code === 'low_contrast' || i.code === 'patchy_contrast')));
    // a mark that does not read, or breaks its clear space or placement region: blocking findings always, warnings when asked
    const markIssues = r => r.issues.filter(i => (markBad(i) || i.code === 'mark_clear_space' || i.code === 'mark_outside_region' || i.code === 'mark_small') && (i.severity === 'blocking' || opts.fixContrast));
    const dupIssues = r => r.issues.filter(i => i.code === 'duplicate_text');
    const smallIssues = r => r.issues.filter(i => i.code === 'unreadable_type');
    // tracking out of range (blocking always; a warning when the person asked) and left edges that nearly line up (when asked)
    const typeIssues = r => r.issues.filter(i => (i.code === 'tracking_tight' || i.code === 'tracking_loose') && (i.severity === 'blocking' || opts.fixContrast));
    const edgeIssues = r => opts.fixContrast ? r.issues.filter(i => i.code === 'edges_ragged' && typeof i.to === 'number') : [];
    if (!layoutIssues(before).length && !contrastIssues(before).length && !markIssues(before).length && !dupIssues(before).length && !smallIssues(before).length && !typeIssues(before).length && !edgeIssues(before).length && !opts.variants) return Object.assign(result(''), { layout: layout0, changed: false });
    const layers = L.layers || []; const byId = {}; layers.forEach((l, i) => { byId[String(l.id || ('layer' + i))] = l; });
    const movable = l => l && !l.locked && !l.hidden;
    const sa0 = safeAreaOf(opts.format || L.format, opts.channel); const story = sa0.hard; const sp = { top: sa0.top * 100 + (story ? 0 : 0.2), bottom: sa0.bottom * 100 + (story ? 0 : 0.2), side: sa0.side * 100 + (story ? 0 : 0.2) };
    const geo = () => { const bx = measure(L, copy, images, W, H); const m = {}; bx.forEach(b => { m[b.id] = b; }); return m; };
    const pY = v => v / H * 100, pX = v => v / W * 100;
    // words shown twice (a free element that repeats the headline or the support word for word, or with a dash in front): the
    // copy's own layer stays and the repeating one is hidden, so the words still appear, once; nothing is rewritten
    validate(L, copy, images, opts).issues.filter(i => i.code === 'duplicate_text').forEach(i => {
      const pair = i.layers.map(id => byId[id]).filter(l => l && l.type === 'text' && !l.hidden); if (pair.length < 2) return;
      const isCopy = l => ['headline', 'support', 'cta', 'caption'].indexOf(l.role) >= 0 && l.part == null;
      const victim = pair.find(l => !isCopy(l) && movable(l)) || pair.filter(l => movable(l)).pop(); if (!victim) return;
      const kept = pair.find(l => l !== victim) || {};
      victim.hidden = true; steps.push('hid the ' + (victim.role || 'text') + ' ' + victim.id + ': it repeated the ' + (kept.role || 'other text') + ' word for word, so the words were shown twice (shown once now)');
    });
    // tracking back into the range the type takes: a crushed headline opens to a tight display setting, spaced lower case
    // closes to an open one, capitals keep a convention's spacing; the words, the size and the box are left alone
    { const v0 = validate(L, copy, images, vopts); const caps = {}; v0.boxes.forEach(x => { caps[x.id] = !!x.caps; });
      typeIssues(v0).forEach(i => i.layers.forEach(id => { const l = byId[id]; if (!l || l.type !== 'text' || !movable(l)) return; const was = +l.letterSpacing || 0;
        const now = i.code === 'tracking_tight' ? -0.015 : caps[id] ? 0.12 : 0.03; if (Math.abs(now - was) < 0.001) return; l.letterSpacing = now;
        steps.push('set the tracking of the ' + (l.role || 'text') + ' from ' + Math.round(was * 1000) + ' to ' + Math.round(now * 1000) + ' thousandths of an em (' + (i.code === 'tracking_tight' ? 'its letters collided' : 'its letters stood apart') + '); no word changed'); })); }
    // left edges that nearly lined up are put on the edge the others share, measured at the ink
    { const v1 = validate(L, copy, images, vopts); const ink = {}; v1.boxes.forEach(x => { ink[x.id] = typeof x.inkL === 'number' ? x.inkL : x.x; }); let n = 0;
      edgeIssues(v1).forEach(i => { const id = i.layers[0]; const l = byId[id]; if (!l || !movable(l) || typeof ink[id] !== 'number') return; const nx = Math.round((l.x + (i.to - ink[id]) / W * 100) * 10) / 10; if (Math.abs(nx - l.x) < 0.05) return; l.x = nx; n++; });
      if (n) steps.push('lined up the left edge' + (n === 1 ? '' : 's') + ' of ' + n + ' text block' + (n === 1 ? '' : 's') + ' with the column the others share, at the ink'); }
    // 1. a box takes the height its words need
    const grow = () => { const g = geo(); let n = 0; layers.forEach(l => { const b = g[String(l.id)]; if (l.type === 'text' && movable(l) && b && b.contentH && Math.abs(pY(b.contentH) + 0.3 - (l.h || 0)) > 0.35 && (b.overflowH || pY(b.contentH) + 0.3 < (l.h || 0) - 0.35)) { l.h = Math.round((pY(b.contentH) + 0.3) * 10) / 10; n++; } }); return n; };
    // 2. related blocks stack in reading order with an explicit gap (a column: text and the small devices between them)
    const columns = () => {
      const items = layers.filter(l => movable(l) && !l.rotate && ((l.type === 'text' && displayedText(L, l, copy)) || (l.type === 'shape' && (l.role === 'device' || l.shape === 'rule') && (l.h || 0) <= 2.5)));
      const cols = [];
      items.sort((a, b) => a.y - b.y).forEach(it => { const c = cols.find(col => col.some(o => { const ov = Math.min(o.x + o.w, it.x + it.w) - Math.max(o.x, it.x); return ov >= 0.4 * Math.min(o.w, it.w); })); if (c) c.push(it); else cols.push([it]); });
      return cols.filter(c => c.length > 1 || c.some(l => l.type === 'text'));
    };
    const others = col => layers.filter(l => !l.hidden && col.indexOf(l) < 0 && (l.type === 'text' || isMark(l)));
    const restack = () => {
      let moved = 0;
      columns().forEach(col => {
        const g = geo();
        for (let i = 1; i < col.length; i++) {
          const prev = col[i - 1], cur = col[i]; const pb = g[String(prev.id)];
          const prevBottom = prev.type === 'text' && pb && pb.contentH ? prev.y + Math.max(prev.h || 0, pY(pb.contentH)) : prev.y + (prev.h || 0.6);
          const gap = prev.type === 'text' && cur.type === 'text' ? Math.max(1.4, pY((pb && pb.px ? pb.px : 0.02 * W) * 0.45)) : 1.2;
          if (cur.y < prevBottom + gap - 0.05) { const d = prevBottom + gap - cur.y; for (let k = i; k < col.length; k++) col[k].y = Math.round((col[k].y + d) * 10) / 10; moved++; }
        }
        // the column fits the stage (above any mark it would land on): move the whole column up, never past what sits above it
        // how far up the column must go: past the safe bottom edge, and clear of any mark one of its blocks now lands on
        const top = Math.min.apply(null, col.map(l => l.y)); let need = 0;
        col.forEach(l => {
          const bot = l.y + (l.h || 0); need = Math.max(need, bot - (100 - sp.bottom));
          others(col).forEach(o => { if (isMark(o) && Math.min(o.x + o.w, l.x + l.w) - Math.max(o.x, l.x) > 0.3 && bot > o.y + 0.05 && l.y < o.y + (o.h || 0)) need = Math.max(need, bot - (o.y - 1.2)); });
        });
        if (need > 0.05) {
          const xl = Math.min.apply(null, col.map(l => l.x)), xr = Math.max.apply(null, col.map(l => l.x + l.w));
          let ceiling = sp.top; others(col).forEach(o => { if (Math.min(o.x + o.w, xr) - Math.max(o.x, xl) > 0.5 && o.y + (o.h || 0) <= top + 0.01) ceiling = Math.max(ceiling, o.y + (o.h || 0) + 1.2); });
          const d = Math.min(need, Math.max(0, top - ceiling));
          if (d > 0.05) { col.forEach(l => { l.y = Math.round((l.y - d) * 10) / 10; }); moved++; }
        }
      });
      return moved;
    };
    // panels and scrims that held a column hold it again after it moves
    const panelsFor = col => layers.filter(l => l.type === 'shape' && movable(l) && (l.role === 'panel' || l.role === 'overlay') && col.every(t => t.x >= l.x - 0.5 && t.x + t.w <= l.x + l.w + 0.5));
    const before0 = {}; columns().forEach((col, ci) => { const t = Math.min.apply(null, col.map(l => l.y)); const b = Math.max.apply(null, col.map(l => l.y + (l.h || 0))); panelsFor(col).forEach(pn => { if (t >= pn.y - 0.5 && b <= pn.y + (pn.h || 0) + 0.5) before0[pn.id] = { col: ci, padT: t - pn.y, padB: pn.y + pn.h - b }; }); });
    const refitPanels = () => { columns().forEach((col, ci) => { const t = Math.min.apply(null, col.map(l => l.y)); const b = Math.max.apply(null, col.map(l => l.y + (l.h || 0))); panelsFor(col).forEach(pn => { const k = before0[pn.id]; if (!k) return; const ny = Math.max(0, Math.min(pn.y, t - Math.max(0, k.padT))); const nb = Math.min(100, Math.max(pn.y + pn.h, b + Math.max(0, k.padB))); if (Math.abs(ny - pn.y) > 0.05 || Math.abs(nb - (pn.y + pn.h)) > 0.05) { pn.y = Math.round(ny * 10) / 10; pn.h = Math.round((nb - ny) * 10) / 10; } }); }); };
    /* a column the explicit gaps push past the stage's safe foot (a long list of names, a planner's crowded stack): its gaps are
       closed up evenly, down to a hairline, from where the column starts, so no block is pushed off the stage by spacing alone
       (S21: the live MCA demonstration ended with the support and the call to action below the frame). The type steps below
       take over when even hairline gaps do not fit. */
    const fitColumns = () => {
      let moved = 0;
      const foot = 100 - sp.bottom; const cols = columns().filter(col => col.length > 1 && col.some(l => l.y + (l.h || 0) > foot + 0.05));
      if (!cols.length) return 0;
      // a box's height does not depend on where it sits, so the words are measured once for every column
      const g = geo(); const hOf = l => { const b = g[String(l.id)]; return l.type === 'text' && b && b.contentH ? Math.max(l.h || 0, pY(b.contentH)) : (l.h || 0.6); };
      cols.forEach(col => {
        const s = col.slice().sort((a, b) => a.y - b.y); const bottom = Math.max.apply(null, s.map(l => l.y + hOf(l)));
        if (bottom <= foot + 0.05) return;
        const top = s[0].y; const sumH = s.reduce((a, l) => a + hOf(l), 0); const room = foot - top; const minGap = 0.4;
        if (sumH + (s.length - 1) * minGap > room + 0.01) return;
        const gap = Math.max(minGap, (room - sumH) / (s.length - 1)); let y = top;
        s.forEach(l => { const ny = Math.round(y * 10) / 10; if (Math.abs(ny - l.y) > 0.05) { l.y = ny; moved++; } y = ny + hOf(l) + gap; });
      });
      return moved;
    };
    const settle = () => { let n = 0; for (let k = 0; k < 4; k++) { const a = grow() + restack(); n += a; if (!a) break; } n += fitColumns(); refitPanels(); return n; };
    // 0. a mark outside the safe area comes in from the edge in its own corner (its placement is kept, only inset)
    const markOut = new Set(); layoutIssues(before).filter(i => i.code === 'safe_area' || i.code === 'off_canvas').forEach(i => i.layers.forEach(id => { if (isMark(byId[id]) && movable(byId[id])) markOut.add(id); }));
    markOut.forEach(id => { const mk = byId[id]; const nx = Math.min(Math.max(mk.x, sp.side), 100 - sp.side - mk.w), ny = Math.min(Math.max(mk.y, sp.top), 100 - sp.bottom - mk.h); if (Math.abs(nx - mk.x) > 0.05 || Math.abs(ny - mk.y) > 0.05) { mk.x = Math.round(nx * 10) / 10; mk.y = Math.round(ny * 10) / 10; steps.push('brought the ' + mk.role + ' inside the safe area in the same corner'); } });
    // 0b. S29 (QA-3): words dragged partly off the stage (or into the interface's safe area) come back inside it, narrowed to the
    //     safe box when wider than it; the words are never changed, and a locked layer is left where it is
    let textIn = 0; const textOut = new Set(); layoutIssues(before).filter(i => i.code === 'safe_area' || i.code === 'off_canvas').forEach(i => i.layers.forEach(id => { const l = byId[id]; if (l && l.type === 'text' && !isMark(l) && movable(l)) textOut.add(id); }));
    textOut.forEach(id => { const l = byId[id]; const bw = 100 - 2 * sp.side; if (l.w > bw) { l.w = Math.round(bw * 10) / 10; } const nx = Math.min(Math.max(l.x, sp.side), 100 - sp.side - l.w), ny = Math.min(Math.max(l.y, sp.top), Math.max(sp.top, 100 - sp.bottom - (l.h || 0))); if (Math.abs(nx - l.x) > 0.05 || Math.abs(ny - l.y) > 0.05) { l.x = Math.round(nx * 10) / 10; l.y = Math.round(ny * 10) / 10; } textIn++; });
    if (textIn) steps.push('brought ' + textIn + ' text block' + (textIn === 1 ? '' : 's') + ' back inside the stage\'s safe area');
    if (settle()) steps.push('fitted each text box to its measured lines and restacked related blocks with explicit spacing');
    let now = validate(L, copy, images, vopts);
    // 3. widen a crowded column into free space on its open side
    if (layoutIssues(now).length) {
      let widened = 0; const bad = new Set(); layoutIssues(now).forEach(i => i.layers.forEach(id => bad.add(id)));
      layers.forEach(l => { if (l.type !== 'text' || !movable(l) || !bad.has(String(l.id)) || (l.align && l.align !== 'left')) return; let right = 100 - sp.side; others([l]).forEach(o => { if (o.x >= l.x + l.w - 0.01 && Math.min(o.y + (o.h || 0), l.y + (l.h || 0)) - Math.max(o.y, l.y) > 0.3) right = Math.min(right, o.x - 1.5); }); const nw = Math.min(right - l.x, l.w * 1.3); if (nw > l.w + 1) { l.w = Math.round(nw * 10) / 10; widened++; } });
      if (widened) { settle(); steps.push('widened ' + widened + ' text block' + (widened === 1 ? '' : 's') + ' into the free space beside ' + (widened === 1 ? 'it' : 'them')); now = validate(L, copy, images, vopts); }
    }
    // 4. move a mark (or the CTA) off the words, only where nothing holds the mark: a mandatory campaign rule and an
    //    observed placement both hold it (the words move instead, in 2 and 5), and the step says so
    const markHeld = mk => (mk && mk.rule && mk.rule.mandatory) ? 'the approved placement rule' + (mk.rule.note ? ' (' + mk.rule.note + ')' : '') : (L.markPlacement && L.markPlacement.basis === 'rule') ? 'the approved placement rule' + (L.markPlacement.text ? ' (' + L.markPlacement.text + ')' : '') : (L.markPlacement && L.markPlacement.basis === 'observed') ? 'the approved references (' + (L.markPlacement.text || 'observed') + ')' : '';
    if (layoutIssues(now).some(i => i.code === 'collision' && i.layers.some(id => isMark(byId[id])))) {
      layoutIssues(now).filter(i => i.code === 'collision').forEach(i => {
        const mk = i.layers.map(id => byId[id]).find(isMark); if (!mk || !movable(mk)) return;
        const held = markHeld(mk); if (held) { steps.push('left the ' + mk.role + ' where ' + held + ' puts it; the words must move instead'); return; }
        const g = geo(); const texts = Object.keys(g).map(k => g[k]).filter(b => b.type === 'text' && !b.hidden && !b.empty);
        const corners = [[100 - sp.side - mk.w, 100 - sp.bottom - mk.h], [sp.side, 100 - sp.bottom - mk.h], [100 - sp.side - mk.w, sp.top], [sp.side, sp.top]];
        const free = corners.find(([cx, cy]) => texts.every(b => { const bx = pX(b.x), by = pY(b.y), bw = pX(b.w), bh = pY(b.h); return Math.min(bx + bw, cx + mk.w) - Math.max(bx, cx) <= 0.3 || Math.min(by + bh, cy + mk.h) - Math.max(by, cy) <= 0.3; }));
        if (free) { mk.x = Math.round(free[0] * 10) / 10; mk.y = Math.round(free[1] * 10) / 10; steps.push('moved the ' + mk.role + ' to a free corner (no observed placement rule for this campaign)'); }
      });
      now = validate(L, copy, images, vopts);
    }
    // 5. a bounded type step that keeps the hierarchy and the readable minimum
    let scale = 1; const minScale = opts.minScale || 0.82;
    while (layoutIssues(now).length && scale * 0.94 >= minScale) {
      const bad = new Set(); layoutIssues(now).forEach(i => i.layers.forEach(id => bad.add(id)));
      const col = columns().find(c => c.some(l => bad.has(String(l.id))));
      if (!col) break;
      const texts = col.filter(l => l.type === 'text');
      if (texts.some(l => l.size * 0.94 < (MIN_SIZE[l.role] || 2.2))) break;
      texts.forEach(l => { l.size = Math.round(l.size * 0.94 * 100) / 100; });
      scale *= 0.94; settle(); now = validate(L, copy, images, vopts);
    }
    if (scale < 1) steps.push('stepped the type in that column down to ' + Math.round(scale * 100) + '% of its size, hierarchy kept, above the readable minimum');
    /* 6. words under the readable size (an adaptation to a wide format shrank them): raised to the feed minimum - 2.4% of the
       width, 3.2% for a headline - and kept only when the complete validation has no more blocking findings for it (S21) */
    {
      // the size findings do not depend on contrast, so the validation the type steps already made answers it (no extra pass)
      const small = now.issues.filter(i => i.code === 'unreadable_type').reduce((a, i) => a.concat(i.layers), []);
      const raised = [];
      small.forEach(id => {
        const l = byId[id]; if (!movable(l) || l.type !== 'text') return;
        const want = l.role === 'headline' ? 3.2 : 2.4; if (!(l.size < want)) return;
        const keep = JSON.stringify(L.layers); const n0 = blockingOf(validate(L, copy, images, vopts)).length;
        l.size = want; settle();
        if (blockingOf(validate(L, copy, images, vopts)).length >= n0) { const back = JSON.parse(keep); L.layers.forEach((x, k) => { Object.keys(x).forEach(key => { delete x[key]; }); Object.assign(x, back[k]); }); }
        else raised.push(id);
      });
      if (raised.length) { steps.push('raised the type of ' + raised.join(', ') + ' to the feed minimum (2.4% of the width, 3.2% for a headline): it was too small to read when a feed shows the tile'); now = validate(L, copy, images, vopts); }
    }
    /* a mark that does not read, or sits too close to the words, or outside its permitted region: the smallest local
       correction, in this order - (1) another place inside its permitted region (the rule's region, else its own corner's
       neighbourhood: a nudge, never a jump to another corner), measured per pixel at each candidate; (2) the approved variant that
       reads best against what is actually behind it (after the placement, so a mark that can simply move keeps its file); (3) if
       the mark is held by a mandatory corner rule, or no place reads, an editable supporting panel beneath it is extended to carry
       it (never a new box, shadow, outline or recolour: those are not the Studio's to add); (4) otherwise the conflict is named for
       a person to decide (the layout variations are measured alternatives) */
    const placeMark = (mk) => {
      const now0 = validate(L, copy, images, opts); const b0 = now0.boxes.find(x => x.id === String(mk.id)); if (!b0 || b0.asset !== 'loaded') return false;
      const rule = mk.rule || {}; const heldCorner = !!(rule.mandatory && rule.corner && !rule.region);
      const bar = b => b && typeof b.inkLost === 'number' && b.inkLost < 0.04 && (b.inkRun || 0) < 2 / 12 && (b.inkWeak || 0) < 0.3;
      const clean = (L2, id) => { const bx = measure(L2, copy, images, W, H); const iss = layoutRules(bx, { W, H, format: opts.format || L2.format, channel: opts.channel, production: true }); return !iss.some(i => i.severity === 'blocking' && i.layers.indexOf(id) >= 0 && !markBad(i) && i.code !== 'mark_unmeasured'); };
      const tryAt = (x, y) => { const L2 = Object.assign({}, L, { layers: L.layers.map(l => l === mk ? Object.assign({}, l, { x: r1(x), y: r1(y) }) : l) }); if (!clean(L2, String(mk.id))) return null; const bx = measure(L2, copy, images, W, H); const b = bx.find(z => z.id === String(mk.id)); if (markReadability(L2, copy, images, bx, W, H, { only: String(mk.id) }) === false) return null; return { L2, b, reads: bar(b) }; };
      if (!heldCorner && movable(mk)) {
        const reg = rule.region && typeof rule.region === 'object' ? rule.region : null;
        const cands = [];
        if (reg) { const xs = [], ys = []; for (let x = reg.x; x <= reg.x + reg.w - mk.w + 0.01; x += Math.max(1, (reg.w - mk.w) / 4)) xs.push(x); for (let y = reg.y; y <= reg.y + reg.h - (mk.h || 0) + 0.01; y += 1) ys.push(y); xs.forEach(x => ys.forEach(y => cands.push([x, y]))); if (!cands.length) cands.push([reg.x, reg.y]); }
        else { for (let dy = 0; dy <= 12; dy++) for (const sy of (dy ? [1, -1] : [1])) for (const dx of [0, 2, -2, 4, -4, 6, -6]) { const x = Math.min(100 - sp.side - mk.w, Math.max(sp.side, mk.x + dx)), y = Math.min(100 - sp.bottom - (mk.h || 0), Math.max(sp.top, mk.y + dy * sy)); cands.push([x, y]); } }
        const seen = new Set(); const uniq = cands.filter(([x, y]) => { const k = r1(x) + ':' + r1(y); if (seen.has(k)) return false; seen.add(k); return true; });
        uniq.sort((p, q) => (Math.abs(p[0] - mk.x) + Math.abs(p[1] - mk.y)) - (Math.abs(q[0] - mk.x) + Math.abs(q[1] - mk.y)));
        let tried = 0, best = null;
        for (const [x, y] of uniq) { if (tried >= 28) break; const t = tryAt(x, y); if (!t) continue; tried++; if (t.reads) { best = Object.assign({ x, y }, t); break; } if (!best || (t.b.inkLost || 1) < (best.b.inkLost || 1) - 0.1) best = Object.assign({ x, y, partial: true }, t); }
        if (best && (best.reads || (best.partial && best.b.inkLost <= (b0.inkLost || 0) * 0.5))) {
          const dxp = r1(best.x - mk.x), dyp = r1(best.y - mk.y); mk.x = r1(best.x); mk.y = r1(best.y);
          steps.push('moved the ' + mk.role + ' ' + (dyp ? Math.abs(dyp) + '% ' + (dyp > 0 ? 'down' : 'up') : '') + (dxp ? (dyp ? ' and ' : '') + Math.abs(dxp) + '% ' + (dxp > 0 ? 'right' : 'left') : '') + (reg ? ' inside its placement region' : ' within its corner') + ' so ' + (best.reads ? 'every stroke reads' : 'more of it reads') + ' (' + Math.round((b0.inkLost || 0) * 100) + '% of its strokes lost before, ' + Math.round((best.b.inkLost || 0) * 100) + '% after)');
          return best.reads;
        }
      }
      // a supporting panel beneath the mark, editable and not locked, extended to carry the mark and its clear space
      const idx = L.layers.indexOf(mk); const panel = L.layers.slice(0, idx).filter(s => s.type === 'shape' && !s.gradient && (s.role === 'panel' || s.role === 'overlay' || s.role === 'footer' || s.role === 'band') && movable(s) && s.shape !== 'circle' && s.shape !== 'rule').filter(s => Math.min(s.x + s.w, mk.x + mk.w) - Math.max(s.x, mk.x) > 0.5 && (Math.min(s.y + (s.h || 0), mk.y + (mk.h || 0)) - Math.max(s.y, mk.y) > -8)).sort((p, q) => Math.abs(p.y - mk.y) - Math.abs(q.y - mk.y))[0];
      if (panel) {
        const clear = pY(b0.clearWant || 0); const top = Math.min(panel.y, (b0.y / H * 100) - clear), bottom = Math.max(panel.y + (panel.h || 0), (b0.y + b0.h) / H * 100 + clear);
        const L2 = Object.assign({}, L, { layers: L.layers.map(l => l === panel ? Object.assign({}, l, { y: r1(Math.max(0, top)), h: r1(Math.min(100, bottom) - Math.max(0, top)) }) : l) });
        const bx = measure(L2, copy, images, W, H); const b = bx.find(z => z.id === String(mk.id)); markReadability(L2, copy, images, bx, W, H, { only: String(mk.id) });
        if (bar(b)) { panel.y = r1(Math.max(0, top)); panel.h = r1(Math.min(100, bottom) - Math.max(0, top)); steps.push('extended the ' + (panel.role || 'panel') + ' ' + panel.id + ' to carry the ' + mk.role + (heldCorner ? ' (the mark itself is held by the campaign rule)' : '') + ': every stroke reads now'); return true; }
      }
      return false;
    };
    // every mark a finding names, at any severity: a blocking one (or any, with fixContrast) is moved; a weak one with approved
    // variants on offer still takes the variant that reads better where it stands
    const markNamed = r => r.issues.filter(i => markBad(i) || i.code === 'mark_clear_space' || i.code === 'mark_outside_region' || i.code === 'mark_small');
    /* a mark whose visible ink is under the minimum width (the file carries padding, or the box was drawn small): the box is scaled
       about the ink's corner nearest the stage edge until the ink reaches the minimum (the file is never redrawn or cropped), and
       kept only when the complete validation finds nothing new blocking on it (a collision, the safe area, its clear space) */
    const sizeMark = (mk) => {
      const v0 = validate(L, copy, images, opts); const b0 = v0.boxes.find(x => x.id === String(mk.id));
      if (!b0 || b0.asset !== 'loaded' || typeof b0.vw !== 'number' || !(b0.vw > 0)) return false;
      const minW = typeof b0.minWant === 'number' ? b0.minWant : W * 0.06; if (b0.vw >= minW) return false;
      const k = Math.min(4, (minW * 1.08) / b0.vw);
      const ax = b0.vx + b0.vw / 2 > W / 2 ? b0.vx + b0.vw : b0.vx, ay = b0.vy + b0.vh / 2 > H / 2 ? b0.vy + b0.vh : b0.vy;
      const patch = { x: r1((ax - (ax - b0.ax) * k) / W * 100), y: r1((ay - (ay - b0.ay) * k) / H * 100), w: r1(b0.aw * k / W * 100), h: r1(b0.ah * k / H * 100) };
      const L2 = Object.assign({}, L, { layers: L.layers.map(l => l === mk ? Object.assign({}, l, patch) : l) });
      const v2 = validate(L2, copy, images, opts); const nb = v2.boxes.find(x => x.id === String(mk.id));
      const on = r => blockingOf(r).filter(i => i.layers.indexOf(String(mk.id)) >= 0 && i.code !== 'mark_small').map(i => i.code).sort().join('|');
      if (!nb || !(nb.vw >= minW * 0.98) || on(v2) !== on(v0) || blockingOf(v2).length > blockingOf(v0).length) return false;
      Object.assign(mk, patch);
      steps.push('enlarged the ' + mk.role + ' so its visible ink is ' + Math.round(nb.vw) + ' px wide (' + Math.round(b0.vw) + ' px before; ' + (typeof b0.markFill === 'number' ? Math.round(b0.markFill * 100) + '% of the file is ink, the rest padding' : 'the box was small') + '), anchored on its corner');
      return true;
    };
    const markIds = Array.from(new Set(markNamed(validate(L, copy, images, opts)).reduce((acc, i) => acc.concat(i.layers.filter(id => isMark(byId[id]))), [])));
    markIds.forEach(id => { const mk = byId[id]; if (!mk || mk.hidden || mk.locked) return;
      const still = any => markNamed(validate(L, copy, images, opts)).some(i => i.layers.indexOf(id) >= 0 && (any || i.severity === 'blocking' || opts.fixContrast));
      if (still() && movable(mk)) { sizeMark(mk); if (!still(true)) return; }
      let placed = false;
      if (still()) { placed = placeMark(mk); if (placed && !still(true)) return; }
      // (2) the approved variants, measured where the mark now stands; then (3) the panel beneath it, once more, for the chosen variant
      if (opts.variants) { const n0 = steps.length; swapMarks(L, copy, images, opts, byId, steps); if (!still(true)) return; if (steps.length > n0 && still() && placeMark(mk) && !still()) return; }
      if (still() && !placed) steps.push('could not make the ' + mk.role + ' read by moving it' + ((mk.rule && mk.rule.mandatory && mk.rule.corner && !mk.rule.region) ? ' (held ' + mk.rule.corner + ' by the campaign rule)' : '') + (opts.variants ? ', by an approved variant' : '') + ' or by extending a panel beneath it; no box, shadow or recolour is added to a mark'); });
    // words that do not read against what is behind them: first the colour (white or near-black, whichever reads), then, only
    // if neither is enough, a backing plate behind the same words - the words, their size and their place are not touched
    // each layer once (a low-contrast and a patchy finding may name the same words), and only while it still fails to read
    Array.from(new Set(contrastIssues(validate(L, copy, images, opts)).reduce((acc, iss) => acc.concat(iss.layers), []))).forEach(id => {
      const l = byId[id]; if (!movable(l) || l.type !== 'text') return;
      const read = (patch) => { const t = validate(Object.assign({}, L, { layers: L.layers.map(x => x === l ? Object.assign({}, l, patch) : x) }), copy, images, opts); const tb = t.boxes.find(x => x.id === id); return { c: tb && typeof tb.contrast === 'number' ? tb.contrast : 0, clear: !contrastIssues(t).some(i => i.layers.indexOf(id) >= 0), ch: tb ? tb.contentH : 0, ovf: !!(tb && tb.overflowH) }; };
      const v1 = validate(L, copy, images, opts); if (!contrastIssues(v1).some(i => i.layers.indexOf(id) >= 0)) return;
      const was = (v1.boxes.find(x => x.id === id) || {}).contrast || 0;
      // the overlay first: when an editable panel, band or gradient already sits beneath the words and covers them, making it denser
      // is one change that serves every word on it (and keeps the design's own device), tried before any word is recoloured or plated
      const under = L.layers.slice(0, L.layers.indexOf(l)).filter(s => s.type === 'shape' && movable(s) && s.shape !== 'circle' && s.shape !== 'rule' && (s.gradient || s.role === 'panel' || s.role === 'overlay' || s.role === 'band' || s.role === 'footer'))
        .filter(s => { const ix = Math.min(s.x + s.w, l.x + l.w) - Math.max(s.x, l.x), iy = Math.min(s.y + (s.h || 0), l.y + (l.h || 0)) - Math.max(s.y, l.y); return ix > 0 && iy > 0 && ix * iy >= 0.8 * l.w * Math.max(0.5, l.h || 0); }).pop();
      if (under) {
        const alphaOf = (fill, a) => { const m = String(fill || '').match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i); if (m) return 'rgba(' + m[1] + ',' + m[2] + ',' + m[3] + ',' + a + ')'; const h = String(fill || '').match(/^#([0-9a-f]{6})$/i); if (h) return 'rgba(' + parseInt(h[1].slice(0, 2), 16) + ',' + parseInt(h[1].slice(2, 4), 16) + ',' + parseInt(h[1].slice(4, 6), 16) + ',' + a + ')'; return 'rgba(10,14,22,' + a + ')'; };
        const op = under.opacity == null ? 1 : under.opacity; const fa = (String(under.fill || '').match(/rgba\([^)]*,\s*([\d.]+)\s*\)/) || [])[1];
        const cands = under.gradient || (fa != null && Number(fa) < 0.85) ? [0.85, 0.95].filter(a => fa == null || a > Number(fa)).map(a => ({ fill: alphaOf(under.fill, a) })) : [0.85, 0.95].filter(a => a > op).map(a => ({ opacity: a }));
        let bestO = null;
        for (const p of cands) {
          const t = validate(Object.assign({}, L, { layers: L.layers.map(x => x === under ? Object.assign({}, under, p) : x) }), copy, images, opts); const tb = t.boxes.find(x => x.id === id);
          const r = { patch: p, c: tb && typeof tb.contrast === 'number' ? tb.contrast : 0, clear: !contrastIssues(t).some(i => i.layers.indexOf(id) >= 0), more: blockingOf(t).length > blockingOf(v1).length };
          if (r.more) continue; if (!bestO || r.c > bestO.c) bestO = r; if (r.clear) break;
        }
        if (bestO && bestO.c > was + 0.3) { Object.assign(under, bestO.patch); steps.push('made the ' + (under.role || 'overlay') + ' ' + (under.id || '') + ' beneath the ' + (l.role || 'text') + ' denser (' + (bestO.patch.opacity != null ? Math.round(bestO.patch.opacity * 100) + '% opacity' : 'alpha ' + (String(bestO.patch.fill).match(/,\s*([\d.]+)\s*\)$/) || [])[1]) + ') so the words over it read (contrast ' + was.toFixed(2) + ' to ' + bestO.c.toFixed(2) + ':1)'); if (bestO.clear) return; }
      }
      const colours = ['#FFFFFF', '#111111'].filter(c => String(l.color || '').toUpperCase() !== c);
      let best = null; colours.forEach(c => { const r = read({ color: c }); if (!best || (r.clear && !best.clear) || (r.clear === best.clear && r.c > best.c)) best = Object.assign({ patch: { color: c } }, r); });
      // a plate at 72% first; over a ground that is uneven under the words (a patchy finding) a denser plate, still translucent, still the same words
      if (!(best && best.clear)) { const light = !best || best.patch.color === '#FFFFFF'; const plates = light ? ['rgba(10,14,22,0.72)', 'rgba(10,14,22,0.92)'] : ['rgba(255,255,255,0.86)', 'rgba(255,255,255,0.96)']; for (const bg of plates) { const patch = { color: light ? '#FFFFFF' : '#111111', bg }; const r = read(patch); if (!best || r.c > best.c || (r.clear && !best.clear)) best = Object.assign({ patch }, r); if (best.clear) break; } }
      // a plate adds padding around the same words: the box grows to hold it, the words, their size and their place unchanged
      if (best && best.c > was + 0.3) { Object.assign(l, best.patch); if (best.patch.bg && best.ovf && best.ch) l.h = Math.round((best.ch / H * 100 + 0.2) * 10) / 10; steps.push((best.patch.bg ? 'put a backing plate behind' : 'changed the colour of') + ' the ' + (l.role || 'text') + ' ' + id + ' so it reads (contrast ' + was.toFixed(2) + ' to ' + best.c.toFixed(2) + ':1)'); }
    });
    /* p77: a block that still runs into another, when nothing above could restack them, moves whole and unchanged to the nearest
       free place on the stage: the smaller of the pair (a button leaves a crowded band for the room under the support line),
       inside the safe area, clear of every other word and mark by a margin, at its own x; kept only when the complete validation
       then has less blocking and nothing new. Never a locked or hidden layer, never a mark, never a word changed. */
    for (let pass = 0; pass < 3; pass++) {
      const v0 = validate(L, copy, images, opts); const b0 = blockingOf(v0);
      const col = b0.filter(i => i.code === 'collision' && i.layers.length === 2); if (!col.length) break;
      const key0 = {}; b0.forEach(i => { key0[i.code + ':' + i.layers.join(',')] = 1; });
      let movedOne = false;
      for (const iss of col) {
        const g = geo(); const pair = iss.layers.map(id => byId[id]).filter(l => movable(l) && l.type === 'text' && !isMark(l) && g[l.id]);
        pair.sort((p, q) => g[p.id].w * g[p.id].h - g[q.id].w * g[q.id].h);
        for (const m of pair) {
          const gm = g[m.id]; const gap = H * 0.012;
          const others = Object.keys(g).map(k => g[k]).filter(b => b.id !== m.id && !b.hidden && (b.type === 'text' || b.mark));
          const top = H * sa0.top + gap, bot = H * (1 - sa0.bottom) - gap - gm.h; if (bot <= top) continue;
          // its own column first (the same x), then anywhere inside the safe area, nearest first
          const left = W * sa0.side + gap, right = W * (1 - sa0.side) - gap - gm.w;
          const xs = [gm.x]; if (right > left) for (let x = left; x <= right; x += W * 0.01) xs.push(x);
          const free = [];
          xs.forEach((x, xi) => { for (let y = top; y <= bot; y += H * 0.005) { const clear = others.every(b => x + gm.w + gap <= b.x || b.x + b.w + gap <= x || y + gm.h + gap <= b.y || b.y + b.h + gap <= y); if (clear) free.push({ x, y, d: Math.hypot((x - gm.x) * (xi ? 1.5 : 1), y - gm.y) }); } });
          free.sort((p, q) => p.d - q.d);
          let taken = false;
          for (const f of free.slice(0, 8)) {
            const wx = m.x, wy = m.y; m.x = Math.round((m.x + pX(f.x - gm.x)) * 10) / 10; m.y = Math.round((m.y + pY(f.y - gm.y)) * 10) / 10;
            const v1 = validate(L, copy, images, opts); const b1 = blockingOf(v1);
            if (b1.length < b0.length && b1.every(i => key0[i.code + ':' + i.layers.join(',')])) { steps.push('moved the ' + (m.role || 'text') + (m.role && m.role !== m.id ? ' ' + m.id : '') + ' out of the way of the ' + ((byId[iss.layers.find(id => id !== m.id)] || {}).role || 'text') + ', to the nearest free place on the tile (' + (m.x !== wx ? wx + '% to ' + m.x + '% across, ' : '') + wy + '% to ' + m.y + '% down); its words, size and width unchanged'); taken = true; break; }
            m.x = wx; m.y = wy;
          }
          if (taken) { movedOne = true; break; }
        }
        if (movedOne) break;
      }
      if (!movedOne) break;
    }
    const fin = validate(L, copy, images, opts); const leftAll = blockingOf(fin).filter(i => !PENDING_CODES[i.code]);
    if (leftAll.length) {
      const locked = leftAll.reduce((a, i) => a.concat(i.layers.filter(id => byId[id] && byId[id].locked)), []);
      const heldMark = leftAll.filter(i => i.code === 'collision' || markBad(i) || i.code === 'mark_clear_space').map(i => i.layers.map(id => byId[id]).find(mk => isMark(mk) && markHeld(mk))).find(Boolean);
      const g = geo(); const inLeft = {}; leftAll.forEach(i => i.layers.forEach(id => { inLeft[id] = 1; }));
      // p77: the copy to shorten is one of the layers that still block, never the longest text elsewhere on the tile (the
      // 24 November report blamed the headline for a CTA running into the source line)
      const longest = Object.keys(g).filter(k => inLeft[k]).map(k => g[k]).filter(b => b.type === 'text' && b.chars).sort((a, b) => b.contentH - a.contentH)[0];
      const textLeft = leftAll.some(i => i.layers.some(id => byId[id] && byId[id].type === 'text' && (i.code === 'text_overflow' || i.code === 'text_too_wide' || i.code === 'collision')));
      const markLeft = leftAll.filter(i => markBad(i) || i.code === 'mark_clear_space' || i.code === 'mark_outside_region');
      const readLeft = leftAll.filter(i => /contrast/.test(i.code) && !markBad(i));
      const what = leftAll.map(i => i.code.replace(/_/g, ' ') + (i.layers.length ? ' (' + i.layers.join(', ') + ')' : '')).join('; ');
      return result(locked.length ? 'Locked layers stop the fix: ' + Array.from(new Set(locked)).join(', ') + ' (' + what + '). Unlock them, or decide what may move.'
        : heldMark ? 'The ' + heldMark.role + ' is held by ' + markHeld(heldMark) + ' and ' + (markLeft.length ? 'does not read where the rule puts it' : 'the words still run into it') + ' (' + what + '); no approved variant reads better and no panel beneath it could be extended. Decide: relax the rule for this tile, move the panel by hand, or choose another layout.'
        : markLeft.length ? 'The ' + markLeft.map(i => (byId[i.layers[0]] || {}).role || 'mark').filter((v, k, a) => a.indexOf(v) === k).join(' and ') + ' still does not read or sit within its constraints (' + what + '): no nearby place, approved variant or supporting panel clears it, and the Studio adds no box, shadow or recolour to a mark. Choose a layout variation, move it by hand, or revise the ground.'
        : textLeft ? 'Geometry alone cannot fit the words without going under the readable minimum (' + what + ').' + (longest ? ' Shorter copy for the ' + (longest.role || 'text') + ' (about ' + Math.max(10, Math.round(longest.chars * 0.75)) + ' characters instead of ' + longest.chars + ') would fit; the Studio does not cut words on its own.' : '')
        : readLeft.length ? 'Words still do not read against what is behind them (' + what + ') and neither a colour nor a plate was enough or allowed; revise the ground or move the words.'
        : 'The layout still has ' + what + ' and no move within the rules clears it; decide what may move.');
    }
    return result('');
  }
  /** p77: the passing arrangement nearest to a layout, for Fix layout to fall back on when no move inside the current arrangement
      clears what blocks. Distance is the sum, over the layers both share, of how far each moved and resized (per cent of the
      stage), plus a large step for a layer shown or hidden differently or missing. Only arrangements that pass; the type-only one
      only when the tile already has no photograph. A locked layer that would move rules the arrangement out. Null when none. */
  function nearestVariant(layout, list) {
    const cur = {}; ((layout && layout.layers) || []).forEach(l => { if (l && l.id) cur[l.id] = l; });
    const n = v => (typeof v === 'number' && isFinite(v) ? v : 0);
    let best = null;
    (list || []).forEach(x => {
      if (!x || !x.ok || !x.layout || !Array.isArray(x.layout.layers)) return;
      if (x.typeOnly && !(layout && layout.noImagery)) return;
      let d = 0, moved = 0, lockedMoved = false; const seen = {};
      x.layout.layers.forEach(l => { if (!l || !l.id) return; seen[l.id] = 1; const c = cur[l.id]; if (!c) { d += 50; return; }
        const dd = Math.abs(n(l.x) - n(c.x)) + Math.abs(n(l.y) - n(c.y)) + Math.abs(n(l.w) - n(c.w)) + Math.abs(n(l.h) - n(c.h)) + (!!l.hidden !== !!c.hidden ? 50 : 0);
        if (dd > 0.3) { moved++; if (c.locked) lockedMoved = true; } d += dd; });
      Object.keys(cur).forEach(id => { if (!seen[id]) d += 50; });
      if (lockedMoved) return;
      if (!best || d < best.distance) best = { variant: x, distance: Math.round(d * 10) / 10, moved };
    });
    return best;
  }
  /* ---------------------------------------------------------------- variations: the same words, marks and imagery arranged other ways, measured before they are offered */
  const ROLE_ORDER = ['kicker', 'label', 'myth', 'fact', 'headline', 'support', 'free', 'caption', 'cta'];
  const r1 = n => Math.round(n * 10) / 10;
  /** Up to nine arrangements of a composition: bands, columns, cards, a centred statement, a fade, and (when allowed) type only.
   *  The words are never changed; only where they sit, their size within the readable minimum, their colour against the new
   *  ground, and the panel behind them. Each is laid out by measurement, repaired if it needs it, and validated; the result says
   *  whether it passes, what still blocks it, and what is pending that no layout can fix (imagery not made yet, a mark not loaded). */
  function variants(layout0, copy, images, opts) {
    opts = opts || {}; copy = copy || {}; images = images || {};
    const L0 = layout0 || {}; if (opts.locks && opts.locks.layout) return [];
    const fmt = opts.format || L0.format || '1:1'; const { w: W, h: H } = stageSize(L0, opts.width);
    const story = fmt === '9:16'; const wide = fmt === '16:9';
    // the story interface from the one safe-area table; a feed variation keeps a design margin wider than the 3% minimum
    const sa0 = safeAreaOf(fmt, 'instagram'); const sp = story ? { top: sa0.top * 100, bottom: sa0.bottom * 100, side: sa0.side * 100 } : { top: 5, bottom: 5, side: 5.5 };
    const layers0 = L0.layers || [];
    const texts0 = layers0.filter(l => l.type === 'text' && !l.hidden && displayedText(L0, l, copy));
    if (!texts0.length) return [];
    const order = l => { const i = ROLE_ORDER.indexOf(l.role); return (i < 0 ? 4.5 : i) * 1000 + (l.y || 0); };
    const panel0 = layers0.find(l => l.type === 'shape' && (l.role === 'panel') && typeof l.fill === 'string' && /^#[0-9a-f]{6}$/i.test(l.fill));
    const accent = (panel0 && panel0.fill) || (L0.palette && L0.palette.primary) || '#0E6A6E';
    const observed = L0.markPlacement && (L0.markPlacement.basis === 'observed' || L0.markPlacement.basis === 'rule') ? L0.markPlacement.corner : '';
    const heldMark = l => isMark(l) && ((l.rule && l.rule.mandatory) || (L0.markPlacement && L0.markPlacement.basis === 'rule'));
    const sigOf = L => (L.layers || []).filter(l => l.type === 'text').map(l => [l.id, Math.round(l.x), Math.round(l.y), Math.round(l.w)].join(':')).sort().join('|');
    const current = sigOf(L0);
    const recipes = [
      { id: 'band-foot', name: 'Band across the foot', panel: 'band', zone: { x: sp.side, y: 50, w: 100 - 2 * sp.side, h: 50 - sp.bottom }, anchor: 'bottom' },
      { id: 'band-head', name: 'Band across the top', panel: 'band', zone: { x: sp.side, y: sp.top, w: 100 - 2 * sp.side, h: 50 - sp.top }, anchor: 'top' },
      { id: 'col-left', name: 'Words in a column on the left', panel: 'column', zone: { x: sp.side, y: sp.top, w: (wide ? 44 : 52) - sp.side - 2, h: 100 - sp.top - sp.bottom }, anchor: 'middle', colW: wide ? 44 : 52 },
      { id: 'col-right', name: 'Words in a column on the right', panel: 'column', right: true, zone: { x: (wide ? 56 : 48) + 2, y: sp.top, w: (wide ? 44 : 52) - sp.side - 2, h: 100 - sp.top - sp.bottom }, anchor: 'middle', colW: wide ? 44 : 52 },
      { id: 'card-low', name: 'Card, lower left', panel: 'card', zone: { x: sp.side, y: 40, w: wide ? 52 : 72, h: 60 - sp.bottom }, anchor: 'bottom' },
      { id: 'card-high', name: 'Card, upper left', panel: 'card', zone: { x: sp.side, y: sp.top, w: wide ? 52 : 72, h: 56 - sp.top }, anchor: 'top' },
      { id: 'centre', name: 'Centred statement over a shade', panel: 'scrim', align: 'center', zone: { x: 10, y: sp.top + 4, w: 80, h: 100 - sp.top - sp.bottom - 8 }, anchor: 'middle' },
      { id: 'fade', name: 'Words over a fade from the foot', panel: 'fade', zone: { x: sp.side, y: 45, w: wide ? 60 : 100 - 2 * sp.side, h: 55 - sp.bottom }, anchor: 'bottom' },
    ];
    if (opts.allowNoImagery !== false) recipes.push({ id: 'type-only', name: 'Type only, no photograph', panel: 'none', typeOnly: true, zone: { x: sp.side + 2, y: sp.top + 4, w: 100 - 2 * sp.side - 4, h: 100 - sp.top - sp.bottom - 8 }, anchor: 'middle', grow: 1.25 });
    const out = [];
    // opts.only: just these arrangements (variantsAsync computes them one at a time so the page never freezes)
    recipes.filter(r => !opts.only || opts.only.indexOf(r.id) >= 0).forEach(r => {
      const L = JSON.parse(JSON.stringify(L0)); const byId = {}; (L.layers || []).forEach(l => { byId[String(l.id)] = l; });
      const keepImgs = r.typeOnly ? [] : L.layers.filter(l => l.type === 'img' && !isMark(l));
      const lockedShapes = L.layers.filter(l => l.type === 'shape' && l.locked);
      const marks = L.layers.filter(l => isMark(l) && !l.hidden);
      const T = texts0.slice().sort((a, b) => order(a) - order(b)).map(t => byId[String(t.id)]).filter(Boolean);
      const lockedText = T.filter(l => l.locked); const moving = T.filter(l => !l.locked);
      if (!moving.length) return;
      if (r.typeOnly) { L.noImagery = true; L.regions = []; L.bg = accent; L.image = null; if (L.v !== 5) { L.style = 'typographic'; L.template = L.template || 'plain'; } }
      // every other arrangement is an arrangement over the photograph: one on file shows, even where the layout had been set to a
      // type-only ground (or a plan without a background region) - otherwise each variation would hide the imagery it was made for
      else if (images && images.bg) { delete L.noImagery; if (L.v === 5 && !(L.regions || []).some(x => x.role === 'background')) L.regions = [{ id: 'bg', role: 'background', x: 0, y: 0, w: 100, h: 100, fit: 'cover', prompt: 'keep the current image' }].concat(L.regions || []); }
      const zone = Object.assign({}, r.zone); const pad = r.panel === 'band' || r.panel === 'column' || r.panel === 'card' ? 3 : 0;
      // a band or a fade at the foot is where the mark reads best (its own ground, not the photograph's sky): the words leave it room on
      // the preferred side, so the mark sits on the band rather than being pushed to a top corner over whatever the picture shows there
      const freeMarks = marks.filter(mk => !mk.locked && !heldMark(mk));
      if ((r.panel === 'band' || r.panel === 'fade') && r.anchor === 'bottom' && freeMarks.length && zone.w > 55) { const lw = (freeMarks[0].w || 17) + 3; if (observed === 'bl' || observed === 'tl') zone.x += lw; zone.w -= lw; }
      const kz = Math.max(0.7, Math.min(1.15, zone.w / (100 - 2 * sp.side))) * (r.grow || 1) * (story ? 1.12 : 1);
      moving.forEach(l => {
        const o = texts0.find(t => t.id === l.id) || l;
        l.rotate = 0; l.opacity = 1; l.align = r.align || 'left'; delete l.group;
        if (!l.bg) l.color = '#FFFFFF';
        l.size = Math.max(MIN_SIZE[l.role] || 2.2, Math.round(o.size * (l.role === 'headline' || l.role === 'myth' || l.role === 'fact' ? kz : Math.min(1, kz)) * 100) / 100);
      });
      // lay the column out by measurement, stepping the type down (never under the readable minimum) until it fits the zone
      let total = 0;
      for (let attempt = 0; attempt < 10; attempt++) {
        moving.forEach(l => { l.x = r1(zone.x + pad); l.w = r1(zone.w - pad * 2); l.y = 0; l.h = 60; });
        const g = {}; measure(L, copy, images, W, H).forEach(b => { g[b.id] = b; });
        let cur = 0; let tooWide = false;
        moving.forEach((l, i) => {
          const b = g[String(l.id)]; const hh = b && b.contentH ? b.contentH / H * 100 + 0.3 : l.size * 1.3 * W / H;
          if (b && b.overflowW) tooWide = true;
          l.y = cur; l.h = r1(hh); cur += hh;
          const nx = moving[i + 1]; if (nx) cur += Math.max(1.2, (l.size / 100 * W) * (nx.role === 'cta' ? 0.9 : 0.5) / H * 100);
        });
        total = cur;
        const fits = total <= zone.h - pad * 2 && !tooWide;
        if (fits) break;
        if (moving.every(l => l.size * 0.92 < (MIN_SIZE[l.role] || 2.2))) break;
        moving.forEach(l => { const m = MIN_SIZE[l.role] || 2.2; if (l.size * 0.92 >= m) l.size = Math.round(l.size * 0.92 * 100) / 100; });
      }
      const top = r.anchor === 'top' ? zone.y + pad : r.anchor === 'bottom' ? zone.y + zone.h - pad - total : zone.y + Math.max(0, (zone.h - total) / 2);
      moving.forEach(l => { l.y = r1(l.y + top); });
      // a one-line chip (a label or a CTA on its own plate) keeps its natural width when the column is centred, instead of
      // the plate running the width of the column
      if (r.align === 'center') {
        const chips = moving.filter(l => l.bg); chips.forEach(l => { l.align = 'left'; });
        const g = {}; measure(L, copy, images, W, H).forEach(b => { g[b.id] = b; });
        chips.forEach(l => { const b = g[String(l.id)]; l.align = 'center'; if (!b || b.lines !== 1 || !b.w) return; const nw = Math.min(l.w, b.w / W * 100 + 0.6); l.x = r1(zone.x + (zone.w - nw) / 2); l.w = r1(nw); });
      }
      const sTop = top - pad, sBot = top + total + pad;
      // the ground the words sit on
      const shapes = [];
      if (r.panel === 'band') shapes.push({ id: 'v-panel', type: 'shape', role: 'panel', shape: 'rect', x: 0, w: 100, y: r.anchor === 'bottom' ? r1(Math.max(0, sTop - 1)) : 0, h: r.anchor === 'bottom' ? r1(100 - Math.max(0, sTop - 1)) : r1(Math.min(100, sBot + 1)), fill: accent, opacity: 0.94, radius: 0 });
      if (r.panel === 'column') shapes.push({ id: 'v-panel', type: 'shape', role: 'panel', shape: 'rect', x: r.right ? 100 - r.colW : 0, y: 0, w: r.colW, h: 100, fill: accent, opacity: 0.94, radius: 0 });
      if (r.panel === 'card') shapes.push({ id: 'v-panel', type: 'shape', role: 'panel', shape: 'rect', x: r1(zone.x), y: r1(sTop), w: r1(zone.w), h: r1(sBot - sTop), fill: accent, opacity: 0.94 });
      if (r.panel === 'scrim') shapes.push({ id: 'v-panel', type: 'shape', role: 'overlay', shape: 'rect', x: 0, y: 0, w: 100, h: 100, fill: 'rgba(8,12,18,0.55)', radius: 0 });
      if (r.panel === 'fade') shapes.push({ id: 'v-panel', type: 'shape', role: 'overlay', shape: 'rect', gradient: true, dir: 'up', x: 0, y: r1(Math.max(0, sTop - 18)), w: 100, h: r1(100 - Math.max(0, sTop - 18)), fill: 'rgba(8,12,18,0.82)', radius: 0 });
      // the marks go to a corner clear of the words (the observed corner first), unless locked
      const occupied = { x: zone.x, y: sTop, w: zone.w, h: sBot - sTop };
      marks.filter(mk => !mk.locked && !heldMark(mk)).forEach(mk => {
        const lh = mk.h || 6; const lw = mk.w || 17;
        const C = { tl: [sp.side, sp.top], tr: [100 - sp.side - lw, sp.top], bl: [sp.side, 100 - sp.bottom - lh], br: [100 - sp.side - lw, 100 - sp.bottom - lh] };
        const pref = [observed, 'br', 'bl', 'tr', 'tl'].filter((c, i, a) => c && a.indexOf(c) === i);
        const clear = c => { const [x, y] = C[c]; return Math.min(x + lw, occupied.x + occupied.w) - Math.max(x, occupied.x) <= 0.5 || Math.min(y + lh, occupied.y + occupied.h) - Math.max(y, occupied.y) <= 0.5; };
        const clearC = pref.filter(clear); const pick = clearC[0] || pref[0]; mk.x = r1(C[pick][0]); mk.y = r1(C[pick][1]);
        mk._cands = clearC;   // the clear corners, read per pixel once the ground (the shapes) is in place
      });
      const textIds = new Set(T.map(l => String(l.id)));
      L.layers = keepImgs.concat(lockedShapes, shapes, L.layers.filter(l => l.type === 'text' && textIds.has(String(l.id))), L.layers.filter(l => l.type === 'text' && !textIds.has(String(l.id))), marks.concat(L.layers.filter(l => isMark(l) && l.hidden)));
      void lockedText;
      const vopts = Object.assign({}, opts, { production: true });
      // the mark's corner is chosen by what reads: among the clear corners, the first (in the preferred order) where every stroke reads
      // against the ground actually there, measured per pixel; the preferred corner stays when none reads (the repair below then tries)
      marks.filter(mk => Array.isArray(mk._cands)).forEach(mk => {
        const cands = mk._cands; delete mk._cands; if (cands.length < 2) return;
        const lh = mk.h || 6; const lw = mk.w || 17; const C = { tl: [sp.side, sp.top], tr: [100 - sp.side - lw, sp.top], bl: [sp.side, 100 - sp.bottom - lh], br: [100 - sp.side - lw, 100 - sp.bottom - lh] };
        const reads = c => { const L2 = Object.assign({}, L, { layers: L.layers.map(l => l === mk ? Object.assign({}, mk, { x: r1(C[c][0]), y: r1(C[c][1]) }) : l) }); const bx = measure(L2, copy, images, W, H); if (markReadability(L2, copy, images, bx, W, H, { only: String(mk.id) }) === false) return false; const b = bx.find(z => z.id === String(mk.id)); return !!(b && typeof b.inkLost === 'number' && b.inkLost < 0.04 && (b.inkRun || 0) < 2 / 12); };
        const good = cands.find(reads); if (good) { mk.x = r1(C[good][0]); mk.y = r1(C[good][1]); }
      });
      // measure; repair what geometry or colour can fix; never the words
      let v = validate(L, copy, images, vopts); let final = L; let steps = [];
      const pendingCodes = { imagery_missing: 1, mark_unloaded: 1, imagery_sketch: 1 };
      const blockers = x => x.issues.filter(i => i.severity === 'blocking' && !pendingCodes[i.code]);
      if (blockers(v).length || v.issues.some(i => i.code === 'low_contrast')) { const rp = repair(L, copy, images, Object.assign({}, opts, { fixContrast: true })); if (rp.changed) { final = rp.layout; steps = rp.steps; v = validate(final, copy, images, vopts); } }
      if (sigOf(final) === current && !r.typeOnly) return;
      out.push({ id: r.id, name: r.name, layout: final, ok: !blockers(v).length, typeOnly: !!r.typeOnly, blocking: blockers(v).map(i => i.code.replace(/_/g, ' ') + (i.layers.length ? ' (' + i.layers.join(', ') + ')' : '')), pending: v.issues.filter(i => pendingCodes[i.code]).map(i => i.code), warnings: v.issues.filter(i => i.severity !== 'blocking').map(i => i.code), steps });
    });
    return out.sort((a, b) => (b.ok - a.ok));
  }
  /* ---------------------------------------------------------------- style variations: the same words, marks and imagery, in a named style
   * A style is a deterministic transform of the typefaces, weights, sizes, case, tracking, plates and panel colours - never the
   * words, never a mark, never the photograph, never a locked layer - measured afterwards like any layout, and repaired where
   * geometry or colour can fix what the style broke. Free: no model call, no render. */
  const STYLES = [
    ['minimal', 'Minimal', 'Lighter type, no decoration, quiet panels'],
    ['bold', 'Bold', 'Heavy type, a larger headline, a solid client panel'],
    ['editorial', 'Editorial', 'A serif headline over a light page, an italic reading line'],
    ['data', 'Data-led', 'A technical face, the figures picked out, a dark data panel'],
    ['social', 'Social-first', 'Big centred words and a button call to action'],
    ['corporate', 'Corporate', 'A plain sans in the client colour, left aligned'],
    ['premium', 'Premium', 'A dark ground, light weights, wide tracking and a gold accent'],
    ['impact', 'High-impact', 'Condensed capitals on a highlight band, strong colour'],
    ['clean', 'Clean', 'A white panel, dark type, nothing extra'],
    ['campaign', 'Campaign-style', 'The campaign colours and the kit typeface'],
  ];
  const STYLE_FAMILIES = { editorial: ['Playfair Display', 'Source Serif 4', 'IBM Plex Mono'], data: ['IBM Plex Sans', 'IBM Plex Mono'], corporate: ['Inter'], premium: ['Fraunces', 'Manrope'], impact: ['Anton'], clean: ['Inter'] };
  const hexLum = hex => { const c = colourRGBA(hex); return lum(c[0], c[1], c[2]); };
  const inkOn = hex => (hexLum(hex) > 0.45 ? '#111418' : '#ffffff');
  function styleLayout(layout0, name, copy) {
    const L = JSON.parse(JSON.stringify(layout0 || {})); const pal = L.palette || {}; const kitF = L.fonts || {}; copy = copy || {};
    const okHex = h => /^#[0-9a-f]{6}$/i.test(h || '');
    const prim = okHex(pal.primary) ? pal.primary : '#0E6A6E'; const sec = okHex(pal.secondary) ? pal.secondary : '#F2B705';
    const all = L.layers || [];
    const T = roles => all.filter(l => l.type === 'text' && !l.locked && !l.hidden && (roles ? roles.indexOf(l.role) >= 0 : true));
    const area = l => (l.w || 0) * (l.h || 0);
    const panels = all.filter(l => l.type === 'shape' && !l.locked && !l.gradient && l.role !== 'overlay' && ['icon', 'rule', 'circle', 'triangle'].indexOf(l.shape) < 0 && area(l) >= 600);
    const deco = all.filter(l => l.type === 'shape' && !l.locked && !l.gradient && (['icon', 'rule', 'circle', 'triangle'].indexOf(l.shape) >= 0 || area(l) < 600));
    const Hd = T(['headline']), Sp = T(['support']), Ct = T(['cta']), Kk = T(['kicker', 'label', 'myth', 'fact', 'caption', 'free']), Tx = T();
    const set = (ls, patch) => ls.forEach(l => { Object.keys(patch).forEach(k => { if (patch[k] === undefined) delete l[k]; else l[k] = patch[k]; }); if (l.family && l.weight) l.weight = fontWeight(l.family, l.weight); });
    const scale = (ls, k) => ls.forEach(l => { l.size = Math.round(Math.max(1.6, (l.size || 4) * k) * 10) / 10; });
    const plain = ls => set(ls, { emphasis: undefined, emphasisColor: undefined });
    const fill = (ls, f, op) => ls.forEach(l => { l.fill = f; delete l.fill2; if (op != null) l.opacity = op; });
    const words = l => displayedText(L, l, copy);
    switch (name) {
      case 'minimal': plain(Tx); set(Hd, { weight: 600, letterSpacing: -0.01 }); scale(Hd, 0.9); set(Sp, { weight: 400, bg: undefined }); set(Kk, { bg: undefined, weight: 500 }); set(Ct, { bg: undefined, weight: 600, emphasis: 'underline' }); fill(panels, 'rgba(10,14,22,0.55)'); deco.forEach(l => { l.hidden = true; }); break;
      case 'bold': plain(Hd); set(Hd, { weight: 900 }); scale(Hd, 1.12); set(Sp, { weight: 600 }); set(Kk, { case: 'upper', letterSpacing: 0.08, weight: 800 }); set(Ct, { bg: sec, color: inkOn(sec), weight: 800 }); fill(panels, prim, 1); set(T(['headline', 'support', 'kicker', 'label']), { color: inkOn(prim) }); break;
      case 'editorial': plain(T(['headline', 'support'])); set(Hd, { family: 'Playfair Display', weight: 700, letterSpacing: -0.01, case: undefined, color: '#14171a' }); set(Sp, { family: 'Source Serif 4', weight: 400, italic: true, color: '#2b3036', bg: undefined }); set(Kk, { family: 'IBM Plex Mono', weight: 500, case: 'upper', letterSpacing: 0.14, color: prim, bg: undefined }); set(Ct, { bg: undefined, color: '#14171a', emphasis: 'underline', emphasisColor: prim, weight: 600 }); fill(panels, '#f4f1ea', 0.97); fill(deco.filter(l => l.shape === 'rule'), prim); break;
      case 'data': set(Hd, { family: 'IBM Plex Sans', weight: 700, letterSpacing: -0.01 }); Hd.forEach(l => { if (/\d/.test(words(l))) { l.emphasis = 'highlight'; l.emphasisColor = sec; l.color = inkOn(sec); } }); set(Sp, { family: 'IBM Plex Sans', weight: 400 }); set(Kk, { family: 'IBM Plex Mono', weight: 500, case: 'upper', letterSpacing: 0.08 }); set(Ct, { family: 'IBM Plex Mono', weight: 600, case: 'upper' }); fill(panels, '#101820', 0.94); set(T(['support', 'kicker', 'label']), { color: '#e8eef2' }); break;
      case 'social': plain(Hd); set(Hd, { weight: 800, align: 'center' }); scale(Hd, 1.18); set(Sp, { weight: 500, align: 'center' }); set(Kk, { align: 'center' }); set(Ct, { align: 'center', bg: sec, color: inkOn(sec), weight: 800, emphasis: undefined }); break;
      case 'corporate': plain(Tx); set(Hd, { family: 'Inter', weight: 700, letterSpacing: -0.01, align: 'left' }); scale(Hd, 0.95); set(Sp, { family: 'Inter', weight: 400, align: 'left' }); set(Kk, { family: 'Inter', weight: 600, case: 'upper', letterSpacing: 0.06, align: 'left' }); set(Ct, { family: 'Inter', weight: 600, bg: '#ffffff', color: prim, align: 'left' }); fill(panels, prim, 0.95); set(T(['headline', 'support', 'kicker', 'label']), { color: inkOn(prim) }); break;
      case 'premium': plain(Tx); set(Hd, { family: 'Fraunces', weight: 400, letterSpacing: 0, color: '#f4f1ea' }); set(Sp, { family: 'Manrope', weight: 400, letterSpacing: 0.04, color: '#d8d2c4', bg: undefined }); set(Kk, { family: 'Manrope', weight: 500, case: 'upper', letterSpacing: 0.2, color: '#C9A45C', bg: undefined }); set(Ct, { family: 'Manrope', weight: 600, case: 'upper', letterSpacing: 0.12, color: '#C9A45C', bg: undefined, emphasis: 'underline', emphasisColor: '#C9A45C' }); fill(panels, 'rgba(13,15,18,0.88)'); fill(deco.filter(l => l.shape !== 'icon'), '#C9A45C'); break;
      case 'impact': set(Hd, { family: 'Anton', weight: 400, case: 'upper', letterSpacing: 0.01, emphasis: 'highlight', emphasisColor: sec, color: inkOn(sec) }); scale(Hd, 1.2); set(Sp, { weight: 700 }); set(Ct, { bg: sec, color: inkOn(sec), case: 'upper', weight: 800 }); fill(panels, prim, 1); set(T(['support', 'kicker', 'label']), { color: inkOn(prim) }); break;
      case 'clean': plain(Tx); set(Hd, { family: 'Inter', weight: 700, color: '#111418' }); set(Sp, { family: 'Inter', weight: 400, color: '#3a4046', bg: undefined }); set(Kk, { color: prim, bg: undefined }); set(Ct, { color: prim, bg: undefined, emphasis: 'underline', weight: 600 }); fill(panels, '#ffffff', 0.96); deco.forEach(l => { l.hidden = true; }); break;
      case 'campaign': plain(Hd); set(Hd, Object.assign({ weight: 800, color: inkOn(prim) }, kitF.display ? { family: undefined } : {})); set(T(['support', 'kicker', 'label']), { color: inkOn(prim) }); set(Ct, { bg: sec, color: inkOn(sec), weight: 800 }); fill(panels, prim, 1); fill(deco.filter(l => l.shape !== 'icon'), sec); break;
      default: return null;
    }
    L.styleName = name; return L;
  }
  /** Fetch the faces the named styles use, so their measurement is of the real type (bounded wait). */
  async function preloadStyles(timeout) {
    const fs = []; Object.keys(STYLE_FAMILIES).forEach(k => STYLE_FAMILIES[k].forEach(f => { const e = fontEntry(f); (e ? e.weights : [400]).filter(w => w === 400 || w === 500 || w === 600 || w === 700 || w === 800).forEach(w => { fs.push(loadFace(f, w, false)); }); }));
    fs.push(loadFace('Source Serif 4', 400, true));
    const wait = (pr, ms) => Promise.race([pr, new Promise(r => setTimeout(r, ms))]); await wait(Promise.all(fs), timeout || 5000);
    if (typeof document !== 'undefined' && document.fonts && document.fonts.load) { const faces = []; Object.keys(STYLE_FAMILIES).forEach(k => STYLE_FAMILIES[k].forEach(f => { faces.push('400 40px "' + f + '"', '700 40px "' + f + '"'); })); faces.push('italic 400 40px "Source Serif 4"'); await wait(Promise.all(faces.map(f => document.fonts.load(f).catch(() => []))), timeout || 5000); }
  }
  /** Every named style for this composition, measured (and repaired where geometry or colour can), best first. */
  function styles(layout0, copy, images, opts) {
    opts = opts || {}; copy = copy || {}; images = images || {}; const L0 = layout0 || {};
    if (opts.locks && opts.locks.layout) return [];
    if (!(L0.layers || []).some(l => l.type === 'text' && !l.hidden && displayedText(L0, l, copy))) return [];
    const vopts = { width: opts.width, format: opts.format || L0.format, channel: opts.channel, fonts: opts.fonts, production: opts.production };
    const pendingCodes = { imagery_missing: 1, mark_unloaded: 1, imagery_sketch: 1 };
    const blockers = x => x.issues.filter(i => i.severity === 'blocking' && !pendingCodes[i.code]);
    const out = [];
    STYLES.filter(([id]) => !opts.only || opts.only.indexOf(id) >= 0).forEach(([id, name, note]) => {
      const L = styleLayout(L0, id, copy); if (!L) return;
      let v = validate(L, copy, images, vopts); let final = L; let steps = [];
      if (blockers(v).length || v.issues.some(i => i.code === 'low_contrast')) { const rp = repair(L, copy, images, Object.assign({}, opts, { fixContrast: true })); if (rp.changed) { final = Object.assign(rp.layout, { styleName: id }); steps = rp.steps; v = validate(final, copy, images, vopts); } }
      out.push({ id, name, note, layout: final, ok: !blockers(v).length, blocking: blockers(v).map(i => i.code.replace(/_/g, ' ') + (i.layers.length ? ' (' + i.layers.join(', ') + ')' : '')), pending: v.issues.filter(i => pendingCodes[i.code]).map(i => i.code), warnings: v.issues.filter(i => i.severity !== 'blocking').map(i => i.code), steps, families: STYLE_FAMILIES[id] || [] });
    });
    return out;
  }
  /* Variations and styles, worked out one arrangement at a time with the page given a turn between each: the same results as
     variants() and styles(), without a freeze of tens of seconds while every arrangement is repaired and measured (S21). onEach
     receives the list so far; a cancel token ({cancelled}) stops it between arrangements. */
  const VARIANT_IDS = ['band-foot', 'band-head', 'col-left', 'col-right', 'card-low', 'card-high', 'centre', 'fade', 'type-only'];
  const pause = () => new Promise(r => setTimeout(r, 0));
  async function inTurns(fn, ids, layout, copy, images, opts, onEach) {
    opts = opts || {}; let out = [];
    for (const id of ids) {
      await pause(); if (opts.cancel && opts.cancel.cancelled) return null;
      out = out.concat(fn(layout, copy, images, Object.assign({}, opts, { only: [id] })));
      if (onEach) onEach(out.slice());
    }
    return out;
  }
  async function variantsAsync(layout, copy, images, opts, onEach) { const out = await inTurns(variants, VARIANT_IDS, layout, copy, images, opts, onEach); return out && out.sort((a, b) => (b.ok - a.ok)); }
  async function stylesAsync(layout, copy, images, opts, onEach) { return inTurns(styles, STYLES.map(x => x[0]), layout, copy, images, opts, onEach); }
  /* a store-only zip: enough for images and text, no compression, readable everywhere */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    const enc = new TextEncoder(); const parts = []; const central = []; let offset = 0;
    const le16 = n => [n & 255, (n >>> 8) & 255], le32 = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
    files.forEach(f => {
      const name = enc.encode(f.name); const data = f.data instanceof Uint8Array ? f.data : enc.encode(String(f.data)); const crc = crc32(data);
      const head = new Uint8Array([].concat([0x50, 0x4b, 3, 4, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0], le32(crc), le32(data.length), le32(data.length), le16(name.length), le16(0)));
      parts.push(head, name, data);
      central.push(new Uint8Array([].concat([0x50, 0x4b, 1, 2, 20, 0, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0], le32(crc), le32(data.length), le32(data.length), le16(name.length), le16(0), le16(0), le16(0), le16(0), le32(0), le32(offset))), name);
      offset += head.length + name.length + data.length;
    });
    const cdSize = central.reduce((n, p) => n + p.length, 0);
    const end = new Uint8Array([].concat([0x50, 0x4b, 5, 6, 0, 0, 0, 0], le16(files.length), le16(files.length), le32(cdSize), le32(offset), le16(0)));
    return new Blob([].concat(parts, central, [end]), { type: 'application/zip' });
  }
  /** The report a browser hands the worker: the measured boxes and the attested measurements, not a verdict (the worker derives that). */
  function report(v, val) {
    return { renderer: val.renderer, contract: val.contract || CONTRACT, W: val.W, H: val.H, production: val.production, imageryMissing: val.imageryMissing, unresolved: val.unresolved, subjects: val.subjects ? val.subjects.map(s => ({ id: s.id, x: s.x, y: s.y, w: s.w, h: s.h, covered: s.covered, cropped: s.cropped, by: s.by, confidence: s.confidence })) : undefined, fonts: val.fonts, boxes: val.boxes.map(b => { const o = {}; ['id', 'role', 'type', 'hidden', 'empty', 'dup', 'valid', 'overlaps', 'x', 'y', 'w', 'h', 'ax', 'ay', 'aw', 'ah', 'vx', 'vy', 'vw', 'vh', 'lines', 'chars', 'px', 'contentH', 'overflowH', 'overflowW', 'broken', 'mark', 'asset', 'src', 'contrast', 'contrastMin', 'rotate', 'opacity', 'alpha', 'occluded', 'occludedBy', 'groundLum', 'markFill', 'multicolour', 'inkL', 'inkN', 'inkLost', 'inkWeak', 'inkCovered', 'inkLocal', 'inkMean', 'inkRun', 'inkWhere', 'inkBoundary', 'inkGround', 'inkUnresolved', 'bg', 'emphasis'].forEach(k => { if (b[k] !== undefined) o[k] = typeof b[k] === 'number' ? Math.round(b[k] * 1000) / 1000 : b[k]; }); return o; }), clientIssues: val.issues.map(i => i.code + ':' + i.layers.join(',')) };
  }
  window.STRender = { RENDERER, CONTRACT, draw, render, paintedWhole, toBlob, loadImage, stageSize, wrap, wrapText, layoutText, displayedText, ensureFonts, familyAvailable, measure, layoutRules, markConstraints, safeArea: safeAreaOf, validate, qualityOf, designScore, repair, markVariants, variants, nearestVariant, styles, variantsAsync, stylesAsync, styleLayout, STYLES, preloadStyles, FONT_CATALOGUE, fontEntry, fontWeight, loadFace, ICONS, report, zip, colourRGBA, regionStats, markStats, markReadability, markRegion, occlusionOf, contrastOf, coverTransform, imageToCanvas, canvasToImage, panFocus, subjects, subjectCoverage, frameSuggest };
})();

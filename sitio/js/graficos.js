/* Gráficos: mapa, líneas con cursor, barras. Texto siempre con textContent. */
const G = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const s = (t, a = {}, tx) => { const n = document.createElementNS(NS, t); for (const k in a) n.setAttribute(k, a[k]); if (tx != null) n.textContent = tx; return n; };
  const h = (t, a = {}, ...hijos) => { const n = document.createElement(t); for (const k in a) { if (k.startsWith('on')) n.addEventListener(k.slice(2), a[k]); else if (a[k] != null && a[k] !== false) n.setAttribute(k, a[k] === true ? '' : a[k]); } n.append(...hijos.flat().filter(x => x != null && x !== false)); return n; };
  const $ = id => document.getElementById(id);
  const tip = (e, tit, lin) => { const t = $('tip'); t.replaceChildren(h('b', {}, tit), ...lin.map(l => h('div', {}, l))); t.style.display = 'block'; const r = t.getBoundingClientRect(); t.style.left = Math.max(8, Math.min(e.clientX + 14, innerWidth - r.width - 8)) + 'px'; t.style.top = Math.max(8, e.clientY - r.height - 12) + 'px'; };
  const sinTip = () => { $('tip').style.display = 'none'; };
  const RAMPA = ['#64303b', '#93283b', '#c8203a', '#ee5469', '#ffa3ad'], TIERRA = '#34404c', CASA = '#ffffff';
  const TRAMOS = [[1, 1, '1'], [2, 2, '2'], [3, 4, '3 a 4'], [5, 8, '5 a 8'], [9, 999, '9 o más']];
  const color = n => { const i = TRAMOS.findIndex(t => n >= t[0] && n <= t[1]); return i < 0 ? TIERRA : RAMPA[i]; };

  function mapa(el, M, { val, info, clic }) {
    let g = el._m;
    if (!g) {
      const v = s('svg', { viewBox: `0 0 ${M.w} ${M.h}`, role: 'img', 'aria-label': 'Mapa mundial de canciones chilenas en el Top 200 de cada país' }); g = el._m = { v, p: {}, et: s('g') };
      for (const [c, , x, y, d] of M.paises) { const n = s('path', { d }); v.append(n); if (c) g.p[c] = { n, x, y }; }
      v.append(g.et); el.replaceChildren(v);
      v.addEventListener('pointermove', e => { const c = e.target.dataset?.v; if (c) { const [t, l] = el._info(c); tip(e, t, l); } else sinTip(); });
      v.addEventListener('pointerleave', sinTip);
      v.addEventListener('click', e => { const c = e.target.dataset?.v; if (c) { sinTip(); clic(c); } });
      v.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.v) clic(e.target.dataset.v); });
    }
    el._info = info;
    for (const c in g.p) { const n = g.p[c].n, k = val[c] || 0; n.style.fill = c === 'CL' ? CASA : color(k); if (k) { n.dataset.v = c; n.setAttribute('tabindex', 0); n.setAttribute('role', 'button'); n.setAttribute('aria-label', info(c)[0] + ': ' + info(c)[1][0]); } else { delete n.dataset.v; n.removeAttribute('tabindex'); n.removeAttribute('role'); n.removeAttribute('aria-label'); } }
    g.et.replaceChildren(s('text', { x: g.p.CL.x - 14, y: g.p.CL.y + 34, 'text-anchor': 'end' }, 'Chile'), ...Object.entries(val).filter(([c]) => g.p[c] && ['MX', 'ES', 'AR', 'PE', 'CO', 'US', 'BR'].includes(c)).map(([c, n]) => s('text', { x: g.p[c].x, y: g.p[c].y + 4, 'text-anchor': 'middle' }, n)));
  }
  function escala(el) { el.replaceChildren(h('span', {}, 'Canciones en el Top 200:'), ...TRAMOS.map((t, i) => { const d = h('i'); d.style.background = RAMPA[i]; return h('span', {}, d, t[2]); })); }

  /* series: [{n, v:[num|null], foco}], x: etiquetas; inv = eje de posiciones (1 arriba) */
  function linea(el, { series, x, marcas, inv, info, alto = 260 }) {
    const pinta = () => {
      const W = el.clientWidth; if (!W) return; const mI = 38, mD = 14, mA = 14, mB = 26, w = W - mI - mD, H = alto - mA - mB;
      const todos = series.flatMap(q => q.v).filter(v => v != null); const mx = inv ? 200 : Math.max(4, ...todos); const paso = inv ? 50 : [1, 2, 5, 10, 20, 25, 50, 100, 200].find(p => mx / p <= 5) || 500; const tope = inv ? 200 : Math.ceil(mx / paso) * paso;
      const X = i => mI + (x.length < 2 ? w / 2 : i * w / (x.length - 1)), Y = v => inv ? mA + (v - 1) / 199 * H : mA + H - v / tope * H;
      const v = s('svg', { height: alto, viewBox: `0 0 ${W} ${alto}`, role: 'img', 'aria-label': series.map(q => q.n).join(' y ') });
      for (let k = 0; k <= tope; k += paso) { const p = inv && !k ? 1 : k; v.append(s('line', { x1: mI, x2: W - mD, y1: Y(p), y2: Y(p), class: 'rej' }), s('text', { x: mI - 8, y: Y(p) + 4, 'text-anchor': 'end' }, (inv ? '#' : '') + p)); }
      let ul = -99; for (const [i, t] of marcas) if (X(i) - ul > 46) { ul = X(i); v.append(s('text', { x: X(i), y: alto - 6, 'text-anchor': i === 0 ? 'start' : 'middle' }, t)); }
      for (const q of [...series].sort((a, b) => (a.foco ? 1 : 0) - (b.foco ? 1 : 0))) {
        let d = '', pl = false; q.v.forEach((y, i) => { if (y == null) { pl = false; return; } d += (pl ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(y).toFixed(1); if (!pl && q.v[i + 1] == null) d += 'h.1'; pl = true; });
        const p = s('path', { d, fill: 'none', 'stroke-width': q.foco ? 2.6 : 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }); p.style.stroke = q.foco ? 'var(--marca)' : 'var(--gris)'; v.append(p);
      }
      const cur = s('line', { y1: mA, y2: mA + H, class: 'rej', opacity: 0 }), pt = series.map(q => { const c = s('circle', { r: 4.5, opacity: 0, 'stroke-width': 2 }); c.style.fill = q.foco ? 'var(--marca)' : 'var(--gris)'; c.style.stroke = 'var(--bg)'; return c; }); v.append(cur, ...pt);
      v.addEventListener('pointermove', e => { const r = v.getBoundingClientRect(), i = Math.max(0, Math.min(x.length - 1, Math.round((e.clientX - r.left - mI) / w * (x.length - 1)))); cur.setAttribute('x1', X(i)); cur.setAttribute('x2', X(i)); cur.setAttribute('opacity', 1); series.forEach((q, k) => { const y = q.v[i]; pt[k].setAttribute('opacity', y == null ? 0 : 1); if (y != null) { pt[k].setAttribute('cx', X(i)); pt[k].setAttribute('cy', Y(y)); } }); const [t, l] = info(i); tip(e, t, l); });
      v.addEventListener('pointerleave', () => { cur.setAttribute('opacity', 0); pt.forEach(c => c.setAttribute('opacity', 0)); sinTip(); });
      const ley = series.length > 1 ? [h('div', { class: 'leyenda' }, series.map(q => { const i = h('i'); i.style.background = q.foco ? 'var(--marca)' : 'var(--gris)'; return h('span', {}, i, q.n); }))] : [];
      el.replaceChildren(...ley, v);
    };
    pinta(); el._ro?.disconnect(); let a = el.clientWidth; el._ro = new ResizeObserver(() => { if (el.clientWidth !== a) { a = el.clientWidth; pinta(); } }); el._ro.observe(el);
  }
  const barras = (el, datos) => { const m = Math.max(1, ...datos.map(d => d[1])); el.replaceChildren(...datos.map(([n, v, clic]) => { const b = h('i'); b.style.width = Math.max(1, v / m * 100) + '%'; return h('div', { class: 'barraH' }, clic ? h('button', { class: 'enl', onclick: clic }, n) : h('span', {}, n), b, h('span', { class: 'n' }, Motor.num(v))); })); };
  const divergente = (el, datos, fmt) => { const m = Math.max(.1, ...datos.map(d => Math.abs(d[1]))); el.replaceChildren(...(datos.length ? datos.map(([n, v]) => { const b = h('i', { class: v < 0 ? 'neg' : 'pos' }); b.style.width = Math.abs(v) / m * 100 + '%'; return h('div', { class: 'div' }, h('span', {}, n), h('span', { style: 'display:grid' }, v < 0 ? b : null), h('span', { class: 'm' }, v > 0 ? b : null), h('span', { class: 'n' }, (v > 0 ? '+' : '') + fmt(v))); }) : [h('p', { class: 'vacio' }, 'Sin cambios entre los dos períodos.')])); };
  return { s, h, $, mapa, escala, linea, barras, divergente, tip, sinTip, color, RAMPA, TRAMOS, TIERRA };
})();

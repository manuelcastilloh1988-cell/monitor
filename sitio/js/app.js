/* Vistas, navegación y guardado en el navegador. */
(async () => {
  'use strict';
  const { h, $ } = G, { fecha, num, plural } = Motor;
  const hoy = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, 0)}-${String(d.getDate()).padStart(2, 0)}`; })();
  const toast = t => { const n = $('toast'); n.textContent = t; n.classList.add('ve'); clearTimeout(toast.t); toast.t = setTimeout(() => n.classList.remove('ve'), 3600); };
  const lee = async n => { const r = await fetch('data/' + n + '.json', { cache: 'no-cache' }); if (!r.ok) throw Error('No se pudo leer data/' + n); return r.json(); };
  const https = u => /^https:\/\//.test(u || '') ? u : null;
  const enlace = (u, t) => https(u) ? h('a', { href: u, target: '_blank', rel: 'noopener' }, t) : h('span', {}, t);

  let S, estado, MAPA, concModo;
  try { const [spotify, artistas, radio, conciertos, mapa, est] = await Promise.all(['spotify', 'artistas', 'radio', 'conciertos', 'mapa', 'estado'].map(lee)); MAPA = mapa; estado = est; concModo = conciertos.modo; S = Motor.crear({ spotify, artistas, radio, conciertos, mapa }); }
  catch (e) { $('titular').textContent = 'No se pudieron cargar los datos'; $('bajada').textContent = 'Recarga la página. Si sigue igual, el último conjunto de datos quedó incompleto. ' + e.message; return; }
  window.__S = S;
  let sem = S.ult;

  /* ---------- guardado: base compartida, o este navegador si no hay ---------- */
  const COLS = ['decisiones', 'bmat', 'importados', 'manuales', 'avisosEstado', 'ajustes'];
  const LS = 'monitor_scd_2'; S.ajustes = {};
  const local = () => { try { localStorage.setItem(LS, JSON.stringify(Object.fromEntries(COLS.map(k => [k, S[k]])))); return true; } catch { return false; } };
  async function guarda(col, id, dato) {
    if (dato) S[col][id] = dato; else delete S[col][id]; aplica();
    if (!local()) toast('Este navegador no permite guardar. Descarga un respaldo antes de salir.');
  }
  function aplica() { S.prioridad = S.ajustes.prioridad?.lista || ['MX', 'ES', 'AR']; S.rehacer(); pintaTodo(); }
  try { const g = JSON.parse(localStorage.getItem(LS) || 'null'); if (g) for (const k of COLS) if (g[k]) S[k] = g[k]; } catch { }
  async function descarga(nombre, blob) { const u = URL.createObjectURL(blob), a = h('a', { href: u, download: nombre }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
  const edad = Motor.dias(estado.corridas[0].f, hoy); if (edad > 10) { $('viejo').textContent = `Los datos llevan ${edad} días sin actualizarse. Lo que ves es correcto hasta el ${fecha(estado.corridas[0].f)}. Avisa a quien administra el sitio.`; $('viejo').hidden = false; }

  /* ---------- piezas ---------- */
  const flecha = (q) => { const a = q.w && S.porSem[q.w - 1].find(x => x.t === q.t && x.p === q.p); if (!a) return S.debutTema.get(q.t.i + '|' + q.p) === q.w ? h('span', { class: 'sube' }, ' nueva') : h('span', {}, ' vuelve'); const d = a.pos - q.pos; return d ? h('span', { class: d > 0 ? 'sube' : 'baja' }, d > 0 ? ' ▲' + d : ' ▼' + -d) : ''; };
  const chip = q => h('span', { class: 'chip' }, S.nomPais(q.p) + ' ', h('b', {}, '#' + q.pos), flecha(q));
  const delta = (a, b, txt) => { if (b == null) return 'sin dato ' + txt; const d = a - b; return d ? `${d > 0 ? '+' : '−'}${num(Math.abs(d))} ${txt}` : 'igual ' + txt; };
  const vacio = t => h('p', { class: 'vacio' }, t);
  const abre = (tipo, id) => () => ficha(tipo, id);
  const opts = (sel, L, v) => { const k = v ?? sel.value; sel.replaceChildren(...L.map(([a, b]) => h('option', { value: a }, b))); if (L.some(x => String(x[0]) === String(k))) sel.value = k; };
  const paisesLista = () => Object.keys(S.pais).filter(c => c && c !== 'CL').concat(S.pais.PR ? [] : ['PR']).map(c => [c, S.nomPais(c)]).sort((a, b) => a[1].localeCompare(b[1], 'es'));

  /* ---------- resumen ---------- */
  function resumen() {
    const pts = S.porSem[sem], r = S.resumen(pts), an = sem ? S.resumen(S.porSem[sem - 1]) : null, iy = S.haceUnAno(sem), ay = iy == null ? null : S.resumen(S.porSem[iy]);
    $('titular').textContent = S.titular(sem);
    let b = `Semana al ${fecha(S.semanas[sem])}. `;
    if (r.mejor) b += `La mejor posición es de "${r.mejor.t.t}", #${r.mejor.pos} en ${S.nomPais(r.mejor.p)}. `;
    if (ay && ay.pres) { const d = Math.round((r.pres / ay.pres - 1) * 100); b += d ? `Hay ${Math.abs(d)}% ${d < 0 ? 'menos' : 'más'} presencia que en la misma semana del año anterior` + '.' + (S.navidad(sem) && d < 0 ? ' Ambas semanas compiten con los villancicos, así que la Navidad por sí sola no explica la baja.' : '') : 'La presencia es igual a la del año anterior.'; }
    $('bajada').textContent = b;
    const c = (n, k, f) => h('div', {}, h('dt', {}, n), h('dd', {}, num(r[k]), h('small', {}, an ? delta(r[k], an[k], 'que la semana anterior') : ''), h('small', {}, delta(r[k], ay?.[k], 'que hace un año'))));
    $('cifras').replaceChildren(c('Países', 'paises'), c('Canciones', 'temas'), c('Artistas', 'artistas'), c('Presencias', 'pres'));
    const pp = S.porPais(pts), val = Object.fromEntries(pp.map(x => [x.p, x.temas]));
    G.mapa($('mapa'), MAPA, { val, clic: p => ficha('pais', p), info: p => { const x = pp.find(y => y.p === p); return x ? [S.nomPais(p), [plural(x.temas, 'canción', 'canciones') + ' en el Top 200', ...[...x.pts].sort((a, b) => a.pos - b.pos).slice(0, 4).map(q => `#${q.pos} ${q.t.t}, ${S.nombres(q.t.act)}`)]] : [S.nomPais(p), ['Sin canciones esta semana']]; } });
    $('semana').value = sem; $('semTxt').textContent = fecha(S.semanas[sem]); $('semSig').disabled = sem === S.ult;
    const L = S.porTema(pts);
    $('canciones').replaceChildren(...(L.length ? L.slice(0, 12).map(g => h('button', { class: 'fila canc', onclick: abre('tema', g.t.i) }, h('span', {}, h('b', { class: 't' }, g.t.t), h('span', { class: 's' }, g.t.a)), h('span', { class: 'chips' }, g.pts.slice(0, 8).map(chip), g.pts.length > 8 ? h('span', { class: 'chip' }, `y ${g.pts.length - 8} más`) : null))) : [vacio('Ninguna canción chilena en el Top 200 de otro país esta semana.')]));
  }
  function anual() {
    const y = S.semanas[S.ult].slice(0, 4), y0 = String(y - 1), A = S.periodo(y), B = S.periodo(y0), sem52 = Array.from({ length: 53 }, (_, i) => i);
    const serie = p => { const v = sem52.map(() => null); p.ws.forEach(w => { const n = Math.floor((Date.parse(S.semanas[w]) - Date.parse(p.cl + '-01-01')) / 6048e5); if (n < 53) v[n] = S.porSem[w].length; }); return v; };
    const a = serie(A), b2 = serie(B), d = Math.round((A.prom / B.prom - 1) * 100);
    $('hAnual').textContent = d === 0 ? `${y} cierra al mismo nivel que ${y0}` : `${y} va ${Math.abs(d)}% ${d > 0 ? 'sobre' : 'bajo'} ${y0} en presencia promedio`;
    $('pAnual').textContent = `Presencias por semana: cuántas veces aparece una canción chilena en el Top 200 de un país. Promedio ${y}: ${num(Math.round(A.prom))}. Promedio ${y0}: ${num(Math.round(B.prom))}.`;
    G.linea($('lineaAnual'), { series: [{ n: y, v: a, foco: true }, { n: y0, v: b2 }], x: sem52, marcas: Motor.MES.map((m, i) => [Math.floor((Date.UTC(+y, i, 1) - Date.UTC(+y, 0, 1)) / 6048e5), m]), info: i => [`Semana ${i + 1} del año`, [a[i] == null ? null : `${y}: ${a[i]} presencias`, b2[i] == null ? null : `${y0}: ${b2[i]} presencias`].filter(Boolean)] });
  }
  function radioTop() {
    const m = new Map(); for (const r of S.radioSegura()) { const k = [Motor.claveTema(r.t), r.p, r.w, r.fu].join('|'); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
    const L = [...m.values()].slice(0, 8), cob = Object.entries(S.radioAuto.cobertura).sort().at(-1);
    $('radioTop').replaceChildren(...L.map(v => { const r = v[0], ks = r.k.filter(x => x[1] && S.cuenta(x[0])).map(x => x[0]); return h('div', { class: 'fila canc' }, h('span', {}, h('button', { class: 'enl', onclick: abre('artista', ks[0]) }, h('b', { class: 't' }, r.t)), h('span', { class: 's' }, r.a)), h('span', {}, h('b', {}, S.nomPais(r.p)), h('span', { class: 'chips' }, v.map(x => h('span', { class: 'chip' }, `${x.f}${x.m ? ', ' + x.m.toLowerCase() : ''} `, h('b', {}, '#' + x.pos)))), h('span', { class: 's' }, `${r.fu}, semana al ${fecha(r.w)}`))); }), ...(L.length ? [] : [vacio('Sin artistas chilenos en los rankings de radio revisados.')]), h('p', { class: 'nota' }, cob ? `monitorLATINO: ${cob[1]} rankings Top 10 de 19 países revisados en la semana al ${fecha(cob[0])}.` : ''));
  }
  /* ---------- avisos ---------- */
  let filtroAv = 'pendiente';
  const avisoN = (a, corto) => h('article', { class: 'aviso' }, h('span', { class: 'tp' }, a.tipo, h('em', {}, a.pri ? ' · mercado prioritario' : '')), h('h3', {}, a.titulo), h('p', {}, a.det), corto ? null : h('p', { class: 'q' }, a.que), corto ? null : h('div', { class: 'ac' },
    a.est === 'pendiente' ? [h('button', { class: 'b ch', onclick: () => marca(a, 'gestionado') }, 'Marcar gestionado'), h('button', { class: 'b ch', onclick: () => marca(a, 'descartado') }, 'Descartar')] : h('button', { class: 'b ch', onclick: () => marca(a, null) }, 'Volver a pendiente'),
    h('button', { class: 'b ch', onclick: () => copia(a) }, 'Copiar texto'), a.t ? h('button', { class: 'b ch', onclick: abre('tema', a.t.i) }, 'Ver canción') : null, https(a.url) ? h('a', { class: 'b ch', href: a.url, target: '_blank', rel: 'noopener', style: 'display:inline-flex;align-items:center;text-decoration:none' }, 'Ver fuente') : null));
  const marca = (a, e) => { guarda('avisosEstado', a.id, e ? { e, f: hoy, titulo: a.titulo } : null); toast(e ? 'Aviso ' + e : 'Aviso de vuelta en pendientes'); };
  const copia = async a => { const t = `${a.titulo}.\n${a.det}\n${a.que}${a.url ? '\nFuente: ' + a.url : ''}`; try { await navigator.clipboard.writeText(t); toast('Texto copiado'); } catch { toast('El navegador no permitió copiar'); } };
  function avisos() {
    const L = S.avisos(hoy), n = k => L.filter(a => a.est === k).length, P = L.filter(a => a.est === 'pendiente');
    $('nAvisos').textContent = P.length; $('nAvisos').hidden = !P.length;
    $('avisosTop').replaceChildren(...(P.length ? P.slice(0, 5).map(a => avisoN(a, true)) : [vacio('Todo gestionado por ahora.')]));
    $('avTabs').replaceChildren(...[['pendiente', 'Pendientes'], ['gestionado', 'Gestionados'], ['descartado', 'Descartados']].map(([k, t]) => h('button', { class: 'b', 'aria-pressed': String(filtroAv === k), onclick: () => { filtroAv = k; avisos(); } }, `${t} (${n(k)})`)));
    const V = L.filter(a => a.est === filtroAv); $('avLista').replaceChildren(...(V.length ? V.map(a => avisoN(a)) : [vacio('No hay avisos en esta lista.')]));
  }
  /* ---------- evolución ---------- */
  const f = {};
  function evolucion() {
    f.pais = $('ePais').value || undefined; f.art = $('eArt').value || undefined;
    const pts = S.filtra(f), q = [f.art && S.artista(f.art)?.n, f.pais && S.nomPais(f.pais)].filter(Boolean).join(' en ');
    $('hCal').textContent = q ? `Presencia de ${q} mes a mes` : 'Presencia mes a mes desde 2016';
    const m = {}, sm = {}; S.semanas.forEach(s => { const k = s.slice(0, 7); sm[k] = (sm[k] || 0) + 1; }); pts.forEach(p => { const k = S.semanas[p.w].slice(0, 7); m[k] = (m[k] || 0) + 1; });
    const anos = S.periodos(4), v = k => sm[k] ? (m[k] || 0) / sm[k] : null, mx = Math.max(1, ...Object.keys(m).map(v));
    $('calor').replaceChildren(h('table', { class: 'calor' }, h('thead', {}, h('tr', {}, h('th', {}), Motor.MES.map(x => h('th', {}, x)), h('th', {}, 'Año'))), h('tbody', {}, anos.map(a => h('tr', {}, h('th', {}, a), Motor.MES.map((_, i) => { const k = a + '-' + String(i + 1).padStart(2, 0), x = v(k); if (x == null) return h('td', {}); const p = x / mx, b = h('button', { 'aria-label': `${fecha(k)}: ${x.toFixed(1)}`, onclick: () => { $('cModo').value = '7'; llenaPer(); $('cB').value = k; const ant = (a - 1) + k.slice(4); if (sm[ant]) $('cA').value = ant; compara(); $('cFrase').scrollIntoView({ behavior: 'smooth', block: 'center' }); } }, x ? (x < 10 ? x.toFixed(1).replace('.0', '').replace('.', ',') : Math.round(x)) : '0'); b.style.background = `color-mix(in srgb,var(--marca) ${Math.round(6 + p * 94)}%,var(--sup))`; b.style.color = p > .5 ? '#fff' : 'var(--tx)'; return h('td', {}, b); }), h('th', {}, num(Math.round(S.periodo(a, f).prom))))))));
    compara();
  }
  function llenaPer() { const n = +$('cModo').value, L = S.periodos(n).reverse().map(k => [k, fecha(k).replace(/^(\d{4}) undefined$/, '$1')]).map(([k, t]) => [k, n === 4 ? k : t]); opts($('cA'), L); opts($('cB'), L); }
  function porDefecto() { const n = +$('cModo').value, L = S.periodos(n).reverse(); $('cB').value = L[0]; const a = n === 4 ? String(L[0] - 1) : (L[0].slice(0, 4) - 1) + L[0].slice(4); $('cA').value = L.includes(a) ? a : L[1]; }
  function compara() {
    const a = S.periodo($('cA').value, f), b = S.periodo($('cB').value, f), nom = p => p.cl.length === 4 ? p.cl : fecha(p.cl); const d = a.prom ? Math.round((b.prom / a.prom - 1) * 100) : null;
    const D = (fn) => { const x = new Map(); for (const g of fn(b.pts)) x.set(g.p || g.k, [g.p ? S.nomPais(g.p) : g.n, g.pres / b.sem]); for (const g of fn(a.pts)) { const k = g.p || g.k, y = x.get(k) || [g.p ? S.nomPais(g.p) : g.n, 0]; y[1] -= g.pres / a.sem; x.set(k, y); } return [...x.values()].filter(z => Math.abs(z[1]) >= .05).sort((p, q) => Math.abs(q[1]) - Math.abs(p[1])).slice(0, 10).sort((p, q) => q[1] - p[1]); };
    const dp = D(S.porPais), da = D(S.porArtista);
    $('cFrase').textContent = d == null ? `Sin presencia en ${nom(a)} para comparar.` : `${nom(b)} tuvo ${d === 0 ? 'la misma presencia que' : `${Math.abs(d)}% ${d > 0 ? 'más' : 'menos'} presencia semanal que`} ${nom(a)}.` + (dp[0]?.[1] > 0 ? ` Lo que más creció: ${dp[0][0]}.` : '') + (dp.at(-1)?.[1] < 0 ? ` Lo que más cayó: ${dp.at(-1)[0]}.` : '');
    const fila = (n, x, y, dec) => h('tr', {}, h('td', {}, n), ...[x, y].map(z => h('td', { class: 'n' }, z == null ? 'sin dato' : dec ? z.toFixed(1).replace('.', ',') : num(z))), h('td', { class: 'n ' + (y > x ? 'sube' : y < x ? 'baja' : '') }, x == null || y == null ? '' : (y > x ? '+' : '') + (dec ? (y - x).toFixed(1).replace('.', ',') : num(y - x))));
    $('cTabla').replaceChildren(h('table', { class: 'tabla' }, h('thead', {}, h('tr', {}, h('th', {}), h('th', { class: 'n' }, nom(a)), h('th', { class: 'n' }, nom(b)), h('th', { class: 'n' }, 'Cambio'))), h('tbody', {}, fila('Presencias por semana', a.prom, b.prom, 1), fila('Países', a.paises, b.paises), fila('Canciones', a.temas, b.temas), fila('Artistas', a.artistas, b.artistas), h('tr', {}, h('td', {}, 'Mejor posición'), ...[a, b].map(z => h('td', { class: 'n' }, z.mejor ? `#${z.mejor.pos} ${S.nomPais(z.mejor.p)}` : 'sin dato')), h('td', {})), fila('Semanas con datos', a.sem, b.sem))));
    const u = x => Math.abs(x) < 10 ? x.toFixed(1).replace('.', ',') : Math.round(x); G.divergente($('cPais'), dp, u); G.divergente($('cArt'), da, u);
  }
  /* ---------- artistas y países ---------- */
  function listaArt() {
    const ah = new Map(S.porArtista(S.porSem[S.ult]).map(x => [x.k, x])), y = S.semanas[S.ult].slice(0, 4), an = new Map(S.porArtista(S.periodo(y).pts).map(x => [x.k, x])), T = S.porArtista(S.P), q = Motor.clave($('aBusca').value), o = $('aOrden').value;
    const v = { ahora: x => -(ah.get(x.k)?.pres || 0) * 1e6 - x.pres, ano: x => -(an.get(x.k)?.pres || 0) * 1e6 - x.pres, total: x => -x.pres, pico: x => x.mejor.pos }[o];
    const L = T.filter(x => !q || Motor.clave(x.n).includes(q)).sort((a, b) => v(a) - v(b));
    $('aLista').replaceChildren(L.length ? h('table', { class: 'tabla' }, h('thead', {}, h('tr', {}, h('th', {}, 'Artista'), h('th', { class: 'n' }, 'Países hoy'), h('th', { class: 'n' }, 'Países en ' + y), h('th', { class: 'n opc' }, 'Canciones, histórico'), h('th', {}, 'Mejor posición'))), h('tbody', {}, L.map(x => h('tr', { 'data-ir': 1, onclick: abre('artista', x.k) }, h('td', {}, h('button', { class: 'l' }, x.n)), h('td', { class: 'n' }, num(ah.get(x.k)?.paises || 0)), h('td', { class: 'n' }, num(an.get(x.k)?.paises || 0)), h('td', { class: 'n opc' }, num(x.temas)), h('td', {}, `#${x.mejor.pos} ${S.nomPais(x.mejor.p)}`))))) : vacio('Ningún artista con ese nombre ha entrado al Top 200 de otro país.'));
  }
  function listaPais() {
    const ah = new Map(S.porPais(S.porSem[S.ult]).map(x => [x.p, x])), y = S.semanas[S.ult].slice(0, 4), an = new Map(S.porPais(S.periodo(y).pts).map(x => [x.p, x])), pri = p => S.prioridad.includes(p);
    const L = S.porPais(S.P).sort((a, b) => pri(b.p) - pri(a.p) || (ah.get(b.p)?.pres || 0) - (ah.get(a.p)?.pres || 0) || (an.get(b.p)?.pres || 0) - (an.get(a.p)?.pres || 0) || b.pres - a.pres);
    $('pLista').replaceChildren(h('table', { class: 'tabla' }, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'País'), h('th', { class: 'n' }, 'Canciones hoy'), h('th', { class: 'n' }, 'Canciones en ' + y), h('th', { class: 'n opc' }, 'Artistas en ' + y), h('th', { class: 'opc' }, 'Mejor posición histórica'))), h('tbody', {}, L.map(x => h('tr', { 'data-ir': 1, onclick: abre('pais', x.p) }, h('td', {}, h('button', { class: 'estrella', 'aria-pressed': String(pri(x.p)), 'aria-label': 'Mercado prioritario: ' + S.nomPais(x.p), onclick: e => { e.stopPropagation(); guarda('ajustes', 'prioridad', { lista: pri(x.p) ? S.prioridad.filter(z => z !== x.p) : [...S.prioridad, x.p] }); } }, pri(x.p) ? '★' : '☆')), h('td', {}, h('button', { class: 'l' }, S.nomPais(x.p))), h('td', { class: 'n' }, num(ah.get(x.p)?.temas || 0)), h('td', { class: 'n' }, num(an.get(x.p)?.temas || 0)), h('td', { class: 'n opc' }, num(an.get(x.p)?.artistas || 0)), h('td', { class: 'opc' }, `#${x.mejor.pos} ${x.mejor.t.t}`))))));
  }
  /* ---------- fichas ---------- */
  const curva = (pts, inv) => { const el = h('div', { class: 'graf' }), a = Math.max(0, Math.min(...pts.map(p => p.w))), x = []; for (let w = Math.max(a, S.ult - 259); w <= S.ult; w++) x.push(w); const v = x.map(w => { const q = pts.filter(p => p.w === w); return inv ? (q.length ? Math.min(...q.map(p => p.pos)) : null) : q.length; }); const mk = []; let y = ''; x.forEach((w, i) => { const s = S.semanas[w].slice(0, 4); if (s !== y) { y = s; mk.push([i, s]); } }); setTimeout(() => G.linea(el, { series: [{ n: inv ? 'Posición' : 'Presencias', v, foco: true }], x, marcas: mk, inv, alto: 200, info: i => ['Semana al ' + fecha(S.semanas[x[i]]), [v[i] == null ? 'Fuera del Top 200' : inv ? '#' + v[i] : plural(v[i], 'presencia', 'presencias')]] })); return el; };
  const dt = L => h('div', { class: 'dt' }, L.map(([a, b]) => h('div', {}, h('b', {}, b), a)));
  const tabP = (cab, filas) => h('table', { class: 'tabla' }, h('thead', {}, h('tr', {}, cab.map((c, i) => h('th', { class: i ? 'n' : '' }, c)))), h('tbody', {}, filas));
  function ficha(tipo, id) {
    const C = []; const y = S.semanas[S.ult].slice(0, 4);
    if (tipo === 'artista') {
      const a = S.artista(id), P = S.filtra({ art: id }), r = S.resumen(P), ah = S.resumen(P.filter(p => p.w === S.ult)); if (!a) return;
      C.push(h('div', {}, h('h2', {}, a.n), h('p', { class: 'sello' }, a.d ? a.d[0].toUpperCase() + a.d.slice(1) + '. ' : '', a.cit?.includes(',') ? 'Doble nacionalidad (' + a.cit.replace(/,/g, ', ') + '). ' : '', a.deEquipo ? 'Confirmado por el equipo el ' + fecha(a.deEquipo) + '.' : a.fu ? ['Nacionalidad según ', enlace(a.url, a.fu), '.'] : '')));
      if (P.length) {
        C.push(dt([['países esta semana', num(ah.paises)], ['países en su historia', num(r.paises)], [`mejor posición, ${S.nomPais(r.mejor.p)}`, '#' + r.mejor.pos]]), h('div', {}, h('h3', {}, 'Presencia por semana'), curva(P)));
        const pp = S.porPais(P).sort((m, n) => n.pres - m.pres); C.push(h('div', {}, h('h3', {}, 'Países'), tabP(['País', 'Semanas', 'Mejor', 'Entró en'], pp.slice(0, 20).map(x => h('tr', {}, h('td', {}, h('button', { class: 'l', onclick: abre('pais', x.p) }, S.nomPais(x.p))), h('td', { class: 'n' }, num(new Set(x.pts.map(p => p.w)).size)), h('td', { class: 'n' }, '#' + x.mejor.pos), h('td', { class: 'n' }, fecha(S.semanas[S.debutArt.get(id + '|' + x.p)].slice(0, 7))))))));
        C.push(h('div', {}, h('h3', {}, 'Canciones'), tabP(['Canción', 'Países', 'Mejor'], S.porTema(P).slice(0, 25).map(x => h('tr', {}, h('td', {}, h('button', { class: 'l', onclick: abre('tema', x.t.i) }, x.t.t)), h('td', { class: 'n' }, x.paises), h('td', { class: 'n' }, '#' + x.mejor.pos))))));
      } else C.push(h('p', {}, 'Aún no ha entrado al Top 200 semanal de otro país.'));
      const R = S.radioSegura().filter(q => q.k.some(k => k[0] === id)), K = S.conciertos().filter(c => c.k === id || Motor.clave(c.artista) === Motor.clave(a.n));
      if (R.length) C.push(h('div', {}, h('h3', {}, 'Radio'), R.slice(0, 12).map(q => h('p', { class: 'fila' }, `${S.nomPais(q.p)}, ${q.f}: #${q.pos} con "${q.t}". ${q.fu}, ${fecha(q.w)}`))));
      if (K.length) C.push(h('div', {}, h('h3', {}, 'Conciertos'), K.map(c => h('p', { class: 'fila' }, `${fecha(c.fecha)}, ${c.ciudad}, ${S.nomPais(c.pais)}. ${c.recinto || ''}`))));
      C.push(h('div', {}, h('button', { class: 'b ch', onclick: () => { guarda('decisiones', idA(id), { k: id, n: a.n, e: 'no', f: hoy, nota: 'Excluido por el equipo' }); $('ficha').close(); toast(a.n + ' ya no se cuenta como chileno'); } }, 'No contar como artista chileno')));
    } else if (tipo === 'pais') {
      const P = S.filtra({ pais: id }), r = S.resumen(P), ah = S.porSem[S.ult].filter(p => p.p === id).sort((a, b) => a.pos - b.pos), so = Motor.SOCIEDAD[id];
      C.push(h('div', {}, h('h2', {}, S.nomPais(id)), h('p', { class: 'sello' }, so ? `Sociedad de autores de referencia: ${so}` : '')), dt([['canciones esta semana', num(ah.length)], [`canciones en ${y}`, num(S.periodo(y, { pais: id }).temas)], ['mejor posición histórica', r.mejor ? '#' + r.mejor.pos : 'sin dato']]));
      C.push(h('div', {}, h('h3', {}, 'Esta semana'), ah.length ? ah.map(q => h('button', { class: 'fila', onclick: abre('tema', q.t.i) }, h('span', {}, h('b', { class: 't' }, `#${q.pos} ${q.t.t}`), flecha(q), h('span', { class: 's' }, q.t.a)))) : vacio('Sin canciones chilenas en el Top 200.')));
      if (P.length) { const e = h('div'); C.push(h('div', {}, h('h3', {}, 'Presencias por semana'), curva(P)), h('div', {}, h('h3', {}, `Artistas con más presencia en ${y}`), e)); G.barras(e, S.porArtista(S.periodo(y, { pais: id }).pts).slice(0, 10).map(x => [x.n, x.pres, abre('artista', x.k)])); }
      const R = S.radioSegura().filter(q => q.p === id); if (R.length) C.push(h('div', {}, h('h3', {}, 'Radio'), R.slice(0, 12).map(q => h('p', { class: 'fila' }, `#${q.pos} en ${q.f}: "${q.t}", ${q.a}. ${q.fu}, ${fecha(q.w)}`))));
    } else {
      const t = S.T[id], P = S.filtra({ tema: id }), pp = S.porPais(P).map(x => ({ ...x, ah: x.pts.find(p => p.w === S.ult) })).sort((a, b) => (b.ah ? 1 : 0) - (a.ah ? 1 : 0) || (a.ah?.pos || 0) - (b.ah?.pos || 0) || a.mejor.pos - b.mejor.pos), g = h('div'), sel = h('select', { onchange: () => g.replaceChildren(curva(P.filter(p => p.p === sel.value), true)), 'aria-label': 'País' }, pp.map(x => h('option', { value: x.p }, S.nomPais(x.p)))); if (!pp.length) return;
      g.append(curva(P.filter(p => p.p === pp[0].p), true));
      C.push(h('div', {}, h('h2', {}, t.t), h('p', { class: 'sello' }, t.a), h('p', { class: 'chips', style: 'margin-top:10px' }, t.act.map(k => h('button', { class: 'b ch', onclick: abre('artista', k) }, S.artista(k).n)))), dt([['países esta semana', num(pp.filter(x => x.ah).length)], ['países en total', num(pp.length)], ['streams en Top 200 fuera de Chile', num(Math.round(P.reduce((a, p) => a + p.st, 0) / 1000)) + ' M']]), h('div', {}, h('div', { class: 'cab' }, h('h3', {}, 'Posición semana a semana'), sel), g), h('div', {}, h('h3', {}, 'Países'), tabP(['País', 'Hoy', 'Mejor', 'Semanas'], pp.map(x => h('tr', {}, h('td', {}, h('button', { class: 'l', onclick: abre('pais', x.p) }, S.nomPais(x.p))), h('td', { class: 'n' }, x.ah ? '#' + x.ah.pos : 'fuera'), h('td', { class: 'n' }, '#' + x.mejor.pos), h('td', { class: 'n' }, num(x.pres)))))), h('p', { class: 'sello' }, enlace('https://kworb.net/spotify/track/' + t.id + '.html', 'Ver la fuente en Kworb')));
    }
    $('fichaC').replaceChildren(...C); const d = $('ficha'); if (!d.open) d.showModal(); d.scrollTop = 0;
  }
  const idA = k => String(k).normalize('NFD').replace(/[^\w-]/g, '_').slice(0, 100);
  /* ---------- conciertos ---------- */
  function conciertos() {
    const L = S.conciertos().filter(c => c.fecha >= hoy), pa = new Set(L.map(c => c.pais)).size; $('hConc').textContent = L.length ? `${plural(L.length, 'concierto', 'conciertos')} por venir en ${plural(pa, 'país', 'países')}` : 'Sin conciertos por venir registrados';
    const rv = S.concRev || []; $('pConc').textContent = `Última búsqueda: ${fecha(S.concAct)}. Con dos fuentes independientes se marca confirmado; con una, conviene verificar antes de notificar.${concModo === 'ticketmaster' ? ' Ticketmaster cubre sobre todo Norteamérica, Europa y Oceanía: los de Sudamérica conviene agregarlos abajo.' : ' Los que falten se agregan abajo.'}`;
    let m = ''; const out = []; for (const c of L) { const k = c.fecha.slice(0, 7); if (k !== m) { m = k; out.push(h('h2', { style: 'margin:22px 0 8px' }, fecha(k))); } const n = (c.fuentes || []).length; out.push(h('div', { class: 'fila canc' }, h('span', {}, h('b', { class: 't' }, `${+c.fecha.slice(8)} · ${c.artista}`), h('span', { class: 's' }, `${c.ciudad}, ${S.nomPais(c.pais)}. ${c.recinto || ''}`)), h('span', {}, h('b', { class: n > 1 ? 'sube' : '' }, n > 1 ? 'Confirmado' : 'Una fuente'), h('span', { class: 's' }, 'Según ', enlace(c.url, (c.fuentes || []).join(' y ') || 'registro manual'), Motor.SOCIEDAD[c.pais] ? `. Avisar a ${Motor.SOCIEDAD[c.pais]}` : '', c.manual ? [' ', h('button', { class: 'b ch', onclick: () => guarda('manuales', c.idm, null) }, 'Quitar')] : null)))); }
    $('cLista').replaceChildren(...(out.length ? out : [vacio('Agrega uno abajo.')]));
  }
  /* ---------- datos ---------- */
  function datos() {
    const c = estado.corridas[0], B = Object.values(S.bmat), ub = B.map(x => x.semana).sort().at(-1), I = Object.values(S.importados), dd = (f) => { const n = Motor.dias(f, hoy); return n <= 0 ? 'hoy' : `hace ${plural(n, 'día', 'días')}`; };
    const F = [['Spotify, Top 200 semanal', 'Automático, miércoles y sábado', `Al ${fecha(S.semanas[S.ult])}. ${num(S.P.length)} posiciones en ${S.porPais(S.P).length} países. Vía Kworb.`], ['Radio, monitorLATINO', 'Automático, miércoles y sábado', `Al ${fecha(c.radio)}. Top 10 público por país y formato.`], ['Maestro de artistas chilenos', 'Automático, miércoles y sábado', `${num([...S.A.values()].filter(a => a.e === 'si').length)} artistas con nacionalidad respaldada por Wikidata, MusicBrainz u otra fuente enlazada.`], ['Conciertos', concModo === 'ticketmaster' ? 'Automático, vía Ticketmaster' : 'Lista revisada a mano', `Revisado ${dd(S.concAct)}. Cada concierto enlaza su fuente.`], ['Radio, BMAT', 'Se cargan los PDF', B.length ? `${plural(B.length, 'ranking', 'rankings')}, última semana ${fecha(ub)} (${dd(ub)}).` : 'Sin cargas.'], ['Billboard, PROMUSICAE, Soundcharts', 'Se importan', I.length ? plural(I.length, 'ranking cargado', 'rankings cargados') : 'No permiten lectura automática. Pega la lista o carga el Excel.']];
    $('fuentes').replaceChildren(...F.map(([a, b, d]) => h('div', { class: 'fuente' }, h('b', {}, a), h('span', {}, b), h('span', {}, d))), h('p', { class: 'nota' }, `Última actualización: ${fecha(c.f)}. ` + (c.avisos || []).join('. ')));
    const usados = k => S.T.filter(t => t.ks.includes(k) && !t.act.length), pend = [...S.A.values()].filter(a => a.e === 'pendiente' && (a.u || a.deEquipo)), duda = new Map(); S.radioDuda().forEach(r => r.k.forEach(([k]) => { const x = k + '|' + Motor.claveTema(r.t); if (S.cuenta(k) && !duda.has(x)) duda.set(x, { r, k }); }));
    const n = pend.length + duda.size; $('nDatos').textContent = n; $('nDatos').hidden = !n; $('secRev').hidden = !n; $('hRev').textContent = `${plural(n, 'caso', 'casos')} por revisar`;
    const dec = (a, e) => { guarda('decisiones', idA(a.k), { k: a.k, n: a.n, e, f: hoy }); toast(e === 'si' ? `${a.n} se cuenta como chileno` : `${a.n} no se cuenta`); };
    $('revision').replaceChildren(...pend.map(a => { const t = usados(a.k), ps = new Set(t.flatMap(x => Object.keys(x.R).filter(p => p !== 'CL' && p !== 'Global'))); return h('article', { class: 'aviso' }, h('h3', {}, `¿${a.n} se cuenta como artista chileno?`), h('p', {}, `${a.mo || 'Falta una fuente de nacionalidad.'} ${t.length ? `Sumaría ${plural(t.length, 'canción', 'canciones')} en ${plural(ps.size, 'país', 'países')}.` : 'No cambia los totales: sus canciones ya cuentan por otro artista chileno.'}`), h('div', { class: 'ac' }, h('button', { class: 'b ch', onclick: () => dec(a, 'si') }, 'Sí, contar'), h('button', { class: 'b ch', onclick: () => dec(a, 'no') }, 'No contar'))); }),
      ...[...duda.values()].map(({ r, k }) => { const a = S.artista(k); return h('article', { class: 'aviso' }, h('h3', {}, `"${r.t}" en la radio de ${S.nomPais(r.p)}: ¿es ${a.n}, ${a.d || 'el artista chileno'}?`), h('p', {}, `El ranking dice "${r.a}". El nombre coincide, pero la canción no está en su catálogo conocido: puede ser otro artista con el mismo nombre.`), h('div', { class: 'ac' }, h('button', { class: 'b ch', onclick: () => dec(a, 'si') }, 'Sí, es él'), h('button', { class: 'b ch', onclick: () => dec(a, 'no') }, 'Es otro'), r.url ? h('a', { class: 'b ch', href: r.url, target: '_blank', rel: 'noopener', style: 'display:inline-flex;align-items:center;text-decoration:none' }, 'Ver ranking') : null)); }));
    const inv = new Map(); [...Object.entries(S.bmat).map(x => ['bmat', ...x]), ...Object.entries(S.importados).map(x => ['importados', ...x])].forEach(([col, id, x]) => { const k = (x.fuente || 'BMAT') + '|' + x.pais; if (!inv.has(k)) inv.set(k, []); inv.get(k).push([col, id, x]); });
    $('inventario').replaceChildren(h('h3', {}, 'Cargado hasta ahora'), ...(inv.size ? [...inv].map(([k, v]) => { const [fu, p] = k.split('|'), s = [...new Set(v.map(x => x[2].semana))].sort(); return h('div', { class: 'fila' }, h('b', { class: 't' }, `${fu}, ${p === 'GL' ? 'Global' : S.nomPais(p)}`), h('span', { class: 's' }, `${plural(s.length, 'semana', 'semanas')}, ${plural(v.length, 'ranking', 'rankings')}. Última: ${fecha(s.at(-1))}. `), h('button', { class: 'b ch', style: 'justify-self:start', onclick: async () => { const d = v.filter(x => x[2].semana === s.at(-1)); for (const x of d) await guarda(x[0], x[1], null); toast('Quitada la última semana'); } }, 'Quitar última semana')); }) : [vacio('Nada todavía.')]));
    $('metodo').replaceChildren(h('dl', {}, [['Presencia', 'Una canción con al menos un artista chileno, en el Top 200 semanal de Spotify de un país distinto de Chile. La misma canción en tres países son tres presencias. Chile y el ranking Global no se cuentan.'], ['Artista chileno', 'Nacionalidad chilena en Wikidata o MusicBrainz, o banda formada en Chile, o una fuente enlazada en su ficha. Se identifica por su ID de Spotify, no por el nombre. Los casos sin respaldo quedan por revisar y no suman.'], ['Comparar meses', 'Se usa el promedio por semana, porque hay meses con cuatro semanas y otros con cinco.'], ['Comparar años', 'Se compara con la misma semana del año anterior, para que la Navidad no distorsione.'], ['Radio', 'Estas fuentes solo traen nombres. Una coincidencia cuenta si la canción está en el catálogo conocido del artista o si el nombre es distintivo; si no, va a revisión.'], ['Artistas nuevos', 'Cada actualización revisa a quienes entran al Top 200 de la región. Si su país no figura en Wikidata ni en MusicBrainz y su mejor posición es en Chile, aparece como caso por revisar.'], ['Límites', 'El Top 200 no muestra escuchas bajo el puesto 200. monitorLATINO publica solo el Top 10 de cada formato. Los streams son los acumulados mientras la canción estuvo en el Top 200.']].flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)])));
  }
  /* ---------- carga ---------- */
  async function sube(files) {
    const log = $('cargaLog'), dice = (t, c) => log.prepend(h('p', { class: c || '' }, t));
    for (const a of files) {
      try {
        dice(`Leyendo ${a.name}…`); let L, col = 'importados';
        if (/\.pdf$/i.test(a.name)) { L = await Carga.pdf(a, S); col = 'bmat'; } else if (/\.xlsx$/i.test(a.name)) L = await Carga.xlsx(a, S); else if (/\.csv$/i.test(a.name)) L = Carga.tabla(Carga.csv(await a.text()), S, a.name); else if (/\.json$/i.test(a.name)) { await restaura(a); log.firstChild.remove(); continue; } else throw Error('usa PDF, Excel, CSV o el respaldo JSON');
        for (const c of L) await guarda(col, Carga.idDe(col === 'bmat' ? 'b' : Motor.clave(c.fuente).replace(/ /g, '_').slice(0, 24), c), c);
        const hall = L.flatMap(c => c.filas.filter(f => S.cruza(f.a, f.t).some(x => x[1])).map(f => `"${f.t}" #${f.pos} (${c.chart})`)), al = L.flatMap(c => c.alertas.map(x => `${c.chart}: ${x}`));
        log.firstChild.remove(); dice(`${a.name}: ${plural(L.length, 'ranking', 'rankings')} de ${[...new Set(L.map(c => S.nomPais(c.pais)))].join(', ')}, semana ${fecha(L[0].semana)}. ${hall.length ? 'Chilenos: ' + hall.join(', ') : 'Sin artistas chilenos'}.` + (al.length ? ' Atención: ' + al.join('; ') : ''));
      } catch (e) { log.firstChild?.remove(); dice(`${a.name}: no se cargó, ${e.message}`, 'baja'); }
    }
  }
  async function restaura(a) {
    const j = JSON.parse(await a.text()); let n = 0;
    if (j.monitor === 2) { for (const k of COLS) for (const [id, v] of Object.entries(j[k] || {})) { await guarda(k, id, v); n++; } }
    else if (j.charts) { // respaldo de la versión 1
      for (const c of Object.values(j.charts)) { const pais = Carga.codigo(c.country, S); if (!pais) continue; const x = { pais, chart: c.chart, semana: c.week, archivo: c.file || 'versión 1', alertas: [], filas: c.entries.map(e => ({ pos: e.pos, t: e.title, a: e.artistsRaw, prev: e.prev, sem: e.weeksOn, max: e.maxPos })) }; await guarda('bmat', Carga.idDe('b', x), x); n++; }
      for (const e of j.events || []) { const pais = Carga.codigo(e.country, S); if (pais && e.date) { await agrega({ artista: e.artist, fecha: e.date, ciudad: e.city, pais, recinto: e.venue, url: e.url }); n++; } }
      for (const x of j.artists || []) if (x.from === 'manual') { await guarda('decisiones', idA(Motor.clave(x.name)), { k: S.idx.get(Motor.clave(x.name)) || Motor.clave(x.name), n: x.name, al: x.aliases || [], e: 'si', f: hoy }); n++; }
    } else throw Error('no reconozco este respaldo');
    toast(`Respaldo restaurado: ${plural(n, 'elemento', 'elementos')}`);
  }
  const agrega = c => { const id = idA([c.artista, c.fecha, c.ciudad].join('-')); return guarda('manuales', id, { ...c, k: S.idx.get(Motor.clave(c.artista)) || '', fuentes: c.url ? [new URL(c.url).hostname.replace('www.', '')] : ['Registro manual'], url: c.url || '', manual: 1, idm: id }); };

  /* ---------- buscador ---------- */
  function busca() {
    const q = Motor.clave($('bTxt').value), L = []; if (q.length > 1) {
      for (const x of S.porArtista(S.P)) if (Motor.clave(x.n).includes(q)) L.push([x.n, 'Artista', 'artista', x.k]);
      for (const x of S.porPais(S.P)) if (Motor.clave(S.nomPais(x.p)).includes(q)) L.push([S.nomPais(x.p), 'País', 'pais', x.p]);
      for (const t of S.T) if (t.act.length && Motor.clave(t.t).includes(q)) L.push([t.t, t.a, 'tema', t.i]);
    }
    $('bRes').replaceChildren(...(L.length ? L.slice(0, 9).map(([a, b, t, id]) => h('button', { class: 'fila', onclick: () => { $('buscador').close(); ficha(t, id); } }, h('span', {}, h('b', { class: 't' }, a), h('span', { class: 's' }, b)))) : [h('p', { class: 'nota' }, q.length > 1 ? 'Sin resultados con presencia fuera de Chile.' : 'Escribe al menos dos letras.')]));
  }

  /* ---------- arranque ---------- */
  const V = ['resumen', 'evolucion', 'artistas', 'paises', 'conciertos', 'avisos', 'datos'], P = { resumen: () => { resumen(); anual(); radioTop(); }, evolucion, artistas: listaArt, paises: listaPais, conciertos, avisos, datos };
  let vista = 'resumen';
  function va() { const v = location.hash.slice(1); vista = V.includes(v) ? v : 'resumen'; for (const x of V) $('v-' + x).hidden = x !== vista; document.querySelectorAll('#nav a').forEach(a => a.getAttribute('href') === '#' + vista ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')); para(); P[vista](); scrollTo(0, 0); }
  function pintaTodo() { avisos(); datos(); if (vista !== 'avisos' && vista !== 'datos') P[vista](); }
  const ini = S.semanas.findIndex(s => s >= '2016-02-04'); $('semana').min = ini; $('semana').max = S.ult; $('semana').value = S.ult;
  const pon = w => { sem = Math.max(ini, Math.min(S.ult, w)); resumen(); };
  let reloj; const para = () => { clearInterval(reloj); reloj = null; $('semPlay').textContent = 'Ver evolución'; };
  $('semana').oninput = e => { para(); pon(+e.target.value); }; $('semAnt').onclick = () => { para(); pon(sem - 1); }; $('semSig').onclick = () => { para(); pon(sem + 1); };
  $('semPlay').onclick = () => { if (reloj) return para(); if (sem > S.ult - 4) sem = S.ult - 104; $('semPlay').textContent = 'Pausar'; reloj = setInterval(() => { if (sem >= S.ult) return para(); pon(sem + 1); }, 220); };
  G.escala($('escala'));
  const conP = S.porPais(S.P); opts($('ePais'), [['', 'Todos'], ...conP.map(x => [x.p, S.nomPais(x.p)]).sort((a, b) => a[1].localeCompare(b[1], 'es'))]); opts($('eArt'), [['', 'Todos'], ...S.porArtista(S.P).map(x => [x.k, x.n]).sort((a, b) => a[1].localeCompare(b[1], 'es'))]);
  llenaPer(); porDefecto(); $('ePais').onchange = $('eArt').onchange = evolucion; $('eLimpiar').onclick = () => { $('ePais').value = $('eArt').value = ''; evolucion(); }; $('cModo').onchange = () => { llenaPer(); porDefecto(); compara(); }; $('cA').onchange = $('cB').onchange = compara;
  $('aBusca').oninput = $('aOrden').onchange = listaArt;
  opts($('cnPais'), [['', 'Elegir'], ...paisesLista()]); opts($('pgPais'), [['', 'Elegir'], ['GL', 'Global'], ...paisesLista()]); $('dlArt').append(...[...S.A.values()].filter(a => a.u && a.e === 'si').map(a => h('option', { value: a.n })));
  $('fConc').onsubmit = async e => { e.preventDefault(); await agrega({ artista: $('cnArt').value.trim(), fecha: $('cnFecha').value, ciudad: $('cnCiudad').value.trim(), pais: $('cnPais').value, recinto: $('cnRec').value.trim(), url: $('cnUrl').value.trim() }); e.target.reset(); toast('Concierto agregado'); };
  $('fPega').onsubmit = async e => { e.preventDefault(); try { const filas = Carga.pegado($('pgTexto').value), c = { fuente: $('pgFuente').value.trim(), pais: $('pgPais').value, chart: $('pgFuente').value.trim(), semana: $('pgSemana').value, filas, archivo: 'pegado', alertas: Carga.revisa(filas) }; await guarda('importados', Carga.idDe('p', c), c); const n = filas.filter(x => S.cruza(x.a, x.t).some(k => k[1])).length; e.target.reset(); toast(`Lista cargada. ${plural(n, 'canción chilena', 'canciones chilenas')}`); } catch (x) { toast('No se cargó: ' + x.message); } };
  const zo = $('suelta'); zo.onclick = () => $('archivos').click(); zo.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('archivos').click(); } }; $('archivos').onclick = e => e.stopPropagation(); $('archivos').onchange = e => { sube([...e.target.files]); e.target.value = ''; };
  zo.ondragover = e => { e.preventDefault(); zo.classList.add('sobre'); }; zo.ondragleave = () => zo.classList.remove('sobre'); zo.ondrop = e => { e.preventDefault(); zo.classList.remove('sobre'); sube([...e.dataTransfer.files]); };
  $('btnRest').onclick = () => { $('archivos').click(); };
  $('btnResp').onclick = () => descarga(`Monitor_SCD_respaldo_${hoy}.json`, new Blob([JSON.stringify({ monitor: 2, ...Object.fromEntries(Object.keys(COLS).map(k => [k, S[k]])) })], { type: 'application/json' })).catch(e => toast('No se descargó: ' + e.message));
  $('btnBuscar').onclick = () => { $('bTxt').value = ''; busca(); $('buscador').showModal(); $('bTxt').focus(); }; $('bTxt').oninput = busca; $('bTxt').onkeydown = e => { if (e.key === 'Enter') $('bRes').querySelector('button')?.click(); if (e.key === 'Escape') { e.preventDefault(); $('buscador').close(); } };
  $('btnExportar').onclick = () => { $('exMsg').textContent = `La imagen usa la semana que estás viendo: ${fecha(S.semanas[sem])}.`; $('exportar').showModal(); };
  const exp = (id, fn) => $(id).onclick = async () => { $('exMsg').textContent = 'Preparando…'; try { const [n, b] = await fn(); await descarga(n, b); $('exMsg').textContent = 'Listo: ' + n; } catch (e) { $('exMsg').textContent = e?.code === 'declined' ? 'Descarga cancelada.' : 'No se pudo exportar: ' + (e?.message || e); } };
  const ctx = () => ({ S, sem, hoy, MAPA, estado }); exp('exXlsx', () => Exporta.excel(ctx())); exp('exPng', () => Exporta.png(ctx())); exp('exCsv', () => Exporta.csv(ctx()));
  document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-cierra]')) d.close(); }));
  addEventListener('hashchange', va); addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.querySelector('dialog[open]')) { e.preventDefault(); $('btnBuscar').click(); } });
  aplica(); va(); window.__listo = true;
})();

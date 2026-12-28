/* Motor del Monitor: datos, definiciones y cálculos. Sin interfaz, se prueba en Node.
   PRESENCIA = una canción de un artista chileno, en un país distinto de Chile, en el Top 200 semanal de Spotify. */
(function (raiz, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else raiz.Motor = f(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const HOGAR = 'CL';
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  // Sociedades de autores de referencia por país, para saber a quién escribir. Se confirma convenio antes de notificar.
  const SOCIEDAD = { AR: 'SADAIC', ES: 'SGAE', MX: 'SACM', PE: 'APDAYC', CO: 'SAYCO', UY: 'AGADU', PY: 'APA', BO: 'SOBODAYCOM', EC: 'SAYCE', VE: 'SACVEN', CR: 'ACAM', GT: 'AEI', SV: 'SACIM', HN: 'AACIMH', NI: 'NICAUTOR', PA: 'SPAC', DO: 'SGACEDOM', US: 'ASCAP, BMI o SESAC', BR: 'ECAD', FR: 'SACEM', BE: 'SABAM', SE: 'STIM', DE: 'GEMA', GB: 'PRS for Music', IT: 'SIAE', PT: 'SPA', CH: 'SUISA', NL: 'BUMA/STEMRA', AT: 'AKM', CA: 'SOCAN', NO: 'TONO', DK: 'KODA', FI: 'TEOSTO' };
  const iso = s => s.replace(/\//g, '-');
  const clave = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
  const claveTema = s => clave((s || '').replace(/\(.*?\)|\[.*?\]/g, ' ').split(/\s[-–]\s/)[0]);
  const partir = s => (' ' + s + ' ').replace(/\s+(?:feat\.?|ft\.?|featuring|with|and|x|y)\s+/gi, '|').split(/[|,&]/).map(x => x.trim()).filter(Boolean);
  const dias = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
  const fecha = f => { if (!f) return 'sin fecha'; const [a, m, d] = f.split('-'); return d ? `${+d} ${MES[m - 1]} ${a}` : `${MES[m - 1]} ${a}`; };
  const num = n => n == null ? '' : Number(n).toLocaleString('es-CL');
  const plural = (n, a, b) => `${num(n)} ${n === 1 ? a : b}`;

  function crear({ spotify, artistas, radio, conciertos, mapa }) {
    const S = {};
    S.semanas = spotify.semanas.map(iso); S.act = spotify.act;
    S.ult = S.semanas.length - 1;
    S.pais = Object.fromEntries(mapa.paises.map(p => [p[0], p[1]]));
    S.nomPais = c => S.pais[c] || (c === 'PR' ? 'Puerto Rico' : c);
    S.decisiones = {}; S.bmat = {}; S.importados = {}; S.manuales = {}; S.avisosEstado = {};
    S.prioridad = ['MX', 'ES', 'AR'];
    const base = new Map(artistas.artistas.map(a => [a.k, a]));
    S.radioAuto = radio; S.concAuto = conciertos.conciertos || []; S.concAct = conciertos.act;

    // ---- maestro con las decisiones del equipo encima ----
    S.rehacer = function () {
      S.A = new Map();
      for (const [k, a] of base) S.A.set(k, { ...a, al: a.al || [] });
      for (const [k, d] of Object.entries(S.decisiones)) {
        const a = S.A.get(k);
        if (a) { a.e = d.e; a.deEquipo = d.f; if (d.nota) a.mo = d.nota; }
        else if (d.n) S.A.set(k, { k, n: d.n, al: d.al || [], e: d.e, fu: 'Equipo SCD', deEquipo: d.f, u: 1 });
      }
      S.idx = new Map();
      for (const a of S.A.values()) for (const n of [a.n, ...a.al]) { const c = clave(n); if (c.length >= 3 && (!S.idx.has(c) || a.u)) S.idx.set(c, a.k); }
      S.cuenta = k => S.A.get(k)?.e === 'si';
      // canciones y puntos
      S.T = spotify.canciones.map((c, i) => ({ i, id: c[0], t: c[1], a: c[2], ks: c[3], act: c[3].filter(S.cuenta), R: c[4] }));
      S.temas = new Map();
      for (const t of S.T) for (const k of t.ks) { if (!S.temas.has(k)) S.temas.set(k, new Set()); S.temas.get(k).add(claveTema(t.t)); }
      S.P = []; S.porSem = S.semanas.map(() => []);
      for (const t of S.T) {
        if (!t.act.length) continue;
        for (const p in t.R) {
          if (p === HOGAR || p === 'Global') continue;
          for (const tr of t.R[p]) for (let j = 1, w = tr[0]; j < tr.length; j += 2, w++) { const q = { t, p, w, pos: tr[j], st: tr[j + 1] }; S.P.push(q); S.porSem[w].push(q); }
        }
      }
      // primeras veces y mejores posiciones históricas
      S.debutTema = new Map(); S.debutArt = new Map(); S.picoAntes = new Map();
      for (const q of S.P) {
        const kt = q.t.i + '|' + q.p; if (!(S.debutTema.get(kt) <= q.w)) S.debutTema.set(kt, q.w);
        for (const k of q.t.act) { const ka = k + '|' + q.p; if (!(S.debutArt.get(ka) <= q.w)) S.debutArt.set(ka, q.w); }
      }
      S.radio = S.radioTodo();
      return S;
    };
    S.artista = k => S.A.get(k);
    S.nombres = ks => ks.map(k => S.A.get(k)?.n || k).join(', ');

    // ---- consultas ----
    S.filtra = ({ desde = 0, hasta = S.ult, pais, art, tema } = {}) => {
      const out = [];
      for (let w = Math.max(0, desde); w <= hasta; w++) for (const q of S.porSem[w])
        if ((!pais || q.p === pais) && (!art || q.t.act.includes(art)) && (tema == null || q.t.i === tema)) out.push(q);
      return out;
    };
    S.resumen = pts => {
      const P = new Set(), T = new Set(), A = new Set(); let mejor = null, st = 0;
      for (const q of pts) { P.add(q.p); T.add(q.t.i); q.t.act.forEach(k => A.add(k)); st += q.st; if (!mejor || q.pos < mejor.pos) mejor = q; }
      return { pres: pts.length, paises: P.size, temas: T.size, artistas: A.size, mejor, st };
    };
    // semana equivalente del año anterior (52 semanas atrás, tolerancia de 4 días)
    S.haceUnAno = w => { const o = Date.parse(S.semanas[w]) - 364 * 864e5; let b = null; S.semanas.forEach((s, i) => { const d = Math.abs(Date.parse(s) - o); if (d <= 4 * 864e5 && (b == null || d < Math.abs(Date.parse(S.semanas[b]) - o))) b = i; }); return b; };
    S.navidad = w => { const m = S.semanas[w].slice(5); return m >= '12-10' || m <= '01-07'; };
    S.porPais = pts => { const m = new Map(); for (const q of pts) { if (!m.has(q.p)) m.set(q.p, []); m.get(q.p).push(q); } return [...m].map(([p, v]) => ({ p, ...S.resumen(v), pts: v })).sort((a, b) => b.temas - a.temas || a.mejor.pos - b.mejor.pos); };
    S.porTema = pts => { const m = new Map(); for (const q of pts) { if (!m.has(q.t.i)) m.set(q.t.i, []); m.get(q.t.i).push(q); } return [...m.values()].map(v => ({ t: v[0].t, ...S.resumen(v), pts: v.sort((a, b) => a.pos - b.pos) })).sort((a, b) => b.paises - a.paises || a.mejor.pos - b.mejor.pos); };
    S.porArtista = pts => { const m = new Map(); for (const q of pts) for (const k of q.t.act) { if (!m.has(k)) m.set(k, []); m.get(k).push(q); } return [...m].map(([k, v]) => ({ k, n: S.A.get(k).n, ...S.resumen(v), pts: v })).sort((a, b) => b.pres - a.pres); };
    // período: 'AAAA' o 'AAAA-MM'. Usa promedio semanal para comparar meses con distinto número de semanas
    S.periodo = (cl, f = {}) => {
      const ws = []; S.semanas.forEach((s, i) => { if (s.startsWith(cl)) ws.push(i); });
      const pts = []; for (const w of ws) for (const q of S.filtra({ ...f, desde: w, hasta: w })) pts.push(q);
      const r = S.resumen(pts); return { cl, ws, sem: ws.length, prom: ws.length ? r.pres / ws.length : 0, pts, ...r };
    };
    S.periodos = n => [...new Set(S.semanas.filter(s => s >= '2016').map(s => s.slice(0, n)))];

    // ---- radio: monitorLATINO (automático) + BMAT (PDF) + importados ----
    S.cruza = function (artistasTxt, tema) {
      const ks = [];
      for (const n of partir(artistasTxt)) {
        const k = S.idx.get(clave(n)); const a = k && S.A.get(k);
        if (!a || a.e === 'no') continue;
        const ok = S.temas.get(k)?.has(claveTema(tema)) || (a.e === 'si' && a.sp && clave(n).length >= 8) || !!a.deEquipo;
        ks.push([k, ok ? 1 : 0]);
      }
      if (ks.some(x => x[1])) ks.forEach(x => { if (S.cuenta(x[0])) x[1] = 1; });
      return ks;
    };
    S.radioTodo = function () {
      const out = [];
      for (const r of S.radioAuto.filas) {
        const ks = r.k.filter(x => S.A.get(x[0]) && S.A.get(x[0]).e !== 'no').map(x => [x[0], x[1] || S.A.get(x[0]).deEquipo ? 1 : 0]);
        if (ks.length) out.push({ fu: 'monitorLATINO', p: r.p, f: r.f, m: r.m, w: r.w, pos: r.pos, t: r.t, a: r.a, v: r.v, k: ks, url: r.url, top: 10 });
      }
      const otros = [...Object.values(S.bmat).map(c => ['BMAT', c]), ...Object.values(S.importados).map(c => [c.fuente || 'Importado', c])];
      for (const [fu, c] of otros) {
        if (c.pais === HOGAR) continue;
        for (const e of c.filas) { const ks = S.cruza(e.a, e.t); if (ks.length) out.push({ fu, p: c.pais, f: c.chart, m: '', w: c.semana, pos: e.pos, t: e.t, a: e.a, v: '', k: ks, prev: e.prev, sem: e.sem, max: e.max, top: c.filas.length }); }
      }
      return out.sort((a, b) => b.w.localeCompare(a.w) || a.pos - b.pos);
    };
    S.radioSegura = () => S.radio.filter(r => r.k.some(x => x[1] && S.cuenta(x[0])));
    S.radioDuda = () => S.radio.filter(r => !r.k.some(x => x[1] && S.cuenta(x[0])));

    // ---- conciertos ----
    S.conciertos = function () {
      const v = new Map();
      for (const c of [...S.concAuto, ...Object.values(S.manuales)]) { if (c.pais === HOGAR || c.borrado) continue; const id = [clave(c.artista), c.fecha, clave(c.ciudad)].join('|'); if (!v.has(id)) v.set(id, { ...c, id }); }
      return [...v.values()].sort((a, b) => a.fecha.localeCompare(b.fecha));
    };

    // ---- avisos: una fila por hecho, con su motivo y qué hacer ----
    S.avisos = function (hoy) {
      const w = S.ult, out = [], id = (...x) => x.join('_').replace(/[^\w-]/g, '-').slice(0, 120);
      const soc = p => SOCIEDAD[p] || '';
      for (const g of S.porTema(S.porSem[w])) {
        const t = g.t, quien = S.nombres(t.act);
        const nuevos = [], sube = [], topes = [], artNuevo = [];
        for (const q of g.pts) {
          const ant = S.porSem[w - 1].find(x => x.t === t && x.p === q.p);
          if (S.debutTema.get(t.i + '|' + q.p) === w) nuevos.push(q);
          else if (ant && ant.pos - q.pos >= 20) sube.push([q, ant.pos]);
          if (q.pos <= 50) topes.push(q);
          for (const k of t.act) if (S.debutArt.get(k + '|' + q.p) === w) artNuevo.push([k, q]);
        }
        const L = v => v.map(q => `${S.nomPais(q.p)} (#${q.pos})`).join(', ');
        if (artNuevo.length) out.push({ id: id('pais', t.id, S.semanas[w]), tipo: 'Primer país', peso: 95, f: S.semanas[w], t, titulo: `${S.nombres([...new Set(artNuevo.map(x => x[0]))])} entra por primera vez al Top 200 de ${[...new Set(artNuevo.map(x => S.nomPais(x[1].p)))].join(', ')}`, det: `Con "${t.t}": ${L([...new Set(artNuevo.map(x => x[1]))])}.`, ps: artNuevo.map(x => x[1].p), que: 'Verificar que la obra esté registrada y declarada para ese territorio.' });
        const solo = nuevos.filter(q => !artNuevo.some(x => x[1] === q));
        if (solo.length) out.push({ id: id('debut', t.id, S.semanas[w]), tipo: 'Canción nueva', peso: 80, f: S.semanas[w], t, titulo: `"${t.t}" debuta en ${solo.map(q => S.nomPais(q.p)).join(', ')}`, det: `${quien}. ${L(solo)}.`, ps: solo.map(q => q.p), que: 'Verificar el registro de la obra y sus autores.' });
        if (sube.length) out.push({ id: id('sube', t.id, S.semanas[w]), tipo: 'Sube fuerte', peso: 60, f: S.semanas[w], t, titulo: `"${t.t}" sube 20 puestos o más en ${sube.map(x => S.nomPais(x[0].p)).join(', ')}`, det: `${quien}. ${sube.map(([q, a]) => `${S.nomPais(q.p)} de #${a} a #${q.pos}`).join(', ')}.`, ps: sube.map(x => x[0].p), que: 'Buen momento para difusión y contacto con la sociedad local.' });
        if (topes.length) out.push({ id: id('top50', t.id, S.semanas[w]), tipo: 'Top 50', peso: 70, f: S.semanas[w], t, titulo: `"${t.t}" está en el Top 50 de ${topes.map(q => S.nomPais(q.p)).join(', ')}`, det: `${quien}. ${L(topes)}.`, ps: topes.map(q => q.p), que: 'Revisar que los derechos de ese territorio estén bien asignados.' });
      }
      const rad = new Map(), ur = S.radioSegura().reduce((m, r) => { if (r.fu === 'monitorLATINO' && r.w > m) m = r.w; return m; }, '');
      for (const r of S.radioSegura()) { if (r.fu === 'monitorLATINO' && dias(r.w, ur) > 6) continue; if (r.fu !== 'monitorLATINO' && dias(r.w, hoy) > 45) continue; const c = claveTema(r.t) + '|' + r.p; if (!rad.has(c) || r.pos < rad.get(c).pos) rad.set(c, r); }
      for (const r of rad.values()) out.push({ id: id('radio', r.p, claveTema(r.t), r.w), tipo: 'Suena en radio', peso: 90, f: r.w, titulo: `"${r.t}" está en la radio de ${S.nomPais(r.p)}: #${r.pos} en ${r.f}`, det: `${r.a}. Fuente: ${r.fu}, semana al ${fecha(r.w)}.`, ps: [r.p], url: r.url, que: `La radio genera derechos de comunicación pública. Notificar a ${soc(r.p) || 'la sociedad local'} para asegurar el cobro.` });
      for (const c of S.conciertos()) {
        const d = dias(hoy, c.fecha); if (d < 0 || d > 60) continue;
        out.push({ id: id('concierto', c.id), tipo: 'Concierto próximo', peso: 100 - d / 10, f: c.fecha, titulo: `${c.artista} toca en ${c.ciudad}, ${S.nomPais(c.pais)}, el ${fecha(c.fecha)}`, det: `${c.recinto || 'Recinto por confirmar'}. ${d === 0 ? 'Es hoy' : `Faltan ${plural(d, 'día', 'días')}`}.`, ps: [c.pais], url: c.url, que: `Enviar el repertorio a ${soc(c.pais) || 'la sociedad local'} antes de la fecha para cobrar la ejecución en vivo.` });
      }
      out.forEach(a => { a.pri = a.ps.some(p => S.prioridad.includes(p)); a.est = S.avisosEstado[a.id]?.e || 'pendiente'; a.soc = [...new Set(a.ps.map(soc).filter(Boolean))].join(', '); });
      return out.sort((a, b) => b.pri - a.pri || b.peso - a.peso);
    };

    // titular en una frase, siempre calculado
    S.titular = function (w) {
      const r = S.resumen(S.porSem[w]); if (!r.pres) return 'Esta semana no hay canciones chilenas en los Top 200 fuera de Chile';
      return `${plural(r.temas, 'canción chilena suena', 'canciones chilenas suenan')} en ${plural(r.paises, 'país', 'países')}`;
    };
    return S.rehacer();
  }
  return { crear, clave, claveTema, partir, fecha, num, plural, dias, SOCIEDAD, HOGAR, MES };
});

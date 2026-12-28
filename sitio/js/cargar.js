/* Entrada de archivos: PDF de BMAT, Excel o CSV de otros rankings, listas pegadas. */
const Carga = (() => {
  'use strict';
  var MESES = { ENERO: 1, FEBRERO: 2, MARZO: 3, ABRIL: 4, MAYO: 5, JUNIO: 6, JULIO: 7, AGOSTO: 8, SEPTIEMBRE: 9, SETIEMBRE: 9, OCTUBRE: 10, NOVIEMBRE: 11, DICIEMBRE: 12 };
  var VARIANTES = ['ANGLO', 'LATINO', 'POPULAR', 'URBANO', 'TROPICAL', 'REGIONAL', 'POP', 'ROCK', 'MEXICANO', 'NACIONAL', 'GENERAL'];

  function norm(s) { return (s || '').replace(/\s+/g, ' ').trim(); }

  function parseWeekDate(text) {
    // "PARA LA SEMANA DEL 11 DE SETIEMBRE 2026" (con o sin "DE" antes del año)
    var m = norm(text).toUpperCase().match(/SEMANA\s+DEL\s+(\d{1,2})\s+DE\s+([A-ZÁÉÍÓÚÑ]+)(?:\s+DE)?\s+(\d{4})/);
    if (!m) return null;
    var mes = MESES[m[2].normalize('NFD').replace(/[̀-ͯ]/g, '')] || MESES[m[2]];
    if (!mes) return null;
    var d = new Date(Date.UTC(+m[3], mes - 1, +m[1]));
    return d.toISOString().slice(0, 10);
  }

  function normPrev(s) {
    var t = norm(s).toLowerCase();
    if (/^\d+$/.test(t)) return +t;
    if (/new|nuev/.test(t)) return 'new';
    if (/etur|return|reingres/.test(t)) return 'return';
    return t || null;
  }

  // items: [{s, x, y, h}] de pdf.js getTextContent (transform[4], transform[5], height)
  function parsePageItems(items, pageWidth) {
    var midX = pageWidth / 2;
    var all = items.filter(function (i) { return norm(i.s); });

    // --- Cabecera: país / variante / semana ---
    var headItems = all.filter(function (i) {
      return i.y > 740 && i.h >= 16 && !/radio\s*charts|bmat|music|innovators|https?:/i.test(i.s);
    }).sort(function (a, b) { return a.x - b.x; });
    var headerText = norm(headItems.map(function (i) { return i.s; }).join(' '))
      .replace(/^Top\s*20\s*/i, '').trim();
    var country = headerText, chart = 'General';
    headerText = headerText.replace(/^(?:Top\s*\d*\s*)+/i, '').trim(); country = headerText;
    var parts = headerText.split(/\s+/);
    if (parts.length > 1) {
      var last = parts[parts.length - 1].toUpperCase();
      if (VARIANTES.indexOf(last) !== -1) {
        chart = parts.pop();
        country = parts.join(' ');
      }
    }
    var weekLine = all.filter(function (i) { return /SEMANA\s+DEL/i.test(i.s); })[0];
    var week = weekLine ? parseWeekDate(weekLine.s) : null;

    // --- Anclas: etiquetas "Semana Anterior" ---
    var anchors = all.filter(function (i) { return /Semana\s+Anterior/i.test(i.s); });
    var entries = [];

    anchors.forEach(function (a) {
      var col = a.x < midX ? 0 : 1;
      var labelX = a.x;
      var inBlock = all.filter(function (i) {
        var off = a.y - i.y;
        if (off < -8 || off > 55) return false;
        var sameCol = col === 0 ? i.x < midX : i.x >= midX;
        return sameCol;
      });

      function statValue(labelRe, yRef) {
        var lab = inBlock.filter(function (i) { return labelRe.test(i.s); })[0];
        if (!lab) return null;
        var val = inBlock.filter(function (i) {
          return Math.abs(i.y - lab.y) <= 4 && i.x < lab.x - 2 && i.x > lab.x - 75 && i.h >= 8 && i.h <= 14;
        }).sort(function (p, q) { return q.x - p.x; })[0];
        return val ? norm(val.s) : null;
      }

      var prev = statValue(/Semana\s+Anterior/i);
      var weeks = statValue(/Semanas\s+Chart/i);
      var maxp = statValue(/M[áa]xima\s+Posici[óo]n/i);

      var posItem = inBlock.filter(function (i) {
        return i.h >= 18 && i.x < labelX - 35 && i.x > labelX - 115 && /^\d+$/.test(norm(i.s));
      })[0];

      var textZone = inBlock.filter(function (i) { return i.x < labelX - 115 && !/SEMANA\s+DEL/i.test(i.s); });

      // agrupar en líneas por banda de y (tolerancia 5px) y ordenar por x dentro de cada línea
      function joinLines(parts) {
        var lines = [];
        parts.slice().sort(function (p, q) { return q.y - p.y; }).forEach(function (i) {
          var ln = lines.find(function (L) { return Math.abs(L.y - i.y) <= 5; });
          if (ln) { ln.items.push(i); ln.y = (ln.y + i.y) / 2; }
          else lines.push({ y: i.y, items: [i] });
        });
        return lines.map(function (L) {
          return L.items.sort(function (p, q) { return p.x - q.x; })
            .map(function (i) { return i.s; }).join(' ');
        }).join(' ');
      }

      var title = norm(joinLines(textZone.filter(function (i) { return (a.y - i.y) < 14; })));
      var artistsRaw = norm(joinLines(textZone.filter(function (i) { return (a.y - i.y) >= 14; }))).replace(/,\s*$/, '');
      if (!title && !artistsRaw) return;

      entries.push({
        pos: posItem ? +norm(posItem.s) : null,
        title: title,
        artistsRaw: artistsRaw,
        prev: normPrev(prev),
        weeksOn: weeks && /^\d+$/.test(weeks) ? +weeks : null,
        maxPos: maxp && /^\d+$/.test(maxp) ? +maxp : null,
        _y: a.y, _col: col
      });
    });

    // posiciones faltantes: inferir por orden (col izq arriba→abajo = 1..10, der = 11..20)
    entries.sort(function (p, q) { return (p._col - q._col) || (q._y - p._y); });
    entries.forEach(function (e, idx) {
      if (e.pos == null) e.pos = idx + 1;
      delete e._y; delete e._col;
    });

    return { country: country, chart: chart, week: week, entries: entries };
  }


  const OTROS = { brasil: 'BR', 'estados unidos': 'US', usa: 'US', eeuu: 'US', 'republica dominicana': 'DO', 'puerto rico': 'PR', 'reino unido': 'GB', mexico: 'MX', peru: 'PE', espana: 'ES', spain: 'ES', brazil: 'BR', panama: 'PA', global: 'GL', 'centroamerica caribe': 'XC', centroamerica: 'XC', antillas: 'XA' };
  const codigo = (nombre, S) => { const c = Motor.clave(nombre); if (/^[a-z]{2}$/.test(c) && S.pais[c.toUpperCase()]) return c.toUpperCase(); if (OTROS[c]) return OTROS[c]; for (const k in S.pais) if (Motor.clave(S.pais[k]) === c) return k; return null; };
  const revisa = filas => { const pos = filas.map(f => f.pos), falta = []; for (let i = 1; i <= Math.max(...pos); i++) if (!pos.includes(i)) falta.push(i); const inc = filas.filter(f => !f.t || !f.a).length; return [falta.length ? 'faltan las posiciones ' + falta.join(', ') : '', new Set(pos).size !== pos.length ? 'hay posiciones repetidas' : '', inc ? inc + ' filas sin tema o artista' : ''].filter(Boolean); };

  async function pdf(archivo, S) {
    if (!window.pdfjsLib) await script('lib/pdf.min.js');
    if (!pdfjsLib.GlobalWorkerOptions.workerSrc) { try { pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([await (await fetch('lib/pdf.worker.min.js')).text()], { type: 'text/javascript' })); } catch { await script('lib/pdf.worker.min.js'); } }
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()) }).promise, out = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i), tc = await p.getTextContent();
      const r = parsePageItems(tc.items.map(x => ({ s: x.str, x: x.transform[4], y: x.transform[5], h: x.height })), p.getViewport({ scale: 1 }).width);
      if (!r.entries.length) continue;
      if (!r.week) throw Error(`página ${i}: no encontré la semana del ranking`);
      const pais = codigo(r.country, S); if (!pais) throw Error(`página ${i}: no reconozco el país "${r.country}"`);
      const filas = r.entries.map(e => ({ pos: e.pos, t: e.title, a: e.artistsRaw, prev: e.prev, sem: e.weeksOn, max: e.maxPos }));
      out.push({ pais, chart: r.chart, semana: r.week, filas, archivo: archivo.name, alertas: revisa(filas) });
    }
    if (!out.length) throw Error('no parece un Top 20 de BMAT');
    return out;
  }
  const script = u => new Promise((ok, no) => { const n = document.createElement('script'); n.src = u; n.onload = ok; n.onerror = () => no(Error('no se pudo cargar ' + u)); document.head.append(n); });

  function csv(tx) {
    const l1 = tx.slice(0, tx.indexOf('\n') + 1 || undefined), sep = [';', '\t', ','].sort((a, b) => l1.split(b).length - l1.split(a).length)[0], out = [[]]; let c = '', q = false;
    for (let i = 0; i < tx.length; i++) { const k = tx[i]; if (q) { if (k === '"') { if (tx[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += k; } else if (k === '"' && !c) q = true; else if (k === sep) { out.at(-1).push(c); c = ''; } else if (k === '\n') { out.at(-1).push(c.replace(/\r$/, '')); c = ''; out.push([]); } else c += k; }
    out.at(-1).push(c); return out.filter(r => r.some(x => x.trim()));
  }
  const COL = { pos: /^(pos|posicion|position|rank|ranking|puesto|current position|#)$/, t: /^(tema|cancion|song|title|titulo|track|song name|track name|song title)$/, a: /^(artista|artistas|artist|artists|artist name|interprete|credit name)$/, pais: /^(pais|country|territorio|territory|market)$/, sem: /^(semana|fecha|date|week|chart date|entry date|week date)$/, chart: /^(chart|ranking name|chart name|lista|playlist|formato|platform|plataforma)$/ };
  const aFecha = v => { if (v instanceof Date) return v.toISOString().slice(0, 10); const x = String(v || '').trim(); let m = x.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/); if (m) return `${m[1]}-${m[2].padStart(2, 0)}-${m[3].padStart(2, 0)}`; m = x.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/); return m ? `${m[3]}-${m[2].padStart(2, 0)}-${m[1].padStart(2, 0)}` : null; };
  function tabla(filas, S, archivo) {
    let ih = filas.findIndex(r => { const c = r.map(x => Motor.clave(String(x ?? ''))); return c.some(x => COL.a.test(x)) && c.some(x => COL.t.test(x) || COL.pos.test(x)); });
    if (ih < 0) throw Error('no encontré las columnas Artista y Tema o Posición');
    const cab = filas[ih].map(x => String(x ?? '').trim() === '#' ? '#' : Motor.clave(String(x ?? ''))), ix = {}; for (const k in COL) ix[k] = cab.findIndex(c => COL[k].test(c));
    const g = new Map(), base = archivo.replace(/\.\w+$/, ''), pArch = Object.keys(S.pais).find(k => S.pais[k].length > 3 && Motor.clave(base).includes(Motor.clave(S.pais[k]))); let omit = 0;
    for (const r of filas.slice(ih + 1)) {
      const v = k => ix[k] < 0 ? '' : r[ix[k]] ?? '', pais = codigo(String(v('pais')), S) || pArch, sem = aFecha(v('sem')) || aFecha((base.match(/\d{4}[-_]\d\d[-_]\d\d/) || [''])[0].replace(/_/g, '-')), pos = parseInt(v('pos'), 10), a = String(v('a')).trim();
      if (!pais || !sem || !a || !(pos > 0)) { omit++; continue; }
      const chart = String(v('chart') || 'General').trim(), k = [pais, chart, sem].join('|'); if (!g.has(k)) g.set(k, { pais, chart, semana: sem, filas: [], archivo, fuente: /soundcharts/i.test(base) ? 'Soundcharts' : /billboard/i.test(base) ? 'Billboard' : /promusicae/i.test(base) ? 'PROMUSICAE' : base.slice(0, 40), alertas: [] }); g.get(k).filas.push({ pos, t: String(v('t')).trim(), a });
    }
    if (!g.size) throw Error('ninguna fila trae país, semana, posición y artista. Agrega esas columnas o ponlas en el nombre del archivo (por ejemplo: Soundcharts Perú 2026-12-20)');
    const L = [...g.values()]; if (omit) L[0].alertas.push(omit + ' filas incompletas omitidas'); return L;
  }
  async function xlsx(archivo, S) {
    if (!window.ExcelJS) await script('lib/exceljs.min.js'); const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await archivo.arrayBuffer()); let e; const out = [];
    for (const ws of wb.worksheets) { const f = []; ws.eachRow(r => f.push(r.values.slice(1).map(v => v && typeof v === 'object' && !(v instanceof Date) ? v.text ?? v.result ?? v.richText?.map(x => x.text).join('') ?? '' : v))); try { out.push(...tabla(f, S, archivo.name)); } catch (x) { e = x; } }
    if (!out.length) throw e || Error('el libro está vacío'); return out;
  }
  const pegado = tx => { const L = tx.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.split(/\t|;/).map(x => x.trim()); return m.length >= 3 && parseInt(m[0], 10) > 0 ? { pos: parseInt(m[0], 10), t: m[1], a: m.slice(2).join(', ') } : null; }); if (!L.length || L.some(x => !x)) throw Error(`la línea ${L.findIndex(x => !x) + 1 || 1} no tiene la forma: posición; tema; artista`); return L; };
  const idDe = (pre, c) => (pre + '-' + [c.pais, c.chart, c.semana].join('-')).normalize('NFD').replace(/[^\w-]/g, '_').slice(0, 110);
  return { pdf, xlsx, csv, tabla, pegado, script, codigo, revisa, idDe, parsePageItems };
})();
if (typeof module === 'object' && module.exports) module.exports = Carga;

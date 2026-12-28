#!/usr/bin/env python3
"""Recolector del Monitor de Internacionalización de Música Chilena (SCD).

  python3 recolector.py --red  SALIDA            descarga todo y arma los datos
  python3 recolector.py --conciertos SALIDA      solo conciertos (necesita TICKETMASTER_KEY)

Fuentes: Wikidata, MusicBrainz, Kworb, monitorLATINO y la API de Ticketmaster.
Songkick, Billboard, PROMUSICAE y Soundcharts no permiten lectura automática y NO se leen aquí.
Solo usa la biblioteca estándar de Python 3.9 o superior.
Si un control falla, no se escribe nada y el código de salida es 2.
"""
import sys, os, re, json, html, time, unicodedata, datetime as dt
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request, urlopen
from urllib.parse import urlencode
from urllib.error import HTTPError

AQUI = os.path.dirname(os.path.abspath(__file__))
KW = 'https://kworb.net/spotify/'
ML = 'https://charts.monitorlatino.com/llms.txt'
WD = 'https://query.wikidata.org/sparql'
HOGAR = 'CL'
MB = 'https://musicbrainz.org/ws/2/'
TM = 'https://app.ticketmaster.com/discovery/v2/'
CONTACTO = 'https://github.com/' + os.environ['GITHUB_REPOSITORY'] if os.environ.get('GITHUB_REPOSITORY') else 'uso interno'
AUTO = []  # artistas resueltos o por revisar que encontró el propio recolector
PAIS_ML = {'mexico':'MX','estados-unidos':'US','republica-dominicana':'DO','colombia':'CO','guatemala':'GT',
 'ecuador':'EC','venezuela':'VE','chile':'CL','argentina':'AR','espana':'ES','panama':'PA','uruguay':'UY',
 'paraguay':'PY','peru':'PE','puerto-rico':'PR','bolivia':'BO','costa-rica':'CR','el-salvador':'SV',
 'honduras':'HN','nicaragua':'NI'}
SPARQL = '''SELECT ?i ?iLabel (SAMPLE(?sp) AS ?s) (SAMPLE(?d) AS ?de) (GROUP_CONCAT(DISTINCT ?cl;separator=",") AS ?cit)
(GROUP_CONCAT(DISTINCT ?al;separator="~") AS ?alias) (GROUP_CONCAT(DISTINCT ?why;separator=",") AS ?w) WHERE {
 { ?i wdt:P27 wd:Q298; wdt:P106/wdt:P279* wd:Q639669. BIND("nac" AS ?why) }
 UNION { ?i wdt:P1902 []; wdt:P27 wd:Q298. BIND("nac" AS ?why) }
 UNION { ?i wdt:P495 wd:Q298; wdt:P31/wdt:P279* wd:Q215380. BIND("orig" AS ?why) }
 UNION { ?i wdt:P740/wdt:P17 wd:Q298; wdt:P31/wdt:P279* wd:Q215380. BIND("form" AS ?why) }
 OPTIONAL{?i wdt:P1902 ?sp} OPTIONAL{?i wdt:P27/wdt:P298 ?cl}
 OPTIONAL{?i schema:description ?d FILTER(lang(?d)="es")} OPTIONAL{?i skos:altLabel ?al FILTER(lang(?al)="es")}
 SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en,mul". } } GROUP BY ?i ?iLabel'''

def clave(s):
    s = unicodedata.normalize('NFD', (s or '').lower())
    s = ''.join(c for c in s if not unicodedata.combining(c))
    return re.sub(r'\s+', ' ', re.sub(r'[^\w ]|_', ' ', s)).strip()

def clave_tema(s):
    s = re.sub(r'\(.*?\)|\[.*?\]', ' ', s or '')
    s = re.split(r'\s[-–]\s', s)[0]
    return clave(s)

def bajar(url, datos=None):
    for k in range(4):
        try:
            r = Request(url, data=datos, headers={'User-Agent': f'MonitorMusicaChilena/2.0 ({CONTACTO})', 'Accept': 'application/sparql-results+json, application/json;q=0.9, text/html, */*;q=0.5'})
            with urlopen(r, timeout=60) as f: return f.read().decode('utf-8')
        except HTTPError as e:
            if e.code == 404: return None
            if k == 3: raise
        except Exception:
            if k == 3: raise
        time.sleep(2 * (k + 1))

# ---------- lectura de páginas ----------
def celdas(tr): return re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', tr, re.S)
def texto(x): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', x))).strip()

def leer_artista(h):
    """-> (nombre, [(track, titulo, es_feat, {pais: mejor_posicion})])"""
    nombre = texto(re.search(r'<title>(.*?)</title>', h, re.S).group(1)).split(' - Spotify Chart History')[0]
    m = re.search(r'<table[^>]*class="[^"]*sortable[^"]*"[^>]*>(.*?)</table>', h, re.S)
    if not m: return nombre, []
    filas = re.findall(r'<tr[^>]*>(.*?)</tr>', m.group(1), re.S)
    cab = [texto(c) for c in celdas(filas[0])]
    out = []
    for f in filas[1:]:
        t = re.search(r'track/(\w+)\.html"[^>]*>(.*?)</a>', f, re.S)
        if not t: continue
        c = [texto(x) for x in celdas(f)]
        picos = {cab[i]: int(c[i]) for i in range(3, min(len(cab), len(c))) if c[i].isdigit()}
        out.append((t.group(1), texto(t.group(2)), c[1].startswith('*'), picos))
    return nombre, out

def leer_cancion(h):
    """-> (titulo, artistas, {pais: [(fecha, posicion, miles_de_streams)]}) solo tabla semanal"""
    tt = texto(re.search(r'<title>(.*?)</title>', h, re.S).group(1))
    tit = re.search(r'Title:\s*(?:</?\w+[^>]*>)*\s*(.*?)\s*(?:<br|</)', h, re.S)
    art = re.search(r'Artists?:\s*(.*?)\s*(?:<br|</div|</span>\s*<br|\n\s*\n|<table)', h, re.S)
    a = h.find('class="weekly"'); b = h.find('class="daily"')
    tabla = h[a:b] if 0 <= a < b else h[a:] if a >= 0 else ''
    filas = re.findall(r'<tr[^>]*>(.*?)</tr>', tabla, re.S)
    res = {}
    if filas:
        cab = [texto(c) for c in celdas(filas[0])][1:]
        for f in filas[1:]:
            c = [texto(x) for x in celdas(f)]
            if not c or not re.match(r'\d{4}/\d\d/\d\d$', c[0]): continue
            for p, v in zip(cab, c[1:]):
                m = re.match(r'(\d+)\s*\(([\d,]+)\)', v)
                if m: res.setdefault(p, []).append((c[0], int(m.group(1)), round(int(m.group(2).replace(',', '')) / 1000)))
    return (texto(tit.group(1)) if tit else tt), (texto(art.group(1)) if art else ''), res

def leer_radio(t):
    """Top 10 vigente de monitorLATINO -> lista de charts"""
    vig = t.split('## Top 10 vigente', 1)[-1].split('\n## ', 1)[0]
    MES = dict(zip('enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(), range(1, 13)))
    MES['setiembre'] = 9
    out = []
    for b in re.split(r'\n(?=### )', vig):
        m = re.match(r'### Top \d+ (.+?) — (Audiencia|Tocadas) \(semana del (\d+) de (\w+)(?: de \d+)? al (\d+) de (\w+) de (\d{4})\)\s*\n(https://\S+)', b)
        if not m: continue
        rot, med, d1, m1, d2, m2, an, url = m.groups()
        slug, fmt = re.search(r'monitorlatino\.com/([^/]+)/([^/\s]+)', url).groups()
        if slug not in PAIS_ML: continue
        fin = dt.date(int(an), MES[m2], int(d2))
        filas = []
        for l in b.split('\n'):
            r = re.match(r'(\d+)\. (.+?) — (.+?)(?: \(([^()]*(?:\([^()]*\)[^()]*)*)\))?: ([\d.,]+k?M?) ', l)
            if r: filas.append([int(r.group(1)), r.group(2), r.group(3), r.group(5)])
        out.append({'p': PAIS_ML[slug], 'f': fmt.replace('-', ' '), 'm': med, 'w': fin.isoformat(), 'url': url, 'filas': filas})
    return out

# ---------- maestro ----------
def armar_maestro(filas_wd):
    """filas_wd: [qid, nombre, spotify, descripcion, ciudadania, alias, porque]"""
    extra = json.load(open(os.path.join(AQUI, 'maestro_extra.json'), encoding='utf-8'))['artistas']
    M = {}
    for q, n, sp, d, cit, al, why in filas_wd:
        if not n or re.match(r'Q\d+$', n): continue
        solo_nac = why == 'nacim'
        M[q] = {'k': q, 'n': n, 'al': [a for a in al.split('~') if a and clave(a) != clave(n)][:8], 'sp': sp, 'd': d,
                'cit': cit, 'e': 'pendiente' if solo_nac else 'si', 'fu': 'Wikidata', 'url': 'https://www.wikidata.org/wiki/' + q,
                'mo': 'Nació en Chile, pero Wikidata no registra nacionalidad chilena.' if solo_nac else ''}
    por_sp = {a['sp']: a for a in M.values() if a['sp']}
    for x in extra:
        a = M.get(x.get('q')) or por_sp.get(x.get('sp'))
        if not a:
            k = x.get('q') or x.get('sp') or clave(x['n'])
            a = M[k] = {'k': k, 'n': x['n'], 'al': [], 'sp': '', 'd': '', 'cit': '', 'e': 'si', 'fu': '', 'url': '', 'mo': ''}
        if x.get('sp'): a['sp'] = x['sp']; por_sp[x['sp']] = a
        a['n'] = x['n']; a['e'] = x['estado']; a['mo'] = x.get('motivo', '')
        a['al'] = list(dict.fromkeys(a['al'] + x.get('alias', [])))
        if x.get('fuente'): a['fu'] = x['fuente']; a['url'] = x['url']
        elif x.get('q') and not a['fu']: a['fu'] = 'Wikidata'; a['url'] = 'https://www.wikidata.org/wiki/' + x['q']
    en_extra = {x.get('sp') for x in extra}
    for x in AUTO:
        if x['sp'] in por_sp or x['sp'] in en_extra or x['estado'] == 'otro': continue
        a = M[x['sp']] = por_sp[x['sp']] = {'k': x['sp'], 'n': x['n'], 'al': [], 'sp': x['sp'], 'd': '', 'cit': '', 'e': x['estado'], 'fu': x.get('fuente', ''), 'url': x.get('url', ''), 'mo': x.get('motivo', '')}
    return M

def partir(s):
    s = re.sub(r'\s+(?:feat\.?|ft\.?|featuring|with|and|x|y)\s+', '|', ' ' + s + ' ', flags=re.I)
    return [p.strip() for p in re.split(r'[|,&]', s) if p.strip()]

# ---------- armado y controles ----------
def construir(filas_wd, canciones, arts, radio, salida, hoy=None, hoy_suenan=None, nac=None, avisos=None):
    """canciones: {id: (titulo, artistas, {pais:[(fecha,pos,miles)]})}; arts: {spotify: [ids de canciones]}"""
    hoy = hoy or dt.date.today().isoformat()
    M = armar_maestro(filas_wd)
    por_sp = {a['sp']: a for a in M.values() if a['sp']}
    err = []; avisos = list(avisos or [])
    # 1 canción -> artistas del maestro
    de = {}
    for sp, ids in arts.items():
        a = por_sp.get(sp)
        if a and a['e'] != 'no':
            for t in ids: de.setdefault(t, []).append(a['k'])
    semanas = sorted({f for _, _, r in canciones.values() for v in r.values() for f, _, _ in v})
    # calendario continuo desde 2016: una semana sin canciones chilenas afuera existe igual, con cero
    f = lambda x: dt.date.fromisoformat(x.replace('/', '-')); cont = semanas[:1]
    for x in semanas[1:]:
        while cont[-1] >= '2015/12/24' and (f(x) - f(cont[-1])).days >= 11: cont.append((f(cont[-1]) + dt.timedelta(7)).strftime('%Y/%m/%d'))
        cont.append(x)
    semanas = cont
    ix = {s: i for i, s in enumerate(semanas)}
    T = []; puntos = 0; raras = 0
    for t, (tit, art, r) in canciones.items():
        if t not in de or not any(p not in (HOGAR, 'Global') for p in r): continue
        R = {}
        for p, v in r.items():
            tr = []; ult = -9
            for f, pos, st in sorted(v):
                if not 1 <= pos <= 200: raras += 1; continue
                i = ix[f]
                if i == ult + 1: tr[-1] += [pos, st]
                else: tr.append([i, pos, st])
                ult = i
                if p not in (HOGAR, 'Global'): puntos += 1
            if tr: R[p] = tr
        T.append([t, tit, art, sorted(set(de[t])), R])
    T.sort(key=lambda x: x[1].lower())
    # 2 temas conocidos por artista (para corroborar fuentes que solo traen nombres)
    temas = {}
    for t in T:
        for k in t[3]: temas.setdefault(k, set()).add(clave_tema(t[1]))
    # 3 radio
    idx = {}
    for a in M.values():
        for n in [a['n']] + a['al']:
            if len(clave(n)) >= 3: idx.setdefault(clave(n), a['k'])
    R = []; fuera = 0
    for c in radio:
        if c['p'] == HOGAR: continue
        fuera += 1
        for pos, tit, art, val in c['filas']:
            ks = []
            for n in partir(art):
                k = idx.get(clave(n))
                if k and M[k]['e'] != 'no':
                    ok = clave_tema(tit) in temas.get(k, ()) or (M[k]['e'] == 'si' and bool(M[k]['sp']) and len(clave(n)) >= 8)
                    ks.append([k, 1 if ok else 0])
            if any(o for _, o in ks): ks = [[k, 1 if o or M[k]['e'] == 'si' else 0] for k, o in ks]
            if ks: R.append({'p': c['p'], 'f': c['f'], 'm': c['m'], 'w': c['w'], 'pos': pos, 't': tit, 'a': art, 'v': val, 'k': ks, 'url': c['url']})
    # 4 controles
    ult = semanas[-1] if semanas else ''
    if len(T) < 150: err.append(f'solo {len(T)} canciones con presencia fuera de Chile')
    if puntos < 15000: err.append(f'solo {puntos} posiciones')
    if ult and (dt.date.fromisoformat(hoy) - dt.date.fromisoformat(ult.replace('/', '-'))).days > 21: avisos.append(f'Spotify: la última semana disponible es {ult}')
    if raras: avisos.append(f'{raras} posiciones sobre el 200 descartadas (la fuente las trae fuera del Top 200)')
    if raras > 100: err.append(f'{raras} posiciones fuera de rango')
    if fuera < 100: avisos.append(f'monitorLATINO: solo {fuera} charts leídos')
    prev = os.path.join(salida, 'spotify.json')
    if os.path.exists(prev):
        p = json.load(open(prev, encoding='utf-8'))
        if p['semanas'][-1] > ult: err.append('los datos nuevos son más antiguos que los publicados')
        if p['puntos'] * 0.97 > puntos: err.append(f'bajan las posiciones de {p["puntos"]} a {puntos}')
    if err:
        print('RECHAZADO:\n- ' + '\n- '.join(err[:12])); return 2
    # 5 escribir (historial de radio se acumula)
    os.makedirs(salida, exist_ok=True)
    def esc(n, cab, clave_l, filas):
        c = json.dumps(cab, ensure_ascii=False, separators=(',', ':'))[:-1]
        with open(os.path.join(salida, n), 'w', encoding='utf-8') as f:
            f.write(c + (',' if cab else '') + f'"{clave_l}":[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in filas) + '\n]}')
    usados = {k for t in T for k in t[3]} | {k for r in R for k, _ in r['k']}
    esc('spotify.json', {'act': hoy, 'puntos': puntos, 'semanas': semanas}, 'canciones', T)
    pr = os.path.join(salida, 'radio.json'); viejas = []; cob = {}
    if os.path.exists(pr):
        j = json.load(open(pr, encoding='utf-8')); viejas = j['filas']; cob = j['cobertura']
        usados |= {k for r in viejas for k, _ in r['k']}
    for c in radio:
        if c['p'] != HOGAR: cob[c['w']] = 0
    for c in radio:
        if c['p'] != HOGAR: cob[c['w']] += 1
    llave = lambda r: (r['w'], r['p'], r['f'], r['m'], r['pos'])
    todo = {llave(r): r for r in viejas if r['w'] not in {c['w'] for c in radio}}; todo.update({llave(r): r for r in R})
    esc('radio.json', {'act': hoy, 'cobertura': cob}, 'filas', [todo[k] for k in sorted(todo)])
    lista = sorted(M.values(), key=lambda a: (a['k'] not in usados, clave(a['n'])))
    esc('artistas.json', {'act': hoy, 'con_presencia': len(usados)}, 'artistas',
        [{k: v for k, v in dict(a, u=1 if a['k'] in usados else 0).items() if v not in ('', [], 0)} for a in lista])
    est = os.path.join(salida, 'estado.json'); E = json.load(open(est, encoding='utf-8')) if os.path.exists(est) else {'corridas': []}
    E['corridas'] = ([{'f': hoy, 'spotify': ult, 'radio': max(cob) if cob else '', 'canciones': len(T), 'puntos': puntos,
                       'artistas': sum(a['e'] == 'si' for a in M.values()), 'avisos': avisos}] + [c for c in E['corridas'] if c['f'] != hoy])[:60]
    json.dump(E, open(est, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    # 6 vigía: quién suena hoy en la región, no está en el maestro y no se ha revisado nunca
    vp = os.path.join(salida, 'vigia.json'); V = json.load(open(vp, encoding='utf-8')) if os.path.exists(vp) else {'vistos': [], 'revisar': []}
    if hoy_suenan is not None:
        vis = set(V['vistos']); nuevos = {i: x for i, x in hoy_suenan.items() if i not in vis and i not in por_sp}
        pend = [r for r in V['revisar'] if r['sp'] not in por_sp]; ya = {r['sp'] for r in pend}
        pend += [{'sp': i, 'n': x['n'], 'paises': x['c'], 'cancion': x['t']} for i, x in nuevos.items() if i not in ya and not (nac or {}).get(i)]
        V = {'act': hoy, 'vistos': sorted(vis | set(nuevos)), 'revisar': pend[-200:]}
        json.dump(V, open(vp, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    print(json.dumps(E['corridas'][0], ensure_ascii=False))
    print(f"VIGÍA: {len(V['revisar'])} artistas sin nacionalidad conocida por revisar"); return 0

REGION = 'ar uy py bo pe ec co ve mx es cr pa gt sv hn ni do us br it pt'.split()
def leer_semanal(h, cc, out):
    for tr in h.split('<tr>')[2:]:
        pos = re.search(r'<td class="np">(\d+)', tr); tit = re.search(r'track/\w+\.html">([^<]*)<', tr)
        if pos:
            for i, n in re.findall(r'artist/([A-Za-z0-9]{22})\.html">([^<]*)<', tr):
                x = out.setdefault(i, {'n': html.unescape(n), 'c': [], 't': html.unescape(tit.group(1)) if tit else ''})
                if cc.upper() not in x['c']: x['c'].append(cc.upper())
def nacionalidades(ids):
    out = {}
    for k in range(0, len(ids), 250):
        v = ' '.join(f'"{i}"' for i in ids[k:k + 250])
        q = 'SELECT ?s (GROUP_CONCAT(DISTINCT ?c;separator=",") AS ?cs) WHERE { VALUES ?s {' + v + '} ?i wdt:P1902 ?s. OPTIONAL{ ?i (wdt:P27|wdt:P495|(wdt:P740/wdt:P17)|(wdt:P19/wdt:P17)) ?p. ?p wdt:P297 ?c } } GROUP BY ?s'
        for b in json.loads(bajar(WD + '?format=json', urlencode({'query': q}).encode()))['results']['bindings']: out[b['s']['value']] = b.get('cs', {}).get('value', '')
    return out

def de_musicbrainz(sp):
    """país del artista según MusicBrainz, buscado por su ID de Spotify -> (codigo o '', url)"""
    time.sleep(1.1)  # límite oficial: una consulta por segundo
    t = bajar(MB + 'url?' + urlencode({'resource': 'https://open.spotify.com/artist/' + sp, 'inc': 'artist-rels', 'fmt': 'json'}))
    ids = {r['artist']['id'] for r in json.loads(t).get('relations', []) if r.get('artist')} if t else set()
    if len(ids) != 1: return '', ''
    m = ids.pop(); time.sleep(1.1); t = bajar(MB + f'artist/{m}?fmt=json')
    a = json.loads(t) if t else {}
    cod = a.get('country') or ((a.get('area') or {}).get('iso-3166-1-codes') or [''])[0] or ((a.get('area') or {}).get('iso-3166-2-codes') or [''])[0][:2]
    return cod or '', 'https://musicbrainz.org/artist/' + m

def mejor_en_chile(sp):
    """True si alguna canción que suena fuera tiene en Chile su mejor posición"""
    h = bajar(f'{KW}artist/{sp}.html')
    for _, _, _, pk in (leer_artista(h)[1] if h else []):
        otros = [v for p, v in pk.items() if p not in (HOGAR, 'Global')]
        if HOGAR in pk and otros and pk[HOGAR] <= min(otros): return True
    return False

def clasificar(cand, nac, previos, avisos):
    """cand: {sp: {'n','c','t'}} sin revisar. Devuelve los registros automáticos y los IDs que hay que reintentar."""
    reg = {x['sp']: x for x in previos}; reintentar = set(); fallas = 0
    for sp in list(cand) + [x['sp'] for x in previos if x['estado'] == 'pendiente' and x['sp'] not in cand]:
        x = cand.get(sp) or {'n': reg[sp]['n'], 'c': [], 't': ''}; wd = nac.get(sp, '')
        pend = lambda mo: reg.setdefault(sp, {'sp': sp, 'n': x['n'], 'estado': 'pendiente', 'motivo': mo})
        if wd and HOGAR not in wd.split(','):
            if sp in reg: reg[sp]['estado'] = 'otro'
            continue
        if fallas >= 3: reintentar.add(sp); continue
        try: cod, url = de_musicbrainz(sp)
        except Exception as e: fallas += 1; reintentar.add(sp); print('MusicBrainz:', e); continue
        if cod: nac[sp] = cod
        if cod == HOGAR: reg[sp] = {'sp': sp, 'n': x['n'], 'estado': 'si', 'fuente': 'MusicBrainz', 'url': url}
        elif cod:
            if sp in reg: reg[sp]['estado'] = 'otro'
        elif wd: pend('Wikidata lo vincula con Chile, pero no registra nacionalidad chilena.')
        elif sp not in reg and mejor_en_chile(sp): pend(f'"{x["t"]}" suena en {", ".join(x["c"])} y su mejor posición es en Chile. Falta una fuente que confirme su nacionalidad.')
    if fallas: avisos.append(f'MusicBrainz no respondió: {len(reintentar)} artistas nuevos quedan para la próxima revisión')
    return list(reg.values()), reintentar

def desde_red(salida):
    avisos = []
    j = json.loads(bajar(WD + '?' + urlencode({'format': 'json', 'query': SPARQL})))
    g = lambda b, k: b.get(k, {}).get('value', '')
    wd = [[g(b, 'i').rsplit('/', 1)[1], g(b, 'iLabel'), g(b, 's'), g(b, 'de'), g(b, 'cit'), g(b, 'alias'), g(b, 'w')] for b in j['results']['bindings']]
    if len(wd) < 1200: print(f'RECHAZADO:\n- Wikidata devolvió solo {len(wd)} artistas'); return 2
    # artistas nuevos en la región
    ra = os.path.join(salida, 'maestro_auto.json'); AUTO[:] = json.load(open(ra, encoding='utf-8')) if os.path.exists(ra) else []
    conocidos = {a['sp'] for a in armar_maestro(wd).values() if a['sp']}
    hoy_s = {}; leidos = 0
    for cc in REGION:
        h = bajar(f'{KW}country/{cc}_weekly.html')
        if h: leer_semanal(h, cc, hoy_s); leidos += 1
    if leidos < len(REGION) - 4: avisos.append(f'Solo se leyeron {leidos} de {len(REGION)} países al buscar artistas nuevos')
    vp = os.path.join(salida, 'vigia.json'); vis = set(json.load(open(vp, encoding='utf-8'))['vistos']) if os.path.exists(vp) else set()
    cand = {i: x for i, x in hoy_s.items() if i not in vis and i not in conocidos}
    nac = nacionalidades(sorted(set(cand) | {x['sp'] for x in AUTO if x['estado'] == 'pendiente'}))
    AUTO[:], reintentar = clasificar(cand, nac, list(AUTO), avisos)
    for i in reintentar: hoy_s.pop(i, None)
    # historia completa
    ids = sorted({a['sp'] for a in armar_maestro(wd).values() if a['sp'] and a['e'] != 'no'})
    arts = {}
    with ThreadPoolExecutor(4) as ex:
        for sp, h in zip(ids, ex.map(lambda s: bajar(f'{KW}artist/{s}.html'), ids)):
            if h:
                L = [t for t, _, _, pk in leer_artista(h)[1] if any(p not in (HOGAR, 'Global') for p in pk)]
                if L: arts[sp] = L
        tr = sorted({t for L in arts.values() for t in L})
        can = {t: leer_cancion(h) for t, h in zip(tr, ex.map(lambda t: bajar(f'{KW}track/{t}.html'), tr)) if h}
    try: radio = leer_radio(bajar(ML) or '')
    except Exception as e: radio = []; print('monitorLATINO:', e)
    r = construir(wd, can, arts, radio, salida, None, hoy_s, nac, avisos)
    if r == 0:
        json.dump(AUTO, open(ra, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
        try: conciertos(salida)
        except Exception as e: anotar(salida, 'La búsqueda de conciertos falló y se conserva la lista anterior'); print('Ticketmaster:', type(e).__name__)
    return r

def anotar(salida, texto_):
    p = os.path.join(salida, 'estado.json'); E = json.load(open(p, encoding='utf-8')); E['corridas'][0].setdefault('avisos', []).append(texto_)
    json.dump(E, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

# ---------- conciertos ----------
def conciertos(salida, hoy=None):
    llave = os.environ.get('TICKETMASTER_KEY', '').strip(); hoy = hoy or dt.date.today().isoformat()
    if not llave: print('CONCIERTOS: sin TICKETMASTER_KEY, se conserva la lista'); return 0
    p = os.path.join(salida, 'conciertos.json'); C = json.load(open(p, encoding='utf-8'))
    A = [a for a in json.load(open(os.path.join(salida, 'artistas.json'), encoding='utf-8'))['artistas'] if a['e'] == 'si' and a.get('sp')]
    def pide(ruta, **q):
        time.sleep(.3)
        try: t = bajar(TM + ruta + '?' + urlencode(dict(q, locale='*', apikey=llave)))
        except HTTPError as e: raise RuntimeError(f'HTTP {e.code}') from None  # nunca mostrar la clave
        return json.loads(t).get('_embedded', {}) if t else {}
    nuevos = 0; vigentes = set(); caidos = set()
    for a in A:
        acepta = []
        for x in pide('attractions.json', keyword=a['n'], size=20).get('attractions', []):
            sps = {m for l in (x.get('externalLinks') or {}).get('spotify', []) for m in re.findall(r'artist[/:](\w{22})', l.get('url', ''))}
            # por ID de Spotify; por nombre solo si es distintivo y Ticketmaster no enlaza a otro artista
            if a['sp'] in sps or (not sps and a.get('u') and len(clave(a['n'])) >= 8 and clave(x.get('name')) == clave(a['n'])): acepta.append(x['id'])
        if not acepta: continue
        for e in pide('events.json', attractionId=','.join(acepta), size=100, sort='date,asc').get('events', []):
            f = e.get('dates', {}).get('start', {}).get('localDate'); v = (e.get('_embedded', {}).get('venues') or [{}])[0]
            pais = (v.get('country') or {}).get('countryCode'); ciudad = (v.get('city') or {}).get('name')
            if not (f and pais and ciudad and str(e.get('url', '')).startswith('https://')) or pais == HOGAR or f < hoy: continue
            ll = (a['k'], f, pais)
            if (e['dates'].get('status') or {}).get('code') in ('cancelled', 'canceled'): caidos.add(ll); continue
            vigentes.add(ll)
            ya = next((c for c in C['conciertos'] if (c['k'], c['fecha'], c['pais']) == ll), None)
            if ya:
                if not {'Ticketmaster', 'Live Nation'} & set(ya['fuentes']): ya['fuentes'].append('Ticketmaster')
            else:
                C['conciertos'].append({'artista': a['n'], 'k': a['k'], 'fecha': f, 'ciudad': ciudad, 'pais': pais, 'recinto': v.get('name', ''), 'fuentes': ['Ticketmaster'], 'url': e['url']}); nuevos += 1
    def queda(c):
        ll = (c['k'], c['fecha'], c['pais'])
        if ll in caidos and ll not in vigentes: return False
        return not (c['fuentes'] == ['Ticketmaster'] and c['fecha'] >= hoy and ll not in vigentes)
    C['conciertos'] = sorted(filter(queda, C['conciertos']), key=lambda c: (c['fecha'], c['artista']))
    C['act'] = hoy; C['modo'] = 'ticketmaster'
    json.dump(C, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    print(f'CONCIERTOS: {nuevos} nuevos, {len(C["conciertos"])} en total'); return 0

if __name__ == '__main__':
    if len(sys.argv) == 3 and sys.argv[1] == '--red': sys.exit(desde_red(sys.argv[2]))
    if len(sys.argv) == 3 and sys.argv[1] == '--conciertos': sys.exit(conciertos(sys.argv[2]))
    print(__doc__); sys.exit(1)

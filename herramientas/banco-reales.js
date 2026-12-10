#!/usr/bin/env node
/*
 * banco-reales.js — Mide el acierto del motor con IA (assets/motor-ia.js) con fotos de verdad.
 *
 * Abre la app en Chrome sin ventana, le pasa cada foto de la carpeta de casos y compara las
 * parejas que propone con las que se dieron por buenas. Usa los mismos modelos que el APK.
 *
 * Uso:
 *   node herramientas/banco-reales.js [carpeta] [--umbral 0.27] [--barrido] [--minimo N] [--sin-cajon]
 *
 *   carpeta      por defecto herramientas/casos-reales (créala con importar-casos.js)
 *   --umbral     umbral de parecido (por defecto, el del motor)
 *   --barrido    además, enseña los fallos con cada umbral entre 0,10 y 0,40
 *   --minimo N   da el banco por bueno si acierta al menos N parejas (para los casos de
 *                control sintéticos, que el motor no acierta enteros)
 *   --sin-cajon  mide solo las parejas dentro de cada foto (como las versiones anteriores)
 *
 * El cajón: si los casos traen qué calcetines había en el cajón y de qué foto salieron
 * (importar-casos.js lo apunta), las fotos se analizan por orden de fecha y cada calcetín del
 * cajón se toma de la foto en la que entró, con su huella guardada igual que en el móvil. Así se
 * miden también las parejas con el cajón, que en el uso normal son la mayoría.
 * No usa las parejas conocidas.
 *
 * Necesita:
 *   - los modelos en app/src/main/assets/modelos/ y onnxruntime-web en app/src/main/assets/ort/
 *     (los mismos pasos que .github/workflows/compilar-apk.yml)
 *   - Playwright:  npm install --no-save playwright   (usa el Chrome instalado; si no lo
 *     encuentra, indica la ruta con la variable CHROME)
 *
 * Termina con código 1 si hay algún fallo (o, con --minimo, si acierta menos de N parejas).
 */
'use strict';
const fs = require('fs');
const http = require('http');
const path = require('path');

const ASSETS = path.join(__dirname, '..', 'app', 'src', 'main', 'assets');

/* ------------------------------------------------------------ evaluación (sin navegador) */

const clave = (a, b) => (a < b ? a + '-' + b : b + '-' + a);
// claves de calcetín: 'f3' = calcetín 3 de la foto, 'c7' = calcetín 7 de la lista del cajón
const claveK = (p, q) => (p < q ? p + '|' + q : q + '|' + p);
const etiqueta = (k) => (k == null ? '?' : k[0] === 'f' ? k.slice(1) : 'cajón ' + k.slice(1));

// A qué calcetín del caso corresponde cada calcetín detectado (o -1). Cada uno del caso, una vez.
function corresponder(caso, det) {
  const W = det.ancho, H = det.alto, lado = Math.max(W, H);
  const cand = [];
  det.calcetines.forEach((d, i) => {
    caso.calcetines.forEach((v, j) => {
      const [x, y] = d.etiqueta;
      const dist = Math.hypot((x - v.centro[0]) * W, (y - v.centro[1]) * H);
      let vale;
      if (v.caja) {
        const mg = 0.01;
        vale = x >= v.caja[0] - mg && x <= v.caja[2] + mg && y >= v.caja[1] - mg && y <= v.caja[3] + mg;
      } else {
        vale = dist <= 0.06 * lado;
      }
      if (vale) cand.push({ i, j, dist });
    });
  });
  cand.sort((p, q) => p.dist - q.dist);
  const deDet = new Array(det.calcetines.length).fill(-1), usado = new Set();
  for (const c of cand) {
    if (deDet[c.i] >= 0 || usado.has(c.j)) continue;
    deDet[c.i] = c.j; usado.add(c.j);
  }
  return deDet;
}

// Compara las parejas propuestas (índices de calcetines detectados; los >= n son del cajón)
// con las del caso. det.cajon[t] = posición en la lista del cajón del caso del detectado n + t.
function evaluar(caso, det, parejas) {
  const deDet = corresponder(caso, det);
  const n = det.calcetines.length;
  const cajonDet = det.cajon || [];
  const enCajon = new Set(cajonDet);
  const claveDe = (d) => {
    if (d < n) return deDet[d] >= 0 ? 'f' + deDet[d] : null;
    const k = cajonDet[d - n];
    return k == null ? null : 'c' + k;
  };
  const buenas = new Set(caso.parejas.map(([a, b]) => claveK('f' + a, 'f' + b)));
  const deFoto = buenas.size;
  let sinCajon = 0;
  for (const [a, k] of caso.parejasCajon || []) {
    if (enCajon.has(k)) buenas.add(claveK('f' + a, 'c' + k)); else sinCajon++;
  }
  const rechazadas = new Set((caso.rechazadas || []).map(([a, b]) => {
    const nc = caso.calcetines.length;
    const ka = a < nc ? 'f' + a : 'c' + (a - nc), kb = b < nc ? 'f' + b : 'c' + (b - nc);
    return claveK(ka, kb);
  }));
  const vistas = new Set();
  let bien = 0;
  const mal = [];
  for (const [a, b] of parejas) {
    const x = claveDe(a), y = claveDe(b);
    const k = x && y ? claveK(x, y) : null;
    if (k && buenas.has(k)) { bien++; vistas.add(k); } else mal.push({ x, y, repetida: !!(k && rechazadas.has(k)) });
  }
  const perdidas = [...buenas].filter((k) => !vistas.has(k));
  return {
    esperados: caso.calcetines.length, detectados: n,
    sinCorresponder: deDet.filter((x) => x < 0).length,
    cajon: (caso.cajon || []).length, cajonUsado: cajonDet.length,
    parejas: buenas.size, deFoto, conCajon: buenas.size - deFoto, sinCajon,
    bien, mal, perdidas,
  };
}

function matriz(S) {
  return S.map((f) => Float64Array.from(f, (v) => (v == null ? -Infinity : v)));
}

function textoPar(m) {
  return `${etiqueta(m.x)}+${etiqueta(m.y)}${m.repetida ? '*' : ''}`;
}

/* ------------------------------------------------------------ navegador */

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.wasm': 'application/wasm', '.onnx': 'application/octet-stream', '.jpg': 'image/jpeg', '.json': 'application/json' };

const PAGINA = `<!DOCTYPE html><meta charset="utf-8"><title>banco</title>
<script src="ort/ort.wasm.min.js"></script><script src="emparejador.js"></script><script src="motor-ia.js"></script>
<script>
// huellas y descriptores de cada foto ya analizada, guardados igual que en el móvil
window.__guardados = {};
// refs: por cada calcetín del cajón del caso, [id de la foto de origen, índice detectado] o null
window.analizarCaso = async (url, id, refs) => {
  const img = new Image();
  img.src = url;
  await img.decode();
  // igual que la app: la foto se reduce a 2048 px de lado antes de analizarla
  const s = Math.min(1, 2048 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const cajon = [], cajonDesc = [], usados = [];
  (refs || []).forEach((r, k) => {
    if (!r) return;
    const g = window.__guardados[r[0]];
    if (!g || !g.h[r[1]]) return;
    const h = MotorIA.huellaDeGuardada(g.h[r[1]]);
    if (!h) return;
    cajon.push(h);
    cajonDesc.push(MotorIA.descDeGuardado(g.d[r[1]]));
    usados.push(k);
  });
  const r = await MotorIA.analizar(c, { cajon, cajonDesc });
  window.__guardados[id] = {
    h: r.huellas.map((x) => MotorIA.huellaAGuardar(x)),
    d: (r.descriptores || []).map((x) => MotorIA.descAGuardar(x)),
  };
  return {
    ancho: r.ancho, alto: r.alto, tiempos: r.tiempos, cajon: usados,
    calcetines: r.calcetines.map((k) => ({ etiqueta: [k.huella.etiqueta[0] / r.ancho, k.huella.etiqueta[1] / r.alto] })),
    S: r.S.map((f) => Array.from(f, (v) => (Number.isFinite(v) ? v : null))),
  };
};
</script>`;

function servidor(dirCasos) {
  const srv = http.createServer((req, res) => {
    const ruta = decodeURIComponent(req.url.split('?')[0]);
    const cab = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cache-Control': 'no-store' };
    if (ruta === '/__banco.html') { res.writeHead(200, { ...cab, 'Content-Type': TIPOS['.html'] }); res.end(PAGINA); return; }
    const enCasos = ruta.startsWith('/__casos/');
    const base = enCasos ? dirCasos : ASSETS;
    const archivo = path.normalize(path.join(base, enCasos ? ruta.slice(9) : ruta));
    if (!archivo.startsWith(base) || !fs.existsSync(archivo) || !fs.statSync(archivo).isFile()) { res.writeHead(404, cab); res.end(); return; }
    res.writeHead(200, { ...cab, 'Content-Type': TIPOS[path.extname(archivo)] || 'application/octet-stream' });
    fs.createReadStream(archivo).pipe(res);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

async function abrirNavegador() {
  let pw;
  try { pw = require('playwright'); } catch (e) {
    throw new Error('Falta Playwright. Instálalo con: npm install --no-save playwright');
  }
  const args = ['--no-sandbox'];
  if (process.env.CHROME) return pw.chromium.launch({ executablePath: process.env.CHROME, args });
  try { return await pw.chromium.launch({ channel: 'chrome', args }); } catch (e) { return pw.chromium.launch({ args }); }
}

// Para cada calcetín del cajón del caso: [foto de origen, índice detectado en esa foto] o null
function referenciasCajon(caso, inversos) {
  return (caso.cajon || []).map((c) => {
    if (!c || !c.sesion || !inversos.has(c.sesion)) return null;
    const d = inversos.get(c.sesion).get(c.i);
    return d == null ? null : [c.sesion, d];
  });
}

/* ------------------------------------------------------------ programa */

async function principal() {
  const args = process.argv.slice(2);
  let dir = path.join(__dirname, 'casos-reales'), umbral = null, barrido = false, minimo = null, sinCajon = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--umbral') umbral = parseFloat(args[++i]);
    else if (args[i] === '--minimo') minimo = parseInt(args[++i], 10);
    else if (args[i] === '--barrido') barrido = true;
    else if (args[i] === '--sin-cajon') sinCajon = true;
    else dir = path.resolve(args[i]);
  }
  const archivos = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
  if (!archivos.length) {
    console.log(`No hay casos en ${dir}. Impórtalos con: node herramientas/importar-casos.js <archivo exportado> --todas`);
    return 0;
  }
  for (const f of ['modelos/slimsam-encoder-q.onnx', 'modelos/slimsam-decoder-q.onnx', 'modelos/dinov2-small-q.onnx', 'ort/ort.wasm.min.js']) {
    if (!fs.existsSync(path.join(ASSETS, f))) throw new Error(`Falta app/src/main/assets/${f} (mira los pasos de descarga en .github/workflows/compilar-apk.yml)`);
  }
  globalThis.Emparejador = require(path.join(ASSETS, 'emparejador.js'));
  require(path.join(ASSETS, 'motor-ia.js'));
  const M = globalThis.MotorIA;
  if (umbral == null || !Number.isFinite(umbral)) umbral = M.CFG.umbralBase;

  // por orden de fecha: un calcetín del cajón tiene que salir de una foto ya analizada
  const casos = archivos.map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  casos.sort((p, q) => String(p.fecha || p.id).localeCompare(String(q.fecha || q.id)));
  if (sinCajon) for (const c of casos) { c.cajon = []; c.parejasCajon = []; }

  const srv = await servidor(dir);
  const url = `http://127.0.0.1:${srv.address().port}`;
  const nav = await abrirNavegador();
  const lineas = [];
  const tot = { casos: 0, esperados: 0, detectados: 0, parejas: 0, deFoto: 0, conCajon: 0, sinCajon: 0,
    bien: 0, mal: 0, repetidas: 0, perdidas: 0, ms: 0, roto: 0 };
  const guardados = [];
  const inversos = new Map();   // id del caso -> (calcetín del caso -> índice detectado)
  try {
    const pag = await nav.newPage();
    pag.on('pageerror', (e) => console.error('  [página] ' + e.message));
    await pag.goto(url + '/__banco.html');
    for (const caso of casos) {
      const refs = referenciasCajon(caso, inversos);
      let det;
      try {
        det = await pag.evaluate(([u, id, r]) => window.analizarCaso(u, id, r),
          [`${url}/__casos/${encodeURIComponent(caso.foto)}`, caso.id, refs]);
      } catch (e) {
        tot.casos++; tot.roto++;
        lineas.push(`${caso.id}: NO SE HA PODIDO ANALIZAR (${String(e.message).split('\n')[0]})`);
        continue;
      }
      const n = det.calcetines.length;
      const deDet = corresponder(caso, det);
      const inv = new Map();
      deDet.forEach((j, d) => { if (j >= 0) inv.set(j, d); });
      inversos.set(caso.id, inv);
      const S = matriz(det.S);
      const parejas = S.length ? M.emparejar(S, umbral, n).parejas.map((p) => [p.a, p.b]) : [];
      const r = evaluar(caso, det, parejas);
      guardados.push({ caso, det, S, n });
      const repetidas = r.mal.filter((m) => m.repetida).length;
      tot.casos++; tot.esperados += r.esperados; tot.detectados += r.detectados; tot.parejas += r.parejas;
      tot.deFoto += r.deFoto; tot.conCajon += r.conCajon; tot.sinCajon += r.sinCajon;
      tot.bien += r.bien; tot.mal += r.mal.length; tot.repetidas += repetidas; tot.perdidas += r.perdidas.length;
      tot.ms += det.tiempos.total;
      lineas.push(`${String(caso.id).padEnd(16)} calcetines ${r.detectados}/${r.esperados}` +
        (r.cajon ? `  cajón ${r.cajonUsado}/${r.cajon}` : '') +
        `  parejas bien ${r.bien}/${r.parejas}` + (r.conCajon ? ` (${r.conCajon} con el cajón)` : '') +
        (r.mal.length ? `  MAL: ${r.mal.map(textoPar).join(', ')}` : '') +
        (r.perdidas.length ? `  NO VISTAS: ${r.perdidas.map((k) => k.split('|').map(etiqueta).join('+')).join(', ')}` : '') +
        (r.sinCajon ? `  sin medir: ${r.sinCajon}` : '') +
        `  ${(det.tiempos.total / 1000).toFixed(1)} s` + (caso.corregida ? '  (corregida a mano)' : ''));
    }
  } finally {
    await nav.close();
    srv.close();
  }
  const fallos = Number.isFinite(minimo) ? (tot.bien < minimo ? 1 : 0) + tot.roto : tot.mal + tot.perdidas + tot.roto;
  const resumen = `${tot.casos} casos · umbral ${umbral.toFixed(3)} · calcetines ${tot.detectados}/${tot.esperados}` +
    ` · parejas bien ${tot.bien}/${tot.parejas}` + (tot.conCajon ? ` (${tot.deFoto} en la foto, ${tot.conCajon} con el cajón)` : '') +
    ` · mal ${tot.mal}` + (tot.repetidas ? ` (${tot.repetidas} ya deshechas en la app)` : '') +
    ` · no vistas ${tot.perdidas}` + (tot.sinCajon ? ` · sin medir ${tot.sinCajon}` : '') +
    (tot.roto ? ` · sin analizar ${tot.roto}` : '') +
    ` · ${(tot.ms / 1000 / Math.max(1, tot.casos - tot.roto)).toFixed(1)} s/foto` +
    (Number.isFinite(minimo) ? ` · mínimo exigido: ${minimo} parejas bien` : '');
  console.log(lineas.join('\n'));
  console.log('\n' + resumen);
  if (tot.mal) console.log('* = pareja falsa que ya deshiciste en la app');

  let tabla = '';
  if (barrido && guardados.length) {
    tabla = '\numbral  bien  mal  no vistas\n';
    for (let T = 0.10; T <= 0.40001; T += 0.01) {
      let bien = 0, mal = 0, perd = 0;
      for (const g of guardados) {
        const r = evaluar(g.caso, g.det, g.S.length ? M.emparejar(g.S, T, g.n).parejas.map((p) => [p.a, p.b]) : []);
        bien += r.bien; mal += r.mal.length; perd += r.perdidas.length;
      }
      tabla += `${T.toFixed(2)}   ${String(bien).padStart(4)}  ${String(mal).padStart(3)}  ${String(perd).padStart(5)}\n`;
    }
    console.log(tabla);
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
      `### Banco de pruebas: ${path.basename(dir)}\n\n${fallos ? '⚠️' : '✅'} ${resumen}\n\n\`\`\`\n${lineas.join('\n')}\n${tabla}\`\`\`\n`);
  }
  return fallos ? 1 : 0;
}

if (require.main === module) {
  principal().then((c) => { process.exitCode = c; }, (e) => { console.error(e.message || e); process.exitCode = 2; });
}

module.exports = { corresponder, evaluar, referenciasCajon };

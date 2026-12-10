#!/usr/bin/env node
/*
 * importar-casos.js — Saca los casos de prueba de un archivo exportado por la app
 * («Exportar datos para mejorar») y los deja listos para banco-reales.js.
 *
 * Un caso de prueba es una foto que guardaste con la casilla «Guardar la foto como caso
 * de prueba»: la foto entera y las parejas que diste por buenas al pulsar Hecho.
 *
 * Con --todas se importan también las demás fotos analizadas con el motor con IA en las que
 * pulsaste Hecho: la app guarda de cada una la foto (reducida a 1600 px), dónde estaba cada
 * calcetín y las parejas con las que te quedaste. Así el banco aprovecha todas tus fotos,
 * no solo las marcadas como caso de prueba.
 *
 * Además, cada caso apunta qué calcetines había en el cajón en ese momento y de qué foto
 * salieron, para que banco-reales.js pueda medir también las parejas con el cajón.
 *
 * Uso:  node herramientas/importar-casos.js calcetines-datos-2026-11-10.json [carpeta] [--todas]
 *
 * Por defecto escribe en herramientas/casos-reales/ (no se sube al repositorio):
 *   <id>.jpg   la foto
 *   <id>.json  dónde está cada calcetín, qué parejas son las correctas (en la foto y con el
 *              cajón) y qué calcetines había en el cajón
 */
'use strict';
const fs = require('fs');
const path = require('path');

function leerSesion(texto) {
  try { return typeof texto === 'string' ? JSON.parse(texto) : texto; } catch (e) { return null; }
}

function importar(archivo, destino, opciones) {
  const op = opciones || {};
  const exp = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  if (!exp || exp.app !== 'calcetines' || !exp.datos) throw new Error('No es un archivo exportado por la app Calcetines');
  fs.mkdirSync(destino, { recursive: true });
  const res = { nuevos: 0, repetidos: 0, descartados: 0, casos: 0, revisadas: 0, parejasFoto: 0, parejasCajon: 0, cajonSinOrigen: 0 };

  // todas las sesiones, y de qué foto salió cada calcetín que entró en el cajón
  const sesiones = [];
  const origen = new Map();   // id del calcetín del cajón -> { sesion, i }
  for (const [clave, texto] of Object.entries(exp.datos)) {
    if (!clave.startsWith('ses_')) continue;
    const s = leerSesion(texto);
    if (!s || !s.id) continue;
    sesiones.push(s);
    for (const a of s.alCajon || []) if (a && a.id != null && Number.isInteger(a.i)) origen.set(a.id, { sesion: s.id, i: a.i });
  }
  sesiones.sort((p, q) => String(p.fecha || '').localeCompare(String(q.fecha || '')));

  for (const s of sesiones) {
    if (!s.caso && !op.todas) continue;
    const m = /^data:image\/jpeg;base64,(.+)$/.exec(s.foto || '');
    if (!m || s.motor !== 'ia' || !Array.isArray(s.calcetines) || !s.calcetines.length) { res.descartados++; continue; }
    const n = s.nFoto;
    const final = (s.final || []).filter((p) => Array.isArray(p) && p.length >= 2);
    // calcetines del cajón en el momento de la foto (en el mismo orden que en la matriz de la app)
    const cajon = (s.cajonIds || []).map((id) => {
      const o = origen.get(id);
      if (!o) res.cajonSinOrigen++;
      return o ? { id, sesion: o.sesion, i: o.i } : { id, sesion: null, i: -1 };
    });
    const parejas = final.filter(([a, b]) => a < n && b < n);
    // pareja con el cajón: [calcetín de la foto, posición en la lista del cajón]
    const parejasCajon = final.filter(([a, b]) => (a < n) !== (b < n))
      .map(([a, b]) => (a < n ? [a, b - n] : [b, a - n]))
      .filter(([, k]) => k >= 0 && k < cajon.length);
    // parejas que propuso la app y deshiciste (sirven para ver qué parejas falsas se repiten)
    const clave = (a, b) => (a < b ? a + '-' + b : b + '-' + a);
    const finales = new Set(final.map(([a, b]) => clave(a, b)));
    const rechazadas = (s.prediccion || []).filter((p) => Array.isArray(p) && !finales.has(clave(p[0], p[1])))
      .map((p) => [p[0], p[1]]);
    const caso = {
      id: s.id, foto: s.id + '.jpg', origen: 'app', fecha: s.fecha, version: s.version,
      tipo: s.caso ? 'caso' : 'revisada',
      metrica: s.metrica || null, umbral: s.umbral, nivel: s.nivel,
      corregida: !!s.corregida,
      calcetines: s.calcetines.slice(0, n).map((c) => ({ centro: c.centro, caja: c.caja })),
      parejas,
      cajon,
      parejasCajon,
      rechazadas,
      // compatibilidad con versiones anteriores de banco-reales.js
      conCajon: parejasCajon.map(([a]) => a),
    };
    const json = path.join(destino, s.id + '.json');
    if (fs.existsSync(json)) res.repetidos++; else res.nuevos++;
    if (s.caso) res.casos++; else res.revisadas++;
    res.parejasFoto += parejas.length;
    res.parejasCajon += parejasCajon.length;
    fs.writeFileSync(path.join(destino, caso.foto), Buffer.from(m[1], 'base64'));
    fs.writeFileSync(json, JSON.stringify(caso, null, 1));
  }
  return res;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const todas = args.includes('--todas');
  const resto = args.filter((a) => a !== '--todas');
  const archivo = resto[0];
  const destino = resto[1] || path.join(__dirname, 'casos-reales');
  if (!archivo) {
    console.error('Uso: node herramientas/importar-casos.js <archivo exportado .json> [carpeta de destino] [--todas]');
    process.exit(2);
  }
  try {
    const r = importar(archivo, destino, { todas });
    console.log(`Fotos nuevas: ${r.nuevos} · ya estaban: ${r.repetidos} · descartadas: ${r.descartados}`);
    console.log(`Casos de prueba: ${r.casos} · otras fotos revisadas: ${r.revisadas}`);
    console.log(`Parejas confirmadas: ${r.parejasFoto} dentro de la foto · ${r.parejasCajon} con el cajón`);
    if (r.cajonSinOrigen) console.log(`Calcetines del cajón sin su foto de origen en el archivo: ${r.cajonSinOrigen} (sus parejas no se podrán medir)`);
    console.log(`Carpeta: ${destino}`);
    if (!r.nuevos && !r.repetidos) {
      console.log(todas
        ? 'El archivo no trae ninguna foto analizada con el motor con IA.'
        : 'El archivo no trae ningún caso de prueba. Marca la casilla «Guardar la foto como caso de prueba» al pulsar Hecho, o usa --todas para importar todas tus fotos.');
    }
  } catch (e) {
    console.error('No se ha podido importar: ' + e.message);
    process.exit(1);
  }
}

module.exports = { importar };

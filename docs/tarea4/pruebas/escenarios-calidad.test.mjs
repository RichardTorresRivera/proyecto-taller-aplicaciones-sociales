import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const directorio = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const raiz = resolve(directorio, '../..');
const escenarios = readFileSync(resolve(directorio, 'escenarios-calidad.md'), 'utf8');
const analisis = readFileSync(resolve(directorio, 'analisis-estatico.md'), 'utf8');
const entradas = escenarios.split(/^### EC-\d+ — /m).slice(1);

const specs = readdirSync(resolve(raiz, 'specs'), { withFileTypes: true })
  .filter(d => d.isDirectory())
  .map(d => readFileSync(resolve(raiz, 'specs', d.name, 'spec.md'), 'utf8'))
  .join('\n');

test('RF-1101: al menos ocho escenarios de seis partes con atributo, origen y prioridad', () => {
  assert.ok(entradas.length >= 8);
  for (const entrada of entradas) {
    for (const campo of ['Atributo', 'Origen', 'Fuente', 'Estímulo', 'Artefacto', 'Entorno', 'Respuesta', 'Medida de respuesta']) {
      assert.ok(entrada.includes(`**${campo}:**`), `Falta ${campo}`);
    }
  }
  const ids = [...escenarios.matchAll(/^### (EC-\d+)/gm)].map(m => m[1]);
  for (const id of ids) assert.match(escenarios, new RegExp(`\\| ${id} \\| \\([AMB], [AMB]\\) \\|`), `${id} sin prioridad`);
});

test('RF-1102: cada escenario cita evidencia existente y declara su estado sin sobreafirmar', () => {
  for (const entrada of entradas) {
    assert.match(entrada, /\*\*Estado:\*\* (Verificado|Parcial|Pendiente)\./);
    const evidencia = entrada.match(/\*\*Evidencia:\*\* (.+)/)[1];
    assert.match(evidencia, /\]\(([^)]+)\)/, 'La evidencia debe enlazar un archivo');
  }
  const pico = entradas.find(e => e.startsWith('Pico dominical'));
  assert.match(pico, /k6 .*no se ha ejecutado/);
  assert.match(escenarios, /no en una\s+ejecución de esta elaboración/);
});

test('RF-1103: el análisis estático registra comandos, salidas y mitigación de cada hallazgo alto o crítico', () => {
  for (const paquete of ['Raíz', 'api', 'tarea3']) assert.ok(analisis.includes(`| ${paquete}`), `Falta ${paquete}`);
  for (const seccion of ['Typecheck', 'ESLint', '`npm audit`']) assert.ok(analisis.includes(seccion));
  assert.match(analisis, /--omit=dev/);
  const filas = analisis.split('\n').filter(l => /^\| H-\d+ \|/.test(l));
  assert.ok(filas.length >= 5);
  for (const fila of filas) {
    const celdas = fila.split('|').map(c => c.trim()).filter(Boolean);
    assert.match(celdas[2], /Alta|Crítica/);
    assert.ok(celdas[5].length > 10, `Sin mitigación en ${celdas[0]}`);
  }
});

test('RNF-1101: los enlaces locales resuelven y los RNF citados existen en specs', () => {
  for (const documento of [escenarios, analisis]) {
    for (const enlace of documento.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
      if (/^https?:/.test(enlace[1])) continue;
      assert.ok(existsSync(resolve(directorio, enlace[1])), `Enlace roto: ${enlace[1]}`);
    }
    for (const rnf of new Set(documento.match(/RNF-\d+/g))) {
      assert.ok(specs.includes(`**${rnf}`), `${rnf} no existe en specs/`);
    }
  }
});

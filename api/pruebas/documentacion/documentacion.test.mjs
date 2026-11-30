import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const codigo = readFileSync(new URL('../../../infra/documentacion/inicializar.js', import.meta.url), 'utf8');

test('RNF-106 RNF-101: Swagger no persiste autorizacion ni utiliza validador externo', () => {
  let configuracion;
  const autorizaciones = [];
  let borrado;
  let recargado = false;
  const window = {
    SwaggerUIBundle: (valor) => { configuracion = valor; return { preauthorizeApiKey: (...datos) => autorizaciones.push(datos) }; },
    location: { reload: () => { recargado = true; } },
  };
  runInNewContext(codigo, { window, URL, document: { getElementById: () => ({ addEventListener: (_evento, accion) => { borrado = accion; } }) } });
  assert.equal(configuracion.persistAuthorization, false);
  assert.equal(configuracion.validatorUrl, null);
  assert.equal(configuracion.queryConfigEnabled, false);
  assert.equal(configuracion.withCredentials, false);
  assert.equal(configuracion.url, 'openapi.json');
  configuracion.responseInterceptor({ status: 200, url: 'https://api.example/v1/acceso/equipo/activar', obj: { jwt: 'jwt-ficticio' } });
  assert.deepEqual(autorizaciones[0], ['sesion', 'jwt-ficticio']);
  configuracion.responseInterceptor({ status: 401, url: 'https://api.example/v1/acceso/equipo/activar', obj: { jwt: 'no-guardar' } });
  assert.equal(autorizaciones.length, 1);
  borrado();
  assert.equal(recargado, true);
  assert.doesNotMatch(codigo, /localStorage|sessionStorage|console\.|fetch\(/);
});

test('RNF-106: HTML solo carga scripts locales y no contiene credenciales preconfiguradas', () => {
  const html = readFileSync(new URL('../../../infra/documentacion/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /<script[^>]+src="https?:|Bearer |SGC1:|tokenEnlace/);
  assert.match(html, /name="referrer" content="no-referrer"/);
});

test('RNF-106 RNF-103: Bicep de documentacion solo crea Storage aislado HTTPS con login RBAC', () => {
  const destino = mkdtempSync(join(process.env.RUNNER_TEMP ?? '/tmp/opencode', 'documentacion-test-'));
  try {
    const archivo = join(destino, 'plantilla.json');
    const fuente = new URL('../../../infra/documentacion.bicep', import.meta.url).pathname;
    if (process.env.BICEP_BIN) {
      execFileSync(process.env.BICEP_BIN, ['build', fuente, '--outfile', archivo]);
    } else {
      execFileSync('az', ['bicep', 'build', '--file', fuente, '--outfile', archivo]);
    }
    const plantilla = JSON.parse(readFileSync(archivo, 'utf8'));
    assert.equal(plantilla.resources.length, 1);
    const almacen = plantilla.resources[0];
    assert.equal(almacen.type, 'Microsoft.Storage/storageAccounts');
    assert.equal(almacen.properties.supportsHttpsTrafficOnly, true);
    assert.equal(almacen.properties.minimumTlsVersion, 'TLS1_2');
    assert.equal(almacen.properties.allowBlobPublicAccess, false);
    assert.equal(almacen.properties.allowSharedKeyAccess, false);
    assert.match(plantilla.parameters.nombre.defaultValue, /sigecatdocsprod/);
  } finally {
    rmSync(destino, { recursive: true, force: true });
  }
});

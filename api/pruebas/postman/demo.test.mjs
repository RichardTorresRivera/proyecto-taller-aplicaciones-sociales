import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const coleccion = JSON.parse(readFileSync(new URL('../../postman/demo.postman_collection.json', import.meta.url), 'utf8'));
const openapi = JSON.parse(readFileSync(new URL('../../openapi.json', import.meta.url), 'utf8'));

test('RF-101 RF-102: colección demo usa rutas reales, clave variable y JWT heredado sin credenciales publicadas', () => {
  assert.equal(coleccion.auth.type, 'bearer');
  assert.equal(coleccion.auth.bearer[0].value, '{{jwt}}');
  for (const elemento of coleccion.item) {
    const ruta = elemento.request.url.replace('{{baseUrl}}', '');
    assert.ok(openapi.paths[ruta]?.[elemento.request.method.toLowerCase()], `Ruta no publicada: ${ruta}`);
    const clave = elemento.request.header.find(cabecera => cabecera.key === 'Ocp-Apim-Subscription-Key');
    assert.equal(clave.value, '{{apimClave}}');
  }
  assert.equal(coleccion.variable, undefined);
});

test('RF-111: activación mantiene el dispositivo y no envía PIN ni JWT previo', () => {
  const activar = coleccion.item[0].request;
  assert.equal(activar.auth.type, 'noauth');
  assert.deepEqual(JSON.parse(activar.body.raw), { token: '{{tokenEnlace}}', dispositivoId: '{{dispositivoId}}' });
});

test('RF-112: los scripts Postman conservan JWT y token rotado solo tras respuestas correctas', () => {
  for (const elemento of coleccion.item.slice(0, 2)) {
    const codigo = elemento.event[0].script.exec.join('\n');
    for (const estado of [200, 401]) {
      const variables = new Map();
      const pm = {
        test: () => {},
        response: { code: estado, json: () => ({ jwt: 'jwt-ficticio', tokenRenovacion: 'renovacion-ficticia', contexto: { cuentaId: 'cuenta-ficticia' } }) },
        environment: { set: (nombre, valor) => variables.set(nombre, valor) },
      };
      runInNewContext(codigo, { pm });
      if (estado === 200) {
        assert.equal(variables.get('jwt'), 'jwt-ficticio');
        assert.equal(variables.get('tokenRenovacion'), 'renovacion-ficticia');
      } else {
        assert.equal(variables.size, 0);
      }
    }
  }
});

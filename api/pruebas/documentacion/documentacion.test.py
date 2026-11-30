import base64
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import tarfile
import tempfile
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as xml

RAIZ = Path(__file__).resolve().parents[3]


def cargar(nombre):
    spec = importlib.util.spec_from_file_location(nombre.replace('-', '_'), RAIZ / 'infra/scripts' / (nombre + '.py'))
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)
    return modulo


preparacion = cargar('preparar-documentacion')
publicacion = cargar('publicar-documentacion')


class PruebasDocumentacion(unittest.TestCase):
    def test_RNF106_integridad_fijada_rechaza_assets_alterados(self):
        self.assertEqual(preparacion.VERSION, '5.33.2')
        self.assertEqual(len(base64.b64decode(preparacion.INTEGRIDAD)), 64)
        with self.assertRaisesRegex(ValueError, 'Integridad'):
            preparacion.verificar_archivo(b'contenido alterado')

    def test_RNF106_RNF103_rechaza_http_credenciales_y_origen_inyectado(self):
        for url in ['http://docs.example', 'https://usuario:clave@docs.example', 'https://*.example', 'https://host<origin>', 'https://docs.example/#token']:
            with self.assertRaises(ValueError):
                preparacion.validar_https(url, origen=True)
        with self.assertRaises(ValueError):
            preparacion.validar_https('https://docs.example/ruta', origen=True)

    def test_RNF106_publica_solo_assets_y_contrato_sin_credenciales(self):
        contenido = io.BytesIO()
        with tarfile.open(fileobj=contenido, mode='w:gz') as paquete:
            for nombre in ['swagger-ui-bundle.js', 'swagger-ui.css', 'LICENSE']:
                datos = ('asset de prueba ' + nombre).encode()
                miembro = tarfile.TarInfo('package/' + nombre)
                miembro.size = len(datos)
                paquete.addfile(miembro, io.BytesIO(datos))
        datos = contenido.getvalue()
        integridad = base64.b64encode(hashlib.sha512(datos).digest()).decode()
        with tempfile.TemporaryDirectory(dir=os.environ.get('RUNNER_TEMP', '/tmp/opencode')) as destino:
            with patch.object(preparacion, 'INTEGRIDAD', integridad), patch.object(preparacion, 'urlopen', return_value=io.BytesIO(datos)):
                preparacion.preparar(destino, 'https://api.example/v1')
            contrato = json.loads((Path(destino) / 'openapi.json').read_text())
            self.assertEqual(contrato['servers'][0]['url'], 'https://api.example/v1')
            self.assertEqual(contrato['paths'], json.loads((RAIZ / 'api/openapi.json').read_text())['paths'])
            self.assertEqual(set(fila.name for fila in Path(destino).iterdir()), {'swagger-ui-bundle.js', 'swagger-ui.css', 'LICENSE', 'index.html', 'inicializar.js', 'openapi.json', 'version.json'})

    def test_RNF106_RF101_cors_agrega_origen_sin_reemplazar_frontend_ni_clave_host(self):
        anterior = (RAIZ / 'infra/politicas/global.xml').read_text().replace('__URL_WEB__', 'https://sigecat.invalid').replace('__ORIGEN_DOCUMENTACION__', '')
        actualizado = publicacion.politica_con_origen(anterior, 'https://docs.example/')
        actualizado = publicacion.politica_con_origen(actualizado, 'https://docs.example')
        raiz = xml.fromstring(actualizado)
        self.assertEqual([fila.text for fila in raiz.findall('./inbound/cors/allowed-origins/origin')], ['https://sigecat.invalid', 'https://docs.example'])
        self.assertEqual(raiz.find('./inbound/set-header/value').text, '{{clave-host-funciones}}')
        self.assertEqual(raiz.find('./inbound/cors').get('terminate-unmatched-request'), 'true')
        with self.assertRaisesRegex(ValueError, 'comodines'):
            publicacion.politica_con_origen(anterior.replace('https://sigecat.invalid', '*'), 'https://docs.example')

    def test_RNF106_RF101_errores_401_conservan_jwt_y_cors_solo_para_origenes_explicitos(self):
        politica = (RAIZ / 'infra/politicas/api.xml').read_text()
        nueva = publicacion.politica_errores_cors(politica, ['https://docs.example'])
        raiz = xml.fromstring(nueva)
        self.assertEqual(len(raiz.findall('.//validate-jwt')), 1)
        self.assertEqual(raiz.find('.//validate-jwt').get('require-expiration-time'), 'true')
        for respuesta in raiz.findall('.//return-response'):
            self.assertEqual(respuesta.find('set-status').get('code'), '401')
            self.assertEqual(respuesta.find('set-body').text, '{"codigo":"acceso_denegado"}')
            cabeceras = respuesta.findall("set-header[@name='Access-Control-Allow-Origin']")
            self.assertEqual(len(cabeceras), 1)
            self.assertIn('origen == "https://docs.example"', cabeceras[0].find('value').text)
            self.assertNotIn('*', cabeceras[0].find('value').text)

    def test_RNF106_politicas_se_leen_rawxml_para_no_escapar_dos_veces_expresiones(self):
        fuente = (RAIZ / 'infra/scripts/publicar-documentacion.py').read_text()
        self.assertIn("uri + '&format=rawxml'", fuente)
        self.assertIn("uri_api + '&format=rawxml'", fuente)
        politica = (RAIZ / 'infra/politicas/api.xml').read_text()
        nueva = publicacion.politica_errores_cors(politica, ['https://docs.example'])
        condicion = xml.fromstring(nueva).find('./inbound/choose/when').get('condition')
        self.assertIn('"POST"', condicion)
        self.assertNotIn('&quot;', condicion)


if __name__ == '__main__':
    unittest.main()

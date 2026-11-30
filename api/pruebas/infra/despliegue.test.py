"""RNF-103/RNF-104: orquestacion de infraestructura sin llamadas Azure reales."""
import contextlib
import importlib.util
import io
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from types import SimpleNamespace


RUTA = Path(__file__).resolve().parents[3] / 'infra/scripts/desplegar.py'
spec = importlib.util.spec_from_file_location('despliegue', RUTA)
despliegue = importlib.util.module_from_spec(spec)
spec.loader.exec_module(despliegue)


class PruebasDespliegue(unittest.TestCase):
    def test_rnf103_cli_acepta_json_azure_con_bom_sin_imprimir_su_contenido(self):
        resultado = SimpleNamespace(returncode=0, stdout='\ufeff{"estado":"Succeeded"}')
        with patch.object(despliegue.subprocess, 'run', return_value=resultado), \
             contextlib.redirect_stdout(io.StringIO()) as salida:
            self.assertEqual(despliegue.azure('rest'), {'estado': 'Succeeded'})
            self.assertEqual(salida.getvalue(), '')

    def entorno(self, temporal, **valores):
        return {
            'RUNNER_TEMP': temporal, 'GRUPO_RECURSOS': 'rg-sigecat-prod',
            'CORREO_PRESUPUESTO': 'operador@example.invalid',
            'INICIO_PRESUPUESTO': '2026-10-01T00:00:00Z', **valores,
        }

    def test_rnf103_rnf104_plan_sin_web_conserva_https_y_no_crea_recursos(self):
        llamadas = []

        def azure(*argumentos):
            llamadas.append(argumentos)
            if argumentos[:2] == ('keyvault', 'list'):
                return [{'name': 'boveda-pruebas'}]
            if argumentos[:3] == ('keyvault', 'secret', 'list'):
                return []
            return {'changes': []}

        with tempfile.TemporaryDirectory() as temporal:
            with patch.dict(os.environ, self.entorno(temporal, SOLO_PLAN='true', PUBLICAR_WEB='false'), clear=True), \
                 patch('sys.argv', ['desplegar.py']), patch.object(despliegue, 'azure', azure), \
                 patch.object(despliegue, 'leer_secreto', return_value='clave-ficticia'), \
                 contextlib.redirect_stdout(io.StringIO()):
                despliegue.principal()
            parametros = json.loads((Path(temporal) / 'sigecat-parametros.json').read_text())['parameters']
            self.assertFalse(parametros['publicarWeb']['value'])
            self.assertEqual(parametros['urlWebExterna']['value'], 'https://sigecat.invalid')
            self.assertFalse(any('create' in llamada for llamada in llamadas))

    def test_rnf104_grupo_existente_no_se_recrea_en_otra_region(self):
        llamadas = []

        def azure(*argumentos):
            llamadas.append(argumentos)
            if argumentos[:2] == ('group', 'exists'):
                return True
            raise RuntimeError('detener antes del bootstrap ficticio')

        with tempfile.TemporaryDirectory() as temporal:
            with patch.dict(os.environ, self.entorno(temporal, SOLO_PLAN='false', UBICACION='canadacentral'), clear=True), \
                 patch('sys.argv', ['desplegar.py']), patch.object(despliegue, 'azure', azure):
                with self.assertRaisesRegex(RuntimeError, 'bootstrap ficticio'):
                    despliegue.principal()
            self.assertFalse(any(llamada[:2] == ('group', 'create') for llamada in llamadas))

    def test_rnf103_rechaza_origen_http_antes_de_tocar_azure(self):
        with tempfile.TemporaryDirectory() as temporal:
            with patch.dict(os.environ, self.entorno(temporal, URL_WEB_EXTERNA='http://inseguro.invalid'), clear=True), \
                 patch('sys.argv', ['desplegar.py']), patch.object(despliegue, 'azure') as azure:
                with self.assertRaisesRegex(RuntimeError, 'HTTPS'):
                    despliegue.principal()
                azure.assert_not_called()

    def test_RNF106_despliegue_conserva_origen_documental_de_keyvault(self):
        def azure(*argumentos):
            if argumentos[:2] == ('keyvault', 'list'):
                return [{'name': 'boveda-pruebas'}]
            if argumentos[:3] == ('keyvault', 'secret', 'list'):
                return [{'name': 'origen-documentacion'}]
            return {'changes': []}

        def leer_secreto(_boveda, nombre, crear=False):
            return 'https://docs.example' if nombre == 'origen-documentacion' else 'clave-ficticia'

        with tempfile.TemporaryDirectory() as temporal:
            with patch.dict(os.environ, self.entorno(temporal, SOLO_PLAN='true', PUBLICAR_WEB='false'), clear=True), \
                 patch('sys.argv', ['desplegar.py']), patch.object(despliegue, 'azure', azure), \
                 patch.object(despliegue, 'leer_secreto', leer_secreto), contextlib.redirect_stdout(io.StringIO()):
                despliegue.principal()
            valores = json.loads((Path(temporal) / 'sigecat-parametros.json').read_text())['parameters']
            self.assertEqual(valores['origenDocumentacion']['value'], 'https://docs.example')
            self.assertEqual(valores['urlWebExterna']['value'], 'https://sigecat.invalid')
            self.assertFalse(valores['habilitarAsistenteLlm']['value'])
            self.assertTrue(valores['crearPresupuesto']['value'])

    def test_RNF104_asistente_y_presupuesto_reflejan_secreto_y_variable(self):
        def azure(*argumentos):
            if argumentos[:2] == ('keyvault', 'list'):
                return [{'name': 'boveda-pruebas'}]
            if argumentos[:3] == ('keyvault', 'secret', 'list'):
                return [{'name': 'asistente-clave'}]
            return {'changes': []}

        with tempfile.TemporaryDirectory() as temporal:
            with patch.dict(os.environ, self.entorno(temporal, SOLO_PLAN='true', CREAR_PRESUPUESTO='false'), clear=True), \
                 patch('sys.argv', ['desplegar.py']), patch.object(despliegue, 'azure', azure), \
                 patch.object(despliegue, 'leer_secreto', return_value='clave-ficticia'), \
                 contextlib.redirect_stdout(io.StringIO()):
                despliegue.principal()
            valores = json.loads((Path(temporal) / 'sigecat-parametros.json').read_text())['parameters']
            self.assertTrue(valores['habilitarAsistenteLlm']['value'])
            self.assertFalse(valores['crearPresupuesto']['value'])

    def test_RNF103_activar_apim_reintenta_al_leer_clave_host(self):
        intentos = {'keys': 0}

        def azure(*argumentos):
            if argumentos[:3] == ('functionapp', 'keys', 'list'):
                intentos['keys'] += 1
                if intentos['keys'] == 1:
                    raise RuntimeError('host reiniciando')
                return {'functionKeys': {'default': 'clave-host-ok'}}
            return {}

        with tempfile.TemporaryDirectory() as temporal:
            (Path(temporal) / 'sigecat-parametros.json').write_text(json.dumps({'parameters': {'publicarPoliticas': {'value': False}}}))
            with patch.dict(os.environ, self.entorno(temporal, NOMBRE_BOVEDA='boveda', NOMBRE_FUNCIONES='func'), clear=True), \
                 patch('sys.argv', ['desplegar.py', '--activar-apim']), \
                 patch.object(despliegue, 'azure', azure), \
                 patch.object(despliegue, 'guardar_secreto') as guardar, \
                 patch.object(despliegue.time, 'sleep'):
                despliegue.principal()
            self.assertEqual(intentos['keys'], 2)
            guardar.assert_called_once_with('boveda', 'clave-host-funciones', 'clave-host-ok')


if __name__ == '__main__':
    unittest.main()

"""Publicacion acotada a documentacion; conserva la politica global y URL_WEB."""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time
import xml.etree.ElementTree as xml

spec = importlib.util.spec_from_file_location('preparar_documentacion', Path(__file__).with_name('preparar-documentacion.py'))
modulo = importlib.util.module_from_spec(spec)
spec.loader.exec_module(modulo)
preparar = modulo.preparar
validar_https = modulo.validar_https


def azure(*argumentos, salida=True):
    resultado = subprocess.run(['az', *argumentos, '--only-show-errors', '--output', 'json' if salida else 'none'], capture_output=True, text=True)
    if resultado.returncode:
        raise RuntimeError(f'Azure CLI fallo en {argumentos[0]}; salida sensible suprimida.')
    texto = resultado.stdout.lstrip('\ufeff').strip()
    if not texto:
        return None
    if texto.startswith('<'):
        return texto
    return json.loads(texto)


def politica_con_origen(politica, origen):
    origen = validar_https(origen, origen=True)
    raiz = xml.fromstring(politica)
    cors = raiz.find('./inbound/cors')
    if cors is None or cors.get('terminate-unmatched-request') != 'true':
        raise ValueError('Se requiere politica CORS existente y cerrada para otros origenes.')
    origenes = cors.find('allowed-origins')
    if origenes is None or any((fila.text or '').strip() == '*' for fila in origenes):
        raise ValueError('No se admite CORS con comodines.')
    if not any(fila.text == origen for fila in origenes):
        xml.SubElement(origenes, 'origin').text = origen
    return xml.tostring(raiz, encoding='unicode')


def con_reintentos(*argumentos):
    for intento in range(8):
        try:
            return azure(*argumentos, salida=False)
        except RuntimeError:
            if intento == 7:
                raise
            time.sleep(15)


def politica_errores_cors(politica, origenes):
    origenes = [validar_https(origen, origen=True) for origen in origenes]
    raiz = xml.fromstring(politica)
    comparaciones = ' || '.join('origen == ' + json.dumps(origen) for origen in origenes)
    for respuesta in raiz.findall('.//return-response'):
        estado = respuesta.find('set-status')
        if estado is None or estado.get('code') != '401':
            continue
        for cabecera in list(respuesta.findall('set-header')):
            if cabecera.get('name', '').lower() == 'access-control-allow-origin':
                respuesta.remove(cabecera)
        cabecera = xml.Element('set-header', {'name': 'Access-Control-Allow-Origin', 'exists-action': 'override'})
        xml.SubElement(cabecera, 'value').text = '@{ var origen = context.Request.Headers.GetValueOrDefault("Origin", ""); return (' + comparaciones + ') ? origen : ""; }'
        cuerpo = respuesta.find('set-body')
        posicion = list(respuesta).index(cuerpo) if cuerpo is not None else len(respuesta)
        respuesta.insert(posicion, cabecera)
        if not any(fila.get('name', '').lower() == 'vary' for fila in respuesta.findall('set-header')):
            variar = xml.Element('set-header', {'name': 'Vary', 'exists-action': 'append'})
            xml.SubElement(variar, 'value').text = 'Origin'
            respuesta.insert(posicion + 1, variar)
    return xml.tostring(raiz, encoding='unicode')


def principal(argumentos):
    cuenta = azure('account', 'show')
    if cuenta['id'] != argumentos.suscripcion:
        raise ValueError('La suscripcion seleccionada no coincide; sin cambios.')
    despliegue = azure('deployment', 'group', 'show', '--resource-group', argumentos.grupo, '--name', 'sigecat-prod')
    salidas = {nombre: fila['value'] for nombre, fila in despliegue['properties']['outputs'].items()}
    raiz = Path(__file__).resolve().parents[2]
    with tempfile.TemporaryDirectory(prefix='sigecat-documentacion-', dir=os.environ.get('RUNNER_TEMP')) as temporal:
        plantilla = Path(temporal) / 'documentacion.json'
        if os.environ.get('BICEP_BIN'):
            subprocess.run([os.environ['BICEP_BIN'], 'build', str(raiz / 'infra/documentacion.bicep'), '--outfile', str(plantilla)], check=True)
        else:
            subprocess.run(['az', 'bicep', 'build', '--file', str(raiz / 'infra/documentacion.bicep'), '--outfile', str(plantilla)], check=True)
        parametros = ['--resource-group', argumentos.grupo, '--template-file', str(plantilla), '--parameters', 'ubicacion=' + argumentos.region]
        plan = azure('deployment', 'group', 'what-if', *parametros, '--no-pretty-print')
        for cambio in plan.get('changes', []):
            print(cambio['changeType'] + ': ' + cambio['resourceId'], flush=True)
        if not argumentos.publicar:
            return
        resultado = azure('deployment', 'group', 'create', *parametros, '--name', 'sigecat-documentacion')
        salidas_docs = {nombre: fila['value'] for nombre, fila in resultado['properties']['outputs'].items()}
        nombre = salidas_docs['nombreAlmacen']
        operador = azure('ad', 'signed-in-user', 'show')['id']
        permisos = azure('role', 'assignment', 'list', '--assignee', operador, '--scope', salidas_docs['idAlmacen'])
        if not any(fila['roleDefinitionId'].endswith('/ba92f5b4-2d11-453d-a403-e96b0029c9fe') for fila in permisos):
            azure('role', 'assignment', 'create', '--assignee-object-id', operador, '--assignee-principal-type', 'User', '--role', 'Storage Blob Data Contributor', '--scope', salidas_docs['idAlmacen'])
        con_reintentos('storage', 'blob', 'service-properties', 'update', '--account-name', nombre, '--auth-mode', 'login', '--static-website', 'true', '--index-document', 'index.html', '--404-document', 'index.html')
        almacen = azure('storage', 'account', 'show', '--resource-group', argumentos.grupo, '--name', nombre)
        origen = validar_https(almacen['primaryEndpoints']['web'], origen=True)
        preparar(Path(temporal) / 'sitio', salidas['urlApi'])
        con_reintentos('storage', 'blob', 'upload-batch', '--account-name', nombre, '--auth-mode', 'login', '--destination', '$web', '--source', str(Path(temporal) / 'sitio'), '--overwrite', 'true', '--content-cache-control', 'no-store')
        uri = 'https://management.azure.com/subscriptions/' + cuenta['id'] + '/resourceGroups/' + argumentos.grupo + '/providers/Microsoft.ApiManagement/service/' + salidas['nombreApim'] + '/policies/policy?api-version=2024-05-01'
        existente = azure('rest', '--method', 'get', '--url', uri + '&format=rawxml')
        politica = existente if isinstance(existente, str) else existente['properties']['value']
        global_actualizada = politica_con_origen(politica, origen)
        cuerpo = Path(temporal) / 'politica.json'
        descriptor = os.open(cuerpo, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(descriptor, 'w') as archivo:
            json.dump({'properties': {'format': 'rawxml', 'value': global_actualizada}}, archivo)
        azure('rest', '--method', 'put', '--url', uri, '--body', '@' + str(cuerpo), salida=False)
        uri_api = uri.replace('/policies/policy?', '/apis/sigecat/policies/policy?')
        existente_api = azure('rest', '--method', 'get', '--url', uri_api + '&format=rawxml')
        politica_api = existente_api if isinstance(existente_api, str) else existente_api['properties']['value']
        origenes = [fila.text for fila in xml.fromstring(global_actualizada).findall('./inbound/cors/allowed-origins/origin')]
        cuerpo.write_text(json.dumps({'properties': {'format': 'rawxml', 'value': politica_errores_cors(politica_api, origenes)}}))
        azure('rest', '--method', 'put', '--url', uri_api, '--body', '@' + str(cuerpo), salida=False)
        azure('keyvault', 'secret', 'set', '--vault-name', salidas['nombreBoveda'], '--name', 'origen-documentacion', '--value', origen, salida=False)
        print('Documentacion: ' + origen + '/', flush=True)
        print('OpenAPI: ' + origen + '/openapi.json', flush=True)
        print('CORS actualizado; URL_WEB y almacenamiento operativo sin cambios.', flush=True)


if __name__ == '__main__':
    analizador = argparse.ArgumentParser()
    analizador.add_argument('--suscripcion', required=True)
    analizador.add_argument('--grupo', default='rg-sigecat-prod')
    analizador.add_argument('--region', default='canadacentral')
    analizador.add_argument('--publicar', action='store_true')
    try:
        principal(analizador.parse_args())
    except (RuntimeError, ValueError) as error:
        raise SystemExit(str(error)) from None

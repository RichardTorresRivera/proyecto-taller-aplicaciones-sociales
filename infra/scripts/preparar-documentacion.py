"""Assets publicos versionados; nunca lee credenciales ni datos operativos."""
import argparse
import base64
import hashlib
import io
import json
import re
from pathlib import Path
import shutil
import tarfile
from urllib.parse import urlparse
from urllib.request import urlopen

RAIZ = Path(__file__).resolve().parents[2]
VERSION = '5.33.2'
INTEGRIDAD = 'MyrWX06zkJRYPnIau8Qj8F6KfzS+Qj8D9AR36vCWkkC9ts1r1DYF84apgCvZBzO2Wzm7G7loCd5VS+4JLWoyLQ=='
ARCHIVO = f'https://registry.npmjs.org/swagger-ui-dist/-/swagger-ui-dist-{VERSION}.tgz'


def validar_https(url, origen=False):
    partes = urlparse(url)
    if partes.scheme != 'https' or not partes.hostname or partes.username or partes.password or partes.query or partes.fragment:
        raise ValueError('Se requiere URL HTTPS sin credenciales, query ni fragmento.')
    if not re.fullmatch(r'[A-Za-z0-9.-]+', partes.hostname):
        raise ValueError('El host HTTPS debe ser un nombre DNS sin comodines.')
    if origen and partes.path not in ['', '/']:
        raise ValueError('El origen no puede contener rutas.')
    return url.rstrip('/')


def verificar_archivo(contenido):
    if base64.b64encode(hashlib.sha512(contenido).digest()).decode() != INTEGRIDAD:
        raise ValueError('Integridad Swagger UI incorrecta; no se publica.')


def preparar(destino, url_api):
    url_api = validar_https(url_api)
    destino = Path(destino).resolve()
    if destino == RAIZ or RAIZ in destino.parents:
        raise ValueError('Generar assets fuera del repositorio.')
    destino.mkdir(parents=True, exist_ok=True)
    with urlopen(ARCHIVO, timeout=90) as respuesta:
        contenido = respuesta.read()
    verificar_archivo(contenido)
    with tarfile.open(fileobj=io.BytesIO(contenido), mode='r:gz') as paquete:
        for nombre in ['swagger-ui-bundle.js', 'swagger-ui.css', 'LICENSE']:
            miembro = paquete.getmember('package/' + nombre)
            if not miembro.isfile():
                raise ValueError('Asset Swagger no es un archivo regular.')
            with paquete.extractfile(miembro) as archivo:
                (destino / nombre).write_bytes(archivo.read())
    for nombre in ['index.html', 'inicializar.js']:
        shutil.copyfile(RAIZ / 'infra/documentacion' / nombre, destino / nombre)
    contrato = json.loads((RAIZ / 'api/openapi.json').read_text())
    contrato['servers'] = [{'url': url_api, 'description': 'API Azure prod; frontend aplazado'}]
    (destino / 'openapi.json').write_text(json.dumps(contrato, ensure_ascii=False), encoding='utf-8')
    (destino / 'version.json').write_text(json.dumps({'swaggerUi': VERSION, 'integridad': 'sha512-' + INTEGRIDAD}), encoding='utf-8')


if __name__ == '__main__':
    analizador = argparse.ArgumentParser()
    analizador.add_argument('--destino', required=True)
    analizador.add_argument('--api-url', required=True)
    argumentos = analizador.parse_args()
    preparar(argumentos.destino, argumentos.api_url)

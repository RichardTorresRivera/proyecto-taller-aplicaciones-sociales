# Swagger UI y OpenAPI en Azure

Publicación de T001-154/RNF-106: cuenta Storage exclusiva en `rg-sigecat-prod`,
Canada Central, con HTTPS/TLS1.2 y sin claves compartidas. Solo se suben HTML,
JS/CSS locales de Swagger UI5.33.2, licencia, metadatos de versión y OpenAPI.
No se usa el almacén de evidencias/paquetes, ni Static Web Apps.

El endpoint web estático es anónimo por diseño. `allowBlobPublicAccess=false`
mantiene deshabilitado el acceso anónimo por endpoint Blob, pero no convierte
el sitio web estático en privado. Por eso esta cuenta no debe recibir nunca
credenciales, exports de Postman ni datos operativos.

## Publicar desde la terminal

Desde la raíz del repositorio, con Azure CLI autenticado y suscripción correcta:

```bash
export BICEP_BIN=/ruta/al/binario/bicep
export SUSCRIPCION="$(az account show --query id --output tsv)"

# Solo plan: no crea recursos.
PYTHONDONTWRITEBYTECODE=1 python3 infra/scripts/publicar-documentacion.py \
  --suscripcion "$SUSCRIPCION"

# Crear/publicar la documentación y actualizar CORS.
PYTHONDONTWRITEBYTECODE=1 python3 infra/scripts/publicar-documentacion.py \
  --suscripcion "$SUSCRIPCION" --publicar
```

Se necesita permiso de creación y asignación de roles, acceso a secretos y
lectura/actualización de políticas APIM. El script asigna Storage Blob Data
Contributor al operador únicamente en el almacén de documentación y usa
`--auth-mode login`. Descarga assets versionados y verifica SHA512 antes de subir.
Conserva el contenido de la política global y agrega solo el origen HTTPS.
Los errores401 de la política API añaden CORS para esos mismos orígenes
explícitos, sin retirar validación JWT ni cambiar el cuerpo genérico.
`URL_WEB` y los enlaces del frontend no se modifican.

El origen se guarda como `origen-documentacion` en Key Vault. El despliegue
backend lo recupera automáticamente para conservar CORS en futuras publicaciones;
se puede sobrescribir explícitamente mediante `ORIGEN_DOCUMENTACION`. Bicep
`origenDocumentacion` vacío conserva el comportamiento sin documentación.
La URL pública se imprime al finalizar. El presupuesto no detiene recursos;
medir costo real y consumo de crédito después de publicar.

URL publicada:
`https://sigecatdocsprod3nvjov55.z9.web.core.windows.net/`.
Contrato:
`https://sigecatdocsprod3nvjov55.z9.web.core.windows.net/openapi.json`.

## Utilizar desde otro dispositivo

1. Abrir la URL HTTPS de documentación.
2. **Authorize → suscripcion**: introducir tu clave APIM.
3. **Authorize → sesion**: introducir un JWT válido, sin anteponer `Bearer`.
4. Elegir un endpoint → **Try it out → Execute**.

También se puede activar/renovar desde Swagger. Usar el token del enlace y el
`dispositivoId` asociado que conservaste en el entorno Postman privado. No
generar un UUID diferente: el enlace ya está ligado al identificador anterior.
La respuesta correcta de activación/renovación carga el JWT en memoria de
Swagger; conservar privadamente el token de renovación más reciente.

No abrir el enlace `.invalid`: el frontend está aplazado. Los JWT vencen a los
15 minutos. Recargar la página o **Borrar autorización** descarta las credenciales
de Swagger, sin revocarlas en el servidor. La UI no las guarda en localStorage
ni envía el contrato a un validador externo. No mostrar tokens en la presentación.

La página es pública, la API no: sin suscripción/JWT/rol correcto las llamadas
siguen denegadas. Administración no equivale a coordinación; algunas rutas
devuelven403. **Try it out modifica producción** en endpoints de escritura:
no ejecutar cierres, revocaciones o retiro de consentimiento como exploración.

## Verificar

```bash
PYTHONDONTWRITEBYTECODE=1 python3 api/pruebas/documentacion/documentacion.test.py
BICEP_BIN="$BICEP_BIN" node --test api/pruebas/documentacion/documentacion.test.mjs
npm test
npm run typecheck
npm run lint
```

Las pruebas locales no equivalen a una prueba en navegador real. Publicación,
HTTP200 de assets y preflight CORS se registran con evidencia propia en
`docs/agent-trace/backend-documentacion-azure.json`.

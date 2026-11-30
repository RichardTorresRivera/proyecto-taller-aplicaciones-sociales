# Demo del backend con Postman

La API de producción está en
`https://sigecat-api-prod-3nvjov55n4pmw.azure-api.net/v1`.
No depende de Static Web Apps ni de un PIN enviado al servidor.

## Importar y ejecutar

1. Postman → Import → seleccionar
   `api/postman/demo.postman_collection.json` del repositorio.
2. Importar también el entorno privado generado en el equipo:
   `/tmp/opencode/sigecat-demo/administracion.postman_environment.json`.
3. Seleccionar **SIGECAT Azure — Administracion** en el selector de entornos.
4. Ejecutar **01 — Activar administración y obtener JWT**. El script posterior
   guarda `jwt` y `tokenRenovacion` en el entorno; no copiarlos a cada request.
5. Mostrar **03 — Mi sesión y roles**, **04 — Listar cuentas**,
   **05 — Listar ciclos** y **06 — Consultar ciclo abierto**.
6. Si pasan15 minutos, ejecutar **02 — Renovar JWT y token de renovación**.
   El token de renovación cambia: el script guarda el nuevo automáticamente.

El entorno privado contiene clave APIM, token del enlace, UUID del dispositivo
y sesión inicial. No subirlo a Git, publicarlo, sincronizarlo a un workspace
compartido ni mostrar sus valores en la presentación. El archivo y su carpeta
tienen permisos0600/0700. `/tmp` es temporal: conservar una copia privada
fuera del repositorio o guardar las credenciales en Postman Vault. Marcar un
valor como secret lo oculta visualmente, pero no sustituye el control de acceso.

El enlace se asocia al `dispositivoId` al activar: conservar ese UUID en Postman.
No generar uno distinto en cada llamada, ni reemitir/revocar enlaces para
resolver un JWT vencido. Conservar siempre el último token de renovación.
La página del enlace `.invalid` no funciona porque el frontend está aplazado;
Postman usa directamente el token con el endpoint HTTP.

## Documentación completa

La colección demo tiene seis solicitudes seguras para presentar el acceso y
consultas administrativas; no crea niños, grupos ni ciclos. Una lista vacía o
un ciclo abierto null es normal si aún no se han creado datos operativos.
Administración no equivale a coordinación: otros endpoints pueden devolver403
por el rol, aunque el JWT sea válido. No añadir roles para ocultar una denegación.

Para explorar las65 operaciones, importar `/tmp/opencode/sigecat-demo/openapi-azure.json`
en Postman (OpenAPI3.1 con servidor Azure) o usar `api/openapi.json`, cambiando
el servidor ilustrativo por la URL real. En la colección importada completa,
configurar `Ocp-Apim-Subscription-Key` y Bearer Token con las variables del
entorno privado. El contrato no contiene claves ni tokens.

No ejecutar automáticamente toda la colección OpenAPI: incluye escrituras,
revocaciones y cierres de ciclo. La colección demo evita esas operaciones.
Referencia de contratos: [backend-contratos.md](backend-contratos.md).

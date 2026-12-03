# Spec 011 — Escenarios de calidad y análisis estático de la tarea 4

## Alcance autorizado

Punto de la tarea 4 «Escenarios de calidad + análisis estático (typecheck, eslint,
npm audit)». El usuario lo pidió expresamente el 2026-11-02 en la rama
`tarea4/ia-arquitectura`. Entrega documental en `docs/tarea4/`. No se corrige
código, no se actualizan dependencias ni se cambia el modelo de datos: los
hallazgos se registran con su mitigación propuesta.

## Requisitos

- **RF-1101.** El documento de escenarios deberá incluir al menos 8 escenarios de
  calidad en formato de seis partes (fuente, estímulo, artefacto, entorno,
  respuesta, medida de respuesta), cada uno con su atributo ISO/IEC 25010, los
  RNF o R de origen y su prioridad en un árbol de utilidad.
- **RF-1102.** Cada escenario deberá citar evidencia que exista en el repositorio
  (pruebas que nombran el RNF o configuración) y declarar su estado
  (verificado, parcial o pendiente), sin presentar una prueba simulada como
  prueba física, de carga o de campo.
- **RF-1103.** El informe de análisis estático deberá registrar, para la raíz,
  `api` y `tarea3`, el comando ejecutado, la fecha, el código de salida y el
  resultado real de typecheck, ESLint y `npm audit` (total y sin dependencias de
  desarrollo), con una mitigación priorizada para cada hallazgo alto o crítico.
- **RNF-1101.** Los enlaces locales de ambos documentos deberán resolver dentro del
  repositorio y cada RNF citado deberá existir en `specs/`.

## Aceptación

Cada requisito tendrá una prueba documental con su identificador
(`docs/tarea4/pruebas/escenarios-calidad.test.mjs`, `node:test`, sin
dependencias). Se ejecutarán además `npm test`, `npm run typecheck` y
`npm run lint`. Una limitación del entorno o un fallo preexistente se registrará
como pendiente, sin declarar cierre aprobado.

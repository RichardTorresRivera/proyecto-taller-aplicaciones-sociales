# Spec 013 — Cola de eventos de asistencia y alertas de riesgo

## Alcance autorizado

Encargo del equipo para el lunes 30 de noviembre de 2026, pedido expresamente por
el usuario el 2026-12-03:

- «Pasar los eventos de `evento_asistencia` a una cola de Azure».
- «Hacer la Function que se dispara con la cola de eventos (alertas de riesgo)».

El usuario eligió **Azure Storage Queue** en la cuenta de almacenamiento que ya
existe y un **relevo con cursor** (no un envío tras el commit).

Esta spec **sustituye en parte** dos decisiones anteriores:

- **D-313 (plan 003).** La tabla `evento_asistencia` sigue siendo la bandeja de
  salida transaccional y la fuente de verdad. Lo que cambia es que ahora un relevo
  la publica en una Storage Queue, que en D-313 se había descartado.
- **D-702 (plan 007).** El recálculo de riesgo por cambios de asistencia se dispara
  desde la cola, no desde un temporizador. El temporizador de 007 sigue siendo
  necesario para los vencimientos de plazo, que son eventos de tiempo; esta spec
  no lo implementa.

La regla de riesgo no cambia: es `evaluarRiesgo` de `src/lib/riesgo`, la misma que
usa la lista de riesgo (RF-707). Las tablas `riesgo_estado` y `riesgo_alerta` son
las del plan 007 §3.1, sin las columnas de posible abandono (RF-705), que añadirá
007 con su propia migración.

Fuera de alcance: pantallas, sincronización de alertas al celular, contactos,
fichas y retiros (RF-703, RF-704 y RF-706), posible abandono (RF-705) y el
temporizador de vencimientos.

## Requisitos

- **RF-1301.** Cada 5 minutos (UTC), el sistema deberá publicar en la cola
  `eventos-asistencia` las filas de `evento_asistencia` con `secuencia` mayor que
  la última publicada, en orden de `secuencia` y en lotes de hasta 100.
- **RF-1302.** El sistema deberá entregar cada evento al menos una vez. El cursor
  solo deberá avanzar hasta el último mensaje aceptado por la cola. Si un envío
  falla, la siguiente ejecución deberá reintentar desde ese evento. Si dos
  ejecuciones coinciden, solo una deberá publicar.
- **RF-1303.** Cada mensaje deberá llevar solo `version`, `secuencia`, `tipo`,
  `cicloId`, `catequizandoId`, `fecha` y `creadoEn`, sin nombres ni datos
  restringidos. Un evento ya anonimizado (`catequizando_id` nulo) no se publicará,
  pero el cursor sí avanzará sobre él.
- **RF-1304.** Cuando llegue un mensaje a la cola, el sistema deberá recalcular el
  estado de riesgo del niño en el ciclo del evento con la regla de RF-701 y
  RF-702, y guardarlo en `riesgo_estado`.
- **RF-1305.** Cuando cambie el paso de un niño, el sistema deberá cerrar la alerta
  de paso abierta (motivo `superada` si sube, `ya_no_aplica` si baja) y abrir la
  del nuevo paso si ese paso tiene alerta (`contacto`, `citacion` o
  `alerta_retiro`). La alerta guardará si falta la ficha y las faltas que la
  originaron. Si el paso no cambia, no deberá abrir ni cerrar nada.
- **RF-1306.** Procesar dos veces el mismo mensaje, o mensajes fuera de orden,
  deberá dejar el mismo estado y las mismas alertas que procesarlo una vez. Un
  niño tendrá como máximo una alerta de paso abierta por ciclo.
- **RF-1307.** Si el mensaje no es válido, el sistema deberá descartarlo sin
  reintentar. Si el ciclo está cerrado o el niño ya no está activo en el ciclo, no
  deberá recalcular. Si falla la base de datos, deberá lanzar el error para que la
  cola reintente (hasta 5 veces) y después lo mueva a `eventos-asistencia-poison`.
- **RF-1308.** Al retirar el consentimiento o vencer el ciclo, el motor de
  retención (RF-106 y RF-108) deberá borrar el estado y las alertas de riesgo del
  niño o del ciclo.
- **RNF-1301.** Costo cero adicional: la cola vive en la cuenta de almacenamiento
  existente y la Function App usa su identidad administrada, con el rol Storage
  Queue Data Contributor que ya tiene. No se crean recursos nuevos de Azure.
- **RNF-1302.** Los registros (logs) del relevo y del consumidor solo podrán
  incluir secuencias y conteos. Nunca nombres, identificadores de niños ni
  cadenas de conexión.
- **RNF-1303.** Cada ejecución del relevo y del consumidor deberá quedar en la
  telemetría: las peticiones y las excepciones de Functions se excluyen del
  muestreo de Application Insights. Sin esto no se puede comprobar en producción
  que el relevo corre cada 5 minutos (la verificación del 2026-12-03 no encontró
  ejecuciones registradas de los timers diarios).

## Dependencia nueva

`@azure/storage-queue`, de la misma familia que `@azure/storage-blob`, que ya está
aprobada. Hace falta porque el binding de salida de Functions envía los mensajes
*después* de que la Function termina, es decir, después del commit del cursor: si
el envío fallara, el evento se perdería sin aviso, y eso incumple RF-1302. El SDK
permite enviar primero y avanzar el cursor después. El disparador de la cola sí
usa el binding nativo de Functions, sin SDK.

## Aceptación

Cada requisito tiene al menos una prueba que cita su identificador. Las pruebas de
integración usan PostgreSQL real (`BD_PRUEBAS_URL`) y un doble de la cola. La
verificación contra Azurite y el despliegue a Azure requieren evidencia aparte.

# Plan 013 — Cola de eventos de asistencia y alertas de riesgo

## 1. Flujo

```
push de asistencia ──(misma tx)──▶ evento_asistencia (bandeja, D-313)
                                         │
             timer publicarEventosAsistencia (cada 5 min)
             lee > cursor · envía · avanza cursor
                                         ▼
                  Storage Queue  eventos-asistencia
                                         │  (binding nativo, 5 intentos)
                                         ▼
             queue trigger procesarEventoAsistencia
             evaluarRiesgo(niño) · riesgo_estado · riesgo_alerta
                                         │ (fallo persistente)
                                         ▼
                  eventos-asistencia-poison
```

## 2. Constitución

| # | Principio | Cómo se cumple |
| --- | --- | --- |
| 1 | Stack mínimo | Storage Queue en la cuenta existente; una dependencia nueva justificada en la spec (`@azure/storage-queue`). |
| 2 | La spec manda | Esta spec sustituye en parte D-313 (003) y D-702 (007). |
| 3 | Lógica sin interfaz | La transición de alertas es una función pura en `src/lib/riesgo/transicion-alerta.ts`. |
| 5 | Offline primero | No cambia nada en el cliente; la asistencia sigue sin requerir red. |
| 6 | Persistencia segura | Migraciones nuevas `0701` y `1301`; ninguna aplicada se edita. Las alertas usan UUID generado en el servidor porque son una proyección que nunca nace en el dispositivo. |
| 7 | Datos de menores | El mensaje solo lleva identificadores y fechas. Los logs solo llevan secuencias y conteos. Las tablas nuevas participan en la retención. |

## 3. Modelo de datos

**`0701_riesgo_estado_y_alertas.sql`** (tablas del plan 007 §3.1, sin posible abandono):

| Tabla | Columnas | Restricciones |
| --- | --- | --- |
| `riesgo_estado` | `ciclo_id`, `catequizando_id`, `paso`, `conteo`, `sin_ficha`, `pendientes_justificar`, `faltas_origen jsonb`, `calculado_en`, `actualizado_en` | PK `(ciclo_id, catequizando_id)`; `paso IN (...)` |
| `riesgo_alerta` | `id uuid`, `ciclo_id`, `catequizando_id`, `tipo`, `sin_ficha`, `faltas_origen jsonb`, `abierta_en`, `cerrada_en`, `motivo_cierre`, `actualizado_en` | `tipo IN ('contacto','citacion','alerta_retiro')`; `motivo_cierre IN ('atendida_contacto','atendida_ficha','retiro_confirmado','descartada','ya_no_aplica','superada')`; índice único parcial: una alerta abierta por niño y ciclo |

Permisos: `sigecat_api` SELECT/INSERT/UPDATE; `sigecat_retencion` SELECT/DELETE.

**`1301_cursor_publicacion_evento.sql`**: `cursor_publicacion_evento(destino text PK, ultima_secuencia bigint, actualizado_en)`. No tiene datos personales.

## 4. Funciones

| Nombre | Disparador | Hace |
| --- | --- | --- |
| `publicarEventosAsistencia` | Timer `0 */5 * * * *` | En una transacción: `pg_try_advisory_xact_lock` (si otra ejecución lo tiene, termina); bloquea el cursor; lee hasta 10 lotes de 100; envía cada evento; guarda el cursor en el último envío aceptado. Si un envío falla, hace commit del cursor parcial y relanza el error después del commit. |
| `procesarEventoAsistencia` | Storage Queue `eventos-asistencia`, conexión `AzureWebJobsStorage` | Valida el mensaje (zod); `pg_advisory_xact_lock` por (ciclo, niño); comprueba que el ciclo está abierto y que el niño está activo hoy; `consultarFaltas` + `evaluarRiesgo`; upsert de `riesgo_estado`; aplica `transicionAlerta(pasoAnterior, pasoNuevo)`. |

Cliente de la cola: si `AzureWebJobsStorage` es una cadena de conexión (local,
Azurite), se usa esa cadena. Si no, se usa `https://<AzureWebJobsStorage__accountName>.queue.<sufijo>`
con `ManagedIdentityCredential`. No hace falta ninguna variable de entorno nueva.
Los mensajes van en base64, que es la codificación que espera por defecto el
disparador de Functions.

`host.json`: `queues.batchSize 2`, `newBatchThreshold 1` y `maxDequeueCount 5`,
para que cada instancia no tenga más mensajes en curso que conexiones en su pool
(3 por proceso, D-314).

## 5. Decisiones

| Id | Decisión | Alternativas | Por qué |
| --- | --- | --- | --- |
| D-1301 | Relevo con cursor sobre la bandeja existente | Enviar después del commit del push | No pierde eventos si la cola falla, y no añade latencia al push dominical. |
| D-1302 | SDK `@azure/storage-queue` en el relevo | Binding de salida de un timer | El binding envía después de que termina la Function (es decir, después del commit del cursor) y podría perder eventos. |
| D-1303 | El consumidor recalcula el estado completo del niño | Aplicar el delta del evento | Es idempotente y tolera mensajes fuera de orden o duplicados (RF-1306), y aplica la misma regla que la lista de riesgo. |
| D-1304 | Alerta por transición de paso | Comparar con las alertas cerradas | Si el paso no cambia, no se reabre una alerta que alguien ya atendió (RF-706 la cerrará en 007). |
| D-1305 | Cada 5 minutos | Cada minuto | Mismo plazo que D-702. Cada minuto multiplicaría por 5 las ejecuciones facturables de Flex. |

## 6. Riesgos

- La Function de la cola escala aparte en Flex: hasta 5 instancias × 3
  conexiones = 15 conexiones más a PostgreSQL. Hay que medirlo en el piloto.
- El primer despliegue publica toda la historia de `evento_asistencia`, porque el
  cursor empieza en 0. Es inocuo, porque el consumidor es idempotente.
- Los vencimientos de plazo de justificación no generan eventos: hasta que 007
  añada su temporizador, una falta que vence sin un evento nuevo no actualiza las
  alertas. La lista de riesgo (RF-707) sigue calculándose al consultarla.

## 7. Pruebas

| Requisito | Prueba | Tipo |
| --- | --- | --- |
| RF-1301, RF-1302, RF-1303 | `publicar-eventos-bd.test.ts` con un doble de la cola | integración |
| RF-1304, RF-1305, RF-1306, RF-1307 | `recalcular-riesgo-bd.test.ts` | integración |
| RF-1305 | `transicion-alerta.test.ts` | unitaria |
| RF-1307 | `mensaje-evento.test.ts` | unitaria |
| RF-1308 | retención en `recalcular-riesgo-bd.test.ts` | integración |
| RNF-1301 | `cola-eventos.test.ts` (cliente sin clave en Azure) | unitaria |
| RNF-1302 | logs del relevo y del consumidor sin identificadores | unitaria/integración |

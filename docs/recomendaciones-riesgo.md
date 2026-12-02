# Estado de la recomendación según el riesgo

En la revisión `004c7c4`, el commit `a52cfa6` ya había integrado la recomendación. [`explicarPaso`](../src/lib/riesgo/explicacion.ts) toma el paso calculado por el servidor y lo convierte en un motivo y un siguiente paso. [`TarjetaRiesgo`](../src/components/riesgo/tarjeta-riesgo.tsx) muestra ambos.

| Estado | Recomendación en el motor | Evidencia y límite |
| --- | --- | --- |
| 2 faltas | Contactar al apoderado | Cubierto por tests del motor y de pantalla. |
| 3 sin ficha | Citar al apoderado y firmar la ficha | Cubierto por tests del motor y de pantalla. |
| 3 con ficha | Observar la asistencia durante los próximos domingos | El motor admite el caso, pero la consulta actual no le pasa una ficha firmada. Demostrar con entrada sintética. |
| 4 o más | Coordinación decide si corresponde el retiro | El texto indica que no es automático y señala la falta de ficha cuando aplica. |

**La pantalla no equivale a toda la [spec 007](../specs/007-riesgo-desercion/spec.md).** El [adaptador de la consulta](../api/src/modulos/riesgo/aplicacion/consultar-lista-riesgo.ts) pasa fechas y un booleano `justificada`, pero no pasa fecha de vencimiento ni estados de revisión al evaluador. Tampoco se verificaron persistencia de alertas, detección de abandono silencioso ni ejecución en Azure.

**Verificación:** 340 tests del cliente y 152 unitarios del API pasaron; también tipos, lint y build del API. La suite completa no pasó: el setup de integración no pudo conectar con PostgreSQL en el puerto local `55432` (`ECONNREFUSED`).

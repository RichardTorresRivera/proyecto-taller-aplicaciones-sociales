# Tareas — Cola de eventos de asistencia y alertas de riesgo

- [x] **T013-01** — Migraciones `0701_riesgo_estado_y_alertas.sql` y
  `1301_cursor_publicacion_evento.sql`, y su entrada en el catálogo de datos
  (RF-1305, RF-1306). Hecho cuando: la prueba de cobertura del catálogo (RF-107)
  pasa con las tablas nuevas.
- [x] **T013-02** — Función pura `transicionAlerta` en `src/lib/riesgo`
  (RF-1305). Hecho cuando: pasan las pruebas de subida, bajada, ficha firmada,
  retiro y sin cambio.
- [x] **T013-03** — Codificación y validación del mensaje (RF-1303, RF-1307).
  Hecho cuando: un mensaje inválido se rechaza y uno válido sobrevive a la ida y
  vuelta en base64.
- [x] **T013-04** — Relevo `publicarEventosAsistencia` y cliente de la cola
  (RF-1301, RF-1302, RF-1303, RNF-1301, RNF-1302). Hecho cuando: con PostgreSQL
  real, el cursor avanza solo hasta el último envío, un fallo reintenta desde ese
  evento, dos ejecuciones concurrentes no duplican y se salta lo anonimizado.
- [x] **T013-05** — Consumidor `procesarEventoAsistencia` (RF-1304 a RF-1307,
  RNF-1302). Hecho cuando: con PostgreSQL real, dos faltas abren `contacto`, una
  corrección la cierra con `ya_no_aplica`, reprocesar no duplica y un ciclo
  cerrado no recalcula.
- [x] **T013-06** — Participante de retención `riesgo` (RF-1308). Hecho cuando:
  retirar el consentimiento borra el estado y las alertas del niño, y la cobertura
  de retención incluye las tablas nuevas.
- [x] **T013-07** — Infraestructura: colas en `almacenamiento.bicep` y ajustes de
  `host.json` (RNF-1301). Hecho cuando: `az bicep build` compila sin errores.
- [x] **T013-08** — Verificación local con Azurite. Hecho cuando: el relevo
  publica en Azurite y el mensaje leído se decodifica igual que el evento.
- [x] **T013-10** — Excluir `Request` y `Exception` del muestreo en `host.json`
  (RNF-1303). Hecho cuando: la prueba de la plantilla lo comprueba.
- [ ] **T013-09** — Despliegue a Azure **[Requiere confirmación del usuario]**.
  Hecho cuando: la Function App lista `publicarEventosAsistencia` y
  `procesarEventoAsistencia`, la cola existe y un evento real produce
  `riesgo_estado`.

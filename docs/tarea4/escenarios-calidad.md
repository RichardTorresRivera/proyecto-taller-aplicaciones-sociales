# Escenarios de calidad — SIGECAT

**Tarea 4 · Fecha de elaboración: 2 de noviembre de 2026 · Spec:
[011](../../specs/011-escenarios-calidad/spec.md).**

Los escenarios concretan los requisitos no funcionales ya escritos en las specs
001–009 (RNF), los requisitos del caso de negocio R18–R27 de
[specs/README.md](../../specs/README.md) y los principios 5 (offline primero) y 7
(datos de menores) de la [constitución](../constitution.md). No se inventan requisitos
nuevos: cada escenario se deriva de uno existente y lo vuelve medible.

## Criterio y límites de la evidencia

- **Formato:** seis partes del SEI (fuente, estímulo, artefacto, entorno,
  respuesta, medida de respuesta) y atributo de calidad según ISO/IEC 25010.
- **Prioridad:** pareja (importancia para el negocio, dificultad técnica), con
  valores A (alta), M (media) y B (baja), como en el árbol de utilidad de ATAM.
- **Estado:**
  - **Verificado:** una prueba automatizada del repositorio, que cita el RNF en su nombre, comprueba la medida.
  - **Parcial:** una prueba cubre el mecanismo, pero no la medida en su entorno real. Por ejemplo, un test de concurrencia no es una prueba de carga en Azure.
  - **Pendiente:** requiere medición de campo o en un dispositivo físico que todavía no se ha hecho.
- Las pruebas de integración y e2e de la API necesitan PostgreSQL (`BD_PRUEBAS_URL`).
  El estado se basa en que la prueba existe y en lo que comprueba, no en una
  ejecución de esta elaboración. Las ejecuciones actuales están en la
  [traza de esta elaboración](../agent-trace/tarea4-escenarios-calidad.json).

## Árbol de utilidad

| Atributo (ISO 25010) | Refinamiento | Escenario | Prioridad |
| --- | --- | --- | --- |
| Eficiencia de desempeño | Comportamiento temporal en el pico dominical | EC-01 | (A, A) |
| Eficiencia de desempeño | Utilización de recursos: datos móviles | EC-03 | (A, M) |
| Fiabilidad | Disponibilidad sin conexión | EC-02 | (A, A) |
| Seguridad | Confidencialidad de datos de menores | EC-04 | (A, A) |
| Seguridad | Control de acceso por rol en el servidor | EC-05 | (A, M) |
| Seguridad | Confidencialidad en celular compartido | EC-06 | (A, M) |
| Seguridad | Resistencia al abuso de la API GraphQL | EC-07 | (M, M) |
| Mantenibilidad | Modularidad y analizabilidad | EC-08 | (M, B) |
| Usabilidad | Eficiencia de uso frente al papel | EC-09 | (A, M) |

## Escenarios

### EC-01 — Pico dominical de asistencia

- **Atributo:** Eficiencia de desempeño (comportamiento temporal y capacidad).
- **Origen:** RNF-303, R22.
- **Fuente:** 50 catequistas con sesión iniciada.
- **Estímulo:** sincronizan a la vez las marcas de asistencia de sus grupos.
- **Artefacto:** endpoint de sincronización en Azure Functions Flex detrás de API Management, con PostgreSQL.
- **Entorno:** operación normal un domingo, ventana de 30 minutos antes de la misa.
- **Respuesta:** el sistema acepta todos los lotes, sin duplicar ni perder marcas, y escala hasta 5 instancias por grupo.
- **Medida de respuesta:** p95 del push < 2 s; 0 % de peticiones fallidas; 50 marcas y un consolidado por niño.
- **Evidencia:** [asistencia-bd.test.ts:246](../../api/test/integracion/asistencia/asistencia-bd.test.ts) (50 clientes concurrentes conservan 50 marcas); [plantilla.test.mjs:76](../../api/pruebas/infra/plantilla.test.mjs) (límites Flex); umbrales en [pico-dominical.k6.js](../../api/pruebas/carga/pico-dominical.k6.js).
- **Estado:** Parcial. La concurrencia y la configuración están probadas. El script k6 de 50 VU × 30 min no se ha ejecutado contra Azure, así que el p95 sigue sin medirse.

### EC-02 — Domingo completo sin señal

- **Atributo:** Fiabilidad (disponibilidad y recuperabilidad).
- **Origen:** RNF-302, R19, constitución (principio 5).
- **Fuente:** un catequista en una capilla sin cobertura.
- **Estímulo:** registra la asistencia de todo su grupo y después recupera la señal.
- **Artefacto:** almacén local WatermelonDB y cola de sincronización del cliente.
- **Entorno:** sin red durante todo el registro; dos dispositivos trabajan sobre el mismo domingo.
- **Respuesta:** todas las escrituras van primero al almacén local; al reconectar se sincronizan solas, con reintentos y exclusión mutua.
- **Medida de respuesta:** 0 marcas perdidas; 0 duplicadas; ninguna acción de registro necesita red.
- **Evidencia:** [asistencia-bd.test.ts:316](../../api/test/integracion/asistencia/asistencia-bd.test.ts) (dos dispositivos preparan el domingo sin conexión y sincronizan íntegro); [dominio.test.ts:88](../../api/test/unit/asistencia/dominio.test.ts) (reconexión, reintentos y pendientes por cuenta).
- **Estado:** Parcial. El protocolo está verificado en backend y en pruebas de dominio, pero falta probarlo en un celular físico con WatermelonDB nativo.

### EC-03 — Consumo de datos móviles por domingo

- **Atributo:** Eficiencia de desempeño (utilización de recursos).
- **Origen:** RNF-304, R20.
- **Fuente:** el celular de un catequista con un plan de datos prepago.
- **Estímulo:** sincroniza un domingo completo de un grupo de 25 niños.
- **Artefacto:** transporte nativo de WatermelonDB (`changes`/`timestamp`).
- **Entorno:** red móvil, operación normal.
- **Respuesta:** solo viajan las filas cambiadas, con su tamaño contado en bytes UTF-8; el servidor rechaza cuerpos de más de 512 KB.
- **Medida de respuesta:** push + pull < 100 KB por grupo y domingo.
- **Evidencia:** [backend-001-003.test.ts:309](../../api/test/e2e/backend-001-003.test.ts) (domingo de 25 niños por HTTP pesa menos de 100 KB); [dominio.test.ts:155](../../api/test/unit/asistencia/dominio.test.ts).
- **Estado:** Verificado.

### EC-04 — Datos restringidos fuera del celular y de los logs

- **Atributo:** Seguridad (confidencialidad).
- **Origen:** RNF-101, RNF-203, R26, constitución (principio 7).
- **Fuente:** un error inesperado o un desarrollador que añade un campo nuevo a una colección operativa.
- **Estímulo:** un dato de salud, neurodivergencia o documento de identidad intenta entrar en la proyección offline o en un log.
- **Artefacto:** catálogo de proyección local, registrador (logger) y auditoría.
- **Entorno:** desarrollo y operación normal.
- **Respuesta:** la proyección local solo incluye columnas aprobadas, y el registrador elimina los cuerpos y los datos restringidos.
- **Medida de respuesta:** 0 columnas restringidas en el almacén local; 0 datos restringidos en logs o diagnósticos.
- **Evidencia:** [catalogo-bd.test.ts:46](../../api/test/integracion/seguridad/catalogo-bd.test.ts); [config.test.ts:11](../../api/test/unit/base/config.test.ts).
- **Estado:** Verificado.

### EC-05 — Acceso por rol impuesto en el servidor

- **Atributo:** Seguridad (confidencialidad, autenticidad y responsabilidad).
- **Origen:** RNF-307, RNF-203, R21, constitución (principio 7).
- **Fuente:** un catequista de otro grupo o una cuenta de familia.
- **Estímulo:** escanea el carné de un niño ajeno o pide datos fuera de su alcance.
- **Artefacto:** Functions HTTP (JWT, rol y alcance) y la auditoría de denegaciones.
- **Entorno:** operación normal, con conexión.
- **Respuesta:** el servidor valida el rol en cada petición. Al catequista no le muestra el nombre del niño ni crea marca por un doble escaneo, a la familia no le envía horas, y si falla la auditoría deniega la respuesta.
- **Medida de respuesta:** 100 % de las peticiones fuera de alcance denegadas; 0 nombres expuestos; ningún dato devuelto si falla la auditoría.
- **Evidencia:** [asistencia-bd.test.ts:279](../../api/test/integracion/asistencia/asistencia-bd.test.ts) (JWT, rol y alcance por HTTP real); [dominio.test.ts:49](../../api/test/unit/asistencia/dominio.test.ts) (escaneo discreto y doble escaneo); [cierre-en-falla.test.ts:17](../../api/test/unit/seguridad/cierre-en-falla.test.ts).
- **Estado:** Verificado.

### EC-06 — Celular compartido entre cuentas

- **Atributo:** Seguridad (confidencialidad).
- **Origen:** RNF-102, R26.
- **Fuente:** una catequista que presta su celular a otro miembro de la familia.
- **Estímulo:** cierra sesión con registros todavía sin enviar y otra cuenta inicia sesión.
- **Artefacto:** almacén seguro y base local del cliente.
- **Entorno:** sin conexión en el momento del cierre.
- **Respuesta:** se purgan los datos de niños, salvo los pendientes de la cuenta que cerró. Esos pendientes solo se envían cuando esa misma cuenta vuelve a entrar.
- **Medida de respuesta:** 0 registros de la cuenta anterior visibles para la nueva; 0 pendientes perdidos.
- **Evidencia:** [dominio.test.ts:96](../../api/test/unit/seguridad/dominio.test.ts).
- **Estado:** Parcial. La regla está verificada en el dominio; falta probarla en un dispositivo físico.

### EC-07 — Consulta abusiva a GraphQL

- **Atributo:** Seguridad (resistencia) y eficiencia de desempeño.
- **Origen:** RNF-903.
- **Fuente:** un cliente o un agente MCP que envía consultas sin control.
- **Estímulo:** una consulta con más de 6 niveles de anidamiento, con fragmentos cíclicos, o que pide más de 50 nodos.
- **Artefacto:** `servicio-consulta` (GraphQL) de la tarea 3.
- **Entorno:** operación normal.
- **Respuesta:** rechaza la consulta antes de resolverla y pagina con un máximo de 50 nodos. Aparte, el backend REST limita las peticiones por cuenta con un contador atómico en PostgreSQL (HTTP 429, por ejemplo 30 por minuto en actividades y ciclos).
- **Medida de respuesta:** 0 consultas con profundidad > 6 ejecutadas; ninguna página con más de 50 nodos; la medición de un fragmento cíclico termina.
- **Evidencia:** [t009-25-profundidad.test.ts](../../tarea3/servicio-consulta/pruebas/t009-25-profundidad.test.ts); [t009-23-catequizandos-y-n-mas-1.test.ts:131](../../tarea3/servicio-consulta/pruebas/t009-23-catequizandos-y-n-mas-1.test.ts); [limites.ts](../../api/src/compartido/http/limites.ts).
- **Estado:** Verificado.

### EC-08 — Lógica de negocio sin interfaz

- **Atributo:** Mantenibilidad (modularidad y analizabilidad).
- **Origen:** constitución (principios 3 y 4).
- **Fuente:** un desarrollador o un agente de IA.
- **Estímulo:** importa React, React Native o Expo desde `src/lib/` o desde `api/`, o introduce un error de tipos.
- **Artefacto:** `eslint.config.js` (`no-restricted-imports`) y TypeScript `strict` en la raíz, `api` y `tarea3`.
- **Entorno:** desarrollo, antes de cada commit.
- **Respuesta:** `npm run lint` y `npm run typecheck` fallan y la tarea no se puede cerrar.
- **Medida de respuesta:** 0 errores de lint y de tipos en la rama de entrega; 0 importaciones de interfaz en `src/lib/` o `api/`.
- **Evidencia:** [eslint.config.js](../../eslint.config.js); resultados en [analisis-estatico.md](analisis-estatico.md).
- **Estado:** Verificado. Hay un defecto en el script `lint` de `api`, descrito en el análisis estático.

### EC-09 — Asistencia más rápida que el papel

- **Atributo:** Usabilidad (eficiencia de uso).
- **Origen:** RNF-301, RNF-401, R27.
- **Fuente:** un catequista, muchas veces menor de edad, con un grupo de 25 niños.
- **Estímulo:** pasa lista en catequesis.
- **Artefacto:** pantalla de lista global (todos aparecen presentes y se alterna con un toque).
- **Entorno:** catequesis presencial, celular de gama baja.
- **Respuesta:** la lista se abre con todos presentes y basta con marcar las ausencias.
- **Medida de respuesta:** < 2 min por grupo y un registro por niño; un apoderado justifica una ausencia en < 1 min.
- **Evidencia:** [dominio.test.ts:75](../../api/test/unit/asistencia/dominio.test.ts) (un toque y un registro por niño).
- **Estado:** Pendiente. La spec exige medirlo en campo, y esa medición se hará en la fase 5 de Design Thinking con usuarios reales.

## Riesgos y puntos de sensibilidad

- **EC-01 frente a R23 (costo cero):** con `always-ready 0` el arranque en frío puede
  romper el p95 en la primera ola del domingo. Es un punto de compromiso que solo
  se resuelve ejecutando k6 contra Azure.
- **EC-02 frente a EC-04:** el modo offline obliga a guardar datos en el celular, y el
  catálogo de proyección es el punto de sensibilidad. Cada columna nueva necesita
  aprobación explícita (EC-04).
- **EC-07 y la cadena de suministro:** `@modelcontextprotocol/sdk` y `@grpc/grpc-js`
  tienen avisos altos en el [análisis estático](analisis-estatico.md) que afectan a
  la superficie expuesta por la tarea 3.

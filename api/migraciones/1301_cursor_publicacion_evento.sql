-- Última secuencia de evento_asistencia aceptada por cada destino (spec 013, RF-1302).
CREATE TABLE cursor_publicacion_evento (
 destino text PRIMARY KEY, ultima_secuencia bigint NOT NULL DEFAULT 0 CHECK (ultima_secuencia >= 0),
 actualizado_en timestamptz NOT NULL DEFAULT clock_timestamp()
);
GRANT SELECT,INSERT,UPDATE ON cursor_publicacion_evento TO sigecat_api;

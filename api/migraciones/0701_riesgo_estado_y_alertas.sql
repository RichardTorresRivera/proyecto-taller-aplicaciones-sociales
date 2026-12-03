-- Proyección derivada: solo la escribe el recálculo de riesgo (spec 013, plan 007 §3.1).
CREATE TABLE riesgo_estado (
 ciclo_id uuid NOT NULL REFERENCES ciclo(id), catequizando_id uuid NOT NULL REFERENCES catequizando(id),
 paso text NOT NULL CHECK (paso IN ('sin_riesgo','contacto','citacion','seguimiento','alerta_retiro','retirado')),
 conteo integer NOT NULL CHECK (conteo >= 0), sin_ficha boolean NOT NULL, pendientes_justificar integer NOT NULL CHECK (pendientes_justificar >= 0),
 faltas_origen jsonb NOT NULL DEFAULT '[]', calculado_en timestamptz NOT NULL, actualizado_en timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY (ciclo_id, catequizando_id)
);
CREATE TABLE riesgo_alerta (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ciclo_id uuid NOT NULL REFERENCES ciclo(id), catequizando_id uuid NOT NULL REFERENCES catequizando(id),
 tipo text NOT NULL CHECK (tipo IN ('contacto','citacion','alerta_retiro')), sin_ficha boolean NOT NULL, faltas_origen jsonb NOT NULL DEFAULT '[]',
 abierta_en timestamptz NOT NULL DEFAULT clock_timestamp(), cerrada_en timestamptz,
 motivo_cierre text CHECK (motivo_cierre IN ('atendida_contacto','atendida_ficha','retiro_confirmado','descartada','ya_no_aplica','superada')),
 actualizado_en timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK ((cerrada_en IS NULL) = (motivo_cierre IS NULL))
);
CREATE UNIQUE INDEX riesgo_alerta_abierta_unica ON riesgo_alerta(ciclo_id, catequizando_id) WHERE cerrada_en IS NULL;
CREATE INDEX riesgo_alerta_catequizando ON riesgo_alerta(catequizando_id);
CREATE INDEX riesgo_estado_catequizando ON riesgo_estado(catequizando_id);
GRANT SELECT,INSERT,UPDATE ON riesgo_estado, riesgo_alerta TO sigecat_api;
GRANT SELECT,DELETE ON riesgo_estado, riesgo_alerta TO sigecat_retencion;

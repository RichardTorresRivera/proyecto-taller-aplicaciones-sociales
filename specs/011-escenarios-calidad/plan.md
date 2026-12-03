# Plan — Escenarios de calidad y análisis estático

1. Partir de `tarea4/ia-arquitectura` actualizada (`git fetch --prune`, `git pull --ff-only`).
2. Derivar los escenarios de los RNF de las specs 001–009, de los requisitos R18–R27
   de `specs/README.md` y de los principios 5 y 7 de la constitución. Priorizarlos
   en un árbol de utilidad (importancia para el negocio, dificultad técnica).
3. Para cada escenario, localizar las pruebas que citan el RNF y el artefacto que
   lo materializa; declarar lo que falta (carga k6, campo, dispositivo físico).
4. Ejecutar `tsc --noEmit`, ESLint y `npm audit --json` (completo y `--omit=dev`) en
   la raíz, `api` y `tarea3`; rastrear con `npm ls` el origen de cada hallazgo alto
   o crítico y proponer la mitigación sin aplicarla, porque actualizar
   dependencias exige antes actualizar la spec (constitución, principio 1).
5. Verificar estructura, enlaces y RNF citados con `node:test`.
6. Ejecutar los checks del proyecto y registrar el resultado en
   `docs/agent-trace/tarea4-escenarios-calidad.json`.

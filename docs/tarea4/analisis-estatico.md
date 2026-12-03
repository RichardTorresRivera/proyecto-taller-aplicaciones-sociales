# Análisis estático — SIGECAT

**Tarea 4 · Ejecución: 2 de noviembre de 2026 · Rama `tarea4/ia-arquitectura`
(base `02a7380`) · Node v26.10.0, npm 11.14.1 · Spec:
[011](../../specs/011-escenarios-calidad/spec.md).**

Se analizaron los tres paquetes con `package.json` propio: la raíz (app Expo),
`api` (Azure Functions) y `tarea3` (GraphQL, gRPC y MCP). Los resultados son los
de esta ejecución. No se corrigió código ni se actualizaron dependencias, porque
la constitución (principio 1) exige justificar antes cualquier cambio de
dependencias en la spec.

## 1. Typecheck (TypeScript `strict`)

| Paquete | Comando | Salida | Resultado |
| --- | --- | --- | --- |
| Raíz | `npx tsc --noEmit` | 0 | 0 errores |
| api | `npm --prefix api run typecheck` | 0 | 0 errores |
| tarea3 | `npm --prefix tarea3 run typecheck` (5 proyectos tsconfig) | 0 | 0 errores |

Los tres `tsconfig.json` declaran `"strict": true`.

## 2. ESLint (`eslint-config-expo` + reglas del proyecto)

| Paquete | Comando | Salida | Resultado |
| --- | --- | --- | --- |
| Raíz (incluye `api/` y `tarea3/`) | `npm run lint` (`eslint .`) | 0 | 339 archivos, 0 errores, 0 advertencias |
| api (script propio) | `npm --prefix api run lint` | 1 | 10 errores: `no-undef` (`__dirname`, `__ENV`, `__VU`) e `import/no-unresolved` (`k6/*`) |

**Hallazgo H-01 (configuración, severidad baja):** los 10 errores aparecen solo en
`api/jest.config.js` y `api/pruebas/carga/pico-dominical.k6.js`. Las excepciones
existen en [eslint.config.js](../../eslint.config.js) con los globs `api/*.js` y
`api/pruebas/carga/*.k6.js`, pero el script de `api` ejecuta ESLint con `api/`
como directorio de trabajo, así que esos globs no coinciden. El check oficial,
`npm run lint` desde la raíz, sí aplica las excepciones y pasa.
**Mitigación:** cambiar el script de `api` por
`eslint --config ../eslint.config.js` lanzado desde la raíz, o eliminarlo y dejar
solo el check oficial.

Reglas de arquitectura vigiladas por ESLint: `no-restricted-imports` impide
importar `react`, `react-native`, `expo`, `expo-*` y `@nozbe/*` desde `src/lib/` y
desde `api/` (constitución, principio 3).

## 3. `npm audit`

| Paquete | Dependencias | Total (crít./alta/mod./baja) | Sin dev (`--omit=dev`) |
| --- | --- | --- | --- |
| Raíz | 1135 | 58 (1 / 7 / 44 / 6) | 43 (1 / 7 / 30 / 5) |
| api | 391 | 22 (0 / 1 / 17 / 4) | 1 (0 / 1 / 0 / 0) |
| tarea3 | 94 | 5 (0 / 3 / 2 / 0) | 5 (0 / 3 / 2 / 0) |

Todos los `npm audit` terminan con código de salida 1 porque hay avisos. Las
dependencias de desarrollo de `api` son la cadena Jest/ts-jest, que no se despliega.

### Hallazgos altos y críticos

El origen de cada hallazgo se rastreó con `npm ls`.

| ID | Paquete | Severidad | Llega por | Se despliega | Mitigación propuesta |
| --- | --- | --- | --- | --- | --- |
| H-02 | `zod` 3.x ([GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)) | Alta | Directa en `api` y `tarea3`; en la raíz vía `eslint-plugin-react-hooks` y `@expo/cli` | Sí, en `api` y `tarea3` | Migrar a zod ≥ 4.6.6 (major) con su spec. Mientras tanto, el límite de cuerpo de 512 KB de sincronización y los `.max()` de los esquemas acotan el tamaño de las colecciones. |
| H-03 | `@grpc/grpc-js` 1.12.2 ([GHSA-5375-pq7m-f5r2](https://github.com/advisories/GHSA-5375-pq7m-f5r2)) | Alta | Directa en `tarea3` | Sí, en el servicio gRPC | Subir a 1.14.7 (minor). Es la corrección más barata. |
| H-04 | `@modelcontextprotocol/sdk` 0.5.0 ([GHSA-w48q-cv73-mx4w](https://github.com/advisories/GHSA-w48q-cv73-mx4w)) | Alta | Directa en `tarea3` | Sí, en el servidor MCP | Subir a ≥ 1.32.2 (major). Mientras tanto, usar solo el transporte stdio local, sin HTTP. |
| H-05 | `shell-quote` 1.10.0 ([GHSA-pqg4-j6r4-53mv](https://github.com/advisories/GHSA-pqg4-j6r4-53mv)) | Crítica | `react-native` → `react-devtools-core` | No: herramienta de depuración, fuera del bundle | Aplicar `npm audit fix` sin `--force` en la próxima actualización de Expo. |
| H-06 | `node-forge` 1.4.0 | Alta | `expo` → `@expo/cli` | No: CLI de compilación | Actualizar el parche de Expo 57. |
| H-07 | `decode-uri-component` 0.2.2, `query-string` 7.1.3 | Alta | `expo-router` | Sí, en el bundle móvil y web | Esperar el parche de `expo-router` 57. La corrección que propone npm (58.x) cambia el SDK. |
| H-08 | `source-map-js` 1.2.1 | Alta | `expo` → `@expo/metro-config` → `postcss` | No: compilación | Actualizar el parche de Expo 57. |
| H-09 | `@expo/cli` | Alta | `expo` | No: compilación | Igual que H-06. |

**Correcciones que no se deben aplicar:** `npm audit fix --force` propone
`jest@25.1.0`, `expo@51.0.39` y `jest-expo@32.0.1`. Son retrocesos de versión
mayor que rompen el SDK 57 exigido por [AGENTS.md](../../AGENTS.md).

## 4. Prioridad de mitigación

1. **H-03 y H-04** (`tarea3`): son dependencias directas expuestas en la red. H-03 se resuelve con un cambio menor.
2. **H-02** (`zod` en `api`): es la única vulnerabilidad alta del backend desplegado. Requiere una spec de migración a zod 4.
3. **H-07** (`expo-router`): llega al cliente, así que hay que seguir el parche de Expo 57.
4. **H-05, H-06, H-08 y H-09**: son herramientas de compilación y depuración que no llegan al usuario. Se resuelven con la actualización ordinaria de Expo.
5. **H-01**: corregir el script `lint` de `api`.

## Reproducir

```bash
npx tsc --noEmit && npm --prefix api run typecheck && npm --prefix tarea3 run typecheck
npm run lint
npm --prefix api run lint            # reproduce H-01
npm audit --json > audit-raiz.json; npm audit --omit=dev
(cd api && npm audit --omit=dev); (cd tarea3 && npm audit --omit=dev)
npm ls zod shell-quote node-forge decode-uri-component source-map-js
```

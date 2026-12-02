# Recomendación de PC e infraestructura para SIGECAT

Base revisada: `004c7c4` en `main`. Esta es una recomendación de dimensionamiento, no una certificación de capacidad, un informe de costos ni un cambio de despliegue.

## PC de desarrollo y demostración

| Uso | Punto de partida recomendado | Motivo |
| --- | --- | --- |
| Desarrollo web/API + Android físico | PC de 4 núcleos, 16 GB de RAM y SSD de 256 GB o más | Expo, navegador, Node 22, PostgreSQL 16 y Azurite pueden coexistir sin sumar un emulador. Reutilizar una PC disponible antes de comprar. |
| Desarrollo con emulador Android y contenedores en paralelo | 6 núcleos o más, 32 GB de RAM y SSD de 512 GB | Deja margen para el SDK, imágenes, compilación y emulación. Virtualización por hardware habilitada. |
| Operación parroquial | Reutilizar un Android compatible con la app para asistencia y una PC con navegador moderno para coordinación | No se requiere una GPU dedicada ni un servidor en la parroquia. Validar cámara, batería y operación offline en un teléfono real. |

Node 22 es la versión del backend del repo. Para el piloto, preferir un Android físico y usar PostgreSQL/Azurite solo en el entorno de desarrollo. No extrapolar el microbenchmark del motor a un equipo mínimo ni a la batería del teléfono.

## Azure para un piloto de un ciclo (~100 inscritos, supuesto de la spec 007)

| Recurso | Base versionada | Recomendación antes de escalar |
| --- | --- | --- |
| API | Functions Flex Consumption (`FC1`), Node 22, 2 GB por instancia, `alwaysReady: []`; APIM Consumption | Mantener la base. Medir latencia p95 en frío y caliente, errores y concurrencia durante la sincronización dominical. No precalentar por defecto. |
| Base de datos | PostgreSQL Flexible Server 16 `Standard_B1ms`, 32 GB, respaldos de 7 días | Medir conexiones, CPU, créditos de CPU e I/O. Con pool de 3 y máximo de 5 instancias por grupo de escalado, presupuestar hasta 15 conexiones del pool por grupo, más conexiones de migración y operación. No asumir un tope global de 15. |
| Almacenamiento y web | Storage `Standard_LRS`; Static Web Apps Free | Mantener evidencias privadas y aplicar solo la retención aprobada. Medir GB almacenados y transferencia. |
| Secretos y telemetría | Key Vault y Application Insights/Log Analytics | Mantener claves fuera del cliente. Recoger métricas agregadas sin cuerpos de petición, tokens ni datos de menores. |
| Asistente y riesgo | Modo extractivo por defecto en Bicep; reglas de riesgo sin LLM | Dejar el modo extractivo como referencia para el piloto. Medir por separado las llamadas externas si se activa el proveedor. |

**Criterio para cambiar de tamaño:** repetir la misma carga sintética después de aislar el cuello de botella. Si la CPU, los créditos o las conexiones se saturan de forma sostenida y empeora la latencia, ajustar primero consultas, tamaño de lote o concurrencia; reevaluar el SKU si el problema persiste. Conservar el registro offline en cada prueba. Las cuotas, la configuración efectiva y la capacidad del piloto quedan por comprobar en la suscripción.

Fuentes: [Bicep versionado](../infra/modulos/), [desarrollo de backend](backend-desarrollo.md) y [plan 007, costo y escala](../specs/007-riesgo-desercion/plan.md#113-costo-en-azure).

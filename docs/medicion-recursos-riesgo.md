# Medición de recursos del motor de riesgo

**Qué se pudo medir:** tiempo de pared y tiempo de CPU del proceso Node por evaluación de riesgo más explicación de la acción recomendada. **Qué no se midió:** energía, emisiones, batería ni consumo de Azure. `energy_uj` en `/sys/class/powercap/intel-rapl:0/` devolvió «Permiso denegado». El tiempo de CPU no se convierte en Wh con el TDP.

## Ensayo reproducible

Equipo: Linux x86_64, AMD Ryzen 5 3600, Node 22.14.0. Código: `004c7c4`. Unidad funcional: evaluar un caso sintético de cuatro domingos y producir su explicación. Se alternan casos de dos faltas, tres sin ficha, tres con ficha y cuatro faltas. Reloj fijo; sin red, PostgreSQL, UI ni datos reales. Se crean las entradas antes de medir. Con dependencias del repo instaladas, ejecutar en la raíz:

```bash
api/node_modules/.bin/tsx -e "$(cat <<'TS'
import { performance } from 'node:perf_hooks';
import { evaluarRiesgo } from './src/lib/riesgo/evaluar-riesgo';
import { explicarPaso } from './src/lib/riesgo/explicacion';
import type { EntradaRiesgo } from './src/lib/riesgo/tipos';

const ahora = new Date('2026-11-17T18:00:00Z');
const casos: EntradaRiesgo[] = [2, 3, 3, 4].map((conteo, i) => ({
  catequizandoId: 'sintetico', fichaFirmada: i === 2,
  faltas: ['2026-10-18', '2026-10-25', '2026-11-01', '2026-11-08'].map((fecha, j) => ({
    catequizandoId: 'sintetico', fecha, origen: 'domingo', sesionIds: [],
    justificada: j >= conteo, venceEn: '2026-11-16T00:00:00Z',
  })),
}));
function ejecutar(n: number) {
  let acciones = 0;
  for (let i = 0; i < n; i++) {
    const estado = evaluarRiesgo(casos[i % casos.length], ahora);
    if (explicarPaso(estado).siguientePaso) acciones++;
  }
  if (acciones !== n) throw new Error('No todos los casos generaron la acción esperada');
}
ejecutar(20_000);
for (let i = 1; i <= 5; i++) {
  const cpu = process.cpuUsage();
  const inicio = performance.now();
  ejecutar(100_000);
  const paredMs = performance.now() - inicio;
  const { user, system } = process.cpuUsage(cpu);
  console.log(i, paredMs.toFixed(2), ((user + system) / 1000).toFixed(2));
}
TS
)"
```

## Resultado

| Repetición (100.000 casos) | Pared (ms) | CPU usuario + sistema (ms) |
| ---: | ---: | ---: |
| 1 | 199,77 | 201,25 |
| 2 | 196,60 | 198,04 |
| 3 | 200,14 | 201,68 |
| 4 | 199,78 | 200,88 |
| 5 | 212,01 | 213,90 |
| **Mediana** | **199,78** | **201,25** |

Mediana normalizada: **2,00 ms de pared y 2,01 ms de CPU por 1.000 casos**. CPU incluye hilos del proceso y puede superar el tiempo de pared. Es una referencia local en caliente, no una medición de una solicitud HTTP, del ahorro frente a un LLM ni de la capacidad de producción.

## Cómo medir energía sin extrapolar

1. Para el PC, usar un vatímetro externo entre el enchufe y la PC. Fijar pantalla, modo de energía y carga de fondo; anotar instrumento, resolución e intervalo. Medir 5 intervalos sin carga y 5 con el mismo lote de casos, durante el mismo tiempo y en condiciones equivalentes. Si la señal queda bajo la resolución, alargar el lote en vez de redondear a cero.
2. Reportar Wh totales y Wh por 1.000 evaluaciones, y, si se resta el reposo, etiquetar por separado el resultado incremental: `(Wh_carga − Wh_reposo) × 1.000 / evaluaciones_completadas`. Para usar RAPL con autorización, reportar solo el dominio que mide (paquete CPU, no equipo completo) y manejar el reinicio del contador según `max_energy_range_uj`.
3. En Azure, registrar en una ventana de prueba aprobada solicitudes completadas, tiempo de ejecución, memoria aprovisionada, concurrencia, operaciones de BD y bytes transferidos. Son métricas operativas, no Wh; separar arranque en frío y régimen caliente. No publicar un SCI ni un ahorro energético sin energía, intensidad de carbono, emisiones incorporadas y unidad funcional con límites definidos. Referencia: [Software Carbon Intensity, ISO/IEC 21031](https://sci.greensoftware.foundation/).

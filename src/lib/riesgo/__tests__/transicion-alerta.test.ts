import { alertaDelPaso, transicionAlerta } from "@/lib/riesgo";

describe("transicionAlerta", () => {
  test("RF-1305: subir de sin riesgo a contacto abre la alerta de contacto sin cerrar nada", () => {
    expect(transicionAlerta("sin_riesgo", "contacto", false)).toEqual({ cerrar: null, abrir: "contacto" });
  });

  test("RF-1305: subir de contacto a citación cierra la alerta anterior como superada y abre la citación", () => {
    expect(transicionAlerta("contacto", "citacion", true)).toEqual({ cerrar: "superada", abrir: "citacion" });
  });

  test("RF-1305: subir a alerta de retiro supera la alerta abierta", () => {
    expect(transicionAlerta("seguimiento", "alerta_retiro", false)).toEqual({ cerrar: null, abrir: "alerta_retiro" });
    expect(transicionAlerta("citacion", "alerta_retiro", true)).toEqual({ cerrar: "superada", abrir: "alerta_retiro" });
  });

  test("RF-1305: bajar de paso cierra la alerta como ya no aplica y abre la del paso al que vuelve", () => {
    expect(transicionAlerta("contacto", "sin_riesgo", true)).toEqual({ cerrar: "ya_no_aplica", abrir: null });
    expect(transicionAlerta("alerta_retiro", "citacion", true)).toEqual({ cerrar: "ya_no_aplica", abrir: "citacion" });
  });

  test("RF-1305: firmar la ficha en citación cierra la alerta como atendida y seguimiento no abre alerta", () => {
    expect(transicionAlerta("citacion", "seguimiento", true)).toEqual({ cerrar: "atendida_ficha", abrir: null });
  });

  test("RF-1305: un retiro confirmado cierra la alerta abierta", () => {
    expect(transicionAlerta("alerta_retiro", "retirado", true)).toEqual({ cerrar: "retiro_confirmado", abrir: null });
  });

  test("RF-1305 RF-1306: si el paso no cambia no abre ni cierra, aunque haya una alerta abierta", () => {
    expect(transicionAlerta("contacto", "contacto", true)).toEqual({ cerrar: null, abrir: null });
    expect(transicionAlerta("contacto", "contacto", false)).toEqual({ cerrar: null, abrir: null });
  });

  test("RF-1305: solo contacto, citación y alerta de retiro tienen alerta", () => {
    expect(alertaDelPaso("sin_riesgo")).toBeNull();
    expect(alertaDelPaso("seguimiento")).toBeNull();
    expect(alertaDelPaso("retirado")).toBeNull();
    expect(alertaDelPaso("contacto")).toBe("contacto");
    expect(alertaDelPaso("citacion")).toBe("citacion");
    expect(alertaDelPaso("alerta_retiro")).toBe("alerta_retiro");
  });
});

import { autocompletarFecha, edadSiEsValida } from "../edad";

test("RF-202: edadSiEsValida devuelve la edad al inicio del ciclo para fechas completas", () => {
  expect(edadSiEsValida("2017-05-01", "2026-03-01")).toBe(8);
  expect(edadSiEsValida("2017-03-01", "2026-03-01")).toBe(9);
  expect(edadSiEsValida("2010-01-15", "2026-03-01")).toBe(16);
});

test("RF-202: edadSiEsValida devuelve null en vez de lanzar con fechas incompletas, inexistentes o posteriores", () => {
  for (const nacimiento of ["", "2", "2017", "2017-0", "2017-05-0", "2017-13-45", "2017-02-30", "2027-01-01"]) {
    expect(() => edadSiEsValida(nacimiento, "2026-03-01")).not.toThrow();
    expect(edadSiEsValida(nacimiento, "2026-03-01")).toBeNull();
  }
  expect(edadSiEsValida("2017-05-01", "")).toBeNull();
});

test("RF-202: autocompletarFecha arma AAAA-MM-DD mientras se teclea", () => {
  expect(["2", "2017", "20170", "201705", "2017050", "20170501"].map(autocompletarFecha)).toEqual(["2", "2017", "2017-0", "2017-05", "2017-05-0", "2017-05-01"]);
  expect(autocompletarFecha("2017-05-01")).toBe("2017-05-01");
  expect(autocompletarFecha("2017-")).toBe("2017");
  expect(autocompletarFecha("abc")).toBe("");
});

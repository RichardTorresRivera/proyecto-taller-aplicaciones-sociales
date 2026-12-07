import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";

import { FormularioInscripcion, type ValoresInscripcionPaso1 } from "@/components/catequizandos/formulario-inscripcion";

const INICIO_CICLO = "2026-03-01";

function Controlado({ inicioCiclo = INICIO_CICLO, alCambiar }: { inicioCiclo?: string; alCambiar?: (v: ValoresInscripcionPaso1) => void }) {
  const [valores, setValores] = useState<ValoresInscripcionPaso1>({ nombres: "", apellidos: "", fechaNacimiento: "", sexo: null, bautizado: false });
  return (
    <FormularioInscripcion
      valores={valores}
      setValores={(nuevos) => {
        alCambiar?.(nuevos);
        setValores(nuevos);
      }}
      errores={[]}
      advertencias={[]}
      inicioCiclo={inicioCiclo}
    />
  );
}

const campoFecha = () => screen.getByLabelText("Fecha de nacimiento");
const escribir = (texto: string) => fireEvent.changeText(campoFecha(), texto);

test("RF-202: escribir la fecha dígito por dígito no tira el formulario en ningún paso", () => {
  render(<Controlado />);

  // Cada prefijo de la fecha, tal como llega mientras se teclea (con y sin guiones).
  const escrita = "2017-05-01";
  for (let i = 1; i <= escrita.length; i++) {
    expect(() => escribir(escrita.slice(0, i))).not.toThrow();
    expect(screen.getByText("Datos del niño")).toBeTruthy();
  }
  expect(campoFecha().props.value).toBe("2017-05-01");
});

test("RF-202: con la fecha a medio escribir no se muestra edad ni se lanza fecha_invalida", () => {
  render(<Controlado />);

  for (const parcial of ["2", "2017", "2017-0", "2017-05", "2017-05-0", "2017-13-45", "2017-02-30"]) {
    escribir(parcial);
    expect(screen.queryByText(/Edad al inicio del ciclo/)).toBeNull();
  }
});

test("RF-202: para una fecha válida muestra la edad al inicio del ciclo, no a la fecha de nacimiento", () => {
  render(<Controlado />);

  escribir("2017-05-01");

  // 2026-03-01 es antes del cumpleaños de mayo: 8 años, no 9.
  expect(screen.getByText("Edad al inicio del ciclo: 8 años")).toBeTruthy();
  expect(screen.getByText("Dentro del rango de catequesis (8 a 13 años)")).toBeTruthy();
});

test("RF-202: una edad fuera de 8 a 13 se muestra sin la marca de rango", () => {
  render(<Controlado />);

  escribir("2010-01-15");

  expect(screen.getByText("Edad al inicio del ciclo: 16 años")).toBeTruthy();
  expect(screen.queryByText(/Dentro del rango/)).toBeNull();
});

test("RF-202: una fecha posterior al inicio del ciclo no muestra edad ni tira el formulario", () => {
  render(<Controlado />);

  escribir("2027-01-01");

  expect(screen.getByText("Datos del niño")).toBeTruthy();
  expect(screen.queryByText(/Edad al inicio del ciclo/)).toBeNull();
});

test("RF-202: sin el inicio del ciclo todavía no hay edad, pero el formulario sigue en pie", () => {
  render(<Controlado inicioCiclo="" />);

  escribir("2017-05-01");

  expect(screen.getByText("Datos del niño")).toBeTruthy();
  expect(screen.queryByText(/Edad al inicio del ciclo/)).toBeNull();
});

test("RF-202: el campo pone los guiones solo y descarta lo que no son dígitos", () => {
  const valores: string[] = [];
  render(<Controlado alCambiar={(v) => valores.push(v.fechaNacimiento)} />);

  escribir("20170501");
  expect(campoFecha().props.value).toBe("2017-05-01");

  escribir("2017/05/01 abc");
  expect(campoFecha().props.value).toBe("2017-05-01");

  escribir("20175");
  expect(campoFecha().props.value).toBe("2017-5");

  escribir("201705019999");
  expect(campoFecha().props.value).toBe("2017-05-01");
  expect(valores).toEqual(["2017-05-01", "2017-05-01", "2017-5", "2017-05-01"]);
});

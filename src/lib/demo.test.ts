import { describe, expect, it } from "vitest";
import { DEMO_EMAIL, demoPermitida } from "./demo";

describe("Acceso de demostración", () => {
  it("usa una cuenta de prueba, no una real", () => expect(DEMO_EMAIL).toBe("socio@test.com"));
  it("se abre si la cuenta solo es soci@", () =>
    expect(demoPermitida([{ rol: "socia", activo: true }])).toBe(true));
  it("no se abre si la cuenta tiene otro rol activo", () => {
    expect(
      demoPermitida([
        { rol: "socia", activo: true },
        { rol: "directiva", activo: true },
      ]),
    ).toBe(false);
    expect(
      demoPermitida([
        { rol: "socia", activo: true },
        { rol: "negocio", activo: true },
      ]),
    ).toBe(false);
    expect(demoPermitida([{ rol: "super_admin", activo: true }])).toBe(false);
  });
  it("ignora los roles retirados", () =>
    expect(
      demoPermitida([
        { rol: "socia", activo: true },
        { rol: "directiva", activo: false },
      ]),
    ).toBe(true));
  it("no se abre si la cuenta no tiene ningún rol activo", () => {
    expect(demoPermitida([])).toBe(false);
    expect(demoPermitida([{ rol: "socia", activo: false }])).toBe(false);
  });
});

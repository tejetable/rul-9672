// Acceso de demostración: un botón en la bienvenida entra como la cuenta de prueba de soci@.
// La cuenta es solo de soci@: si alguna vez tuviera otro rol activo, la demo no se abre.
export const DEMO_EMAIL = "socio@test.com";

export type RolDemo = { rol: string; activo: boolean };

/** La demo solo se abre si la cuenta tiene un rol de soci@ activo y ningún otro rol activo. */
export function demoPermitida(roles: RolDemo[]): boolean {
  const activos = roles.filter((r) => r.activo);
  return activos.length > 0 && activos.every((r) => r.rol === "socia");
}

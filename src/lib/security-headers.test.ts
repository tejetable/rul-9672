import { describe, expect, it } from "vitest";
import { CSP_INFORMATIVA, CSP_OBLIGATORIA, HSTS, conCabecerasSeguridad } from "./security-headers";

const peticion = (url = "https://club.example/") => new Request(url);

describe("Cabeceras de seguridad", () => {
  it("añade las cabeceras básicas a cualquier respuesta", () => {
    const r = conCabecerasSeguridad(new Response("ok"), peticion());
    expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(r.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(r.headers.get("Content-Security-Policy")).toBe(CSP_OBLIGATORIA);
    expect(r.headers.get("Content-Security-Policy-Report-Only")).toBe(CSP_INFORMATIVA);
  });

  it("solo deja meter la app en un iframe de la propia web o de Lovable", () => {
    expect(CSP_OBLIGATORIA).toContain("frame-ancestors 'self' https://lovable.dev");
    expect(CSP_OBLIGATORIA).not.toContain("*;");
  });

  it("deja usar la cámara a la propia web para escanear carnets", () => {
    const r = conCabecerasSeguridad(new Response("ok"), peticion());
    expect(r.headers.get("Permissions-Policy")).toContain("camera=(self)");
  });

  it("fuerza HTTPS solo cuando la petición ya llega por HTTPS", () => {
    expect(
      conCabecerasSeguridad(new Response("ok"), peticion()).headers.get(
        "Strict-Transport-Security",
      ),
    ).toBe(HSTS);
    expect(
      conCabecerasSeguridad(new Response("ok"), peticion("http://localhost:8080/")).headers.get(
        "Strict-Transport-Security",
      ),
    ).toBeNull();
  });

  it("conserva estado, cuerpo y cabeceras propias de la respuesta", async () => {
    const original = new Response("cuerpo", {
      status: 404,
      headers: { "content-type": "text/plain", "Referrer-Policy": "no-referrer" },
    });
    const r = conCabecerasSeguridad(original, peticion());
    expect(r.status).toBe(404);
    expect(r.headers.get("content-type")).toBe("text/plain");
    expect(r.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(await r.text()).toBe("cuerpo");
  });
});

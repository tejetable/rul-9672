// Cabeceras de seguridad que el servidor añade a cada respuesta.
//
// La CSP se aplica en dos capas:
// - CSP_OBLIGATORIA: solo directivas que no pueden romper la app (quién puede
//   meterla en un iframe, <base> y plugins). Se permite a Lovable para que su
//   vista previa siga funcionando.
// - CSP_INFORMATIVA: la política completa en modo Report-Only. El navegador avisa
//   en consola de lo que bloquearía, pero no bloquea nada. Cuando esté limpia en
//   la vista previa y en producción, se puede pasar a obligatoria.

const LOVABLE_FRAMES =
  "https://lovable.dev https://*.lovable.dev https://*.lovable.app https://*.lovableproject.com";

export const CSP_OBLIGATORIA = [
  `frame-ancestors 'self' ${LOVABLE_FRAMES}`,
  "base-uri 'self'",
  "object-src 'none'",
].join("; ");

export const CSP_INFORMATIVA = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://drive.google.com https://*.googleusercontent.com https://*.supabase.co",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
  "media-src 'self' blob:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "form-action 'self' https://checkout.stripe.com",
  `frame-ancestors 'self' ${LOVABLE_FRAMES}`,
  "base-uri 'self'",
  "object-src 'none'",
].join("; ");

export const CABECERAS_SEGURIDAD: Readonly<Record<string, string>> = {
  "Content-Security-Policy": CSP_OBLIGATORIA,
  "Content-Security-Policy-Report-Only": CSP_INFORMATIVA,
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  // La cámara hace falta para que el negocio escanee el carnet.
  "Permissions-Policy": "camera=(self), microphone=(), geolocation=(), payment=()",
};

// Un año. Sin includeSubDomains ni preload para no afectar a otros dominios.
export const HSTS = "max-age=31536000";

/** Devuelve la respuesta con las cabeceras de seguridad, sin pisar las que ya traiga. */
export function conCabecerasSeguridad(response: Response, request: Request): Response {
  const headers = new Headers(response.headers);
  for (const [nombre, valor] of Object.entries(CABECERAS_SEGURIDAD)) {
    if (!headers.has(nombre)) headers.set(nombre, valor);
  }
  if (new URL(request.url).protocol === "https:" && !headers.has("Strict-Transport-Security")) {
    headers.set("Strict-Transport-Security", HSTS);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

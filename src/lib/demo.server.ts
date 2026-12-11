import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { DEMO_EMAIL, demoPermitida, type RolDemo } from "./demo";

const NO_DISPONIBLE = "La demo no está disponible ahora mismo.";

type PasoDemo = "roles" | "rpc" | "createUser" | "generateLink" | "env" | "verifyOtp";

/** Registra en el servidor qué paso falla, solo con el mensaje de error (nunca tokens ni claves). */
function fallo(paso: PasoDemo, detalle?: string): never {
  console.error(`[demo] falla el paso ${paso}: ${detalle ?? "sin detalle"}`);
  throw new Error(NO_DISPONIBLE);
}

/**
 * Abre una sesión como la cuenta de demostración sin contraseña: genera un enlace mágico
 * con la clave de servicio y lo canjea en el servidor. No se envía ningún email.
 */
export async function sesionDemo(): Promise<{ access_token: string; refresh_token: string }> {
  const roles = await supabaseAdmin
    .from("usuario_roles")
    .select("rol,activo")
    .eq("email", DEMO_EMAIL);
  if (roles.error) fallo("roles", roles.error.message);
  if (!demoPermitida((roles.data ?? []) as RolDemo[]))
    fallo("roles", `roles no permitidos (${(roles.data ?? []).length} filas)`);

  const existe = await supabaseAdmin.rpc("stripe_auth_email", { p_email: DEMO_EMAIL });
  if (existe.error) fallo("rpc", existe.error.message);
  if (!existe.data) {
    const creado = await supabaseAdmin.auth.admin.createUser({
      email: DEMO_EMAIL,
      email_confirm: true,
    });
    if (creado.error) fallo("createUser", creado.error.message);
  }

  const enlace = await supabaseAdmin.auth.admin.generateLink({
    type: "magiclink",
    email: DEMO_EMAIL,
  });
  const tokenHash = enlace.data?.properties?.hashed_token;
  if (enlace.error || !tokenHash) fallo("generateLink", enlace.error?.message ?? "sin hashed_token");

  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) fallo("env", `falta ${!url ? "SUPABASE_URL" : "SUPABASE_PUBLISHABLE_KEY"}`);
  const publico = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const verificado = await publico.auth.verifyOtp({ type: "magiclink", token_hash: tokenHash });
  const sesion = verificado.data?.session;
  if (verificado.error || !sesion) fallo("verifyOtp", verificado.error?.message ?? "sin sesión");
  return { access_token: sesion.access_token, refresh_token: sesion.refresh_token };
}

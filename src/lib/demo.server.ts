import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { DEMO_EMAIL, demoPermitida, type RolDemo } from "./demo";

const NO_DISPONIBLE = "La demo no está disponible ahora mismo.";

/**
 * Abre una sesión como la cuenta de demostración sin contraseña: genera un enlace mágico
 * con la clave de servicio y lo canjea en el servidor. No se envía ningún email.
 */
export async function sesionDemo(): Promise<{ access_token: string; refresh_token: string }> {
  const roles = await supabaseAdmin
    .from("usuario_roles")
    .select("rol,activo")
    .eq("email", DEMO_EMAIL);
  if (roles.error || !demoPermitida((roles.data ?? []) as RolDemo[]))
    throw new Error(NO_DISPONIBLE);

  const existe = await supabaseAdmin.rpc("stripe_auth_email", { p_email: DEMO_EMAIL });
  if (existe.error) throw new Error(NO_DISPONIBLE);
  if (!existe.data) {
    const creado = await supabaseAdmin.auth.admin.createUser({
      email: DEMO_EMAIL,
      email_confirm: true,
    });
    if (creado.error) throw new Error(NO_DISPONIBLE);
  }

  const enlace = await supabaseAdmin.auth.admin.generateLink({
    type: "magiclink",
    email: DEMO_EMAIL,
  });
  const tokenHash = enlace.data?.properties?.hashed_token;
  if (enlace.error || !tokenHash) throw new Error(NO_DISPONIBLE);

  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error(NO_DISPONIBLE);
  const publico = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const verificado = await publico.auth.verifyOtp({ type: "magiclink", token_hash: tokenHash });
  const sesion = verificado.data?.session;
  if (verificado.error || !sesion) throw new Error(NO_DISPONIBLE);
  return { access_token: sesion.access_token, refresh_token: sesion.refresh_token };
}

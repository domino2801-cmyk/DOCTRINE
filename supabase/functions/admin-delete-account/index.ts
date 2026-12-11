import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const ALLOWED_ORIGINS = new Set([
  "https://qcm-major.fr",
  "https://www.qcm-major.fr",
  "https://domino2801-cmyk.github.io"
]);

function json(request: Request, body: Record<string, unknown>, status = 200) {
  const origin = request.headers.get("Origin") || "";
  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Vary": "Origin"
  });
  if (ALLOWED_ORIGINS.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Headers", "authorization, apikey, content-type");
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function bearer(request: Request) {
  return (request.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1] || "";
}

Deno.serve(async request => {
  if (request.method === "OPTIONS") {
    const origin = request.headers.get("Origin") || "";
    return ALLOWED_ORIGINS.has(origin) ? json(request, {}) : new Response(null, { status: 403 });
  }
  if (request.method !== "POST") return json(request, { error: "Method not allowed" }, 405);
  const origin = request.headers.get("Origin") || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) return json(request, { error: "Origin not allowed" }, 403);

  try {
    const token = bearer(request);
    if (!token) return json(request, { error: "Unauthorized" }, 401);
    const body = await request.json().catch(() => null);
    const targetId = typeof body?.user_id === "string" ? body.user_id.trim() : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetId)) {
      return json(request, { error: "Identifiant de compte invalide." }, 400);
    }

    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anonKey || !serviceKey) throw new Error("Configuration Supabase incomplète.");

    const callerClient = createClient(url, anonKey, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const adminClient = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const { data: callerData, error: callerError } = await callerClient.auth.getUser(token);
    const caller = callerData?.user;
    if (callerError || !caller?.id) return json(request, { error: "Session administrateur invalide." }, 401);
    if (caller.id === targetId) return json(request, { error: "Un administrateur ne peut pas supprimer son propre compte depuis cet écran." }, 403);

    const { data: allowed, error: roleError } = await callerClient.rpc("doctrine_is_admin");
    if (roleError || allowed !== true) return json(request, { error: "Droits administrateur requis." }, 403);

    const { data: targetData, error: targetError } = await adminClient.auth.admin.getUserById(targetId);
    if (targetError || !targetData?.user) return json(request, { error: "Compte cible introuvable." }, 404);
    const targetRole = String(targetData.user.app_metadata?.role || "").trim().toLowerCase();
    if (targetRole === "admin" || targetRole === "administrator" || targetRole === "super_admin") {
      return json(request, { error: "La suppression d’un compte administrateur est interdite depuis cette interface." }, 403);
    }

    // Suppression définitive Auth : Supabase supprime également les sessions et
    // applique les cascades déclarées par les clés étrangères de l'application.
    const { error: deleteError } = await adminClient.auth.admin.deleteUser(targetId, false);
    if (deleteError) {
      console.error("Admin account deletion failed:", deleteError.message);
      return json(request, {
        error: "Supabase a refusé la suppression. Vérifiez notamment si le compte possède encore des fichiers Storage."
      }, 409);
    }
    return json(request, { deleted: true, user_id: targetId });
  } catch (error) {
    console.error("Admin account deletion error:", error instanceof Error ? error.message : "unknown");
    return json(request, { error: "Erreur serveur pendant la suppression du compte." }, 500);
  }
});

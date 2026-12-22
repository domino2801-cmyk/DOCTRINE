import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { removeAccountStorageObjects } from "./storage-cleanup.mjs";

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

function validUserId(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function emailRateLimitKey(email: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode("email:" + email.trim().toLowerCase())
  );
  return Array.from(new Uint8Array(digest), byte =>
    byte.toString(16).padStart(2, "0")
  ).join("");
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
    if (!validUserId(targetId)) {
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
    if (callerError || !caller?.id) {
      return json(request, { error: "Session administrateur invalide." }, 401);
    }
    if (caller.id === targetId) {
      return json(request, { error: "Un administrateur ne peut pas supprimer son propre compte depuis cet écran." }, 403);
    }

    const { data: allowed, error: roleError } = await callerClient.rpc("doctrine_is_admin");
    if (roleError || allowed !== true) {
      return json(request, { error: "Droits administrateur requis." }, 403);
    }

    // A missing Auth user is accepted only as a cleanup retry. The operation
    // remains admin-only and can touch only this UUID folder in allowlisted buckets.
    const { data: targetData, error: targetError } = await adminClient.auth.admin.getUserById(targetId);
    const target = targetData?.user;
    const targetNotFound = !target && (
      targetError?.status === 404 ||
      targetError?.code === "user_not_found"
    );

    if (!target && !targetNotFound) {
      console.error("Admin account lookup failed:", targetError?.message || "empty user result");
      return json(request, { error: "Impossible de vérifier le compte cible." }, 503);
    }

    let alreadyDeleted = false;
    let email = "";

    if (target) {
      const targetRole = String(target.app_metadata?.role || "").trim().toLowerCase();
      if (targetRole === "admin" || targetRole === "administrator" || targetRole === "super_admin") {
        return json(request, {
          error: "La suppression d’un compte administrateur est interdite depuis cette interface."
        }, 403);
      }

      // Auth is deleted first. If Auth refuses, no candidate files are touched.
      const { error: deleteError } = await adminClient.auth.admin.deleteUser(targetId, false);
      if (deleteError) {
        console.error("Admin account deletion failed:", deleteError.message);
        return json(request, {
          error: "Supabase a refusé la suppression du compte. Aucun fichier Storage n'a été supprimé.",
          code: "AUTH_DELETE_FAILED",
          deleted: false
        }, 409);
      }
      email = String(target.email || "").trim().toLowerCase();
    } else {
      alreadyDeleted = true;
    }

    let recreationReady = false;
    if (email) {
      const emailHash = await emailRateLimitKey(email);
      const { error: rateLimitError } = await adminClient
        .from("qcm_major_signup_rate_limits")
        .delete()
        .eq("key_hash", emailHash);
      if (rateLimitError) {
        console.error("Admin account signup rate-limit cleanup failed:", rateLimitError.message);
      } else {
        recreationReady = true;
      }
    }

    let storageCleanup;
    try {
      storageCleanup = await removeAccountStorageObjects(adminClient.storage, targetId);
    } catch (storageError) {
      const message = storageError instanceof Error ? storageError.message : "unknown";
      console.error("Admin account Storage cleanup failed:", { userId: targetId, error: message });
      return json(request, {
        deleted: true,
        already_deleted: alreadyDeleted,
        user_id: targetId,
        recreation_ready: recreationReady,
        storage_cleanup_complete: false,
        storage_cleanup_error: "Le compte Auth est supprimé, mais le nettoyage Storage reste à terminer. Relancez cette opération pour reprendre le nettoyage."
      }, 207);
    }

    return json(request, {
      deleted: true,
      already_deleted: alreadyDeleted,
      user_id: targetId,
      recreation_ready: recreationReady,
      storage_cleanup_complete: true,
      storage_cleanup: storageCleanup
    });
  } catch (error) {
    console.error("Admin account deletion error:", error instanceof Error ? error.message : "unknown");
    return json(request, { error: "Erreur serveur pendant la suppression du compte." }, 500);
  }
});

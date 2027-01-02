import { readEnv, jsonResponse, safeObjectPath, BUCKET } from "./_shared/admin-auth.mjs";

export default async (req) => {
  if (req.method !== "POST") return jsonResponse({ error: "Méthode non autorisée." }, 405);
  const supabaseUrl = readEnv("SUPABASE_URL");
  const serviceKey = readEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return jsonResponse({ error: "Configuration de stockage incomplète." }, 500);

  const body = await req.json().catch(() => null);
  const orderId = String(body?.orderId || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)) {
    return jsonResponse({ error: "Identifiant de demande invalide." }, 400);
  }

  const orderUrl = new URL(supabaseUrl + "/rest/v1/ecu_orders");
  orderUrl.searchParams.set("id", "eq." + orderId);
  orderUrl.searchParams.set("select", "id,original_file_path,original_file_name,order_status,payment_status,expires_at");
  const readResponse = await fetch(orderUrl, { headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey } });
  const rows = await readResponse.json().catch(() => []);
  const order = rows[0];
  if (!readResponse.ok || !order) return jsonResponse({ error: "Demande introuvable." }, 404);
  if (order.order_status !== "awaiting_upload" || order.payment_status !== "unpaid") return jsonResponse({ error: "Cette demande a déjà été validée ou traitée." }, 409);
  if (order.expires_at && new Date(order.expires_at).getTime() < Date.now()) return jsonResponse({ error: "Le délai de dépôt a expiré. Recommence ta demande." }, 410);

  // Creating a signed download URL confirms that the uploaded object exists in the private bucket.
  const path = String(order.original_file_path || "");
  if (!path.startsWith("pending/" + orderId + "/")) return jsonResponse({ error: "Chemin de fichier invalide." }, 400);
  const signEndpoint = supabaseUrl + "/storage/v1/object/sign/" + encodeURIComponent(BUCKET) + "/" + safeObjectPath(path);
  const verify = await fetch(signEndpoint, {
    method: "POST",
    headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "content-type": "application/json" },
    body: JSON.stringify({ expiresIn: 60 })
  });
  if (!verify.ok) return jsonResponse({ error: "Le fichier n'a pas été reçu correctement. Vérifie le dépôt et réessaie." }, 400);

  const updateUrl = new URL(supabaseUrl + "/rest/v1/ecu_orders");
  updateUrl.searchParams.set("id", "eq." + orderId);
  updateUrl.searchParams.set("order_status", "eq.awaiting_upload");
  const update = await fetch(updateUrl, {
    method: "PATCH",
    headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "content-type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ order_status: "quote_requested", updated_at: new Date().toISOString(), expires_at: null })
  });
  if (!update.ok) return jsonResponse({ error: "Le fichier a été reçu, mais la demande n'a pas pu être confirmée." }, 502);

  await fetch(supabaseUrl + "/rest/v1/order_events", {
    method: "POST",
    headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "content-type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ order_id: orderId, event_type: "quote_requested", event_details: { original_file_name: order.original_file_name || null } })
  }).catch(() => {});
  return jsonResponse({ confirmed: true, orderId });
};

export const config = {
  path: "/api/confirm-quote-upload",
  method: "POST",
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] }
};

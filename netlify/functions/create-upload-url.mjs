import crypto from "node:crypto";

const MAX_SIZE = 8 * 1024 * 1024;
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json", "cache-control": "no-store" }
});

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);

  const body = await req.json().catch(() => null);
  if (!body || !body.fileName || !body.email || !body.vehicle || !body.engine ||
      !Number.isInteger(body.fileSize) || body.fileSize < 1 || body.fileSize > MAX_SIZE) {
    return json({ error: "Informations incomplètes ou fichier invalide (8 Mo maximum)." }, 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) {
    return json({ error: "Adresse e-mail invalide." }, 400);
  }

  const allowed = /\.(bin|ori|read|hex|eep|frf|zip)$/i;
  if (!allowed.test(body.fileName)) return json({ error: "Format de fichier non accepté." }, 400);

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = "mrnd-ecu-private"; // Bucket privé dédié à la reconstruction V1.
  if (!supabaseUrl || !serviceKey) return json({ error: "Configuration Supabase manquante." }, 500);

  const id = crypto.randomUUID();
  const safeName = body.fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100);
  const filePath = `pending/${id}/${safeName}`;
  const encodedPath = filePath.split("/").map(encodeURIComponent).join("/");
  const encodedBucket = encodeURIComponent(bucket);

  const signedResponse = await fetch(
    `${supabaseUrl}/storage/v1/object/upload/sign/${encodedBucket}/${encodedPath}`,
    { method: "POST", headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "content-type": "application/json" }, body: "{}" }
  );
  const signed = await signedResponse.json().catch(() => ({}));
  if (!signedResponse.ok || !signed.url) return json({ error: signed.message || "Impossible de préparer le dépôt sécurisé." }, 502);

  const order = {
    id,
    customer_email: body.email.trim().toLowerCase(),
    vehicle: body.vehicle.trim().slice(0, 160),
    engine: body.engine.trim().slice(0, 160),
    ecu: String(body.ecu || "").trim().slice(0, 160),
    original_file_path: filePath,
    payment_status: "unpaid",
    order_status: "awaiting_payment"
  };
  const insertResponse = await fetch(`${supabaseUrl}/rest/v1/ecu_orders`, {
    method: "POST",
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "content-type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify(order)
  });
  if (!insertResponse.ok) return json({ error: "Impossible d'enregistrer la commande provisoire." }, 502);

  const uploadUrl = signed.url.startsWith("http") ? signed.url : `${supabaseUrl}/storage/v1${signed.url}`;
  return json({ orderId: id, filePath, uploadUrl });
};

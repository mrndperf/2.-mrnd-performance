import crypto from "node:crypto";
import { readEnv, jsonResponse, safeFileName, safeObjectPath, BUCKET } from "./_shared/admin-auth.mjs";

const MAX_SIZE = 8 * 1024 * 1024;
const ALLOWED = /\.(bin|ori|read|hex|eep|frf|zip)$/i;

export default async (req) => {
  if (req.method !== "POST") return jsonResponse({ error: "Méthode non autorisée." }, 405);
  const supabaseUrl = readEnv("SUPABASE_URL");
  const serviceKey = readEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return jsonResponse({ error: "Configuration de stockage incomplète." }, 500);

  const body = await req.json().catch(() => null);
  const email = String(body?.email || "").trim().toLowerCase();
  const vehicle = String(body?.vehicle || "").trim().slice(0, 160);
  const engine = String(body?.engine || "").trim().slice(0, 160);
  const ecu = String(body?.ecu || "").trim().slice(0, 160);
  const customerName = String(body?.customerName || "").trim().slice(0, 120);
  const customerNote = String(body?.note || "").trim().slice(0, 1500);
  const rawFileName = String(body?.fileName || "").trim();
  const fileName = safeFileName(rawFileName);
  const fileSize = body?.fileSize;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !vehicle || !engine ||
      !Number.isInteger(fileSize) || fileSize < 1 || fileSize > MAX_SIZE || !rawFileName || !ALLOWED.test(fileName)) {
    return jsonResponse({ error: "Informations invalides. Vérifie l'e-mail, le véhicule et le fichier (8 Mo maximum, BIN/ORI/READ/HEX/EEP/FRF/ZIP)." }, 400);
  }

  const orderId = crypto.randomUUID();
  const filePath = "pending/" + orderId + "/" + fileName;
  const signedEndpoint = supabaseUrl + "/storage/v1/object/upload/sign/" +
    encodeURIComponent(BUCKET) + "/" + safeObjectPath(filePath);
  const signedResponse = await fetch(signedEndpoint, {
    method: "POST",
    headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "content-type": "application/json" },
    body: "{}"
  });
  const signed = await signedResponse.json().catch(() => ({}));
  if (!signedResponse.ok || !signed.url || !signed.token) {
    return jsonResponse({ error: signed.message || "Impossible de préparer le dépôt sécurisé." }, 502);
  }

  const order = {
    id: orderId,
    customer_email: email,
    customer_name: customerName || null,
    vehicle,
    engine,
    ecu: ecu || null,
    original_file_path: filePath,
    original_file_name: fileName,
    original_file_size: fileSize,
    payment_status: "unpaid",
    order_status: "awaiting_upload",
    service_name: "Demande de devis",
    customer_note: customerNote || null,
    expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
  };
  const insertResponse = await fetch(supabaseUrl + "/rest/v1/ecu_orders", {
    method: "POST",
    headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "content-type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify(order)
  });
  if (!insertResponse.ok) return jsonResponse({ error: "Impossible d'enregistrer la demande." }, 502);

  const uploadUrl = signed.url.startsWith("http") ? signed.url : supabaseUrl + "/storage/v1" + (signed.url.startsWith("/") ? signed.url : "/" + signed.url);
  return jsonResponse({ orderId, filePath, uploadUrl, token: signed.token });
};

export const config = {
  path: "/api/request-quote-upload",
  method: "POST",
  rateLimit: { windowLimit: 5, windowSize: 60, aggregateBy: ["ip", "domain"] }
};

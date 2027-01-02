import Stripe from "stripe";
import { readEnv, jsonResponse } from "./_shared/admin-auth.mjs";

async function fetchOrder(supabaseUrl, serviceKey, orderId, sessionId) {
  const url = new URL(supabaseUrl + "/rest/v1/ecu_orders");
  url.searchParams.set("id", "eq." + orderId);
  url.searchParams.set("stripe_session_id", "eq." + sessionId);
  url.searchParams.set("select", "id,customer_email,amount_cents,currency,payment_status,order_status");
  const response = await fetch(url, {
    headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey }
  });
  const rows = await response.json().catch(() => []);
  if (!response.ok) throw new Error("Impossible de vérifier la commande associée au paiement.");
  return rows[0] || null;
}

async function patchOrder(supabaseUrl, serviceKey, orderId, sessionId, filters, patch) {
  const url = new URL(supabaseUrl + "/rest/v1/ecu_orders");
  url.searchParams.set("id", "eq." + orderId);
  url.searchParams.set("stripe_session_id", "eq." + sessionId);
  for (const [key, value] of Object.entries(filters)) url.searchParams.set(key, "eq." + value);
  return fetch(url, {
    method: "PATCH",
    headers: {
      apikey: serviceKey,
      Authorization: "Bearer " + serviceKey,
      "content-type": "application/json",
      Prefer: "return=minimal"
    },
    body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() })
  });
}

export default async (req) => {
  if (req.method !== "POST") return jsonResponse({ error: "Méthode non autorisée." }, 405);
  const stripeKey = readEnv("STRIPE_SECRET_KEY");
  const webhookSecret = readEnv("STRIPE_WEBHOOK_SECRET");
  const supabaseUrl = readEnv("SUPABASE_URL");
  const serviceKey = readEnv("SUPABASE_SERVICE_ROLE_KEY");
  const signature = req.headers.get("stripe-signature");
  if (!stripeKey || !webhookSecret || !supabaseUrl || !serviceKey || !signature) {
    return jsonResponse({ error: "Configuration webhook incomplète." }, 500);
  }
  if (!stripeKey.startsWith("sk_test_") || !webhookSecret.startsWith("whsec_")) {
    return jsonResponse({ error: "Cette version du webhook accepte uniquement une configuration Stripe de test." }, 503);
  }

  const stripe = new Stripe(stripeKey);
  let event;
  try {
    event = stripe.webhooks.constructEvent(await req.text(), signature, webhookSecret);
  } catch {
    return jsonResponse({ error: "Signature Stripe invalide." }, 400);
  }

  const markPaidEvents = new Set(["checkout.session.completed", "checkout.session.async_payment_succeeded"]);
  if (markPaidEvents.has(event.type)) {
    const session = event.data.object;
    const orderId = session.metadata?.order_id;
    if (!orderId || session.payment_status !== "paid") return jsonResponse({ received: true });

    let order;
    try {
      order = await fetchOrder(supabaseUrl, serviceKey, orderId, session.id);
    } catch {
      return jsonResponse({ error: "Erreur de vérification de commande." }, 500);
    }

    // Idempotence: if the row is already paid, Stripe can safely receive a 200 for retries.
    if (!order || order.payment_status !== "pending" || order.order_status !== "payment_pending") {
      return jsonResponse({ received: true });
    }

    const paidEmail = String(session.customer_details?.email || session.customer_email || "").trim().toLowerCase();
    const expectedAmount = Number(order.amount_cents);
    const actualCurrency = String(session.currency || "").toLowerCase();
    if (expectedAmount !== Number(session.amount_total) ||
        String(order.currency || "eur").toLowerCase() !== actualCurrency ||
        String(order.customer_email || "").toLowerCase() !== paidEmail) {
      await fetch(supabaseUrl + "/rest/v1/order_events", {
        method: "POST",
        headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "content-type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({
          order_id: orderId,
          event_type: "payment_verification_mismatch",
          event_details: { session_id: session.id, amount_matches: expectedAmount === Number(session.amount_total), currency_matches: String(order.currency || "eur").toLowerCase() === actualCurrency, email_matches: String(order.customer_email || "").toLowerCase() === paidEmail }
        })
      }).catch(() => {});
      return jsonResponse({ received: true, review_required: true });
    }

    const update = await patchOrder(supabaseUrl, serviceKey, orderId, session.id,
      { payment_status: "pending", order_status: "payment_pending" },
      {
        payment_status: "paid",
        order_status: "paid_to_process",
        paid_at: new Date().toISOString(),
        stripe_payment_intent_id: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id || null
      }
    );
    if (!update.ok) return jsonResponse({ error: "Mise à jour de la commande impossible." }, 500);
    await fetch(supabaseUrl + "/rest/v1/order_events", {
      method: "POST",
      headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "content-type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ order_id: orderId, event_type: "payment_confirmed", event_details: { stripe_session_id: session.id, amount_cents: session.amount_total, currency: session.currency } })
    }).catch(() => {});
  }

  if (event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") {
    const session = event.data.object;
    const orderId = session.metadata?.order_id;
    if (orderId) {
      const update = await patchOrder(supabaseUrl, serviceKey, orderId, session.id,
        { payment_status: "pending", order_status: "payment_pending" },
        { payment_status: "unpaid", order_status: "quote_requested", stripe_session_id: null }
      );
      if (!update.ok) return jsonResponse({ error: "Mise à jour de l'expiration impossible." }, 500);
    }
  }

  return jsonResponse({ received: true });
};

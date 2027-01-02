import crypto from "node:crypto";
import { readEnv, requireAdmin, jsonResponse } from "./_shared/admin-auth.mjs";

const validOrderId = (id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);

export default async (req) => {
  if (req.method !== "POST") return jsonResponse({ error: "Méthode non autorisée." }, 405);
  const auth = await requireAdmin(req);
  if (auth.error) return auth.error;

  const stripeKey = readEnv("STRIPE_SECRET_KEY");
  const webhookSecret = readEnv("STRIPE_WEBHOOK_SECRET");
  if (!stripeKey || !stripeKey.startsWith("sk_test_")) {
    return jsonResponse({ error: "Paiement bloqué : configure d'abord une clé Stripe de TEST (sk_test_...). Aucun paiement réel ne sera créé par cette version." }, 503);
  }
  if (!webhookSecret || !webhookSecret.startsWith("whsec_")) {
    return jsonResponse({ error: "Paiement bloqué : le secret du webhook Stripe de test doit être configuré avant de créer un lien." }, 503);
  }

  const body = await req.json().catch(() => null);
  const orderId = String(body?.orderId || "");
  const serviceName = String(body?.serviceName || "").trim().slice(0, 160);
  const amountCents = body?.amountCents;
  if (!validOrderId(orderId) || !serviceName || !Number.isInteger(amountCents) || amountCents < 100 || amountCents > 5000000) {
    return jsonResponse({ error: "Devis invalide. Indique une prestation et un montant entre 1 € et 50 000 €." }, 400);
  }

  // Claim the quote before contacting Stripe to prevent two concurrent payment sessions.
  const claimUrl = new URL(auth.supabaseUrl + "/rest/v1/ecu_orders");
  claimUrl.searchParams.set("id", "eq." + orderId);
  claimUrl.searchParams.set("payment_status", "eq.unpaid");
  claimUrl.searchParams.set("order_status", "eq.quote_requested");
  const claimResponse = await fetch(claimUrl, {
    method: "PATCH",
    headers: {
      apikey: auth.serviceKey,
      Authorization: "Bearer " + auth.serviceKey,
      "content-type": "application/json",
      Prefer: "return=representation"
    },
    body: JSON.stringify({
      order_status: "payment_creating",
      service_name: serviceName,
      amount_cents: amountCents,
      currency: "eur",
      updated_at: new Date().toISOString()
    })
  });
  const claimed = await claimResponse.json().catch(() => []);
  const order = Array.isArray(claimed) ? claimed[0] : null;
  if (!claimResponse.ok || !order) return jsonResponse({ error: "Cette demande n'est plus disponible pour un devis (déjà traitée ou paiement en cours)." }, 409);

  const params = new URLSearchParams();
  params.set("mode", "payment");
  params.set("success_url", new URL("/merci/?payment=received", req.url).toString());
  params.set("cancel_url", new URL("/demande/?payment=cancelled", req.url).toString());
  params.set("customer_email", order.customer_email);
  params.set("client_reference_id", order.id);
  params.set("metadata[order_id]", order.id);
  params.set("metadata[quote_service]", serviceName);
  params.set("line_items[0][price_data][currency]", "eur");
  params.set("line_items[0][price_data][product_data][name]", serviceName);
  params.set("line_items[0][price_data][unit_amount]", String(amountCents));
  params.set("line_items[0][quantity]", "1");

  const stripeResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + stripeKey,
      "content-type": "application/x-www-form-urlencoded",
      "Idempotency-Key": "quote-" + order.id + "-" + amountCents + "-" + crypto.randomUUID()
    },
    body: params
  });
  const session = await stripeResponse.json().catch(() => ({}));
  if (!stripeResponse.ok || !session.id || !session.url) {
    const revertUrl = new URL(auth.supabaseUrl + "/rest/v1/ecu_orders");
    revertUrl.searchParams.set("id", "eq." + order.id);
    revertUrl.searchParams.set("order_status", "eq.payment_creating");
    await fetch(revertUrl, {
      method: "PATCH",
      headers: { apikey: auth.serviceKey, Authorization: "Bearer " + auth.serviceKey, "content-type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ order_status: "quote_requested", updated_at: new Date().toISOString() })
    }).catch(() => {});
    return jsonResponse({ error: session.error?.message || "Stripe n'a pas pu créer la session de paiement." }, 502);
  }

  const updateUrl = new URL(auth.supabaseUrl + "/rest/v1/ecu_orders");
  updateUrl.searchParams.set("id", "eq." + order.id);
  updateUrl.searchParams.set("order_status", "eq.payment_creating");
  const updateResponse = await fetch(updateUrl, {
    method: "PATCH",
    headers: { apikey: auth.serviceKey, Authorization: "Bearer " + auth.serviceKey, "content-type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({
      stripe_session_id: session.id,
      payment_status: "pending",
      order_status: "payment_pending",
      updated_at: new Date().toISOString()
    })
  });
  if (!updateResponse.ok) return jsonResponse({ error: "Stripe a créé le lien, mais la commande n'a pas pu être mise à jour. Ne communique pas le lien avant vérification." }, 502);

  const price = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(amountCents / 100);
  let emailSent = false;
  let emailWarning = null;
  const resendKey = readEnv("RESEND_API_KEY");
  const from = readEnv("RESEND_FROM_EMAIL");
  if (resendKey && from) {
    const html = "<div style='font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#20242a;line-height:1.6'>" +
      "<h2 style='color:#f36b2b'>MR.ND PERFORMANCE</h2><p>Bonjour,</p>" +
      "<p>Suite à votre demande concernant <strong>" + String(order.vehicle || "").replace(/[&<>\"']/g, "") + "</strong>, voici le devis proposé :</p>" +
      "<p><strong>" + serviceName.replace(/[&<>\"']/g, "") + "</strong><br><strong>" + price + "</strong></p>" +
      "<p><a href='" + session.url + "' style='display:inline-block;background:#f36b2b;color:#111;padding:13px 20px;text-decoration:none;font-weight:bold;border-radius:5px'>Payer en toute sécurité</a></p>" +
      "<p>Le paiement sera confirmé uniquement après validation sécurisée par Stripe.</p><p>MR.ND PERFORMANCE</p></div>";
    const mail = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + resendKey,
        "content-type": "application/json",
        "Idempotency-Key": "quote-" + order.id + "-" + session.id
      },
      body: JSON.stringify({
        from,
        to: [order.customer_email],
        subject: "Votre devis MR.ND PERFORMANCE",
        html
      })
    });
    const result = await mail.json().catch(() => ({}));
    emailSent = mail.ok;
    if (!mail.ok) emailWarning = result.message || "Le mail de devis n'a pas pu être envoyé.";
  } else {
    emailWarning = "E-mail automatique non configuré. Le lien de paiement est disponible dans l'administration.";
  }

  await fetch(auth.supabaseUrl + "/rest/v1/order_events", {
    method: "POST",
    headers: { apikey: auth.serviceKey, Authorization: "Bearer " + auth.serviceKey, "content-type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({
      order_id: order.id,
      event_type: "payment_link_created",
      event_details: { service_name: serviceName, amount_cents: amountCents, stripe_session_id: session.id, email_sent: emailSent }
    })
  }).catch(() => {});

  return jsonResponse({ paymentUrl: session.url, emailSent, emailWarning, orderId: order.id });
};

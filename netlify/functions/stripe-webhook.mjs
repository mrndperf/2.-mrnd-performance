import Stripe from "stripe";

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json", "cache-control": "no-store" }
});

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const signature = req.headers.get("stripe-signature");
  if (!stripeKey || !webhookSecret || !supabaseUrl || !serviceKey || !signature) {
    return json({ error: "Configuration webhook incomplète." }, 500);
  }

  const stripe = new Stripe(stripeKey);
  let event;
  try {
    event = stripe.webhooks.constructEvent(await req.text(), signature, webhookSecret);
  } catch {
    return json({ error: "Signature Stripe invalide." }, 400);
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    const orderId = session.metadata?.order_id;
    if (!orderId || session.payment_status !== "paid") return json({ received: true });

    const response = await fetch(
      `${supabaseUrl}/rest/v1/ecu_orders?id=eq.${encodeURIComponent(orderId)}&stripe_session_id=eq.${encodeURIComponent(session.id)}&payment_status=eq.pending`,
      {
        method: "PATCH",
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "content-type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({
          payment_status: "paid",
          order_status: "paid_to_process",
          paid_at: new Date().toISOString(),
          stripe_payment_intent_id: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id || null,
          updated_at: new Date().toISOString()
        })
      }
    );
    if (!response.ok) return json({ error: "Mise à jour de la commande impossible." }, 500);
  }

  if (event.type === "checkout.session.expired") {
    const session = event.data.object;
    const orderId = session.metadata?.order_id;
    if (orderId) {
      const response = await fetch(
        `${supabaseUrl}/rest/v1/ecu_orders?id=eq.${encodeURIComponent(orderId)}&stripe_session_id=eq.${encodeURIComponent(session.id)}&payment_status=eq.pending`,
        {
          method: "PATCH",
          headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "content-type": "application/json", Prefer: "return=minimal" },
          body: JSON.stringify({ payment_status: "expired", order_status: "payment_expired", updated_at: new Date().toISOString() })
        }
      );
      if (!response.ok) return json({ error: "Mise à jour de l'expiration impossible." }, 500);
    }
  }
  return json({ received: true });
};

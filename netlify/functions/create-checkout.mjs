const PRODUCTS = {
  stage1_diesel: ["Stage 1 Diesel", 2990],
  stage1_essence: ["Stage 1 Essence", 3990],
  stage2_diesel: ["Stage 2 Diesel", 4990],
  stage2_essence: ["Stage 2 Essence", 5990],
  flexfuel_e85: ["FlexFuel E85", 4990],
  stage1_flexfuel: ["Stage 1 + FlexFuel", 6990],
  tcu_dsg: ["Fichier TCU / DSG", 3990],
  ecu_id: ["Diagnostic / identification ECU", 1990],
  custom_cal: ["Calibration personnalisée", 7990],
  dtc_target: ["DTC OFF ciblé (usage autorisé)", 990],
  pop_bang: ["Pop & Bang (conformité à vérifier)", 2990],
  hardcut: ["Hardcut (conformité à vérifier)", 1990],
  vmax_study: ["Vmax — étude de paramétrage", 990],
  start_stop: ["Start & Stop — paramétrage compatible", 1490]
};
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json", "cache-control": "no-store" }
});

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!stripeKey || !supabaseUrl || !serviceKey) return json({ error: "Configuration Stripe/Supabase incomplète." }, 500);

  const body = await req.json().catch(() => null);
  if (!body?.orderId || !body?.filePath || !body?.email || !Array.isArray(body.items) || !body.items.length) {
    return json({ error: "Commande ou fichier manquant." }, 400);
  }
  if (body.items.length > 20 || body.items.some(item => !PRODUCTS[item?.id])) {
    return json({ error: "Un ou plusieurs articles sont inconnus." }, 400);
  }

  const orderResponse = await fetch(
    `${supabaseUrl}/rest/v1/ecu_orders?id=eq.${encodeURIComponent(body.orderId)}&select=id,customer_email,vehicle,engine,original_file_path,payment_status,order_status`,
    { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
  );
  const orders = await orderResponse.json().catch(() => []);
  const order = orders[0];
  if (!orderResponse.ok || !order || order.order_status !== "awaiting_payment" ||
      order.payment_status !== "unpaid" || order.original_file_path !== body.filePath ||
      order.customer_email !== String(body.email).trim().toLowerCase()) {
    return json({ error: "Commande invalide ou déjà traitée. Recommencez le dépôt du fichier." }, 400);
  }

  const quantities = {};
  for (const item of body.items) quantities[item.id] = (quantities[item.id] || 0) + 1;
  const amount = Object.entries(quantities).reduce((sum, [id, quantity]) => sum + PRODUCTS[id][1] * quantity, 0);
  const serviceName = Object.entries(quantities).map(([id, quantity]) => `${PRODUCTS[id][0]} x${quantity}`).join(", ");
  const params = new URLSearchParams();
  const origin = new URL(req.url).origin;
  params.set("mode", "payment");
  params.set("success_url", `${origin}/?payment=success`);
  params.set("cancel_url", `${origin}/?payment=cancelled`);
  params.set("customer_email", order.customer_email);
  params.set("billing_address_collection", "auto");
  params.set("metadata[store]", "MR.ND PERFORMANCE");
  params.set("metadata[order_id]", order.id);
  params.set("line_items[0][price_data][currency]", "eur");
  params.set("line_items[0][price_data][product_data][name]", serviceName);
  params.set("line_items[0][price_data][unit_amount]", String(amount));
  params.set("line_items[0][quantity]", "1");

  const stripeResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${stripeKey}`, "content-type": "application/x-www-form-urlencoded" },
    body: params
  });
  const session = await stripeResponse.json().catch(() => ({}));
  if (!stripeResponse.ok || !session.id || !session.url) return json({ error: session.error?.message || "Création du paiement impossible." }, 502);

  const updateResponse = await fetch(
    `${supabaseUrl}/rest/v1/ecu_orders?id=eq.${encodeURIComponent(order.id)}&order_status=eq.awaiting_payment`,
    {
      method: "PATCH",
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "content-type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({
        stripe_session_id: session.id,
        service_name: serviceName,
        amount_eur: amount / 100,
        payment_status: "pending",
        order_status: "payment_pending"
      })
    }
  );
  if (!updateResponse.ok) return json({ error: "Le paiement a été créé mais la commande n'a pas pu être mise à jour. Contactez le support avant de réessayer." }, 502);
  return json({ url: session.url });
};

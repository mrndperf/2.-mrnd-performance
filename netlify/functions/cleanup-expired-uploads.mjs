import { readEnv, BUCKET, safeObjectPath } from "./_shared/admin-auth.mjs";

export default async () => {
  const supabaseUrl = readEnv("SUPABASE_URL");
  const serviceKey = readEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    console.error("Cleanup skipped: storage configuration missing.");
    return;
  }

  const now = new Date().toISOString();
  const url = new URL(supabaseUrl + "/rest/v1/ecu_orders");
  url.searchParams.set("select", "id,original_file_path");
  url.searchParams.set("order_status", "eq.awaiting_upload");
  url.searchParams.set("expires_at", "lt." + now);
  url.searchParams.set("limit", "100");

  const response = await fetch(url, {
    headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey }
  });
  const orders = await response.json().catch(() => []);
  if (!response.ok || !Array.isArray(orders)) {
    console.error("Cleanup skipped: unable to read expired upload records.");
    return;
  }

  for (const order of orders) {
    const path = String(order.original_file_path || "");
    if (path && path.startsWith("pending/" + order.id + "/")) {
      const deleteResponse = await fetch(
        supabaseUrl + "/storage/v1/object/" + encodeURIComponent(BUCKET),
        {
          method: "DELETE",
          headers: {
            apikey: serviceKey,
            Authorization: "Bearer " + serviceKey,
            "content-type": "application/json"
          },
          body: JSON.stringify({ prefixes: [path] })
        }
      );
      if (!deleteResponse.ok) {
        console.error("Cleanup deferred for an expired upload because storage deletion failed.");
        continue;
      }
    }

    const updateUrl = new URL(supabaseUrl + "/rest/v1/ecu_orders");
    updateUrl.searchParams.set("id", "eq." + order.id);
    updateUrl.searchParams.set("order_status", "eq.awaiting_upload");
    const updated = await fetch(updateUrl, {
      method: "PATCH",
      headers: {
        apikey: serviceKey,
        Authorization: "Bearer " + serviceKey,
        "content-type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify({ order_status: "upload_expired", updated_at: new Date().toISOString() })
    });
    if (updated.ok) {
      await fetch(supabaseUrl + "/rest/v1/order_events", {
        method: "POST",
        headers: {
          apikey: serviceKey,
          Authorization: "Bearer " + serviceKey,
          "content-type": "application/json",
          Prefer: "return=minimal"
        },
        body: JSON.stringify({
          order_id: order.id,
          event_type: "upload_expired",
          event_details: { cleanup: "temporary_original_file_removed" }
        })
      }).catch(() => {});
    }
  }
};

export const config = {
  schedule: "*/15 * * * *"
};

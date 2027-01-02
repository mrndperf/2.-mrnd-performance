const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});
export const BUCKET = "mrnd-ecu-private";
export function readEnv(key) {
  try {
    if (typeof Netlify !== "undefined" && Netlify.env && Netlify.env.get) return Netlify.env.get(key) || "";
  } catch {}
  return process.env[key] || "";
}
export async function requireAdmin(req) {
  const supabaseUrl = readEnv("SUPABASE_URL");
  // Publishable key is public by design; fallback keeps preview setup independent of restricted Netlify env writes.
  const publishableKey = readEnv("SUPABASE_PUBLISHABLE_KEY") || "sb_publishable_vNS9nMs-MrCiy9WE0KYuqg_tmyGZXqx";
  const adminEmail = String(readEnv("ADMIN_EMAIL") || "mrndperf@gmail.com").trim().toLowerCase();
  const token = (req.headers.get("authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1];
  const serviceKey = readEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !publishableKey || !serviceKey || !adminEmail) return { error: json({error:"Configuration administrateur incomplète."},500) };
  if (!token) return { error: json({error:"Connexion requise."},401) };
  const response = await fetch(supabaseUrl + "/auth/v1/user", {headers:{apikey:publishableKey,Authorization:"Bearer "+token}});
  const user = await response.json().catch(()=>null);
  if (!response.ok || !user?.id || String(user.email||"").toLowerCase() !== adminEmail || !user.email_confirmed_at) {
    return { error: json({error:"Accès administrateur refusé."},403) };
  }
  return {user,supabaseUrl,publishableKey,serviceKey};
}
export const jsonResponse = json;
export function safeObjectPath(path) { return String(path||"").split("/").map(encodeURIComponent).join("/"); }
export function safeFileName(name) { return String(name||"fichier.bin").replace(/[^a-zA-Z0-9._-]/g,"_").slice(-100)||"fichier.bin"; }
export async function getOrder(ctx,id) {
  const url = new URL(ctx.supabaseUrl + "/rest/v1/ecu_orders");
  url.searchParams.set("id","eq."+id);
  url.searchParams.set("select","id,customer_email,vehicle,engine,ecu,original_file_path,original_file_name,final_file_path,final_file_name,payment_status,order_status,service_name,amount_eur,amount_cents,created_at,paid_at,delivered_at");
  const response = await fetch(url,{headers:{apikey:ctx.serviceKey,Authorization:"Bearer "+ctx.serviceKey}});
  const rows = await response.json().catch(()=>[]);
  if(!response.ok) throw new Error("Impossible de lire la commande.");
  return rows[0]||null;
}
export async function makeSignedUrl(ctx,path,expiresIn,downloadName) {
  const target = ctx.supabaseUrl + "/storage/v1/object/sign/" + encodeURIComponent(BUCKET) + "/" + safeObjectPath(path);
  const response = await fetch(target,{method:"POST",headers:{apikey:ctx.serviceKey,Authorization:"Bearer "+ctx.serviceKey,"content-type":"application/json"},body:JSON.stringify({expiresIn,...(downloadName?{download:downloadName}:{})})});
  const result = await response.json().catch(()=>({}));
  const raw = result.signedURL || result.signedUrl || result.url;
  if(!response.ok || !raw) throw new Error(result.message||"Impossible de créer le lien sécurisé.");
  return raw.startsWith("http") ? raw : ctx.supabaseUrl + "/storage/v1" + (raw.startsWith("/")?raw:"/"+raw);
}

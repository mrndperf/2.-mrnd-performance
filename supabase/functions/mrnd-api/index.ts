// Supabase Edge Function — MR.ND PERFORMANCE API
// One authenticated server entry point for quote intake, admin, Stripe webhooks and private storage.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const BUCKET = "mrnd-ecu-private";
const ADMIN_EMAIL = "mrndperf@gmail.com";
const MAX_FILE_SIZE = 8 * 1024 * 1024;
const ALLOWED_FILE = /\.(bin|ori|read|hex|eep|frf|zip)$/i;
const encoder = new TextEncoder();

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const secretKeyMap = (() => { try { return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); } catch { return {}; } })();
const publishableKeyMap = (() => { try { return JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}"); } catch { return {}; } })();
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_SECRET_KEY") || secretKeyMap.default || "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || publishableKeyMap.default || "";
const STRIPE_SECRET_KEY = Deno.env.get("STRIPE_SECRET_KEY") || "";
const STRIPE_WEBHOOK_SECRET = Deno.env.get("STRIPE_WEBHOOK_SECRET") || "";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") || "";
const RESEND_FROM_EMAIL = Deno.env.get("RESEND_FROM_EMAIL") || "";

const ALLOWED_ORIGINS = new Set([
  "https://mrnd-performance.fr",
  "https://www.mrnd-performance.fr"
]);

function corsHeaders(origin: string | null): Record<string,string> {
  const allow = origin && ALLOWED_ORIGINS.has(origin) ? origin : "https://mrnd-performance.fr";
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, stripe-signature",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}
function json(req: Request, data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders(req.headers.get("origin")), "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}
function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Erreur inattendue.";
}
function safeFileName(name: unknown): string {
  return String(name || "fichier.bin").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100) || "fichier.bin";
}
function safePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}
function validUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]!));
}
function requireBackend(): void {
  if (!SUPABASE_URL || !SERVICE_KEY) throw new Error("Configuration Supabase serveur incomplète.");
}
function apiKey(req: Request): string {
  return req.headers.get("apikey") || ANON_KEY;
}
async function rest(path: string, init: RequestInit = {}): Promise<Response> {
  requireBackend();
  const headers = new Headers(init.headers || {});
  headers.set("apikey", SERVICE_KEY);
  headers.set("Authorization", "Bearer " + SERVICE_KEY);
  if (!headers.has("content-type") && init.body) headers.set("content-type", "application/json");
  return await fetch(SUPABASE_URL + path, { ...init, headers });
}
async function readJson(response: Response): Promise<any> {
  return await response.json().catch(() => ({}));
}
async function requireAdmin(req: Request): Promise<{user:any}> {
  requireBackend();
  const token = (req.headers.get("authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw new Response(JSON.stringify({error:"Connexion requise."}), {status:401});
  const key = apiKey(req);
  if (!key) throw new Response(JSON.stringify({error:"Clé publique Supabase manquante."}), {status:500});
  const response = await fetch(SUPABASE_URL + "/auth/v1/user", {
    headers: { apikey:key, Authorization:"Bearer " + token }
  });
  const user = await readJson(response);
  if (!response.ok || !user?.id || String(user.email || "").toLowerCase() !== ADMIN_EMAIL || !user.email_confirmed_at) {
    throw new Response(JSON.stringify({error:"Accès administrateur refusé."}), {status:403});
  }
  return {user};
}
async function getOrder(orderId: string): Promise<any | null> {
  const params = new URLSearchParams();
  params.set("id","eq." + orderId);
  params.set("select","id,customer_email,customer_name,vehicle,engine,ecu,original_file_path,original_file_name,original_file_size,final_file_path,final_file_name,payment_status,order_status,service_name,amount_eur,amount_cents,currency,stripe_session_id,created_at,paid_at,delivered_at,customer_note,admin_note,expires_at");
  const response = await rest("/rest/v1/ecu_orders?" + params.toString());
  const rows = await readJson(response);
  if (!response.ok) throw new Error("Impossible de lire la commande.");
  return Array.isArray(rows) ? (rows[0] || null) : null;
}
async function patchOrder(orderId: string, filters: Record<string,string>, patch: Record<string,unknown>, sessionId?: string): Promise<Response> {
  const params = new URLSearchParams();
  params.set("id","eq." + orderId);
  if (sessionId !== undefined) params.set("stripe_session_id","eq." + sessionId);
  for (const [key,value] of Object.entries(filters)) params.set(key,"eq." + value);
  return await rest("/rest/v1/ecu_orders?" + params.toString(), {
    method:"PATCH",
    headers:{"Prefer":"return=minimal"},
    body:JSON.stringify({...patch,updated_at:new Date().toISOString()})
  });
}
async function signedDownload(path: string, seconds: number, filename?: string): Promise<string> {
  const response = await rest("/storage/v1/object/sign/" + encodeURIComponent(BUCKET) + "/" + safePath(path), {
    method:"POST",
    body:JSON.stringify({expiresIn:seconds,...(filename?{download:filename}:{})})
  });
  const data = await readJson(response);
  const raw = data.signedURL || data.signedUrl || data.url;
  if (!response.ok || !raw) throw new Error(data.message || "Impossible de générer un lien de téléchargement privé.");
  return raw.startsWith("http") ? raw : SUPABASE_URL + "/storage/v1" + (raw.startsWith("/") ? raw : "/" + raw);
}
async function signedUpload(path: string): Promise<{url:string,token:string}> {
  const response = await rest("/storage/v1/object/upload/sign/" + encodeURIComponent(BUCKET) + "/" + safePath(path), {
    method:"POST",
    body:"{}"
  });
  const data = await readJson(response);
  const url = data.url || data.signedURL || data.signedUrl;
  if (!response.ok || !url || !data.token) throw new Error(data.message || "Impossible de préparer le dépôt privé.");
  return {url:url.startsWith("http")?url:SUPABASE_URL+"/storage/v1"+(url.startsWith("/")?url:"/"+url),token:data.token};
}
async function recordEvent(orderId:string,type:string,details:Record<string,unknown>={}):Promise<void> {
  await rest("/rest/v1/order_events",{
    method:"POST",
    headers:{"Prefer":"return=minimal"},
    body:JSON.stringify({order_id:orderId,event_type:type,event_details:details})
  }).catch(()=>{});
}
async function rateLimit(req:Request, route:string, limit:number, seconds:number):Promise<boolean> {
  const ip=(req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
  const bytes=await crypto.subtle.digest("SHA-256",encoder.encode(route+":"+ip));
  const keyHash=Array.from(new Uint8Array(bytes)).map(b=>b.toString(16).padStart(2,"0")).join("");
  const response=await rest("/rest/v1/rpc/consume_api_rate_limit",{
    method:"POST",
    body:JSON.stringify({p_route:route,p_key_hash:keyHash,p_limit:limit,p_window_seconds:seconds})
  });
  if(!response.ok) throw new Error("Le contrôle anti-abus n'est pas disponible.");
  return (await response.json()) === true;
}

async function requestQuoteUpload(req:Request):Promise<Response> {
  if(!await rateLimit(req,"quote-upload",5,60)) return json(req,{error:"Trop de demandes. Réessaie dans une minute."},429);
  const body=await req.json().catch(()=>null);
  const email=String(body?.email||"").trim().toLowerCase();
  const vehicle=String(body?.vehicle||"").trim().slice(0,160);
  const engine=String(body?.engine||"").trim().slice(0,160);
  const ecu=String(body?.ecu||"").trim().slice(0,160);
  const customerName=String(body?.customerName||"").trim().slice(0,120);
  const customerNote=String(body?.note||"").trim().slice(0,1500);
  const rawName=String(body?.fileName||"").trim();
  const fileName=safeFileName(rawName);
  const fileSize=body?.fileSize;
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!vehicle||!engine||!Number.isInteger(fileSize)||fileSize<1||fileSize>MAX_FILE_SIZE||!rawName||!ALLOWED_FILE.test(fileName)){
    return json(req,{error:"Informations invalides. Vérifie l'e-mail, le véhicule et le fichier (8 Mo max, BIN/ORI/READ/HEX/EEP/FRF/ZIP)."},400);
  }
  const id=crypto.randomUUID();
  const filePath="pending/"+id+"/"+fileName;
  const upload=await signedUpload(filePath);
  const insert=await rest("/rest/v1/ecu_orders",{
    method:"POST",
    headers:{"Prefer":"return=minimal"},
    body:JSON.stringify({
      id,customer_email:email,customer_name:customerName||null,vehicle,engine,ecu:ecu||null,
      original_file_path:filePath,original_file_name:fileName,original_file_size:fileSize,
      payment_status:"unpaid",order_status:"awaiting_upload",service_name:"Demande de devis",amount_eur:0,
      customer_note:customerNote||null,expires_at:new Date(Date.now()+2*60*60*1000).toISOString()
    })
  });
  if(!insert.ok) return json(req,{error:"Impossible d'enregistrer la demande."},502);
  return json(req,{orderId:id,filePath,uploadUrl:upload.url,token:upload.token});
}

async function confirmQuoteUpload(req:Request):Promise<Response> {
  if(!await rateLimit(req,"quote-confirm",10,60)) return json(req,{error:"Trop de tentatives. Réessaie dans une minute."},429);
  const body=await req.json().catch(()=>null);
  const id=String(body?.orderId||"");
  if(!validUuid(id)) return json(req,{error:"Identifiant invalide."},400);
  const order=await getOrder(id);
  if(!order) return json(req,{error:"Demande introuvable."},404);
  if(order.order_status!=="awaiting_upload"||order.payment_status!=="unpaid") return json(req,{error:"Cette demande a déjà été confirmée ou traitée."},409);
  if(order.expires_at&&new Date(order.expires_at).getTime()<Date.now()) return json(req,{error:"Le délai de dépôt a expiré. Recommence ta demande."},410);
  const path=String(order.original_file_path||"");
  if(!path.startsWith("pending/"+id+"/")) return json(req,{error:"Chemin de fichier invalide."},400);
  try { await signedDownload(path,60); } catch { return json(req,{error:"Le fichier n'a pas été reçu correctement."},400); }
  const update=await patchOrder(id,{order_status:"awaiting_upload",payment_status:"unpaid"},{order_status:"quote_requested",expires_at:null});
  if(!update.ok) return json(req,{error:"La demande n'a pas pu être confirmée."},502);
  await recordEvent(id,"quote_requested",{original_file_name:order.original_file_name||null});
  return json(req,{confirmed:true,orderId:id});
}

async function adminOrders(req:Request):Promise<Response> {
  await requireAdmin(req);
  if(!await rateLimit(req,"admin-orders",120,60)) return json(req,{error:"Trop de requêtes."},429);
  const params=new URLSearchParams();
  params.set("select","id,customer_email,customer_name,vehicle,engine,ecu,service_name,amount_eur,amount_cents,payment_status,order_status,created_at,paid_at,delivered_at,original_file_name,original_file_path,final_file_name,customer_note,admin_note");
  params.set("order","created_at.desc");params.set("limit","100");
  const response=await rest("/rest/v1/ecu_orders?"+params.toString());
  const rows=await readJson(response);
  if(!response.ok) return json(req,{error:"Impossible de charger les demandes."},502);
  return json(req,{orders:rows});
}

async function adminDownloadOriginal(req:Request):Promise<Response> {
  await requireAdmin(req);
  const id=new URL(req.url).searchParams.get("orderId")||"";
  if(!validUuid(id)) return json(req,{error:"Identifiant invalide."},400);
  const order=await getOrder(id);
  if(!order?.original_file_path) return json(req,{error:"Fichier original introuvable."},404);
  const url=await signedDownload(order.original_file_path,3600,order.original_file_name||"fichier-original.bin");
  return json(req,{url});
}

async function adminUploadFinal(req:Request):Promise<Response> {
  await requireAdmin(req);
  const body=await req.json().catch(()=>null);
  const id=String(body?.orderId||"");
  const rawName=String(body?.fileName||"");
  const filename=safeFileName(rawName);
  const size=body?.fileSize;
  if(!validUuid(id)||!rawName||!Number.isInteger(size)||size<1||size>MAX_FILE_SIZE||!ALLOWED_FILE.test(filename)){
    return json(req,{error:"Fichier invalide (8 Mo max, BIN/ORI/READ/HEX/EEP/FRF/ZIP)."},400);
  }
  const order=await getOrder(id);
  if(!order||order.payment_status!=="paid"||order.order_status!=="paid_to_process") return json(req,{error:"Commande non payée ou déjà traitée."},409);
  const path="final/"+id+"/"+crypto.randomUUID()+"-"+filename;
  const upload=await signedUpload(path);
  return json(req,{filePath:path,uploadUrl:upload.url,token:upload.token});
}

async function adminCreatePayment(req:Request):Promise<Response> {
  await requireAdmin(req);
  if(!STRIPE_SECRET_KEY.startsWith("sk_test_")) return json(req,{error:"Paiement désactivé : une clé Stripe de test (sk_test_) est requise."},503);
  if(!STRIPE_WEBHOOK_SECRET.startsWith("whsec_")) return json(req,{error:"Paiement désactivé : configure le secret du webhook Stripe de test."},503);
  const body=await req.json().catch(()=>null);
  const id=String(body?.orderId||"");
  const serviceName=String(body?.serviceName||"").trim().slice(0,160);
  const cents=body?.amountCents;
  if(!validUuid(id)||!serviceName||!Number.isInteger(cents)||cents<100||cents>5000000) return json(req,{error:"Devis invalide. Montant attendu entre 1 € et 50 000 €."},400);
  const claimUrl=new URL(SUPABASE_URL+"/rest/v1/ecu_orders");
  claimUrl.searchParams.set("id","eq."+id);claimUrl.searchParams.set("payment_status","eq.unpaid");claimUrl.searchParams.set("order_status","eq.quote_requested");
  const claimedResponse=await rest(claimUrl.pathname+claimUrl.search.toString(),{
    method:"PATCH",headers:{"Prefer":"return=representation"},
    body:JSON.stringify({order_status:"payment_creating",service_name:serviceName,amount_cents:cents,amount_eur:Math.round(cents/100),currency:"eur"})
  });
  const claimed=await readJson(claimedResponse);
  const order=Array.isArray(claimed)?claimed[0]:null;
  if(!claimedResponse.ok||!order) return json(req,{error:"Cette demande n'est plus disponible pour un devis."},409);
  const origin="https://mrnd-performance.fr";
  const params=new URLSearchParams();
  params.set("mode","payment");
  params.set("success_url",origin+"/merci/?payment=received");
  params.set("cancel_url",origin+"/demande/?payment=cancelled");
  params.set("customer_email",order.customer_email);
  params.set("client_reference_id",order.id);
  params.set("metadata[order_id]",order.id);
  params.set("metadata[quote_service]",serviceName);
  params.set("line_items[0][price_data][currency]","eur");
  params.set("line_items[0][price_data][product_data][name]",serviceName);
  params.set("line_items[0][price_data][unit_amount]",String(cents));
  params.set("line_items[0][quantity]","1");
  const sessionResponse=await fetch("https://api.stripe.com/v1/checkout/sessions",{
    method:"POST",headers:{Authorization:"Bearer "+STRIPE_SECRET_KEY,"content-type":"application/x-www-form-urlencoded","Idempotency-Key":"mrnd-quote-"+id+"-"+cents+"-"+Math.floor(Date.now()/1000)},
    body:params
  });
  const session=await readJson(sessionResponse);
  if(!sessionResponse.ok||!session.id||!session.url){
    const resetUrl=new URL(SUPABASE_URL+"/rest/v1/ecu_orders");
    resetUrl.searchParams.set("id","eq."+id);resetUrl.searchParams.set("order_status","eq.payment_creating");
    await rest(resetUrl.pathname+resetUrl.search.toString(),{method:"PATCH",headers:{"Prefer":"return=minimal"},body:JSON.stringify({order_status:"quote_requested"})}).catch(()=>{});
    return json(req,{error:session.error?.message||"Stripe n'a pas créé le paiement."},502);
  }
  const update=await patchOrder(id,{order_status:"payment_creating"},{stripe_session_id:session.id,payment_status:"pending",order_status:"payment_pending"});
  if(!update.ok) return json(req,{error:"Le lien Stripe est créé mais la commande doit être contrôlée avant envoi."},502);
  let emailSent=false;
  let emailWarning="Resend n'est pas configuré.";
  if(RESEND_API_KEY&&RESEND_FROM_EMAIL){
    const html="<div style='font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#20242a;line-height:1.6'><h2 style='color:#f36b2b'>MR.ND PERFORMANCE</h2><p>Bonjour,</p><p>Voici le devis pour votre véhicule <strong>"+escapeHtml(order.vehicle)+"</strong>.</p><p><strong>"+escapeHtml(serviceName)+"</strong> — <strong>"+(cents/100).toLocaleString("fr-FR",{style:"currency",currency:"EUR"})+"</strong></p><p><a href='"+session.url+"' style='display:inline-block;background:#f36b2b;color:#111;padding:13px 20px;text-decoration:none;font-weight:bold'>Régler mon devis</a></p><p>MR.ND PERFORMANCE</p></div>";
    const mail=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+RESEND_API_KEY,"content-type":"application/json","Idempotency-Key":"quote-"+id+"-"+session.id},body:JSON.stringify({from:RESEND_FROM_EMAIL,to:[order.customer_email],subject:"Votre devis MR.ND PERFORMANCE",html})});
    const result=await readJson(mail);emailSent=mail.ok;emailWarning=mail.ok?"":(result.message||"Envoi e-mail impossible.");
  }
  await recordEvent(id,"payment_link_created",{service_name:serviceName,amount_cents:cents,stripe_session_id:session.id,email_sent:emailSent});
  return json(req,{paymentUrl:session.url,emailSent,emailWarning,orderId:id});
}

async function adminDeliver(req:Request):Promise<Response> {
  await requireAdmin(req);
  if(!RESEND_API_KEY||!RESEND_FROM_EMAIL) return json(req,{error:"E-mail indisponible : configure Resend et l'expéditeur vérifié."},503);
  const body=await req.json().catch(()=>null);
  const id=String(body?.orderId||"");const path=String(body?.filePath||"");
  if(!validUuid(id)||!path.startsWith("final/"+id+"/")||path.includes("..")||path.includes("\\")) return json(req,{error:"Commande ou chemin de fichier invalide."},400);
  const order=await getOrder(id);
  if(!order||order.payment_status!=="paid"||order.order_status!=="paid_to_process") return json(req,{error:"Commande non payée, déjà livrée ou non disponible."},409);
  const filename=path.split("/").pop()||"fichier-final.bin";
  const download=await signedDownload(path,172800,filename);
  const vehicle=[order.vehicle,order.engine].filter(Boolean).join(" — ");
  const html="<div style='font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#20242a;line-height:1.6'><h2 style='color:#f36b2b'>MR.ND PERFORMANCE</h2><p>Bonjour,</p><p>Votre fichier pour <strong>"+escapeHtml(vehicle)+"</strong> est prêt.</p><p><a href='"+escapeHtml(download)+"' style='display:inline-block;background:#f36b2b;color:#111;padding:13px 20px;text-decoration:none;font-weight:bold;border-radius:5px'>Télécharger mon fichier</a></p><p>Ce lien sécurisé expire dans 48 heures.</p><p>MR.ND PERFORMANCE</p></div>";
  const mail=await fetch("https://api.resend.com/emails",{
    method:"POST",headers:{Authorization:"Bearer "+RESEND_API_KEY,"content-type":"application/json","Idempotency-Key":"delivery-"+id+"-"+path},
    body:JSON.stringify({from:RESEND_FROM_EMAIL,to:[order.customer_email],subject:"Votre fichier ECU est prêt — MR.ND PERFORMANCE",html})
  });
  const result=await readJson(mail);
  if(!mail.ok) return json(req,{error:result.message||"L'e-mail n'a pas pu être envoyé."},502);
  const update=await patchOrder(id,{payment_status:"paid",order_status:"paid_to_process"},{final_file_path:path,final_file_name:filename,order_status:"delivered",delivered_at:new Date().toISOString()});
  if(!update.ok) return json(req,{error:"E-mail envoyé, mais l'enregistrement de livraison a échoué. Vérifie la commande."},502);
  await recordEvent(id,"file_delivered",{file_name:filename,email_id:result.id||null});
  return json(req,{delivered:true,emailId:result.id||null});
}

function hex(bytes:Uint8Array):string {return Array.from(bytes).map(b=>b.toString(16).padStart(2,"0")).join("");}
async function verifyStripeSignature(payload:string,header:string,secret:string):Promise<boolean>{
  const fields=header.split(",").map(x=>x.trim());
  const timestamp=fields.find(x=>x.startsWith("t="))?.slice(2);
  const signatures=fields.filter(x=>x.startsWith("v1=")).map(x=>x.slice(3));
  if(!timestamp||!signatures.length||!/^\d+$/.test(timestamp)) return false;
  if(Math.abs(Date.now()/1000-Number(timestamp))>300) return false;
  const key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const digest=new Uint8Array(await crypto.subtle.sign("HMAC",key,encoder.encode(timestamp+"."+payload)));
  const expected=hex(digest);
  return signatures.some(value=>{
    const received=value.toLowerCase();
    if(received.length!==expected.length) return false;
    let diff=0;
    for(let i=0;i<expected.length;i++) diff |= received.charCodeAt(i) ^ expected.charCodeAt(i);
    return diff===0;
  });
}
async function stripeWebhook(req:Request):Promise<Response>{
  if(!STRIPE_SECRET_KEY.startsWith("sk_test_")||!STRIPE_WEBHOOK_SECRET.startsWith("whsec_")) return json(req,{error:"Webhook Stripe de test non configuré."},503);
  const signature=req.headers.get("stripe-signature")||"";
  const raw=await req.text();
  if(!await verifyStripeSignature(raw,signature,STRIPE_WEBHOOK_SECRET)) return json(req,{error:"Signature Stripe invalide."},400);
  let event:any;
  try{event=JSON.parse(raw);}catch{return json(req,{error:"Événement Stripe invalide."},400);}
  const paidTypes=new Set(["checkout.session.completed","checkout.session.async_payment_succeeded"]);
  if(paidTypes.has(event.type)){
    const session=event.data?.object||{};
    const id=String(session.metadata?.order_id||"");
    if(!validUuid(id)||session.payment_status!=="paid") return json(req,{received:true});
    const order=await getOrder(id);
    if(!order||order.stripe_session_id!==session.id||order.payment_status!=="pending"||order.order_status!=="payment_pending") return json(req,{received:true});
    const paidEmail=String(session.customer_details?.email||session.customer_email||"").toLowerCase();
    const amountOk=Number(order.amount_cents)===Number(session.amount_total);
    const currencyOk=String(order.currency||"eur").toLowerCase()===String(session.currency||"").toLowerCase();
    const emailOk=String(order.customer_email||"").toLowerCase()===paidEmail;
    if(!amountOk||!currencyOk||!emailOk){
      await recordEvent(id,"payment_verification_mismatch",{session_id:session.id,amount_matches:amountOk,currency_matches:currencyOk,email_matches:emailOk});
      return json(req,{received:true,review_required:true});
    }
    const updated=await patchOrder(id,{payment_status:"pending",order_status:"payment_pending",stripe_session_id:session.id},{
      payment_status:"paid",order_status:"paid_to_process",paid_at:new Date().toISOString(),
      stripe_payment_intent_id:typeof session.payment_intent==="string"?session.payment_intent:session.payment_intent?.id||null
    });
    if(!updated.ok) return json(req,{error:"Mise à jour de la commande impossible."},500);
    await recordEvent(id,"payment_confirmed",{stripe_session_id:session.id,amount_cents:session.amount_total,currency:session.currency});
  }
  if(event.type==="checkout.session.expired"||event.type==="checkout.session.async_payment_failed"){
    const session=event.data?.object||{};const id=String(session.metadata?.order_id||"");
    if(validUuid(id)){
      const updated=await patchOrder(id,{payment_status:"pending",order_status:"payment_pending",stripe_session_id:session.id},{
        payment_status:"unpaid",order_status:"quote_requested",stripe_session_id:null
      });
      if(!updated.ok) return json(req,{error:"Réinitialisation du devis impossible."},500);
    }
  }
  return json(req,{received:true});
}

async function cleanupExpiredUploads(req:Request):Promise<Response>{
  const internalToken=req.headers.get("x-mrnd-cleanup-token")||"";
  if(!internalToken) return json(req,{error:"Jeton interne requis."},401);
  const tokenHash=hex(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(internalToken))));
  const authCheck=await rest("/rest/v1/rpc/verify_mrnd_cleanup_token",{
    method:"POST",
    body:JSON.stringify({p_token_hash:tokenHash})
  });
  if(!authCheck.ok || (await authCheck.json())!==true) return json(req,{error:"Jeton interne invalide."},403);
  const params=new URLSearchParams();
  params.set("select","id,original_file_path");params.set("order_status","eq.awaiting_upload");
  params.set("expires_at","lt."+new Date().toISOString());params.set("limit","100");
  const response=await rest("/rest/v1/ecu_orders?"+params.toString());
  const rows=await readJson(response);
  if(!response.ok||!Array.isArray(rows)) return json(req,{error:"Lecture des demandes expirées impossible."},502);
  let deleted=0;
  for(const order of rows){
    const path=String(order.original_file_path||"");
    if(path.startsWith("pending/"+order.id+"/")){
      const remove=await rest("/storage/v1/object/"+encodeURIComponent(BUCKET),{
        method:"DELETE",body:JSON.stringify({prefixes:[path]})
      });
      if(!remove.ok) continue;
    }
    const upd=await patchOrder(order.id,{order_status:"awaiting_upload"},{order_status:"upload_expired"});
    if(upd.ok){deleted++;await recordEvent(order.id,"upload_expired",{cleanup:"temporary_original_file_removed"});}
  }
  return json(req,{expired:deleted});
}

Deno.serve(async (req:Request)=>{
  if(req.method==="OPTIONS") return new Response("ok",{headers:corsHeaders(req.headers.get("origin"))});
  const url=new URL(req.url);
  const route=url.pathname.split("/").filter(Boolean).at(-1)||"";
  try{
    if(req.method==="POST"&&route==="request-quote-upload") return await requestQuoteUpload(req);
    if(req.method==="POST"&&route==="confirm-quote-upload") return await confirmQuoteUpload(req);
    if(req.method==="GET"&&route==="admin-orders") return await adminOrders(req);
    if(req.method==="GET"&&route==="admin-download-original") return await adminDownloadOriginal(req);
    if(req.method==="POST"&&route==="admin-upload-final") return await adminUploadFinal(req);
    if(req.method==="POST"&&route==="admin-create-payment") return await adminCreatePayment(req);
    if(req.method==="POST"&&route==="admin-deliver") return await adminDeliver(req);
    if(req.method==="POST"&&route==="stripe-webhook") return await stripeWebhook(req);
    if(req.method==="POST"&&route==="admin-cleanup-expired") return await cleanupExpiredUploads(req);
    return json(req,{error:"Route API inconnue."},404);
  }catch(error){
    if(error instanceof Response) return new Response(error.body,{status:error.status,headers:{...corsHeaders(req.headers.get("origin")),"content-type":"application/json","cache-control":"no-store"}});
    console.error("MRND API error",errorMessage(error));
    return json(req,{error:errorMessage(error)},500);
  }
});

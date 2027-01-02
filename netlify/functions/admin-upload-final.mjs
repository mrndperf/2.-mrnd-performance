import crypto from "node:crypto";
import {requireAdmin,jsonResponse,getOrder,safeFileName,safeObjectPath,BUCKET} from "./_shared/admin-auth.mjs";
const MAX=8*1024*1024, ALLOWED=/\.(bin|ori|read|hex|eep|frf|zip)$/i;
export default async (req)=>{
  if(req.method!=="POST") return jsonResponse({error:"Méthode non autorisée."},405);
  const auth=await requireAdmin(req); if(auth.error) return auth.error;
  const body=await req.json().catch(()=>null);
  if(!body?.orderId||!body?.fileName||!Number.isInteger(body.fileSize)||body.fileSize<1||body.fileSize>MAX) return jsonResponse({error:"Fichier manquant ou trop volumineux (8 Mo max)."},400);
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.orderId)) return jsonResponse({error:"Identifiant de commande invalide."},400);
  const filename=safeFileName(body.fileName); if(!ALLOWED.test(filename)) return jsonResponse({error:"Extension non autorisée."},400);
  try{
    const order=await getOrder(auth,body.orderId);
    if(!order||order.payment_status!=="paid"||order.order_status!=="paid_to_process") return jsonResponse({error:"Commande non payée ou déjà traitée."},409);
    const path="final/"+order.id+"/"+crypto.randomUUID()+"-"+filename;
    const endpoint=auth.supabaseUrl+"/storage/v1/object/upload/sign/"+encodeURIComponent(BUCKET)+"/"+safeObjectPath(path);
    const response=await fetch(endpoint,{method:"POST",headers:{apikey:auth.serviceKey,Authorization:"Bearer "+auth.serviceKey,"content-type":"application/json"},body:"{}"});
    const signed=await response.json().catch(()=>({}));
    const raw=signed.url||signed.signedURL;
    if(!response.ok||!raw) return jsonResponse({error:signed.message||"Création du dépôt sécurisé impossible."},502);
    return jsonResponse({filePath:path,uploadUrl:raw.startsWith("http")?raw:auth.supabaseUrl+"/storage/v1"+(raw.startsWith("/")?raw:"/"+raw),token:signed.token||null});
  }catch(e){return jsonResponse({error:e.message||"Erreur serveur."},502);}
};

import {requireAdmin,jsonResponse,getOrder,makeSignedUrl,BUCKET,safeObjectPath,readEnv} from "./_shared/admin-auth.mjs";
const escapeHtml=(value)=>String(value??"").replace(/[&<>"']/g,(c)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export default async (req)=>{
  if(req.method!=="POST") return jsonResponse({error:"Méthode non autorisée."},405);
  const auth=await requireAdmin(req); if(auth.error) return auth.error;
  const resendKey=readEnv("RESEND_API_KEY"), from=readEnv("RESEND_FROM_EMAIL");
  if(!resendKey||!from) return jsonResponse({error:"L'envoi des e-mails n'est pas encore configuré."},503);
  const body=await req.json().catch(()=>null);
  const id=String(body?.orderId||""), path=String(body?.filePath||"");
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)||!path.startsWith("final/"+id+"/")||path.includes("..")||path.includes("\\")) return jsonResponse({error:"Commande ou chemin de fichier invalide."},400);
  try{
    const order=await getOrder(auth,id);
    if(!order||order.payment_status!=="paid"||order.order_status!=="paid_to_process") return jsonResponse({error:"Commande non payée, déjà livrée ou non disponible."},409);
    const infoUrl=auth.supabaseUrl+"/storage/v1/object/info/"+encodeURIComponent(BUCKET)+"/"+safeObjectPath(path);
    const info=await fetch(infoUrl,{headers:{apikey:auth.serviceKey,Authorization:"Bearer "+auth.serviceKey}});
    if(!info.ok) return jsonResponse({error:"Le fichier final est introuvable dans le stockage privé."},400);
    const filename=path.split("/").pop()||"fichier-final.bin";
    const downloadUrl=await makeSignedUrl(auth,path,172800,filename);
    const vehicle=[order.vehicle,order.engine].filter(Boolean).join(" — ");
    const html="<div style='font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#20242a;line-height:1.6'>"+
      "<h2 style='color:#f36b2b'>MR.ND PERFORMANCE</h2><p>Bonjour,</p>"+
      "<p>Votre fichier pour <strong>"+escapeHtml(vehicle)+"</strong> est prêt.</p>"+
      "<p><a href='"+escapeHtml(downloadUrl)+"' style='display:inline-block;background:#f36b2b;color:#111;padding:13px 20px;text-decoration:none;font-weight:bold;border-radius:5px'>Télécharger mon fichier</a></p>"+
      "<p>Ce lien sécurisé expire dans 48 heures. Pensez à conserver votre fichier après téléchargement.</p>"+
      "<p>MR.ND PERFORMANCE</p></div>";
    const mail=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+resendKey,"content-type":"application/json","Idempotency-Key":"order-"+id+"-"+path},body:JSON.stringify({from,to:[order.customer_email],subject:"Votre fichier ECU est prêt — MR.ND PERFORMANCE",html})});
    const mailResult=await mail.json().catch(()=>({}));
    if(!mail.ok) return jsonResponse({error:mailResult.message||"L'e-mail n'a pas pu être envoyé."},502);
    const updateUrl=new URL(auth.supabaseUrl+"/rest/v1/ecu_orders");
    updateUrl.searchParams.set("id","eq."+id);updateUrl.searchParams.set("payment_status","eq.paid");updateUrl.searchParams.set("order_status","eq.paid_to_process");
    const updated=await fetch(updateUrl,{method:"PATCH",headers:{apikey:auth.serviceKey,Authorization:"Bearer "+auth.serviceKey,"content-type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({final_file_path:path,final_file_name:filename,order_status:"delivered",delivered_at:new Date().toISOString(),updated_at:new Date().toISOString()})});
    if(!updated.ok) return jsonResponse({error:"E-mail envoyé, mais mise à jour de la commande échouée. Vérifie la commande avant un nouvel envoi."},502);
    await fetch(auth.supabaseUrl+"/rest/v1/order_events",{method:"POST",headers:{apikey:auth.serviceKey,Authorization:"Bearer "+auth.serviceKey,"content-type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({order_id:id,event_type:"file_delivered",event_details:{file_name:filename,email_id:mailResult.id||null}})}).catch(()=>{});
    return jsonResponse({delivered:true,emailId:mailResult.id||null});
  }catch(e){return jsonResponse({error:e.message||"Erreur de livraison."},502);}
};

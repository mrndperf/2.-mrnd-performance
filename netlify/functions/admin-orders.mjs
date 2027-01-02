import {requireAdmin,jsonResponse} from "./_shared/admin-auth.mjs";
export default async (req)=>{
  if(req.method!=="GET") return jsonResponse({error:"Méthode non autorisée."},405);
  const auth=await requireAdmin(req); if(auth.error) return auth.error;
  const url=new URL(auth.supabaseUrl+"/rest/v1/ecu_orders");
  url.searchParams.set("select","id,customer_email,vehicle,engine,ecu,service_name,amount_eur,amount_cents,payment_status,order_status,created_at,paid_at,delivered_at,original_file_name,original_file_path,final_file_name,customer_name,customer_note");
  url.searchParams.set("order","created_at.desc"); url.searchParams.set("limit","100");
  const response=await fetch(url,{headers:{apikey:auth.serviceKey,Authorization:"Bearer "+auth.serviceKey}});
  const rows=await response.json().catch(()=>[]);
  if(!response.ok) return jsonResponse({error:"Impossible de charger les commandes."},502);
  return jsonResponse({orders:rows});
};

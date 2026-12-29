import crypto from "node:crypto";
const json=(d,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{"Content-Type":"application/json"}});
export default async(req)=>{
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 const b=await req.json().catch(()=>({}));if(!b.fileName||!b.email||!b.vehicle||!b.engine||!b.fileSize||b.fileSize>8*1024*1024)return json({error:"Informations ou fichier invalides (8 Mo max)."},400);
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY,bucket=process.env.SUPABASE_BUCKET||"ecu-orders";if(!url||!key)return json({error:"Configuration Supabase manquante dans Netlify."},500);
 const id=crypto.randomUUID(),name=b.fileName.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-100),path=`pending/${id}/${name}`;
 const signed=await fetch(`${url}/storage/v1/object/upload/sign/${bucket}/${path}`,{method:"POST",headers:{apikey:key,Authorization:`Bearer ${key}`,"Content-Type":"application/json"},body:"{}"});const sd=await signed.json();if(!signed.ok)return json({error:sd.message||"Création upload impossible."},502);
 const ins=await fetch(`${url}/rest/v1/orders`,{method:"POST",headers:{apikey:key,Authorization:`Bearer ${key}`,"Content-Type":"application/json","Prefer":"return=minimal"},body:JSON.stringify({id,email:b.email,vehicle:b.vehicle,engine:b.engine,ecu:b.ecu,original_file_path:path,original_file_name:b.fileName,file_size:b.fileSize,status:"awaiting_payment"})});if(!ins.ok)return json({error:"Enregistrement commande provisoire impossible."},502);
 return json({orderId:id,filePath:path,uploadUrl:`${url}/storage/v1${sd.url}`});
};

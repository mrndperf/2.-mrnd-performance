import Stripe from "stripe";
const json=(d,s=200)=>new Response(JSON.stringify(d),{status:s});
export default async(req)=>{
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 const stripe=new Stripe(process.env.STRIPE_SECRET_KEY||""),sig=req.headers.get("stripe-signature"),secret=process.env.STRIPE_WEBHOOK_SECRET;if(!secret||!sig)return json({error:"Webhook secret/signature missing"},400);
 let e;try{e=stripe.webhooks.constructEvent(await req.text(),sig,secret);}catch{return json({error:"Signature Stripe invalide"},400);}
 if(e.type==="checkout.session.completed"){const s=e.data.object,id=s.metadata?.order_id;if(s.payment_status==="paid"&&id){const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY,r=await fetch(`${url}/rest/v1/orders?id=eq.${encodeURIComponent(id)}`,{method:"PATCH",headers:{apikey:key,Authorization:`Bearer ${key}`,"Content-Type":"application/json","Prefer":"return=minimal"},body:JSON.stringify({status:"paid_to_process",stripe_payment_intent:s.payment_intent,paid_at:new Date().toISOString()})});if(!r.ok)return json({error:"Commande update failed"},500);}}
 return json({received:true});
};

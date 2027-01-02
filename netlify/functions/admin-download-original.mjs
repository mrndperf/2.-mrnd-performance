import {requireAdmin,jsonResponse,getOrder,makeSignedUrl} from "./_shared/admin-auth.mjs";
export default async (req)=>{
  if(req.method!=="GET") return jsonResponse({error:"Méthode non autorisée."},405);
  const auth=await requireAdmin(req); if(auth.error) return auth.error;
  const id=new URL(req.url).searchParams.get("orderId")||"";
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return jsonResponse({error:"Identifiant invalide."},400);
  try{
    const order=await getOrder(auth,id);
    if(!order||!order.original_file_path) return jsonResponse({error:"Fichier original introuvable."},404);
    return jsonResponse({url:await makeSignedUrl(auth,order.original_file_path,3600,order.original_file_name||"fichier-original.bin")});
  }catch(e){return jsonResponse({error:e.message||"Erreur serveur."},502);}
};

import { createClient } from "npm:@supabase/supabase-js@2.57.4";
const CORS={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"GET, OPTIONS","Access-Control-Expose-Headers":"X-Doctrine-Proxy, X-File-Name, Content-Disposition"};
function fail(message:string,status:number){return new Response(JSON.stringify({error:message}),{status,headers:{...CORS,"Content-Type":"application/json","Cache-Control":"no-store"}});}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:CORS});
 if(req.method!=="GET")return fail("Méthode non autorisée.",405);
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!key)return fail("Configuration serveur incomplète.",503);
 try{
  const bearer=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
  if(!bearer)return fail("Session invalide.",401);
  const db=createClient(url,key,{auth:{persistSession:false}});
  const {data:authData,error:authError}=await db.auth.getUser(bearer);
  if(authError||!authData.user)return fail("Session invalide.",401);
  const {data:profile,error:profileError}=await db.from("profiles").select("speciality").eq("id",authData.user.id).maybeSingle();
  if(profileError||!profile)return fail("Profil Officier Guide introuvable.",403);
  const role=String(authData.user.app_metadata?.role||"").trim().toLowerCase();
  if(!["guide","officier_guide"].includes(role)||profile.speciality!=="OG")return fail("Accès réservé aux comptes Officier Guide de spécialité OG.",403);
  const id=new URL(req.url).searchParams.get("submission_id")||"";
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return fail("Identifiant de version invalide.",400);
  const {data:sub,error:subError}=await db.from("doctrine_submissions").select("id,user_id,concours,type_document,file_path,original_filename").eq("id",id).eq("concours","ODS").maybeSingle();
  if(subError||!sub)return fail("Version ODS introuvable.",404);
  if(!["cv","synthese","question_associee"].includes(String(sub.type_document||"")))return fail("Travail ODS non autorisé.",400);
  const {data:assignment,error:assignmentError}=await db.from("guide_candidates").select("id").eq("guide_id",authData.user.id).eq("candidate_id",sub.user_id).maybeSingle();
  if(assignmentError||!assignment)return fail("Cette version n'est pas rattachée à votre suivi Officier Guide.",403);
  const parts=String(sub.file_path||"").split("/");
  if(parts.length!==2||parts[0]!==sub.user_id||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$/i.test(parts[1]))return fail("Chemin PDF ODS invalide.",415);
  const {data:file,error:downloadError}=await db.storage.from("anc-submissions").download(String(sub.file_path));
  if(downloadError||!file)return fail("Document ODS introuvable.",404);
  if(file.size>10*1024*1024)return fail("Le PDF dépasse la taille maximale autorisée.",413);
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(new TextDecoder().decode(bytes.subarray(0,5))!=="%PDF-")return fail("Le fichier déposé n'est pas un PDF exploitable.",415);
  const name=String(sub.original_filename||"document-ods.pdf").replace(/[\r\n"\\]/g,"_").slice(0,180);
  return new Response(bytes,{status:200,headers:{...CORS,"X-Doctrine-Proxy":"ods-document-proxy","X-File-Name":encodeURIComponent(name),"Content-Type":"application/pdf","Content-Disposition":"inline; filename*=UTF-8''"+encodeURIComponent(name),"Content-Length":String(bytes.length),"Cache-Control":"private, no-store, max-age=0","X-Content-Type-Options":"nosniff"}});
 }catch(e){console.error("ODS document proxy failed.",e);return fail("Impossible de récupérer le document ODS.",500);}
});
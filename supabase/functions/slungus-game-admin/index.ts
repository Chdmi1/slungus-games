import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"https://slungus.net","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-panel-token","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json"}});
const enc=(data:Uint8Array)=>btoa(String.fromCharCode(...data)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const decode=(s:string)=>{let v=s.replace(/-/g,"+").replace(/_/g,"/");v+="=".repeat((4-v.length%4)%4);return Uint8Array.from(atob(v),c=>c.charCodeAt(0))};
async function signature(payload:string,secret:string){const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return enc(new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(payload))))}
async function makeToken(secret:string){const payload=enc(new TextEncoder().encode(JSON.stringify({exp:Date.now()+8*60*60*1000,nonce:crypto.randomUUID()})));return payload+"."+await signature(payload,secret)}
async function validToken(token:string,secret:string){try{const [payload,sig]=token.split(".");if(!payload||!sig||sig!==await signature(payload,secret))return false;return JSON.parse(new TextDecoder().decode(decode(payload))).exp>Date.now()}catch{return false}}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 const origin=req.headers.get("origin");if(origin!=="https://slungus.net"&&origin!=="https://www.slungus.net")return json({error:"Origin not allowed"},403);
 const password=Deno.env.get("SLUNGUS_PANEL_PASSWORD"),sessionSecret=Deno.env.get("SLUNGUS_PANEL_SESSION_SECRET"),url=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!password||!sessionSecret||!url||!serviceKey)return json({error:"Admin service is not configured yet."},503);
 const db=createClient(url,serviceKey,{auth:{persistSession:false}});
 try{
  const isMultipart=(req.headers.get("content-type")||"").includes("multipart/form-data");
  if(isMultipart){
   if(!await validToken(req.headers.get("x-panel-token")||"",sessionSecret))return json({error:"Your panel session expired. Sign in again."},401);
   const form=await req.formData(),path=String(form.get("path")||""),file=form.get("file");
   if(!(file instanceof File)||file.size>4*1024*1024)return json({error:"Each game file must be 4 MB or smaller."},400);
   if(!/^[0-9a-f-]{36}\//i.test(path)||path.length>500||path.split("/").some(p=>!p||p==="."||p===".."))return json({error:"Invalid game file path."},400);
   const contentType=file.type||"application/octet-stream";
   const {error}=await db.storage.from("slungus-game-files").upload(path,new Uint8Array(await file.arrayBuffer()),{contentType,upsert:true});
   if(error)throw error;
   const publicUrl=db.storage.from("slungus-game-files").getPublicUrl(path).data.publicUrl;
   return json({publicUrl});
  }
  const body=await req.json(),action=String(body.action||"");
  if(action==="login"){if(typeof body.password!=="string"||body.password.length>200||body.password!==password)return json({error:"Incorrect password."},401);return json({token:await makeToken(sessionSecret)})}
  if(!await validToken(req.headers.get("x-panel-token")||"",sessionSecret))return json({error:"Your panel session expired. Sign in again."},401);
  if(action==="list"){const {data,error}=await db.from("sl_game_catalogue").select("*").order("created_at",{ascending:false});if(error)throw error;return json({games:data})}
  if(action==="create"){
   const g=body.game||{},name=String(g.name||"").trim(),gameUrl=String(g.url||"").trim();
   if(!name||name.length>70||!gameUrl||!gameUrl.startsWith("https://"))return json({error:"Game upload or name is invalid."},400);
   let iconUrl:string|null=null;
   if(body.icon){const icon=body.icon,types:Record<string,string>={"image/png":"png","image/jpeg":"jpg","image/webp":"webp","image/gif":"gif"},ext=types[icon.type];if(!ext||typeof icon.base64!=="string")return json({error:"Unsupported icon image."},400);const bytes=decode(icon.base64);if(bytes.length>2*1024*1024)return json({error:"Icon must be 2 MB or smaller."},400);const path=crypto.randomUUID()+"."+ext;const {error}=await db.storage.from("slungus-game-icons").upload(path,bytes,{contentType:icon.type,upsert:false});if(error)throw error;iconUrl=db.storage.from("slungus-game-icons").getPublicUrl(path).data.publicUrl}
   const {data,error}=await db.from("sl_game_catalogue").insert({name,url:gameUrl,description:String(g.description||"").slice(0,240),category:String(g.category||"Arcade").slice(0,35),creator:String(g.creator||"COMMUNITY GAME").slice(0,50),icon_url:iconUrl}).select("*").single();if(error)throw error;return json({game:data})
  }
  if(action==="delete"){const id=String(body.id||"");if(!/^[0-9a-f-]{36}$/i.test(id))return json({error:"Invalid game ID."},400);const {error}=await db.from("sl_game_catalogue").delete().eq("id",id);if(error)throw error;return json({ok:true})}
  return json({error:"Unknown action."},400)
 }catch(error){console.error(error);return json({error:error instanceof Error?error.message:"Server error."},500)}
});
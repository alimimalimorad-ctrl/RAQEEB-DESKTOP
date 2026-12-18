import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigins = new Set(["https://raqeeb-chi.vercel.app","https://raqeeb-alimimalimorad-7917.vercel.app"]);
const cors = (origin:string|null) => ({
  "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "https://raqeeb-chi.vercel.app",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin"
});
const reply = (body:unknown,status=200,origin:string|null=null) => new Response(JSON.stringify(body),{status,headers:{...cors(origin),"Content-Type":"application/json"}});
const enc = new TextEncoder();
async function hash(value:string) {
  const digest = await crypto.subtle.digest("SHA-256",enc.encode(value));
  return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
function token() {
  return [...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,"0")).join("");
}
function distance(a:number,b:number,c:number,d:number) {
  const rad=(v:number)=>v*Math.PI/180,R=6371000,dl=rad(c-a),dn=rad(d-b);
  const h=Math.sin(dl/2)**2+Math.cos(rad(a))*Math.cos(rad(c))*Math.sin(dn/2)**2;
  return 2*R*Math.asin(Math.sqrt(h));
}
Deno.serve(async(req:Request)=>{
  const origin=req.headers.get("Origin");
  if(req.method==="OPTIONS") return new Response("ok",{headers:cors(origin)});
  if(req.method!=="POST") return reply({error:"Method not allowed"},405,origin);
  if(origin && !allowedOrigins.has(origin)) return reply({error:"Origin not allowed"},403,origin);

  const url=Deno.env.get("SUPABASE_URL")!, anon=Deno.env.get("SUPABASE_ANON_KEY")!, service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin=createClient(url,service), body=await req.json().catch(()=>null);
  if(!body || typeof body.action!=="string") return reply({error:"Invalid request"},400,origin);

  if(body.action==="register"){
    const shared=String(body.registration_token||"").trim();
    const name=String(body.full_name||"").trim();
    const job=String(body.job_number||"").trim();
    const lat=Number(body.latitude), lon=Number(body.longitude), accuracy=Number(body.accuracy||0), consent=body.consent===true;
    if(!/^[a-f0-9]{64}$/i.test(shared)) return reply({error:"رابط التسجيل غير صحيح."},401,origin);
    if(name.length<2 || name.length>120 || !job || job.length>64) return reply({error:"أدخل الاسم ورقم الوظيفة بشكل صحيح."},400,origin);
    if(!consent) return reply({error:"يجب الموافقة على مشاركة الموقع أولاً."},403,origin);
    if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180|| (lat===0&&lon===0)) return reply({error:"تعذر الحصول على موقع GPS صالح. اسمح للموقع باستخدام GPS ثم أعد المحاولة."},400,origin);

    const {data:link,error:linkError}=await admin.from("owner_registration_links").select("owner_id").eq("token_hash",await hash(shared)).eq("enabled",true).maybeSingle();
    if(linkError||!link) return reply({error:"رابط التسجيل غير مفعل أو تم تجديده. اطلب الرابط الحالي من الإدارة."},410,origin);

    const {count}=await admin.from("workers").select("id",{count:"exact",head:true}).eq("owner_id",link.owner_id).gte("created_at",new Date(Date.now()-3600000).toISOString());
    if((count||0)>=600) return reply({error:"تم بلوغ الحد المؤقت للتسجيل خلال الساعة. حاول لاحقاً أو تواصل مع الإدارة."},429,origin);

    const {data:sites,error:sitesError}=await admin.from("worksites").select("id,name,latitude,longitude,radius_m").eq("owner_id",link.owner_id).eq("is_active",true);
    if(sitesError) return reply({error:"تعذر التحقق من مواقع العمل. حاول مرة أخرى."},500,origin);
    let chosen:any=null, nearest=Infinity;
    for(const site of sites||[]){
      const slat=Number(site.latitude), slon=Number(site.longitude);
      if(site.latitude===null||site.longitude===null||!Number.isFinite(slat)||!Number.isFinite(slon)||slat===0&&slon===0) continue;
      const d=distance(lat,lon,slat,slon);
      const hasAccuracy=Number.isFinite(accuracy)&&accuracy>0&&accuracy<=10000;
      if(hasAccuracy && d+accuracy<=Number(site.radius_m||500) && d<nearest){chosen=site;nearest=d;}
    }

    const personal=token(), workerCode="R-"+crypto.randomUUID().slice(0,8).toUpperCase(), now=new Date().toISOString();
    const {data:worker,error:insertError}=await admin.from("workers").insert({
      owner_id:link.owner_id,worksite_id:chosen?.id||null,full_name:name,job_number:job,phone:null,
      worker_code:workerCode,invite_token_hash:await hash(personal),active:true,tracking_consent_at:now
    }).select("id,full_name,job_number,worker_code,worksite_id").single();
    if(insertError){
      if(insertError.code==="23505") return reply({error:"هذا الرقم الوظيفي مسجل مسبقاً. تحقق من الرقم أو تواصل مع الإدارة."},409,origin);
      return reply({error:"تعذر إكمال التسجيل. حاول مرة أخرى."},500,origin);
    }
    const {error:pointError}=await admin.from("location_updates").insert({
      owner_id:link.owner_id,worker_id:worker.id,latitude:lat,longitude:lon,accuracy_m:Number(body.accuracy||0)||null,recorded_at:now
    });
    if(pointError) return reply({error:"تم إنشاء التسجيل لكن تعذر حفظ الموقع الأول. افتح رابط العامل الشخصي وأعد المحاولة."},500,origin);
    if(chosen){
      await admin.from("geofence_events").insert({owner_id:link.owner_id,worker_id:worker.id,worksite_id:chosen.id,event_type:"entered",latitude:lat,longitude:lon,occurred_at:now});
    }
    return reply({ok:true,worker,worksite_name:chosen?.name||null,worker_token:personal,message:chosen?"تم التسجيل وتحديد موقع العمل تلقائياً.":"تم التسجيل، لكن لم تكن داخل نطاق أي موقع مسجل؛ سيظهر العامل بصفة غير محدد الموقع."},200,origin);
  }

  if(body.action==="consent"||body.action==="location"){
    const personal=String(body.token||"");
    if(personal.length!==64) return reply({error:"رابط العامل غير صالح."},401,origin);
    const {data:worker,error}=await admin.from("workers").select("id,owner_id,worksite_id,active,tracking_consent_at").eq("invite_token_hash",await hash(personal)).maybeSingle();
    if(error||!worker||!worker.active) return reply({error:"رابط العامل غير صالح أو الحساب موقوف."},401,origin);
    if(body.action==="consent"){
      const value=body.accept===true?new Date().toISOString():null;
      const {error:e}=await admin.from("workers").update({tracking_consent_at:value}).eq("id",worker.id);
      if(e) return reply({error:"تعذر تحديث الموافقة."},500,origin);
      return reply({ok:true},200,origin);
    }
    if(!worker.tracking_consent_at) return reply({error:"مشاركة الموقع متوقفة حتى توافق صراحةً."},403,origin);
    const lat=Number(body.latitude),lon=Number(body.longitude),accuracy=Number(body.accuracy||0),now=new Date(),iso=now.toISOString();
    if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180||accuracy<0||accuracy>10000) return reply({error:"إحداثيات غير صحيحة."},400,origin);
    const {data:lastPoint}=await admin.from("location_updates").select("recorded_at").eq("worker_id",worker.id).order("recorded_at",{ascending:false}).limit(1).maybeSingle();
    if(lastPoint&&now.getTime()-new Date(lastPoint.recorded_at).getTime()<5000) return reply({ok:true,skipped:true},200,origin);
    const {error:pointError}=await admin.from("location_updates").insert({owner_id:worker.owner_id,worker_id:worker.id,latitude:lat,longitude:lon,accuracy_m:accuracy||null,recorded_at:iso});
    if(pointError) return reply({error:"تعذر حفظ الموقع."},500,origin);
    if(worker.worksite_id){
      const {data:site}=await admin.from("worksites").select("id,latitude,longitude,radius_m").eq("id",worker.worksite_id).maybeSingle();
      if(site&&site.latitude!==null&&site.longitude!==null&&Number(site.latitude)!==0&&Number(site.longitude)!==0){
        const gap=distance(lat,lon,Number(site.latitude),Number(site.longitude));
        const hasAccuracy=Number.isFinite(accuracy)&&accuracy>0&&accuracy<=10000;
        const radius=Number(site.radius_m||500);
        const inside=hasAccuracy?(gap+accuracy<=radius?true:gap-accuracy>radius?false:null):null;
        const {data:last}=await admin.from("geofence_events").select("event_type").eq("worker_id",worker.id).eq("worksite_id",site.id).order("occurred_at",{ascending:false}).limit(1).maybeSingle();
        const wasInside=last?last.event_type==="entered":null;
        if(inside!==null&&(wasInside===null||inside!==wasInside)) await admin.from("geofence_events").insert({owner_id:worker.owner_id,worker_id:worker.id,worksite_id:site.id,event_type:inside?"entered":"exited",latitude:lat,longitude:lon,occurred_at:iso});
      }
    }
    return reply({ok:true,recorded_at:iso},200,origin);
  }

  const auth=req.headers.get("Authorization")||"";
  const userClient=createClient(url,anon,{global:{headers:{Authorization:auth}}});
  const {data:{user},error:authError}=await userClient.auth.getUser();
  if(authError||!user) return reply({error:"يرجى تسجيل دخول الإدارة."},401,origin);

  if(body.action==="create_registration_link"){
    const shared=token(), now=new Date().toISOString();
    const {error}=await admin.from("owner_registration_links").upsert({owner_id:user.id,token_hash:await hash(shared),enabled:true,rotated_at:now},{onConflict:"owner_id"});
    if(error) return reply({error:"تعذر إنشاء رابط التسجيل."},500,origin);
    return reply({ok:true,registration_token:shared,registration_url:"https://raqeeb-chi.vercel.app/join.html?token="+shared},200,origin);
  }
  if(body.action==="disable_registration_link"){
    const {error}=await admin.from("owner_registration_links").update({enabled:false}).eq("owner_id",user.id);
    if(error) return reply({error:"تعذر إيقاف رابط التسجيل."},500,origin);
    return reply({ok:true},200,origin);
  }
  return reply({error:"إجراء غير معروف."},400,origin);
});
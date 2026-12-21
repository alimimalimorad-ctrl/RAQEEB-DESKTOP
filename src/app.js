(()=>{
const U="https://zrqhrsotcgxtnncfiaij.supabase.co",K="sb_publishable_TeIAPMWVaEhP1cmH26crlQ_V9nyT5Lp",F=U+"/functions/v1/worker-tracking";
const db=window.supabase.createClient(U,K),$=id=>document.getElementById(id);
let map=null,baseMapLayer=null,siteLayer=null,workerLayer=null,poll=null,sites=[],workers=[],workerSharing=new Map(),kmzLayer=null,kmzControl=null,kmzObjectUrls=[];
const KMZ_BUCKET="raqeeb-map-assets",KMZ_PATH="south/south.kmz";
const msg=(id,t,c)=>{const e=$(id);if(!e)return;e.textContent=t;e.className="msg "+(c||"");};
const show=id=>$(id)?.classList.remove("hidden"),hide=id=>$(id)?.classList.add("hidden");
const date=v=>v?new Date(v).toLocaleString("ar-KW"):"—";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function fn(action,data={}){const {data:{session}}=await db.auth.getSession();const h={"Content-Type":"application/json","apikey":K};if(session?.access_token)h.Authorization="Bearer "+session.access_token;const r=await fetch(F,{method:"POST",headers:h,body:JSON.stringify({action,...data})});const j=await r.json().catch(()=>({error:"تعذر قراءة الاستجابة"}));if(!r.ok)throw Error(j.error||"تعذر تنفيذ الطلب");return j;}
function initMap(){if(map||!$("map")||!window.L)return;map=L.map("map",{preferCanvas:true}).setView([29.2,48],10);baseMapLayer=L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(map);map.createPane("aerialPane");map.getPane("aerialPane").style.zIndex="350";map.getPane("aerialPane").style.pointerEvents="none";siteLayer=L.layerGroup().addTo(map);workerLayer=L.layerGroup().addTo(map);setupKmzLoader();}
function distance(a,b,c,d){const rad=x=>x*Math.PI/180,R=6371000,dl=rad(c-a),dn=rad(d-b),h=Math.sin(dl/2)**2+Math.cos(rad(a))*Math.cos(rad(c))*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(h));}
function editingSiteFields(){const active=document.activeElement;return !!(active&&$("sites")?.contains(active)&&active.matches("input,textarea,select"));}
async function load(forceRender=false){
 const {data:{user}}=await db.auth.getUser();if(!user)return;
 const [sr,wr]=await Promise.all([db.from("worksites").select("*").order("created_at",{ascending:true}),db.from("workers").select("*").order("created_at",{ascending:false})]);
 if(sr.error||wr.error){msg("mapStatus",sr.error?.message||wr.error?.message,"error");show("mapStatus");return;}
 sites=sr.data||[];workers=wr.data||[];
 $("siteCount").textContent=sites.length;$("workerCount").textContent=workers.length;
 if(forceRender||!editingSiteFields())renderSites();await renderMap();renderWorkers();
}
function renderSites(){
 const box=$("sites");box.innerHTML="";
 if(!sites.length){box.textContent="لا توجد مواقع عمل مسجلة.";return;}
 sites.forEach((s,i)=>{
  const count=workers.filter(w=>w.worksite_id===s.id).length,valid=s.latitude!==null&&s.longitude!==null&&Number(s.latitude)!==0&&Number(s.longitude)!==0;
  const card=document.createElement("article");card.className="site-card";
  card.innerHTML='<h3>موقع '+(i+1)+' · '+esc(s.name)+'</h3><div class="site-meta">العمال المرتبطون: '+count+' · '+(s.is_active?"نشط":"معطل مؤقتاً")+' · '+(valid?"إحداثيات صالحة":"الإحداثيات غير مكتملة")+'</div>'+
  '<div class="site-fields"><div><label>اسم الموقع</label><input data-field="name" value="'+esc(s.name)+'"></div><div><label>خط العرض</label><input data-field="latitude" type="number" step="any" value="'+(s.latitude??"")+'"></div><div><label>خط الطول</label><input data-field="longitude" type="number" step="any" value="'+(s.longitude??"")+'"></div><div><label>النطاق بالمتر</label><input data-field="radius_m" type="number" min="30" max="5000" value="'+(s.radius_m||500)+'"></div></div><div class="row"><button data-action="save">حفظ التعديلات</button><button data-action="toggle" class="secondary">'+(s.is_active?"تعطيل مؤقت":"إعادة التفعيل")+'</button><button data-action="delete" class="danger" '+(count?"disabled":"")+'>'+(count?"لا يمكن الحذف: عمال مرتبطون":"حذف الموقع")+'</button></div><p class="muted" data-role="status"></p>';
  card.querySelector('[data-action="save"]').onclick=async()=>{const status=card.querySelector('[data-role="status"]');try{const val=f=>card.querySelector('[data-field="'+f+'"]').value.trim();const name=val("name"),lat=val("latitude"),lon=val("longitude"),radius=Number(val("radius_m"));if(name.length<2)throw Error("اسم الموقع يجب ألا يقل عن حرفين.");if((lat&&!lon)||(!lat&&lon))throw Error("أدخل خط العرض وخط الطول معاً، أو اتركهما كما هما.");if(lat&&lon&&(!Number.isFinite(Number(lat))||!Number.isFinite(Number(lon))||Math.abs(Number(lat))>90||Math.abs(Number(lon))>180||(Number(lat)===0&&Number(lon)===0)))throw Error("إحداثيات GPS غير صحيحة.");if(!Number.isFinite(radius)||radius<30||radius>5000)throw Error("النطاق يجب أن يكون بين 30 و5000 متر.");const changes={name,radius_m:radius};if(lat&&lon){changes.latitude=Number(lat);changes.longitude=Number(lon);}const {data:updated,error}=await db.from("worksites").update(changes).eq("id",s.id).select("id").maybeSingle();if(error)throw error;if(!updated)throw Error("لم يتم حفظ التعديل. تحقق من صلاحية حساب الإدارة لهذا الموقع.");await load(true);const refreshed=$("sites").querySelectorAll(".site-card")[i];if(refreshed)refreshed.querySelector('[data-role="status"]').textContent="تم حفظ التعديلات بنجاح.";}catch(e){status.textContent=e.message;}};
  card.querySelector('[data-action="toggle"]').onclick=async()=>{try{const {error}=await db.from("worksites").update({is_active:!s.is_active}).eq("id",s.id);if(error)throw error;await load();}catch(e){card.querySelector('[data-role="status"]').textContent=e.message;}};
  card.querySelector('[data-action="delete"]').onclick=async()=>{if(count){card.querySelector('[data-role="status"]').textContent="انقل العمال المرتبطين إلى موقع آخر قبل الحذف.";return;}if(!confirm("هل تريد حذف موقع "+s.name+"؟ لا يمكن التراجع عن الحذف."))return;try{const {error}=await db.from("worksites").delete().eq("id",s.id);if(error)throw error;await load();}catch(e){card.querySelector('[data-role="status"]').textContent=e.message;}};
  box.append(card);
 });
}
function renderWorkers(){
 const box=$("workers");box.innerHTML="";
 if(!workers.length){box.textContent="لا يوجد عمال مسجلون.";return;}
 workers.forEach(w=>{const d=document.createElement("div"),isSharing=workerSharing.get(w.id)===true;d.className="worker "+(isSharing?"worker-sharing-active":"worker-sharing-inactive");const site=sites.find(s=>s.id===w.worksite_id);d.innerHTML="<div class='worker-heading'><span class='worker-state-dot' aria-hidden='true'></span><b>"+esc(w.full_name)+" · "+esc(w.job_number||"بدون رقم وظيفي")+"</b><strong class='worker-state-label'>"+(isSharing?"المشاركة نشطة":"المشاركة غير نشطة")+"</strong></div><p class='muted'>كود رقيب: "+esc(w.worker_code)+" · "+esc(site?.name||"غير محدد الموقع")+" · "+(w.tracking_consent_at?"موافق على مشاركة الموقع":"لم يوافق على مشاركة الموقع")+" · "+(w.active?"حساب العامل فعال":"حساب العامل موقوف")+"</p>";box.append(d);});
}
async function renderMap(){
 initMap();if(!map)return;siteLayer.clearLayers();workerLayer.clearLayers();
 sites.forEach(s=>{if(s.latitude!==null&&s.longitude!==null&&Number(s.latitude)!==0&&Number(s.longitude)!==0){L.circle([s.latitude,s.longitude],{radius:Number(s.radius_m)||500,color:s.is_active?"#2875ad":"#89949a",weight:2,fillOpacity:.06,dashArray:s.is_active?null:"5 5"}).addTo(siteLayer).bindPopup(esc(s.name)+" · "+(s.is_active?"نشط":"معطل"));}});
 if(!workers.length){$("locatedCount").textContent="0";$("mapStatus").textContent="لا يوجد عمال مسجلون.";return;}
 const ids=workers.map(w=>w.id),{data,error}=await db.from("location_updates").select("*").in("worker_id",ids).order("recorded_at",{ascending:false}).limit(5000);
 if(error){$("mapStatus").textContent=error.message;return;}
 const latest=new Map();(data||[]).forEach(p=>{if(!latest.has(p.worker_id))latest.set(p.worker_id,p);});
 const now=Date.now();workerSharing=new Map(workers.map(w=>{const p=latest.get(w.id),age=p?now-new Date(p.recorded_at).getTime():Infinity;return [w.id,!!(w.active&&w.tracking_consent_at&&p&&Number.isFinite(age)&&age>=0&&age<20000)];}));const fresh=[...latest.values()].filter(p=>now-new Date(p.recorded_at).getTime()<20000);
 $("locatedCount").textContent=fresh.length+" / "+workers.length;
 const newest=[...latest.values()].sort((a,b)=>new Date(b.recorded_at)-new Date(a.recorded_at))[0];$("lastUpdate").textContent=newest?date(newest.recorded_at):"—";
 $("mapStatus").textContent="آخر مزامنة: "+date(new Date().toISOString())+" · النقاط الحديثة خلال آخر 20 ثانية";
 const bounds=[];
 latest.forEach(p=>{const w=workers.find(x=>x.id===p.worker_id);if(!w)return;const site=sites.find(s=>s.id===w.worksite_id),isFresh=now-new Date(p.recorded_at).getTime()<20000,valid=site&&site.latitude!==null&&site.longitude!==null&&Number(site.latitude)!==0&&Number(site.longitude)!==0,gap=valid?distance(p.latitude,p.longitude,site.latitude,site.longitude):null,accuracy=Number(p.accuracy_m),hasAccuracy=Number.isFinite(accuracy)&&accuracy>=0,inside=valid&&hasAccuracy?(gap+accuracy<=Number(site.radius_m||500)?true:gap-accuracy>Number(site.radius_m||500)?false:null):null,color=workerSharing.get(w.id)?"#159447":"#89949a",status=!isFresh?"موقع قديم":!valid?"غير محدد الموقع":!hasAccuracy?"دقة GPS غير معروفة · تحقق غير حاسم":inside===null?"قرب حدود الموقع · تحقق غير حاسم":inside?"داخل نطاق العمل بثقة":"خارج نطاق العمل بثقة",label=esc(w.full_name)+" · "+esc(w.job_number||w.worker_code);
 if(isFresh&&hasAccuracy&&accuracy>0){L.circle([p.latitude,p.longitude],{radius:accuracy,color:"#557b91",weight:1,opacity:.55,fillColor:"#8fb5c8",fillOpacity:.12,interactive:false}).addTo(workerLayer);}const marker=L.circleMarker([p.latitude,p.longitude],{radius:8,color,fillColor:color,fillOpacity:.95,weight:2}).addTo(workerLayer);
 const popup=document.createElement("div");popup.dir="rtl";
 const info=document.createElement("div");info.innerHTML="<b>"+label+"</b><br>"+esc(status)+"<br>الموقع: "+esc(site?.name||"غير محدد الموقع")+"<br>آخر تحديث: "+esc(date(p.recorded_at))+"<br>دقة GPS: "+(hasAccuracy?Math.round(accuracy)+" متر":"غير معروفة");popup.appendChild(info);
 const kmlBtn=document.createElement("button");kmlBtn.type="button";kmlBtn.textContent="تنزيل موقع العامل لـ Google Earth (KML)";kmlBtn.style.cssText="margin-top:10px;padding:8px 11px;border:0;border-radius:7px;background:#0c6575;color:#fff;font:inherit;cursor:pointer";
 kmlBtn.addEventListener("click",()=>{
  const lat=Number(p.latitude),lon=Number(p.longitude);if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat < -90||lat > 90||lon < -180||lon > 180){alert("إحداثيات العامل غير صالحة ولا يمكن إنشاء الملف.");return;}
  const xmlEscape=v=>String(v??"").replace(/[&<>\"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&apos;"}[ch]));
  const workerName=String(w.full_name||"عامل");const siteName=String(site?.name||"غير محدد الموقع");const recorded=new Date(p.recorded_at);const when=Number.isNaN(recorded.getTime())?String(p.recorded_at||""):recorded.toISOString();
  const kml='<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>'+xmlEscape(workerName)+'</name><Placemark><name>'+xmlEscape(workerName)+'</name><description>'+xmlEscape("موقع العامل في رقيب | موقع العمل: "+siteName+" | آخر تحديث: "+when+" | دقة GPS: "+(hasAccuracy?Math.round(accuracy)+" متر":"غير معروفة"))+'</description><Point><coordinates>'+lon+','+lat+',0</coordinates></Point></Placemark></Document></kml>';
  const blob=new Blob([kml],{type:"application/vnd.google-earth.kml+xml;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;const safe=String(w.worker_code||w.job_number||w.id||"worker").replace(/[^a-zA-Z0-9_-]/g,"-");a.download="raqeeb-worker-"+safe+".kml";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
 });popup.appendChild(kmlBtn);marker.bindPopup(popup);
 bounds.push([p.latitude,p.longitude]);
 });
 if(bounds.length&&!map._fit){map.fitBounds(bounds,{padding:[25,25],maxZoom:15});map._fit=true;}
}

function kmzStore(){return new Promise((resolve,reject)=>{const q=indexedDB.open("raqeeb-map-assets",1);q.onupgradeneeded=()=>q.result.createObjectStore("files");q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});}
async function saveKmzBytes(bytes){const dbx=await kmzStore();await new Promise((resolve,reject)=>{const tx=dbx.transaction("files","readwrite");tx.objectStore("files").put(bytes,"south-kmz");tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});dbx.close();}
async function readKmzBytes(){const dbx=await kmzStore();const value=await new Promise((resolve,reject)=>{const tx=dbx.transaction("files","readonly"),q=tx.objectStore("files").get("south-kmz");q.onsuccess=()=>resolve(q.result||null);q.onerror=()=>reject(q.error);});dbx.close();return value;}
function kmzLocalName(node,name){return (node.localName||node.nodeName.split(":").pop())===name;}
function kmzDescendantText(node,name){const found=[...node.getElementsByTagName("*")].find(x=>kmzLocalName(x,name));return found?.textContent?.trim()||"";}
async function renderKmzBytes(bytes){
 if(!window.JSZip)throw Error("تعذر تحميل مكتبة قراءة KMZ. تحقق من اتصال الإنترنت ثم أعد المحاولة.");
 const zip=await JSZip.loadAsync(bytes),names=Object.keys(zip.files),kmlName=names.find(n=>n.toLowerCase().endsWith(".kml")&&!zip.files[n].dir);
 if(!kmlName)throw Error("لم نعثر على ملف KML داخل KMZ.");
 const xmlText=await zip.files[kmlName].async("text"),xml=new DOMParser().parseFromString(xmlText,"application/xml");
 if(xml.querySelector("parsererror"))throw Error("ملف KML غير صالح أو غير مكتمل.");
 const overlays=[...xml.getElementsByTagName("*")].filter(x=>kmzLocalName(x,"GroundOverlay"));
 if(!overlays.length)throw Error("لا توجد طبقات صور جوية GroundOverlay داخل الملف.");
 const nextLayer=L.layerGroup(),nextUrls=[],missing=[],invalid=[];let south=90,north=-90,west=180,east=-180;
 try{
  for(let i=0;i<overlays.length;i++){
   const overlay=overlays[i],box=[...overlay.getElementsByTagName("*")].find(x=>kmzLocalName(x,"LatLonBox")),href=kmzDescendantText(overlay,"href");
   if(!box||!href){invalid.push(i+1);continue;}
   const val=n=>Number(kmzDescendantText(box,n)),n=val("north"),s=val("south"),e=val("east"),w=val("west"),rotation=Number(kmzDescendantText(box,"rotation")||0);
   if(![n,s,e,w,rotation].every(Number.isFinite)||n<=s||e<=w||Math.abs(rotation)>0.000001){invalid.push(i+1);continue;}
   const normalized=decodeURIComponent(href.replace(/\\/g,"/").replace(/^(\.\/)+/,"").replace(/^\/+/,"").trim());
   const lower=normalized.toLowerCase();
   const entryName=names.find(k=>k.toLowerCase()===lower)||names.find(k=>k.toLowerCase().endsWith("/"+lower));
   if(!entryName||zip.files[entryName].dir){missing.push(href);continue;}
   const blob=await zip.files[entryName].async("blob"),url=URL.createObjectURL(blob);nextUrls.push(url);
   L.imageOverlay(url,[[s,w],[n,e]],{opacity:1,interactive:false,pane:"aerialPane"}).addTo(nextLayer);
   south=Math.min(south,s);north=Math.max(north,n);west=Math.min(west,w);east=Math.max(east,e);
  }
  const loaded=nextUrls.length;
  if(loaded!==overlays.length){
   const details=[];
   if(missing.length)details.push("صور غير موجودة: "+missing.slice(0,4).join("، "));
   if(invalid.length)details.push("طبقات غير صالحة أو ذات دوران غير مدعوم: "+invalid.slice(0,8).join("، "));
   throw Error("لم يتم تحميل جميع تفاصيل الملف: تم تجهيز "+loaded+" من "+overlays.length+" طبقة. "+details.join("؛ "));
  }
  if(kmzLayer&&map)map.removeLayer(kmzLayer);
  kmzObjectUrls.forEach(URL.revokeObjectURL);kmzObjectUrls=nextUrls;kmzLayer=nextLayer;
  kmzLayer.addTo(map);
  if(kmzControl)map.removeControl(kmzControl);
  kmzControl=L.control.layers({}, {["الصور الجوية – جنوب ("+loaded+" طبقة)"]:kmzLayer},{collapsed:true}).addTo(map);
  map.fitBounds([[south,west],[north,east]],{padding:[15,15]});
  return {count:loaded,total:overlays.length,bounds:{south,north,west,east}};
 }catch(error){nextUrls.forEach(URL.revokeObjectURL);throw error;}
}
function setKmzStatus(message,state){
 const status=$("kmzStatus");if(!status)return;
 status.textContent=message;status.className="status"+(state?" "+state:"");
}
function setupKmzLoader(){
 const button=$("loadKmzButton"),input=$("kmzFile");
 if(!button||!input||button.dataset.ready)return;
 button.dataset.ready="1";
 button.onclick=()=>input.click();
 input.onchange=async()=>{
  const file=input.files?.[0];if(!file)return;
  button.disabled=true;setKmzStatus("جارٍ قراءة جميع طبقات الصور الجوية والتحقق من تفاصيلها…");
  try{
   const bytes=await file.arrayBuffer(),result=await renderKmzBytes(bytes);
   try{
    const {error:cloudError}=await db.storage.from(KMZ_BUCKET).upload(KMZ_PATH,file,{cacheControl:"3600",contentType:"application/vnd.google-earth.kmz",upsert:true});
    if(cloudError)throw cloudError;
    try{await saveKmzBytes(bytes);}catch(_){}
    setKmzStatus("تم رفع الصور الجوية وحفظها في التخزين المشترك: "+result.count+" من "+result.total+" طبقة. ستظهر تلقائياً على الأجهزة الأخرى عند فتح رقيب.", "success");
   }catch(cloudError){
    try{await saveKmzBytes(bytes);}catch(_){}
    setKmzStatus("ظهرت الصور على هذا الجهاز فقط، لكن تعذر رفعها للتخزين المشترك: "+(cloudError.message||"تحقق من صلاحية حساب المالك والاتصال.")+". لم يتم تأكيد المشاركة بين الأجهزة.", "error");
   }
  }catch(error){setKmzStatus(error.message||"تعذر تحميل ملف KMZ.","error");}
  finally{button.disabled=false;input.value="";}
 };
 (async()=>{
  try{
   const {data:publicData}=db.storage.from(KMZ_BUCKET).getPublicUrl(KMZ_PATH);
   const response=await fetch(publicData.publicUrl,{cache:"no-store"});
   if(response.ok){
    const bytes=await response.arrayBuffer(),result=await renderKmzBytes(bytes);
    try{await saveKmzBytes(bytes);}catch(_){}
    setKmzStatus("تم تحميل الصور الجوية المشتركة تلقائياً: "+result.count+" من "+result.total+" طبقة. هذه الصور متاحة لجميع الأجهزة.", "success");
    return;
   }
  }catch(_){}
  try{
   const bytes=await readKmzBytes();
   if(!bytes){setKmzStatus("لم يتم رفع ملف الصور الجوية المشترك بعد. ارفع ملف جنوب.kmz مرة واحدة ليظهر على الأجهزة الأخرى.");return;}
   const result=await renderKmzBytes(bytes);
   setKmzStatus("تمت استعادة الصور من التخزين المحلي فقط: "+result.count+" من "+result.total+" طبقة. ارفع الملف للتخزين المشترك لمزامنته بين الأجهزة.", "error");
  }catch(error){setKmzStatus("تعذر استعادة الصور الجوية: "+(error.message||"خطأ غير معروف"),"error");}
 })();
}

async function authInit(){
 let rendering=false;
 const passwordInput=$("password"),passwordToggle=$("togglePassword");
 if(passwordInput&&passwordToggle){passwordToggle.onclick=()=>{const visible=passwordInput.type==="password";passwordInput.type=visible?"text":"password";passwordToggle.textContent=visible?"إخفاء":"إظهار";passwordToggle.setAttribute("aria-pressed",String(visible));};}
 const earthButton=$("openEarth");if(earthButton){earthButton.onclick=()=>{const center=map?.getCenter?.()||{lat:29.2,lng:48};const url="https://earth.google.com/web/@"+center.lat+","+center.lng+",2000a,35y,0h,0t,0r";window.open(url,"_blank","noopener");};}
 async function render(sessionOverride){
  if(rendering)return;rendering=true;
  try{
   let session=sessionOverride;
   if(arguments.length===0){const {data,error}=await db.auth.getSession();if(error)throw error;session=data.session;}
   $("auth").classList.toggle("hidden",!!session);$("dashboard").classList.toggle("hidden",!session);$("logout").classList.toggle("hidden",!session);
   if(session){await load();if(poll)clearInterval(poll);poll=setInterval(()=>{if(!$("dashboard").classList.contains("hidden")&&!document.hidden)load().catch(e=>msg("mapStatus",e.message,"error"));},5000);}
   else{if(poll)clearInterval(poll);poll=null;}
  }finally{rendering=false;}
 }
 $("login").onclick=async()=>{const btn=$("login");btn.disabled=true;try{const email=$("email").value.trim(),password=$("password").value;if(!email||!password)throw Error("أدخل البريد الإلكتروني وكلمة المرور أولاً.");const {data,error}=await db.auth.signInWithPassword({email,password});if(error)throw error;await render(data.session);hide("authMsg");}catch(e){msg("authMsg",e.message||"تعذر تسجيل الدخول. تحقق من البيانات وحاول مجدداً.","error");show("authMsg");}finally{btn.disabled=false;}};
 $("signup").onclick=async()=>{const btn=$("signup");btn.disabled=true;try{const email=$("email").value.trim(),password=$("password").value;if(!email||password.length<8)throw Error("أدخل البريد الإلكتروني وكلمة مرور من 8 أحرف على الأقل.");const {data,error}=await db.auth.signUp({email,password});if(error)throw error;msg("authMsg",data.session?"تم إنشاء الحساب والدخول.":"تم إرسال رسالة تأكيد البريد الإلكتروني.","success");show("authMsg");if(data.session)await render(data.session);}catch(e){msg("authMsg",e.message,"error");show("authMsg");}finally{btn.disabled=false;}};
 $("logout").onclick=async()=>{const btn=$("logout");btn.disabled=true;if(poll)clearInterval(poll);try{const {error}=await db.auth.signOut({scope:"local"});if(error)throw error;await render(null);}catch(e){msg("authMsg","تعذر إنهاء الجلسة: "+(e.message||"حاول مرة أخرى."),"error");show("authMsg");}finally{btn.disabled=false;}};

 $("refresh").onclick=load;
 $("captureSiteGps").onclick=()=>{if(!navigator.geolocation){msg("newSiteMsg","المتصفح لا يدعم GPS.","error");show("newSiteMsg");return;}navigator.geolocation.getCurrentPosition(p=>{$("newLat").value=p.coords.latitude;$("newLon").value=p.coords.longitude;msg("newSiteMsg","تم تحديد الإحداثيات.","success");show("newSiteMsg");},e=>{msg("newSiteMsg","تعذر تحديد GPS: "+e.message,"error");show("newSiteMsg");},{enableHighAccuracy:true,timeout:20000,maximumAge:0});};
 $("addSite").onclick=async()=>{try{const name=$("newSiteName").value.trim(),lat=Number($("newLat").value),lon=Number($("newLon").value),radius=Number($("newRadius").value||500);if(name.length<2||!$("newLat").value||!$("newLon").value||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180||(lat===0&&lon===0)||radius<30||radius>5000)throw Error("أدخل الاسم وإحداثيات GPS صحيحة ونطاقاً من 30 إلى 5000 متر.");const {data:{user}}=await db.auth.getUser();const {error}=await db.from("worksites").insert({owner_id:user.id,name,latitude:lat,longitude:lon,radius_m:radius,is_active:true,public_registration_enabled:false});if(error)throw error;$("newSiteName").value="";$("newLat").value="";$("newLon").value="";msg("newSiteMsg","تم إضافة الموقع.","success");show("newSiteMsg");await load();}catch(e){msg("newSiteMsg",e.message,"error");show("newSiteMsg");}};
 $("createJoinLink").onclick=async()=>{try{const r=await fn("create_registration_link");$("joinLink").value=r.registration_url;show("joinLinkBox");msg("joinMsg","تم إنشاء رابط التسجيل المشترك. الرابط السابق لم يعد صالحاً.","success");show("joinMsg");}catch(e){msg("joinMsg",e.message,"error");show("joinMsg");}};
 $("copyJoinLink").onclick=async()=>{const field=$("joinLink"),value=field.value.trim();if(!value){msg("joinMsg","لا يوجد رابط لنسخه. أنشئ الرابط أولاً.","error");show("joinMsg");return;}try{if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(value);}else{throw Error("clipboard unavailable");}msg("joinMsg","تم نسخ رابط التسجيل بنجاح.","success");show("joinMsg");}catch(e){try{field.focus();field.select();field.setSelectionRange(0,field.value.length);const copied=document.execCommand("copy");msg("joinMsg",copied?"تم نسخ رابط التسجيل بنجاح.":"تم تحديد الرابط. اضغط Ctrl+C لنسخه.",copied?"success":"error");show("joinMsg");}catch(_){field.focus();field.select();msg("joinMsg","تم تحديد الرابط. اضغط Ctrl+C لنسخه.","error");show("joinMsg");}}};
 $("disableJoinLink").onclick=async()=>{try{if(!confirm("هل تريد إيقاف رابط التسجيل المشترك؟"))return;await fn("disable_registration_link");hide("joinLinkBox");msg("joinMsg","تم إيقاف رابط التسجيل.","success");show("joinMsg");}catch(e){msg("joinMsg",e.message,"error");show("joinMsg");}};
 db.auth.onAuthStateChange((event,session)=>{queueMicrotask(()=>{render(session).catch(e=>{msg("authMsg",e.message||"تعذر تحديث جلسة الدخول.","error");show("authMsg");});});});await render();
}
document.addEventListener("DOMContentLoaded",authInit);
})();
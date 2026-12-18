(()=>{
const U="https://zrqhrsotcgxtnncfiaij.supabase.co",K="sb_publishable_TeIAPMWVaEhP1cmH26crlQ_V9nyT5Lp",F=U+"/functions/v1/worker-tracking";
const $=id=>document.getElementById(id),token=new URLSearchParams(location.search).get("token");
let watch=null,lastSent=0,stopped=false;
function status(t){$("workerStatus").textContent=t;}
async function fn(action,data={}){const r=await fetch(F,{method:"POST",headers:{"Content-Type":"application/json","apikey":K},body:JSON.stringify({action,token,...data})});const j=await r.json().catch(()=>({error:"تعذر قراءة الاستجابة"}));if(!r.ok)throw Error(j.error||"تعذر تنفيذ الطلب");return j;}
function halt(){if(watch!==null&&navigator.geolocation)navigator.geolocation.clearWatch(watch);watch=null;$("resumeTracking").disabled=false;$("stopTracking").disabled=true;}
function start(){if(!navigator.geolocation){status("الجهاز لا يدعم GPS.");return;}halt();stopped=false;$("resumeTracking").disabled=true;$("stopTracking").disabled=false;status("نطلب تحديث GPS…");
 watch=navigator.geolocation.watchPosition(async p=>{if(stopped||Date.now()-lastSent<5000)return;lastSent=Date.now();try{const r=await fn("location",{latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy});status(r.skipped?"المشاركة نشطة.":"تم تحديث موقعك · "+new Date().toLocaleTimeString("ar-KW")+" · دقة GPS التقريبية "+Math.round(p.coords.accuracy)+"م"+(p.coords.accuracy>50?" · حاول الوقوف في مكان مفتوح لتحسين الإشارة.":""));}catch(e){status(e.message);if(e.message.includes("موافقتك"))halt();}},e=>{status("تعذر تحديد الموقع: "+e.message);halt();},{enableHighAccuracy:true,maximumAge:0,timeout:25000});
}
$("resumeTracking").onclick=async()=>{try{await fn("consent",{accept:true});start();}catch(e){status(e.message);}};
$("stopTracking").onclick=async()=>{stopped=true;halt();try{await fn("consent",{accept:false});status("تم إيقاف مشاركة الموقع وسحب الموافقة.");}catch(e){status("توقف التتبع على الجهاز، لكن تعذر تحديث حالة الموافقة على الخادم: "+e.message);}};
window.addEventListener("pagehide",()=>{stopped=true;halt();});
if(!token||!/^[a-f0-9]{64}$/i.test(token))status("رابط العامل غير صالح.");
else {status("تم فتح رابطك الشخصي. جاري بدء مشاركة الموقع بناءً على موافقتك السابقة…");start();}
})();
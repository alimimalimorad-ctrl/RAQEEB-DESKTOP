(()=>{
const U="https://zrqhrsotcgxtnncfiaij.supabase.co",K="sb_publishable_TeIAPMWVaEhP1cmH26crlQ_V9nyT5Lp",F=U+"/functions/v1/worker-tracking";
const $=id=>document.getElementById(id),token=new URLSearchParams(location.search).get("token");
const msg=(t,c)=>{const e=$("joinMsg");e.textContent=t;e.className="msg "+(c||"");};
$("registerBtn").onclick=async()=>{
 const btn=$("registerBtn");btn.disabled=true;
 try{
  const full_name=$("fullName").value.trim(),job_number=$("jobNumber").value.trim();
  if(!token||!/^[a-f0-9]{64}$/i.test(token))throw Error("رابط التسجيل غير صحيح. اطلب الرابط الحالي من الإدارة.");
  if(full_name.length<2||!job_number)throw Error("أدخل الاسم والرقم الوظيفي.");
  if(!$("consent").checked)throw Error("يجب الموافقة على مشاركة الموقع قبل التسجيل.");
  if(!navigator.geolocation)throw Error("هذا الجهاز لا يدعم تحديد الموقع.");
  msg("نطلب إذن GPS من جهازك…","success");
  const pos=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:25000,maximumAge:0}));
  const r=await fetch(F,{method:"POST",headers:{"Content-Type":"application/json","apikey":K},body:JSON.stringify({action:"register",registration_token:token,full_name,job_number,consent:true,latitude:pos.coords.latitude,longitude:pos.coords.longitude,accuracy:pos.coords.accuracy})});
  const data=await r.json().catch(()=>({error:"تعذر قراءة الاستجابة"}));if(!r.ok)throw Error(data.error||"تعذر التسجيل.");
  msg(data.message+" جاري فتح صفحة مشاركة الموقع…","success");
  location.replace("/worker.html?token="+encodeURIComponent(data.worker_token));
 }catch(e){msg(e.code===1?"لم تسمح للجهاز باستخدام GPS. فعّل إذن الموقع ثم أعد المحاولة.":e.message,"error");btn.disabled=false;}
};
})();
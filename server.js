// DoorFast server — zero dependencies, Node.js plain http, JSON file DB
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000;
const DB=process.env.VERCEL?'/tmp/doorfast-data.json':path.join(__dirname,'data.json');
function menu(arr,prefix){return arr.map((x,i)=>({id:(prefix||'r')+'m'+(i+1),name:x[0],price:x[1],emoji:x[2]||'🍽️',available:true}))}

// DF-CONTROL-SERVER v1 — design + control center config
const DF_SECTIONS=['banners','categories','deals','brands','new','popular'];
const DF_CATS_DEFAULT=['বাংলাদেশি','ফাস্ট ফুড','ভাত-তরকারি','নাস্তা','বিরিয়ানি','বার্গার','পিজ্জা','মিষ্টি','কাবাব','গ্রোসারি','চাইনিজ'];
function defaultDesign(){return{appName:'DoorFast',tagline:'Fast delivery, Right to Your Door',logo:'',primary:'#ea580c',navy:'#10243a',bannerStyle:'rounded',sections:DF_SECTIONS.map(k=>({key:k,enabled:true})),categories:DF_CATS_DEFAULT.slice(),fontScale:1,headerTheme:'dark',buttonRadius:14,announcement:''}}
function cleanColor(v,d){v=String(v||'').trim();return /^#[0-9a-fA-F]{6}$/.test(v)?v.toLowerCase():d}
function cleanDesign(x){const d=defaultDesign();x=x||{};
 d.appName=String(x.appName||d.appName).slice(0,40)||'DoorFast';
 d.tagline=String(x.tagline==null?d.tagline:x.tagline).slice(0,80);
 d.logo=cleanImage(x.logo); d.primary=cleanColor(x.primary,d.primary); d.navy=cleanColor(x.navy,d.navy);
 d.bannerStyle=['rounded','full','minimal'].includes(x.bannerStyle)?x.bannerStyle:'rounded';
 const seen=new Set(),secs=[];
 (Array.isArray(x.sections)?x.sections:[]).forEach(s=>{const k=typeof s==='string'?s:s&&s.key;if(DF_SECTIONS.includes(k)&&!seen.has(k)){seen.add(k);secs.push({key:k,enabled:typeof s==='object'?s.enabled!==false:true})}});
 DF_SECTIONS.forEach(k=>{if(!seen.has(k))secs.push({key:k,enabled:true})}); d.sections=secs;
 const cats=(Array.isArray(x.categories)?x.categories:[]).map(c=>String(c).slice(0,40)).filter(Boolean);
 d.categories=[...new Set(cats)]; DF_CATS_DEFAULT.forEach(c=>{if(!d.categories.includes(c))d.categories.push(c)});
 d.fontScale=Math.max(0.85,Math.min(1.25,+x.fontScale||1));
 d.headerTheme=x.headerTheme==='light'?'light':'dark';
 d.buttonRadius=Math.max(0,Math.min(28,x.buttonRadius==null?14:+x.buttonRadius||0));
 d.announcement=String(x.announcement||'').slice(0,200); return d}
function defaultControl(){return{maintenance:{on:false,message:'রক্ষণাবেক্ষণের জন্য সাময়িক বন্ধ আছে। একটু পরে আবার চেষ্টা করুন।'},
 version:{latest:'',min:'',message:'নতুন আপডেট এসেছে, অ্যাপ আপডেট করুন।',url:''},
 features:{pickup:true,grocery:true,vouchers:true,onlinePayment:true,chat:true,liveLocation:true},
 fees:{platformFee:5,vatPercent:5,deliveryBase:30,deliveryPerKm:10,minOrder:0}}}
function cleanControl(x,settings){const d=defaultControl();x=x||{};
 if(x.maintenance){d.maintenance.on=!!x.maintenance.on;d.maintenance.message=String(x.maintenance.message||d.maintenance.message).slice(0,300)}
 if(x.version){d.version.latest=String(x.version.latest||'').slice(0,20);d.version.min=String(x.version.min||'').slice(0,20);
  d.version.message=String(x.version.message||d.version.message).slice(0,300);
  const url=String(x.version.url||'').slice(0,500);d.version.url=/^https?:\/\//.test(url)?url:''}
 if(x.features)Object.keys(d.features).forEach(k=>{if(x.features[k]!=null)d.features[k]=!!x.features[k]});
 if(x.fees){const f=x.fees;d.fees.platformFee=Math.max(0,Math.min(500,f.platformFee==null?5:+f.platformFee||0));
  d.fees.vatPercent=Math.max(0,Math.min(50,f.vatPercent==null?5:+f.vatPercent||0));
  d.fees.deliveryBase=Math.max(0,Math.min(1000,f.deliveryBase==null?(settings&&settings.riderBaseFee!=null?settings.riderBaseFee:30):+f.deliveryBase||0));
  d.fees.deliveryPerKm=Math.max(0,Math.min(500,f.deliveryPerKm==null?(settings&&settings.riderPerKm!=null?settings.riderPerKm:10):+f.deliveryPerKm||0));
  d.fees.minOrder=Math.max(0,Math.min(100000,+f.minOrder||0))}
 else if(settings){if(settings.riderBaseFee!=null)d.fees.deliveryBase=+settings.riderBaseFee;if(settings.riderPerKm!=null)d.fees.deliveryPerKm=+settings.riderPerKm}
 return d}
function designCfg(){data.design=cleanDesign(data.design);return data.design}
function controlCfg(){data.control=cleanControl(data.control,data.settings);return data.control}
function feat(k){return controlCfg().features[k]!==false}
function csvCell(v){return '"'+String(v==null?'':v).replace(/"/g,'""')+'"'}

function seedBanners(){return[{id:'b1',title:'প্রথম অর্ডারে ৫০% ছাড়',sub:'কোড: DOORFAST50',emoji:'🎉',bg:'linear-gradient(120deg,#ea580c,#f59e0b)',active:true},{id:'b2',title:'প্রথম অর্ডারে ফ্রি ডেলিভারি',sub:'কোড: FREEDEL',emoji:'🛵',bg:'linear-gradient(120deg,#10243a,#ea580c)',active:true},{id:'b3',title:'কম্বো ডিলে বাড়তি ছাড়',sub:'কোড: WELCOME20 • ৳২০০+',emoji:'🍔🍟',bg:'linear-gradient(120deg,#7c2d12,#ea580c)',active:true}]}
function seedVouchers(){return[{code:'DOORFAST50',type:'percent',value:50,max:100,min:0,firstOnly:true,active:true,desc:'প্রথম অর্ডারে ৫০% ছাড় (সর্বোচ্চ ৳১০০)'},{code:'FREEDEL',type:'freedel',value:0,max:0,min:0,firstOnly:false,active:true,desc:'ফ্রি ডেলিভারি'},{code:'WELCOME20',type:'percent',value:20,max:80,min:200,firstOnly:false,active:true,desc:'২০% ছাড় (সর্বোচ্চ ৳৮০, কমপক্ষে ৳২০০)'}]}
function voucherCalc(code,sub,fee,phone,customerId){const v=(data.vouchers||seedVouchers()).find(x=>x.code===String(code||'').trim().toUpperCase()&&x.active!==false);
 if(!v)return{err:'ভাউচার কোডটি সঠিক নয়'};if(sub<(v.min||0))return{err:'এই ভাউচারের জন্য কমপক্ষে ৳'+v.min+' অর্ডার লাগবে'};
 if(v.firstOnly&&(data.orders||[]).some(o=>(customerId&&o.customerId===customerId)||(phone&&normPhone(o.customer&&o.customer.phone)===normPhone(phone))))return{err:'এই ভাউচার শুধু প্রথম অর্ডারের জন্য'};
 let discount=0,freeDel=false;if(v.type==='percent')discount=Math.min(v.max||sub,Math.round(sub*v.value/100));if(v.type==='freedel')freeDel=true;
 return{voucher:v,discount,freeDel}}
function seed(){return{
 adminPin:'1234',adminUser:'admin',adminEmail:'aloramolghor@gmail.com',adminPhone:'',adminPassHash:null,adminPv:0,adminSv:0,adminTwoStepV:1,adminRevoked:[],users:[],banners:seedBanners(),vouchers:seedVouchers(),design:defaultDesign(),control:defaultControl(),
 zones:[{id:'z-jeddah',name:'জেদ্দা, সৌদি আরব',lat:21.3161654,lng:39.2474133,radiusKm:5,active:true}],
 restaurants:[
  {id:'r1',name:'হাজী বিরিয়ানি হাউস',emoji:'🍛',cat:'বিরিয়ানি',rating:4.8,time:'25-35 মিনিট',fee:40,offer:'২০% ছাড়',open:true,pin:'1111',menu:menu([['কাচ্চি বিরিয়ানি',320,'🍛'],['মোরগ পোলাও',280,'🍗'],['বিফ তেহারি',220,'🥘'],['বোরহানি',60,'🥛'],['ফিরনি',80,'🍮']],'r1')},
  {id:'r2',name:'মায়ের হাতের রান্না',emoji:'🍚',cat:'ভাত-তরকারি',rating:4.7,time:'30-40 মিনিট',fee:30,offer:'ফ্রি ডেলিভারি ৳৩০০+',open:true,pin:'1111',menu:menu([['ভাত + মুরগির তরকারি',180,'🍚'],['ভাত + গরুর মাংস',260,'🥩'],['ডাল + ভাত + ডিম ভাজি',120,'🍳'],['ইলিশ ভাজি সেট',350,'🐟'],['সবজি খিচুড়ি',140,'🥣']],'r2')},
  {id:'r3',name:'বার্গার বাজার',emoji:'🍔',cat:'বার্গার',rating:4.6,time:'20-30 মিনিট',fee:50,offer:'Buy 1 Get 1',open:true,pin:'1111',menu:menu([['চিকেন বার্গার',180,'🍔'],['বিফ চিজ বার্গার',260,'🍔'],['ফ্রেঞ্চ ফ্রাই',120,'🍟'],['চিকেন উইংস (৬ পিস)',240,'🍗'],['কোল্ড ড্রিংকস',50,'🥤']],'r3')},
  {id:'r4',name:'পিজ্জা পয়েন্ট',emoji:'🍕',cat:'পিজ্জা',rating:4.5,time:'30-45 মিনিট',fee:60,offer:'',open:true,pin:'1111',menu:menu([['চিকেন পিজ্জা (মিডিয়াম)',550,'🍕'],['বিফ পিজ্জা (মিডিয়াম)',650,'🍕'],['ভেজিটেবল পিজ্জা',450,'🍕'],['গার্লিক ব্রেড',150,'🥖'],['পাস্তা',280,'🍝']],'r4')},
  {id:'r5',name:'সকালের নাস্তা ঘর',emoji:'🫓',cat:'নাস্তা',rating:4.7,time:'15-25 মিনিট',fee:25,offer:'',open:true,pin:'1111',menu:menu([['পরোটা + ডিম ভাজি',80,'🫓'],['খিচুড়ি + ডিম',110,'🥣'],['লুচি + আলুর দম',90,'🍽️'],['চা',30,'🍵'],['হালুয়া',70,'🍮']],'r5')},
  {id:'r6',name:'মিষ্টি মুখ',emoji:'🍮',cat:'মিষ্টি',rating:4.9,time:'20-30 মিনিট',fee:35,offer:'',open:true,pin:'1111',menu:menu([['রসগোল্লা (৫০০ গ্রাম)',300,'🍡'],['মিষ্টি দই',180,'🍮'],['চমচম (৫০০ গ্রাম)',320,'🍬'],['জিলাপি (৫০০ গ্রাম)',200,'🥨'],['রসমালাই',280,'🥛']],'r6')},
  {id:'r7',name:'কাবাব কর্নার',emoji:'🍢',cat:'কাবাব',rating:4.6,time:'25-35 মিনিট',fee:45,offer:'',open:true,pin:'1111',menu:menu([['চিকেন টিক্কা কাবাব',220,'🍢'],['বিফ শিক কাবাব',280,'🍢'],['নান রুটি',40,'🫓'],['গ্রিল চিকেন (হাফ)',320,'🍗'],['রায়তা',50,'🥗']],'r7')},
  {id:'r8',name:'চাইনিজ চুলা',emoji:'🍜',cat:'চাইনিজ',rating:4.4,time:'30-40 মিনিট',fee:55,offer:'',open:true,pin:'1111',menu:menu([['চিকেন ফ্রাইড রাইস',240,'🍚'],['চাউমিন',220,'🍜'],['সুইট অ্যান্ড সাওয়ার চিকেন',300,'🍗'],['থাই স্যুপ',200,'🍲'],['স্প্রিং রোল',150,'🌯']],'r8')}
 ,
  {id:'r9',name:'DoorFast গ্রোসারি বাজার',emoji:'🧺',cat:'গ্রোসারি',rating:4.7,time:'30-45 মিনিট',fee:35,offer:'প্রথম অর্ডারে ফ্রি ডেলিভারি',open:true,pin:'1111',menu:menu([['চাল (৫ কেজি)',420,'🍚'],['ডিম (১২টি)',150,'🥚'],['দুধ (১ লিটার)',90,'🥛'],['সবজি প্যাক',250,'🥦'],['ফলের ঝুড়ি',450,'🍎']],'r9')}
 ],
 riders:[{id:'d1',name:'রাইডার রহিম',phone:'01700000001',pin:'2222',active:true},{id:'d2',name:'রাইডার করিম',phone:'01700000002',pin:'3333',active:true}],
 orders:[],
 notifications:[],
 pushTokens:[],
 otps:[],
 riderLocations:{}
}}
let data=seed();
const KV_URL=process.env.KV_REST_API_URL||process.env.UPSTASH_REDIS_REST_URL||'';
const KV_TOKEN=process.env.KV_REST_API_TOKEN||process.env.UPSTASH_REDIS_REST_TOKEN||'';
function normalize(d){if(!d||!d.restaurants)return seed();
 d.restaurants.forEach(r=>{(r.menu||[]).forEach((m,i)=>{if(!m.id)m.id=r.id+'m'+(i+1)})});
 if(!d.zones||!d.zones.length)d.zones=seed().zones;
 d.zones=d.zones.filter(z=>!z.name.includes('মিরপুর')&&!z.name.includes('উত্তরা'));if(!d.zones.some(z=>z.id==='z-jeddah'))d.zones=[{id:'z-jeddah',name:'জেদ্দা, সৌদি আরব',lat:21.3161654,lng:39.2474133,radiusKm:5,active:true},...d.zones.filter(z=>z.name.includes('জেদ্দা')?false:true)];d.zones.forEach(z=>{if(z.id==='z-jeddah'){z.name='জেদ্দা, সৌদি আরব';z.lat=21.3161654;z.lng=39.2474133;z.radiusKm=5;z.active=true}});
 d.orders=d.orders||[];if(!d.banners||!d.banners.length)d.banners=seedBanners();if(!d.vouchers||!d.vouchers.length)d.vouchers=seedVouchers();d.notifications=d.notifications||[];d.messages=d.messages||[];(d.riders||[]).forEach(r=>{if(r.online==null)r.online=true;delete r.sessions});d.settings=d.settings||{};if(d.settings.riderBaseFee==null)d.settings.riderBaseFee=30;if(d.settings.riderPerKm==null)d.settings.riderPerKm=10;d.pushTokens=d.pushTokens||[];d.otps=d.otps||[];d.riderLocations=d.riderLocations||{};d.users=d.users||[];d.adminUser=d.adminUser||'admin';d.adminPhone=(typeof d.adminPhone==='string')?d.adminPhone:'';d.adminPv=d.adminPv||0;d.adminEmail=(typeof d.adminEmail==='string'&&/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.adminEmail.trim()))?d.adminEmail.trim().toLowerCase():'aloramolghor@gmail.com';d.adminSv=d.adminSv||0;if(!d.adminTwoStepV){d.adminTwoStepV=1;d.adminSv=(d.adminSv||0)+1;d.otps=(d.otps||[]).filter(o=>o.role!=='admin')}d.adminRevoked=Array.isArray(d.adminRevoked)?d.adminRevoked.slice(-200):[];d.design=cleanDesign(d.design);d.control=cleanControl(d.control,d.settings);d.settings.riderBaseFee=d.control.fees.deliveryBase;d.settings.riderPerKm=d.control.fees.deliveryPerKm;
 d.removedIds=Array.isArray(d.removedIds)?d.removedIds:[];if(!d.restaurants.some(r=>r.id==='r9')&&!d.removedIds.includes('r9'))d.restaurants.push(seed().restaurants.find(r=>r.id==='r9'));
 d.restaurants.forEach((r,i)=>{if(!r.phone)r.phone='0171000000'+(i+1);r.email=r.email||'';r.pv=r.pv||0});
 d.riders.forEach(r=>{r.email=r.email||'';r.pv=r.pv||0;r.zoneId=r.zoneId||null});(d.users||[]).forEach(u=>{u.email=u.email||''});return d}
// DF-BACKUP v1 — no-data-loss persistence: never overwrite KV after a failed load,
// backup copy in KV, serialized + verified saves, atomic local file write.
let KV_OK=false,KV_LOAD_FAILED=false,KV_EVER_OK=false,LAST_SAVE_AT=null,LAST_SAVE_OK=null,SAVE_QUEUE=Promise.resolve();
async function kvGet(key){const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),8000);
 try{const r=await fetch(KV_URL+'/get/'+key,{headers:{Authorization:'Bearer '+KV_TOKEN},signal:ctl.signal});
  if(!r.ok)throw new Error('KV '+r.status);const j=await r.json();
  if(!j||j.result==null)return null;let v=JSON.parse(j.result);if(typeof v==='string')v=JSON.parse(v);return v}
 finally{clearTimeout(t)}}
async function kvSet(key,val){let lastErr=null;
 for(let i=0;i<3;i++){const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),8000);
  try{const r=await fetch(KV_URL+'/set/'+key,{method:'POST',headers:{Authorization:'Bearer '+KV_TOKEN,'Content-Type':'application/json'},body:val,signal:ctl.signal});
   if(!r.ok)throw new Error('KV '+r.status);await r.text().catch(()=>{});return true}
  catch(e){lastErr=e;await new Promise(r=>setTimeout(r,400*(i+1)))}finally{clearTimeout(t)}}
 console.error('KV save',key,(lastErr&&lastErr.message)||'error');return false}
async function loadData(){
 if(KV_URL&&KV_TOKEN){
  for(let attempt=0;attempt<2;attempt++){
   try{const v=await kvGet('doorfast-data');
    if(v&&v.restaurants){data=normalize(v);KV_OK=true;KV_LOAD_FAILED=false;KV_EVER_OK=true;return}
    if(v==null){const b=await kvGet('doorfast-data-backup').catch(()=>null);
     if(b&&b.restaurants){data=normalize(b);KV_OK=true;KV_LOAD_FAILED=false;KV_EVER_OK=true;
      console.error('KV main empty — restored from backup copy');return}
     KV_OK=true;KV_LOAD_FAILED=false;break} // brand-new KV: seed/local below is safe to save
    throw new Error('KV data shape invalid')}
   catch(e){console.error('KV load',(e&&e.message)||'error');
    if(attempt===0)await new Promise(r=>setTimeout(r,400))}}
  if(!KV_OK){KV_LOAD_FAILED=true;
   if(KV_EVER_OK)return; // keep last good in-memory data; save() will not overwrite KV
   try{data=normalize(JSON.parse(fs.readFileSync(DB,'utf8')))}catch(e){data=seed()}
   return}}
 try{data=normalize(JSON.parse(fs.readFileSync(DB,'utf8')))}catch(e){data=seed()}
}
function save(){const run=async()=>{
  if(pendingPush.length){const pp=pendingPush.splice(0);try{await Promise.race([Promise.allSettled(pp),new Promise(r=>setTimeout(r,8000))])}catch(e){}}
  data._savedAt=new Date().toISOString();data._v=(data._v||0)+1;
  const snapshot=JSON.stringify(data);
  try{const tmp=DB+'.tmp';fs.writeFileSync(tmp,snapshot);fs.renameSync(tmp,DB)}catch(e){console.error('save',(e&&e.message)||'error')}
  if(KV_URL&&KV_TOKEN){
   if(KV_LOAD_FAILED){LAST_SAVE_OK=false;console.error('KV save skipped: load failed earlier, protecting stored data');return false}
   const ok=await kvSet('doorfast-data',snapshot);
   if(ok){KV_OK=true;KV_EVER_OK=true;LAST_SAVE_AT=data._savedAt;LAST_SAVE_OK=true;
    kvSet('doorfast-data-backup',snapshot).catch(()=>{})} // backup copy, best effort
   else LAST_SAVE_OK=false;
   return ok}
  LAST_SAVE_AT=data._savedAt;LAST_SAVE_OK=true;return true};
 SAVE_QUEUE=SAVE_QUEUE.then(run,run);return SAVE_QUEUE}
function persistenceInfo(){return{kvConfigured:!!(KV_URL&&KV_TOKEN),kvOk:KV_OK,loadFailed:KV_LOAD_FAILED,
 lastSaveAt:LAST_SAVE_AT,lastSaveOk:LAST_SAVE_OK,version:data._v||0,savedAt:data._savedAt||null,
 counts:{orders:(data.orders||[]).length,users:(data.users||[]).length,
  restaurants:(data.restaurants||[]).length,riders:(data.riders||[]).length}}}
const SECRET=process.env.TOKEN_SECRET||(()=>{const m=[KV_TOKEN,process.env.RESEND_API_KEY,process.env.FIREBASE_SERVICE_ACCOUNT_JSON,process.env.SMTP_PASS,process.env.SMS_API_KEY].filter(Boolean).join('|');
 if(m)return crypto.createHash('sha256').update('doorfast-token-v1|'+m).digest('hex');
 console.error('WARNING: TOKEN_SECRET not set; using an ephemeral secret (sessions reset on restart). Set TOKEN_SECRET in the environment.');
 return crypto.randomBytes(32).toString('hex')})();
// OTP devCode (test mode) is only exposed locally or when explicitly enabled — never on a deployed server by default.
const OTP_DEV_EXPOSE=process.env.DOORFAST_OTP_TEST_MODE==='1'||(!process.env.VERCEL&&process.env.NODE_ENV!=='production');
function safeEq(a,b){const x=Buffer.from(String(a==null?'':a)),y=Buffer.from(String(b==null?'':b));return x.length===y.length&&crypto.timingSafeEqual(x,y)}
function signToken(sess,ttlMs){const{pin,passHash,salt,password,...safe}=sess||{};const payload=Buffer.from(JSON.stringify({...safe,exp:Date.now()+(ttlMs||7*24*3600*1000)})).toString('base64url');
 const sig=crypto.createHmac('sha256',SECRET).update(payload).digest('base64url');return payload+'.'+sig}
function verifyToken(t){try{if(!t||String(t).length>4096)return null;const parts=String(t).split('.');if(parts.length!==2)return null;const [payload,sig]=parts;if(!payload||!sig)return null;
 const exp=crypto.createHmac('sha256',SECRET).update(payload).digest('base64url');
 if(sig.length!==exp.length||!crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(exp)))return null;
 const sess=JSON.parse(Buffer.from(payload,'base64url').toString());if(!sess||typeof sess.exp!=='number'||sess.exp<Date.now())return null;
 // PIN বদলালে পুরনো টোকেন বাতিল
 if(sess.role==='admin'&&sess.method==='pin')return null; // admin PIN login removed
 if(sess.role==='admin'&&sess.pv!=null&&sess.pv!==(data.adminPv||0))return null;
 if(sess.role==='admin'&&(!sess.jti||sess.sv==null||sess.sv!==(data.adminSv||0)||(data.adminRevoked||[]).includes(sess.jti)))return null;
 if(sess.role==='customer'){const u=(data.users||[]).find(x=>x.id===sess.id);if(!u||u.blocked||(sess.pv||0)!==(u.pv||0))return null}
 if(sess.role==='vendor'){const r=data.restaurants.find(x=>x.id===sess.id);if(!r||r.blocked||(sess.pin!=null&&String(sess.pin)!==String(r.pin))||(sess.pv!=null&&sess.pv!==(r.pv||0)))return null}
 if(sess.role==='rider'){const r=data.riders.find(x=>x.id===sess.id);if(!r||!r.active||r.blocked||(sess.pin!=null&&String(sess.pin)!==String(r.pin))||(sess.pv!=null&&sess.pv!==(r.pv||0)))return null}
 return sess}catch(e){return null}}
const ADMIN_SESSION_MS=12*3600*1000;
function adminEmail(){return String(data.adminEmail||'aloramolghor@gmail.com').toLowerCase()}
function maskEmail(e){const[a,b]=String(e||'').split('@');return a?a.slice(0,2)+'•••@'+(b||''):''}
function adminSess(method){return{role:'admin',name:'এডমিন',email:adminEmail(),method:method||'password',pv:data.adminPv||0,sv:data.adminSv||0,jti:crypto.randomBytes(16).toString('hex')}}
function adminLoginOut(method){const exp=Date.now()+ADMIN_SESSION_MS;return{ok:true,token:signToken(adminSess(method),ADMIN_SESSION_MS),role:'admin',name:'এডমিন',email:adminEmail(),phone:data.adminPhone||'',method:method||'password',expiresAt:new Date(exp).toISOString(),sessionHours:12,message:'স্বাগতম এডমিন 🎉'}}
function distKm(a,b,c,d){const R=6371,t=x=>x*Math.PI/180;const x=Math.sin(t(c-a)/2)**2+Math.cos(t(a))*Math.cos(t(c))*Math.sin(t(d-b)/2)**2;return 2*R*Math.asin(Math.sqrt(x))}
function cleanImage(v){v=String(v||'').trim();if(/^https?:\/\//.test(v))return v.slice(0,500);if(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v)&&v.length<450000)return v;return ''}
function zoneCheck(lat,lng){if(lat==null||lng==null||isNaN(lat)||isNaN(lng))return{ok:false,msg:'লোকেশন পাওয়া যায়নি। লোকেশন চালু করুন বা টেস্ট লোকেশন বেছে নিন।'};
 for(const z of data.zones){if(z.active&&distKm(+lat,+lng,z.lat,z.lng)<=z.radiusKm)return{ok:true,zone:z}}
 return{ok:false,msg:'দুঃখিত, আপনি আমাদের ডেলিভারি জোনের বাইরে আছেন। এই এলাকায় এখনো ডেলিভারি চালু হয়নি।'}}
// ---- Security headers / CORS / rate limiting ----
// Native apps (WebView file://) send Origin 'null' or no Origin; the website/admin are same-origin.
// Tokens travel in the x-token header (no cookies), so no credentialed CORS is ever granted.
function corsOrigin(req){const o=req&&req.headers&&req.headers.origin;if(!o)return null;
 if(o==='null'||o==='file://')return o;
 try{const ou=new URL(o);
  if(ou.host===(req.headers.host||''))return o;
  if(ou.protocol==='https:'&&ou.hostname==='doorfast-server.vercel.app')return o;
  if(['localhost','127.0.0.1','[::1]'].includes(ou.hostname))return o;
  const extra=(process.env.CORS_ALLOWED_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean);
  if(extra.includes(o))return o}catch(e){}
 return null}
const CSP="default-src 'self'; script-src 'self' 'unsafe-inline' https://unpkg.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' https://doorfast-server.vercel.app https://nominatim.openstreetmap.org; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";
function secHeaders(res,html){const req=res._dfReq||{};const h={
 'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'strict-origin-when-cross-origin',
 'Permissions-Policy':'geolocation=(self), camera=(), microphone=(), payment=(), usb=(), interest-cohort=()',
 'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Resource-Policy':html?'same-origin':'cross-origin',
 'Cache-Control':html?'no-cache':'no-store','Vary':'Origin'};
 if(html)h['Content-Security-Policy']=CSP;
 const proto=String((req.headers&&req.headers['x-forwarded-proto'])||'').split(',')[0].trim();
 if(proto==='https'||process.env.VERCEL)h['Strict-Transport-Security']='max-age=31536000; includeSubDomains';
 const o=corsOrigin(req);
 if(o){h['Access-Control-Allow-Origin']=o;h['Access-Control-Allow-Headers']='Content-Type,x-token';
  h['Access-Control-Allow-Methods']='GET,POST,PUT,DELETE,OPTIONS';h['Access-Control-Max-Age']='600'}
 if(res._dfRetry)h['Retry-After']=String(res._dfRetry);
 try{res.removeHeader('X-Powered-By')}catch(e){}
 return h}
const RL=new Map();
function clientIp(req){if(process.env.VERCEL||process.env.TRUST_PROXY==='1'){
  const x=String(req.headers['x-forwarded-for']||'').split(',')[0].trim();if(x)return x}
 return (req.socket&&req.socket.remoteAddress)||'unknown'}
const RL_RULES=[[/^\/api\/(auth\/login|login)$/,30,900],[/^\/api\/auth\/register$/,20,3600],
 [/^\/api\/otp\/(send|email\/send)$/,20,3600],[/^\/api\/otp\/(verify|email\/verify|firebase)$/,40,900],
 [/^\/api\/auth\/admin\/otp-(verify|resend)$/,20,900],[/^\/api\/auth\/change-password$/,20,900],
 [/^\/api\/push\/register$/,60,3600],[/^\/api\/voucher\/check$/,60,900],
 [/^\/api\/orders$/,60,3600],[/^\/api\/chat$/,120,900],[/^\/api\/order-location\/customer$/,120,900]];
function rateLimitRetry(req,p){const i=RL_RULES.findIndex(r=>r[0].test(p));if(i<0)return 0;
 const[,max,win]=RL_RULES[i],now=Date.now(),key=i+'|'+clientIp(req);
 let e=RL.get(key);if(!e||now-e.start>=win*1000){e={start:now,count:0};RL.set(key,e)}
 if(RL.size>10000){for(const[k,v]of RL)if(now-v.start>=3600000)RL.delete(k)}
 e.count++;return e.count>max?Math.max(1,Math.ceil((e.start+win*1000-now)/1000)):0}
function send(res,code,obj){const b=JSON.stringify(obj);
 res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Content-Length':Buffer.byteLength(b),...secHeaders(res,false)});res.end(b)}
const BODY_MAX=700000;
function body(req){return new Promise((resolve,reject)=>{const chunks=[];let n=0,done=false;
 const fail=(code,msg)=>{if(done)return;done=true;const e=new Error(msg);e.status=code;reject(e)};
 req.on('data',c=>{n+=c.length;
  if(n>BODY_MAX){chunks.length=0;if(n>BODY_MAX*8){fail(413,'তথ্য অনেক বড়');req.destroy()}return}
  chunks.push(c)});
 req.on('end',()=>{if(done)return;
  if(n>BODY_MAX)return fail(413,'তথ্য অনেক বড়');
  done=true;const s=Buffer.concat(chunks).toString('utf8');
  if(!s.trim())return resolve({});
  try{const v=JSON.parse(s);resolve(v&&typeof v==='object'?v:{})}
  catch(e){const er=new Error('ভুল তথ্য পাঠানো হয়েছে');er.status=400;reject(er)}});
 req.on('error',()=>fail(400,'ভুল তথ্য পাঠানো হয়েছে'))})}
function auth(req){const s=verifyToken(req.headers['x-token']);if(!s)return null;
 if(s.role==='customer'){const u=(data.users||[]).find(x=>x.id===s.id);if(u&&u.blocked)return null}
 if(s.role==='vendor'){const r=(data.restaurants||[]).find(x=>x.id===s.id);if(r&&r.blocked)return null}
 if(s.role==='rider'){const r=(data.riders||[]).find(x=>x.id===s.id);if(r&&(r.blocked||r.active===false))return null}
 return s}
const STATUS_BN={new:'নতুন অর্ডার',accepted:'Vendor গ্রহণ করেছে',preparing:'তৈরি হচ্ছে',ready:'তৈরি — রাইডারের অপেক্ষায়',rider_assigned:'রাইডার নিয়োগ হয়েছে',delivering:'ডেলিভারি চলছে',delivered:'পৌঁছে গেছে',rejected:'Vendor বাতিল করেছে',cancelled:'বাতিল'};
// DF-ONE-ORDER: এক রাইডারের একটাই চলমান ডেলিভারি — ডেলিভারি/বাতিল না হওয়া পর্যন্ত নতুন অর্ডার নয়।
// রাইডারের চলমান স্ট্যাটাস শুধু rider_assigned (গ্রহণ করেছে) ও delivering (পিকআপের পর);
// delivered/cancelled/rejected চলমান নয়, তাই তারপর আবার নতুন অফার যাবে।
const RIDER_ACTIVE_STATUSES=['new','accepted','preparing','ready','rider_assigned','delivering'];
// DF-BOTH-ACCEPT (Rafi): customer order -> Vendor AND Rider at same time; both must Accept.
const DISPATCH_STATUSES=['new','accepted','preparing','ready'];
function syncAcceptance(o){if(!o)return o;
 if(o.vendorAccepted==null)o.vendorAccepted=['accepted','preparing','ready','rider_assigned','delivering','delivered'].includes(o.status);
 if(o.riderAccepted==null)o.riderAccepted=!!o.riderId&&RIDER_ACTIVE_STATUSES.concat(['delivered']).includes(o.status);
 if(o.fulfillment==='pickup')o.riderAccepted=true;
 return o}
function bothAccepted(o){syncAcceptance(o);return !!o.vendorAccepted&&(o.fulfillment==='pickup'||!!o.riderAccepted)}
function activeRiderOrder(riderId,exceptOrderId){return (data.orders||[]).find(o=>o.riderId===riderId&&o.id!==exceptOrderId&&RIDER_ACTIVE_STATUSES.includes(o.status))||null}
function riderBusy(riderId,exceptOrderId){return !!activeRiderOrder(riderId,exceptOrderId)}
function freshLoc(riderId){const l=riderId&&data.riderLocations?data.riderLocations[riderId]:null;
 if(!l)return null;const age=Date.now()-new Date(l.updatedAt).getTime();
 return {...l,ageSeconds:Math.max(0,Math.round(age/1000)),fresh:age<5*60*1000}}
function freshCustomerLoc(o){const l=o&&o.customerLocation;if(!l)return null;
 const age=Date.now()-new Date(l.updatedAt).getTime();
 return {...l,ageSeconds:Math.max(0,Math.round(age/1000)),fresh:age<10*60*1000}}
function payMethod(o){return o.paymentMethod==='online'?'online':'cash'}
function payStatus(o){return payMethod(o)==='online'?'paid':'collect'}
function payLabel(o){return payMethod(o)==='online'?'অনলাইন পেমেন্ট':'ক্যাশ অন ডেলিভারি'}
function maskPhone(ph){const d=String(ph||'');return d.length>5?d.slice(0,3)+'•••••'+d.slice(-2):'•••••'}
// DF-STAGED-REVEAL (Rafi): রাইডার accept করার পর শুধু রেস্টুরেন্টের লোকেশন+নম্বর+চ্যাট;
// রেস্টুরেন্ট থেকে pickup (delivering) করার পর কাস্টমারের লোকেশন+নম্বর+চ্যাট।
// offer = accept-এর আগে, accepted = rider_assigned, picked = delivering/delivered।
// অন্য রোল (customer/vendor/admin) বা viewer ছাড়া payload আগের মতোই থাকে।
function riderStage(o,viewer){if(!viewer||viewer.role!=='rider')return null;
 if(!o.riderId||o.riderId!==viewer.id)return 'offer';
 if(o.status==='delivering'||o.status==='delivered')return 'picked';
 if(['new','accepted','preparing','ready','rider_assigned'].includes(o.status))return 'accepted';
 return 'offer'}
function pubOrder(o,viewer){syncAcceptance(o);ensureRiderCharge(o);const l=freshLoc(o.riderId),c=freshCustomerLoc(o);
 const _r=data.restaurants.find(x=>x.id===o.restaurantId);
 const stage=riderStage(o,viewer);
 const showRest=!stage||stage!=='offer'; // রেস্টুরেন্টের exact pin/ঠিকানা/নম্বর accept-এর পর
 const showCust=!stage||stage==='picked'; // কাস্টমারের exact ঠিকানা/pin/নম্বর pickup-এর পর
 const restArea=(_r&&_r.area)||o.zoneName||'';
 const custArea=(o.customer&&o.customer.area)||o.zoneName||'';
 // লুকানো অবস্থায় customer অবজেক্ট whitelist করে পাঠানো হয় (client-এর পাঠানো বাড়তি
 // field-এ exact ঠিকানা/coords থাকলেও যেন leak না হয়) — শুধু নাম ও এলাকা থাকে।
 // DF-VENDOR-TRACK (Rafi): vendor sees ONLY customer name; rider live location
 // only for own RUNNING order after rider accepted (riderId set). Delivered/
 // cancelled/before-accept: no rider location, no rider phone.
 const isVendor=!!viewer&&viewer.role==='vendor';
 const vendorRunning=isVendor&&!!o.riderId&&RIDER_ACTIVE_STATUSES.includes(o.status);
 const customer=isVendor?{name:(o.customer&&o.customer.name)||''}:showCust?o.customer:{name:(o.customer&&o.customer.name)||'',phone:'•••••',address:custArea,area:custArea,lat:null,lng:null,zoneId:o.zoneId||(o.customer&&o.customer.zoneId)||null};
 return{...o,customer,customerArea:custArea,restaurantArea:restArea,
  customerPhoneMasked:!!stage&&!showCust,restaurantPhoneMasked:!!stage&&!showRest,
  restaurantPhone:showRest?(_r?_r.phone||'':''):'•••••',
  riderPhone:(o.riderId&&stage!=='offer'&&(!isVendor||vendorRunning))?((data.riders.find(x=>x.id===o.riderId)||{}).phone||''):'' ,
  paymentMethod:payMethod(o),paymentStatus:payStatus(o),payment:payLabel(o),cashCollect:payMethod(o)==='cash'?o.total:0,riderChargeBase:riderFeeCfg().base,riderPerKm:riderFeeCfg().perKm,
  restaurantLat:showRest&&_r?_r.lat:null,restaurantLng:showRest&&_r?_r.lng:null,
  restaurantAddress:showRest?(_r?_r.address||'':''):restArea,
  riderStage:stage,restaurantRevealed:showRest,customerRevealed:showCust,
  chatVendorAllowed:!stage||stage!=='offer',chatCustomerAllowed:!stage||stage==='picked',
  statusBn:STATUS_BN[o.status]||o.status,riderLocation:(!isVendor||vendorRunning)&&(l&&l.fresh)?l:null,
  customerLocation:!isVendor&&showCust&&c&&c.fresh?c:null}}
function pubRest(r,full){const{pin,passHash,salt,pv,email,...x}=r;if(full)x.email=email||'';x.minOrder=x.minOrder||50;x.cuisine=x.cuisine||x.cat;x.ratingsCount=x.ratingsCount||(500+((r.id.charCodeAt(1)||1)*137)%1500);
 x.menu=(r.menu||[]).map((m,i)=>{const disc=m.discount!=null?m.discount:[20,15,0,25,10][i%5];return{...m,cat:m.cat||r.cat,desc:m.desc||'যত্ন করে তৈরি, গরম গরম পৌঁছে দেওয়া হয়।',discount:disc,oldPrice:m.oldPrice||(disc?Math.round(m.price*100/(100-disc)):null),popular:m.popular!=null?m.popular:i<2}});return x}

// ---- নোটিফিকেশন সিস্টেম ----
function notify(toRole,toId,title,body,orderId,toPhone){
 data.notifications=data.notifications||[];
 data.notifications.unshift({id:'n'+Date.now()+Math.floor(Math.random()*100000),toRole,toId:String(toId||''),toPhone:toPhone?normPhone(toPhone):null,title,body,orderId:orderId||null,read:false,createdAt:new Date().toISOString()});
 if(data.notifications.length>1000)data.notifications=data.notifications.slice(0,1000);
 try{pendingPush.push(sendPush(toRole,String(toId||''),toPhone,title,body,orderId).catch(e=>console.error('push',e.message)))}catch(e){}}
function notifyCustomer(o,title,body){notify('customer',o.customerId||normPhone(o.customer&&o.customer.phone),title,body,o.id,o.customer&&o.customer.phone)}
function notifyVendor(o,title,body){notify('vendor',o.restaurantId,title,body,o.id)}
function notifyAdmin(o,title,body){notify('admin','admin',title,body,o&&o.id)}
function notifyRider(o,riderId,title,body){notify('rider',riderId,title,body,o&&o.id)}
function orderBrief(o){return '#'+o.id+' • '+(o.restaurantName||'')+' • মোট ৳'+o.total+' • '+(payMethod(o)==='online'?'✅ Paid (অনলাইন)':'💵 Cash Collect ৳'+o.total)}
function notifyStatus(o){
 const st=o.status;
 if(st==='accepted'){syncAcceptance(o);notifyCustomer(o,'✅ রেস্টুরেন্ট অর্ডার গ্রহণ করেছে',orderBrief(o)+(bothAccepted(o)?' — রাইডারও গ্রহণ করেছেন, এখন খাবার তৈরি হবে।':' — এখন রাইডারের গ্রহণের অপেক্ষায়।'));if(o.riderId)notifyRider(o,o.riderId,'✅ রেস্টুরেন্টও গ্রহণ করেছে',orderBrief(o)+' — খাবার তৈরি হলে পিকআপ করুন।');else if(o.fulfillment!=='pickup')dispatchOrder(o)}
 else if(st==='preparing'){notifyCustomer(o,'👨‍🍳 খাবার তৈরি হচ্ছে',orderBrief(o)+' — আপনার খাবার তৈরি হচ্ছে।');if(o.fulfillment!=='pickup'&&!o.riderId)dispatchOrder(o)}
 else if(st==='ready'){notifyCustomer(o,'🍽️ খাবার তৈরি',orderBrief(o)+(o.fulfillment==='pickup'?' — খাবার তৈরি, রেস্টুরেন্ট থেকে সংগ্রহ করুন।':o.riderId?' — খাবার তৈরি, রাইডার পিকআপ করবেন।':' — খাবার তৈরি, রাইডারের অপেক্ষায়।'));if(o.fulfillment!=='pickup'){if(o.riderId){o.status='rider_assigned';o.history.push({status:'rider_assigned',at:new Date().toISOString()});notifyRider(o,o.riderId,'🍽️ খাবার তৈরি — পিকআপ করুন',orderBrief(o))}else dispatchOrder(o)}}
 else if(st==='rider_assigned'){notifyCustomer(o,'🛵 রাইডার নিয়োগ হয়েছে',orderBrief(o)+' — '+(o.riderName||'রাইডার')+' আপনার অর্ডার নিচ্ছেন।');
   notifyVendor(o,'🛵 রাইডার নিয়োগ হয়েছে',orderBrief(o)+' — '+(o.riderName||'রাইডার'));
   if(o.riderId)notifyRider(o,o.riderId,'🛵 ডেলিভারি আপনার জন্য',orderBrief(o))}
 else if(st==='delivering'){notifyCustomer(o,'🚀 ডেলিভারি চলছে',orderBrief(o)+' — রাইডার আপনার দিকে আসছেন। লাইভ লোকেশন দেখুন।');
   notifyVendor(o,'🚀 ডেলিভারি চলছে',orderBrief(o))}
 else if(st==='delivered'){notifyCustomer(o,'🎉 অর্ডার পৌঁছে গেছে',orderBrief(o)+' — ধন্যবাদ! আবার অর্ডার করুন।');
   notifyVendor(o,'🎉 অর্ডার পৌঁছে গেছে',orderBrief(o))}
 else if(st==='rejected'||st==='cancelled'){const t=st==='rejected'?'❌ অর্ডার বাতিল হয়েছে':'❌ অর্ডার বাতিল';
   notifyCustomer(o,t,orderBrief(o)+' — দুঃখিত, অর্ডারটি বাতিল হয়েছে।');
   notifyVendor(o,t,orderBrief(o));notifyAdmin(o,t,orderBrief(o));
   if(o.riderId)notifyRider(o,o.riderId,t,orderBrief(o))}}

function riderFeeCfg(){
 const b=+(data.settings&&data.settings.riderBaseFee),p=+(data.settings&&data.settings.riderPerKm);
 return{base:(isFinite(b)&&b>0)?b:30,perKm:(isFinite(p)&&p>=0)?p:10}}
function riderChargeCalc(o,riderId){
 const r=data.restaurants.find(x=>x.id===o.restaurantId);
 const loc=(data.riderLocations||{})[riderId];
 const num=(v,f)=>{const n=+v;return isFinite(n)?n:f};
 const restLat=num(r&&r.lat,21.3161654),restLng=num(r&&r.lng,39.2474133);
 const custLat=num(o.customer&&o.customer.lat,restLat),custLng=num(o.customer&&o.customer.lng,restLng);
 const toRest=(loc&&isFinite(+loc.lat)&&isFinite(+loc.lng))?distKm(+loc.lat,+loc.lng,restLat,restLng):0;
 const toCust=distKm(restLat,restLng,custLat,custLng);
 const{base,perKm}=riderFeeCfg();
 const totalKm=(isFinite(toRest)?toRest:0)+(isFinite(toCust)?toCust:0);
 /* DF-CHARGE: assigned/offered order charge is never 0 - base fee is the floor
    even when coords are missing or the customer delivery fee is free/0. */
 return{charge:Math.max(Math.round(base),Math.round(base+perKm*totalKm)),km:{toRestaurant:+toRest.toFixed(2),toCustomer:+toCust.toFixed(2),total:+totalKm.toFixed(2)},base,perKm}}
function ensureRiderCharge(o){
 if(!o||(!o.riderId&&!o.offerRiderId))return o;
 if(!(isFinite(+o.riderCharge)&&+o.riderCharge>0)){
  const cc=riderChargeCalc(o,o.riderId||o.offerRiderId);o.riderCharge=cc.charge;o.chargeKm=o.chargeKm||cc.km}
 return o}
// DF-ZONE-RULE (Rafi): রাইডার জোনের বাইরে গেলে অর্ডার ঢুকবে না।
// অফার শুধু ফ্রি Online রাইডারকে, যার live GPS তার assigned zone-এর ভেতরে
// (zone assign না থাকলে default জেদ্দা জোন)। GPS নেই/পুরনো হলে অফার নয়।
function riderZone(x){
 const assigned=x&&x.zoneId?data.zones.find(z=>z.id===x.zoneId&&z.active):null;
 return assigned||data.zones.find(z=>z.id==='z-jeddah'&&z.active)||data.zones.find(z=>z.active)||null}
function riderZoneState(x){
 const zone=riderZone(x);const loc=x?freshLoc(x.id):null;
 const hasGps=!!(loc&&loc.fresh&&isFinite(+loc.lat)&&isFinite(+loc.lng));
 const d=(hasGps&&zone)?distKm(+loc.lat,+loc.lng,zone.lat,zone.lng):null;
 return{zone,hasGps,inZone:!!(zone&&d!=null&&d<=zone.radiusKm),
  distanceKm:d==null?null:+d.toFixed(2)}}
function dispatchEligible(o,includeTried){
 o.offerTried=o.offerTried||[];
 return data.riders.filter(x=>{if(!(x.active&&!x.blocked&&x.online!==false&&(includeTried||!o.offerTried.includes(x.id))&&!riderBusy(x.id,o.id)))return false;
  const zs=riderZoneState(x);
  return zs.inZone&&(!o.zoneId||(zs.zone&&zs.zone.id===o.zoneId))})}
function dispatchCandidates(o,includeTried){
 const r=data.restaurants.find(x=>x.id===o.restaurantId);
 const restLat=r&&r.lat!=null?r.lat:21.3161654,restLng=r&&r.lng!=null?r.lng:39.2474133;
 return dispatchEligible(o,includeTried)
  .map(x=>{const loc=(data.riderLocations||{})[x.id];
    return{x,d:loc?distKm(loc.lat,loc.lng,restLat,restLng):999}})
  .sort((a,b)=>a.d-b.d)}
function dispatchOrder(o){
 if(!DISPATCH_STATUSES.includes(o.status)||o.riderId||o.fulfillment==='pickup')return false;
 let cands=dispatchCandidates(o,false);
 if(!cands.length&&dispatchEligible(o,true).length&&o.offerRetryAt&&Date.now()>=o.offerRetryAt){
   // সবাইকে একবার অফার হয়ে গেছে — cooldown শেষে আবার নতুন করে অফার চক্র
   o.offerTried=[];cands=dispatchCandidates(o,false)}
 if(!cands.length){o.offerRiderId=null;o.offerExpiresAt=null;o.pool=true;
   if(dispatchEligible(o,true).length&&!o.offerRetryAt)o.offerRetryAt=Date.now()+60000;
   if(!o.poolAlerted){o.poolAlerted=true;notifyAdmin(o,'⚠️ জোনের ভেতরে কোনো রাইডার নেই',orderBrief(o)+' — অর্ডার পুলে আছে। জোনের ভেতরে রাইডার Online হলেই আবার অফার যাবে।')}
   return false}
 const pick=cands[0].x;const cc=riderChargeCalc(o,pick.id);
 o.offerRiderId=pick.id;o.offerExpiresAt=Date.now()+30000;o.pool=false;o.poolAlerted=false;o.offerRetryAt=null;
 o.riderCharge=cc.charge;o.chargeKm=cc.km;
 notifyRider(o,pick.id,'🛵 নতুন ডেলিভারি অফার — ৩০ সেকেন্ড!',orderBrief(o)+' • আপনার চার্জ ৳'+cc.charge+' ('+cc.km.total+' km) — অ্যাপ খুলে গ্রহণ করুন।');
 return true}
function processDispatch(){
 // DF-DISPATCH-FIX: periodic re-offer — rider orders poll / Online হওয়া / location
 // ping / vendor poll থেকে ডাকা হয়; accepted/preparing/ready unassigned অর্ডার
 // কখনো আটকে থাকে না।
 let changed=false;
 for(const o of data.orders){
  if(DISPATCH_STATUSES.includes(o.status)&&!o.riderId&&o.fulfillment!=='pickup'){
   const offerRider=o.offerRiderId?data.riders.find(x=>x.id===o.offerRiderId):null;
   if(o.offerRiderId&&(!offerRider||offerRider.online===false||offerRider.blocked||offerRider.active===false||riderBusy(o.offerRiderId,o.id)||!riderZoneState(offerRider).inZone)){
     o.offerRiderId=null;o.offerExpiresAt=null;dispatchOrder(o);changed=true}
   else if(o.offerRiderId&&o.offerExpiresAt&&Date.now()>o.offerExpiresAt){
     o.offerTried=o.offerTried||[];if(!o.offerTried.includes(o.offerRiderId))o.offerTried.push(o.offerRiderId);
     o.offerRiderId=null;o.offerExpiresAt=null;dispatchOrder(o);changed=true}
   else if(!o.offerRiderId){
     const before=o.pool;if(dispatchOrder(o)||o.pool!==before)changed=true}}}
 return changed}
function notifMatcher(req,guestPhone){
 const sess=auth(req);
 if(sess){
   if(sess.role==='customer'){const u=(data.users||[]).find(x=>x.id===sess.id);const ph=u?normPhone(u.phone):'';
     return n=>n.toRole==='customer'&&(n.toId===sess.id||(ph&&n.toPhone===ph))}
   if(sess.role==='admin')return n=>n.toRole==='admin';
   return n=>n.toRole===sess.role&&n.toId===String(sess.id)}
 return null} // DF-SEC: notifications login-only, no phone-number bypass


// ---- FCM পুশ নোটিফিকেশন (অ্যাপ বন্ধ থাকলেও) ----
// FIREBASE_SERVICE_ACCOUNT_JSON env-এ service account JSON (পুরো JSON লেখা) দিতে হবে; না থাকলে পুশ বন্ধ, বাকি সব চলবে।
const FIREBASE_PROJECT_ID=process.env.FIREBASE_PROJECT_ID||'doorfast-6dc17';
let pendingPush=[],fcmAccess={token:null,exp:0},fcmSA=null,fcmSA_tried=false;
function firebaseSA(){if(fcmSA_tried)return fcmSA;fcmSA_tried=true;
 try{const raw=process.env.FIREBASE_SERVICE_ACCOUNT_JSON||'';if(raw)fcmSA=JSON.parse(raw)}catch(e){console.error('FIREBASE_SERVICE_ACCOUNT_JSON parse',e.message)}
 return fcmSA}
function b64url(x){return Buffer.from(x).toString('base64url')}
async function fcmToken(){
 const sa=firebaseSA();if(!sa||!sa.client_email||!sa.private_key)return null;
 if(fcmAccess.token&&fcmAccess.exp>Date.now()+60000)return fcmAccess.token;
 const now=Math.floor(Date.now()/1000);
 const head=b64url(JSON.stringify({alg:'RS256',typ:'JWT'}));
 const claim=b64url(JSON.stringify({iss:sa.client_email,scope:'https://www.googleapis.com/auth/firebase.messaging',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600}));
 const sig=crypto.sign('RSA-SHA256',Buffer.from(head+'.'+claim),sa.private_key).toString('base64url');
 const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
  body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:head+'.'+claim+'.'+sig})});
 const j=await r.json().catch(()=>({}));
 if(!r.ok||!j.access_token)throw new Error('FCM oauth '+(j.error||r.status));
 fcmAccess={token:j.access_token,exp:Date.now()+(j.expires_in||3600)*1000};return fcmAccess.token}
function pushTargets(toRole,toId,toPhone){
 const ph=toPhone?normPhoneIntl(toPhone):'';
 return (data.pushTokens||[]).filter(t=>t.role===toRole&&(String(t.toId||'')===String(toId||'')||(ph&&t.phone&&normPhoneIntl(t.phone)===ph)))}
async function sendPush(toRole,toId,toPhone,title,body,orderId){
 const targets=pushTargets(toRole,toId,toPhone);
 if(!targets.length)return{sent:0,reason:'no-tokens'};
 const at=await fcmToken();if(!at)return{sent:0,reason:'no-service-account'};
 const pid=(firebaseSA()&&firebaseSA().project_id)||FIREBASE_PROJECT_ID;
 let sent=0;const dead=[];
 await Promise.all(targets.map(async t=>{
  try{const r=await fetch('https://fcm.googleapis.com/v1/projects/'+pid+'/messages:send',{method:'POST',
    headers:{Authorization:'Bearer '+at,'Content-Type':'application/json'},
    body:JSON.stringify({message:{token:t.token,
      notification:{title:String(title||'DoorFast'),body:String(body||'')},
      data:{orderId:String(orderId||''),role:String(toRole||'')},
      android:{priority:'HIGH',notification:{channel_id:'doorfast_orders',sound:'default',default_vibrate_timings:true}}}})});
   if(r.ok){sent++;return}
   const j=await r.json().catch(()=>({}));const code=((j.error&&j.error.details)||[]).map(d=>d.errorCode).join(',')+' '+(j.error&&j.error.status||'');
   if(r.status===404||/UNREGISTERED|INVALID_ARGUMENT/.test(code))dead.push(t.token);
   else console.error('FCM send',r.status,code);
  }catch(e){console.error('FCM send',e.message)}}));
 if(dead.length)data.pushTokens=(data.pushTokens||[]).filter(t=>!dead.includes(t.token));
 return{sent,pruned:dead.length}}
// ---- Firebase Phone Auth ID token যাচাই ----
let fbKeys={keys:null,exp:0};
async function firebasePublicKeys(){
 if(fbKeys.keys&&fbKeys.exp>Date.now())return fbKeys.keys;
 const r=await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');
 if(!r.ok)throw new Error('Firebase keys '+r.status);
 const keys=await r.json();
 const cc=r.headers.get('cache-control')||'';const m=cc.match(/max-age=(\d+)/);
 fbKeys={keys,exp:Date.now()+(m?+m[1]*1000:3600000)};return keys}
async function verifyFirebaseIdToken(idToken){
 const parts=String(idToken||'').split('.');if(parts.length!==3)throw new Error('ভুল টোকেন');
 const head=JSON.parse(Buffer.from(parts[0],'base64url').toString());
 const claim=JSON.parse(Buffer.from(parts[1],'base64url').toString());
 if(head.alg!=='RS256'||!head.kid)throw new Error('ভুল টোকেন');
 const keys=await firebasePublicKeys();const cert=keys[head.kid];
 if(!cert)throw new Error('ভুল টোকেন');
 const ok=crypto.verify('RSA-SHA256',Buffer.from(parts[0]+'.'+parts[1]),cert,Buffer.from(parts[2],'base64url'));
 if(!ok)throw new Error('টোকেন যাচাই ব্যর্থ');
 const now=Math.floor(Date.now()/1000);
 if(claim.aud!==FIREBASE_PROJECT_ID)throw new Error('ভুল প্রজেক্টের টোকেন');
 if(claim.iss!=='https://securetoken.google.com/'+FIREBASE_PROJECT_ID)throw new Error('ভুল টোকেন উৎস');
 if(!claim.exp||claim.exp<now||!claim.iat||claim.iat>now+300)throw new Error('টোকেনের সময় শেষ');
 if(!claim.phone_number)throw new Error('টোকেনে মোবাইল নম্বর নেই');
 return claim}
function loginByPhone(role,phone,name,address){
 const now=Date.now();
 if(role==='customer'){
  data.users=data.users||[];let u=data.users.find(x=>phoneEq(x.phone,phone));let isNew=false;
  if(u&&u.blocked)return{code:403,obj:{ok:false,message:'আপনার অ্যাকাউন্ট বন্ধ করা হয়েছে। এডমিনের সাথে যোগাযোগ করুন।'}};
  if(!u){const nm=String(name||'').trim();
   if(!nm)return{code:200,obj:{ok:true,needName:true,message:'নতুন অ্যাকাউন্টের জন্য আপনার নাম দিন, তারপর আবার যাচাই করুন।'}};
   u={id:'u'+now,name:nm,phone,address:address||'',pv:0,createdAt:new Date().toISOString(),otpOnly:true};
   data.users.push(u);isNew=true}
  return{code:200,obj:{ok:true,token:signToken(custSess(u)),user:pubUser(u),isNew,
   message:isNew?'অ্যাকাউন্ট তৈরি হয়েছে 🎉 স্বাগতম '+u.name:'স্বাগতম '+u.name+' 🎉'}}}
 if(role==='vendor'){const r=data.restaurants.find(x=>phoneEq(x.phone,phone));
  if(r&&r.blocked)return{code:403,obj:{ok:false,message:'এই Vendor অ্যাকাউন্ট বন্ধ করা হয়েছে। এডমিনের সাথে যোগাযোগ করুন।'}};
  if(!r)return{code:404,obj:{ok:false,message:'এই মোবাইলে কোনো Vendor অ্যাকাউন্ট নেই। এডমিনের কাছে নম্বরটি যোগ করুন।'}};
  return{code:200,obj:{ok:true,token:signToken({role:'vendor',id:r.id,name:r.name,pv:r.pv||0}),role:'vendor',id:r.id,name:r.name,phone:r.phone,message:'স্বাগতম '+r.name+' 🎉'}}}
 const r=data.riders.find(x=>phoneEq(x.phone,phone));
 if(r&&(r.blocked||!r.active))return{code:403,obj:{ok:false,message:'এই রাইডার অ্যাকাউন্ট বন্ধ করা হয়েছে। এডমিনের সাথে যোগাযোগ করুন।'}};
 if(!r)return{code:404,obj:{ok:false,message:'এই মোবাইলে কোনো রাইডার অ্যাকাউন্ট নেই। এডমিনের কাছে নম্বরটি যোগ করুন।'}};
 return{code:200,obj:{ok:true,token:signToken({role:'rider',id:r.id,name:r.name,pv:r.pv||0}),role:'rider',id:r.id,name:r.name,phone:r.phone,message:'স্বাগতম '+r.name+' 🎉'}}}

// ---- অ্যাকাউন্ট সিস্টেম ----
function normPhone(v){let x=String(v||'').replace(/[^0-9]/g,'');if(x.startsWith('880'))x='0'+x.slice(3);return x}
function validPhone(v){return /^01[3-9][0-9]{8}$/.test(normPhone(v))}
function hashPass(pass,salt){salt=salt||crypto.randomBytes(16).toString('hex');return{salt,hash:crypto.scryptSync(String(pass).slice(0,256),salt,32).toString('hex')}}
function checkPass(ent,pass,fallback){if(ent&&ent.passHash&&ent.salt){try{return crypto.timingSafeEqual(Buffer.from(hashPass(pass,ent.salt).hash),Buffer.from(ent.passHash))}catch(e){return false}}return fallback!=null&&String(pass).length<=256&&safeEq(pass,fallback)}
function setPass(ent,pass){const h=hashPass(pass);ent.salt=h.salt;ent.passHash=h.hash;ent.pv=(ent.pv||0)+1}
function pubUser(u){return{id:u.id,name:u.name,phone:u.phone||'',email:u.email||'',address:u.address||'',blocked:!!u.blocked,role:'customer'}}
function custSess(u){return{role:'customer',id:u.id,name:u.name,phone:u.phone||'',email:u.email||'',pv:u.pv||0}}

// ---- Email (Gmail) OTP — ফ্রি: Resend free অথবা SMTP (যেমন Gmail App Password) ----
const RESEND_API_KEY=process.env.RESEND_API_KEY||'';
const EMAIL_FROM=process.env.EMAIL_FROM||'DoorFast <onboarding@resend.dev>';
const SMTP_HOST=process.env.SMTP_HOST||'',SMTP_PORT=+(process.env.SMTP_PORT||587),SMTP_USER=process.env.SMTP_USER||'',SMTP_PASS=process.env.SMTP_PASS||'';
const EMAIL_CONFIGURED=!!(RESEND_API_KEY||(SMTP_HOST&&SMTP_USER&&SMTP_PASS));
const EMAIL_OTP_TEST_MODE=!EMAIL_CONFIGURED;
function normEmail(v){return String(v||'').trim().toLowerCase()}
function validEmail(v){return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normEmail(v))}
async function sendEmailResend(to,subject,text){
 const ctl=new AbortController();const timer=setTimeout(()=>ctl.abort(),15000);
 try{const r=await fetch('https://api.resend.com/emails',{method:'POST',signal:ctl.signal,
   headers:{Authorization:'Bearer '+RESEND_API_KEY,'Content-Type':'application/json'},
   body:JSON.stringify({from:EMAIL_FROM,to:[to],subject,text})});
  if(!r.ok)await r.text().catch(()=>{});throw new Error('Resend '+r.status);
 }finally{clearTimeout(timer)}}
function sendEmailSmtp(to,subject,text){
 return new Promise((resolve,reject)=>{
  const net=require('net'),tls=require('tls');
  const from=(SMTP_USER.match(/[^\s<>]+@[^\s<>]+/)||[SMTP_USER])[0];
  const msg=['From: DoorFast <'+from+'>','To: '+to,'Subject: =?UTF-8?B?'+Buffer.from(subject).toString('base64')+'?=',
   'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',
   Buffer.from(text).toString('base64'),''].join('\r\n');
  let sock,buf='',step=0,done=false;
  const fail=e=>{if(!done){done=true;try{sock&&sock.destroy()}catch(_){}reject(e)}};
  const timer=setTimeout(()=>fail(new Error('SMTP timeout')),20000);
  const sendLine=l=>sock.write(l+'\r\n');
  const steps=[
   ()=>sendLine('EHLO doorfast'),
   ()=>{if(SMTP_PORT===465){step++;steps[step]()}else sendLine('STARTTLS')},
   ()=>{ // upgrade to TLS
     const plain=sock;sock=tls.connect({socket:plain,servername:SMTP_HOST},()=>{buf='';sendLine('EHLO doorfast')});
     sock.on('data',onData);sock.on('error',fail)},
   ()=>sendLine('AUTH LOGIN'),
   ()=>sendLine(Buffer.from(SMTP_USER).toString('base64')),
   ()=>sendLine(Buffer.from(SMTP_PASS).toString('base64')),
   ()=>sendLine('MAIL FROM:<'+from+'>'),
   ()=>sendLine('RCPT TO:<'+to+'>'),
   ()=>sendLine('DATA'),
   ()=>sock.write(msg+'\r\n.\r\n'),
   ()=>{sendLine('QUIT');done=true;clearTimeout(timer);resolve()}];
  function onData(d){buf+=d.toString();
   const lines=buf.split('\r\n');buf=lines.pop();
   for(const line of lines){if(!/^\d{3}[ ]/.test(line))continue;
    const code=+line.slice(0,3);
    if(code>=400)return fail(new Error('SMTP error '+code));
    if(step<steps.length){const fn=steps[step++];try{fn()}catch(e){return fail(e)}}}}
  if(SMTP_PORT===465){sock=tls.connect({host:SMTP_HOST,port:465,servername:SMTP_HOST});}
  else{sock=net.connect({host:SMTP_HOST,port:SMTP_PORT});}
  sock.on('data',onData);sock.on('error',fail);sock.setTimeout(20000,()=>fail(new Error('SMTP timeout')));})}
async function sendOtpEmail(to,code){
 const subject='DoorFast OTP কোড: '+code;
 const text='আসসালামু আলাইকুম,\n\nআপনার DoorFast লগইন OTP কোড: '+code+'\n\nকোডটি ৫ মিনিটের মধ্যে ব্যবহার করুন। কারো সাথে শেয়ার করবেন না।\n\n— DoorFast';
 if(RESEND_API_KEY)return sendEmailResend(to,subject,text);
 return sendEmailSmtp(to,subject,text)}
function loginByEmail(role,email,name,address,phone){
 const now=Date.now();email=normEmail(email);
 if(role==='customer'){
  data.users=data.users||[];let u=data.users.find(x=>normEmail(x.email)===email);let isNew=false;
  if(u&&u.blocked)return{code:403,obj:{ok:false,message:'আপনার অ্যাকাউন্ট বন্ধ করা হয়েছে। এডমিনের সাথে যোগাযোগ করুন।'}};
  if(!u){const nm=String(name||'').trim();
   if(!nm)return{code:200,obj:{ok:true,needName:true,message:'নতুন অ্যাকাউন্টের জন্য আপনার নাম দিন, তারপর আবার যাচাই করুন।'}};
   u={id:'u'+now,name:nm,email,phone:validOtpPhone(phone||'')?normPhoneIntl(phone):'',address:address||'',pv:0,createdAt:new Date().toISOString(),otpOnly:true};
   data.users.push(u);isNew=true}
  return{code:200,obj:{ok:true,token:signToken(custSess(u)),user:pubUser(u),isNew,
   message:isNew?'অ্যাকাউন্ট তৈরি হয়েছে 🎉 স্বাগতম '+u.name:'স্বাগতম '+u.name+' 🎉'}}}
 if(role==='admin'){if(email!==adminEmail())return{code:403,obj:{ok:false,message:'শুধু এডমিন Gmail-এ OTP যাবে। সঠিক এডমিন Gmail দিন।'}};
  return{code:200,obj:adminLoginOut('gmail-otp')}}
 if(role==='vendor'){const r=data.restaurants.find(x=>x.email&&normEmail(x.email)===email);
  if(r&&r.blocked)return{code:403,obj:{ok:false,message:'এই Vendor অ্যাকাউন্ট বন্ধ করা হয়েছে। এডমিনের সাথে যোগাযোগ করুন।'}};
  if(!r)return{code:404,obj:{ok:false,message:'এই Gmail-এ কোনো Vendor অ্যাকাউন্ট নেই। এডমিন প্যানেল থেকে Vendor-এর Gmail যোগ করুন।'}};
  return{code:200,obj:{ok:true,token:signToken({role:'vendor',id:r.id,name:r.name,pv:r.pv||0}),role:'vendor',id:r.id,name:r.name,phone:r.phone,email:r.email,message:'স্বাগতম '+r.name+' 🎉'}}}
 const r=data.riders.find(x=>x.email&&normEmail(x.email)===email);
 if(r&&(r.blocked||!r.active))return{code:403,obj:{ok:false,message:'এই রাইডার অ্যাকাউন্ট বন্ধ করা হয়েছে। এডমিনের সাথে যোগাযোগ করুন।'}};
 if(!r)return{code:404,obj:{ok:false,message:'এই Gmail-এ কোনো রাইডার অ্যাকাউন্ট নেই। এডমিন প্যানেল থেকে রাইডারের Gmail যোগ করুন।'}};
 return{code:200,obj:{ok:true,token:signToken({role:'rider',id:r.id,name:r.name,pv:r.pv||0}),role:'rider',id:r.id,name:r.name,phone:r.phone,email:r.email,message:'স্বাগতম '+r.name+' 🎉'}}}

// ---- OTP সিস্টেম ----
const SMS_API_URL=process.env.SMS_API_URL||'',SMS_API_KEY=process.env.SMS_API_KEY||'',SMS_SENDER_ID=process.env.SMS_SENDER_ID||'';
const OTP_TEST_MODE=!(SMS_API_URL&&SMS_API_KEY);
function normPhoneIntl(v){let x=String(v||'').replace(/[^0-9]/g,'');
 if(x.startsWith('8801'))x='0'+x.slice(3);
 else if(x.startsWith('9665'))x='0'+x.slice(3);
 else if(/^5[0-9]{8}$/.test(x))x='0'+x;
 return x}
function validOtpPhone(v){const x=normPhoneIntl(v);return /^01[3-9][0-9]{8}$/.test(x)||/^05[0-9]{8}$/.test(x)}
function phoneEq(a,b){return !!a&&!!b&&normPhoneIntl(a)===normPhoneIntl(b)}
function otpHash(salt,phone,code){return crypto.createHmac('sha256',SECRET).update(salt+':'+phone+':'+code).digest('hex')}
async function sendSms(phone,code){
 const message='DoorFast OTP কোড: '+code+' (৫ মিনিটের মধ্যে ব্যবহার করুন। কারো সাথে শেয়ার করবেন না।)';
 const ctl=new AbortController();const timer=setTimeout(()=>ctl.abort(),15000);
 try{const r=await fetch(SMS_API_URL,{method:'POST',signal:ctl.signal,
   headers:{'Content-Type':'application/json','Authorization':'Bearer '+SMS_API_KEY,'x-api-key':SMS_API_KEY},
   body:JSON.stringify({to:phone,phone,message,text:message,code,sender:SMS_SENDER_ID||undefined,senderId:SMS_SENDER_ID||undefined})});
  if(!r.ok)throw new Error('SMS provider '+r.status);
 }finally{clearTimeout(timer)}}

async function issueAdminOtp(prev){
 const email=adminEmail(),now=Date.now();data.otps=data.otps||[];
 data.otps=data.otps.filter(o=>now-o.createdAt<60*60*1000);
 const old=prev||data.otps.find(o=>o.email===email&&o.role==='admin2');
 const sends=old?(old.sends||[]).filter(t=>now-t<60*60*1000):[];
 if(old&&now-old.lastSentAt<60*1000&&prev)
   return{code:429,obj:{ok:false,retryAfter:Math.ceil((60*1000-(now-old.lastSentAt))/1000),message:'আবার কোড পাঠাতে '+Math.ceil((60*1000-(now-old.lastSentAt))/1000)+' সেকেন্ড অপেক্ষা করুন'}};
 if(sends.length>=5)return{code:429,obj:{ok:false,message:'এই Gmail-এ অনেকবার কোড পাঠানো হয়েছে। ১ ঘণ্টা পরে আবার চেষ্টা করুন।'}};
 const code=String(crypto.randomInt(0,1000000)).padStart(6,'0');
 const salt=crypto.randomBytes(16).toString('hex');
 const rec={id:'aotp'+now+Math.floor(Math.random()*100000),email,role:'admin2',salt,codeHash:otpHash(salt,email,code),
   attempts:0,createdAt:now,lastSentAt:now,expiresAt:now+5*60*1000,sends:[...sends,now]};
 data.otps=data.otps.filter(o=>!(o.email===email&&o.role==='admin2'));data.otps.push(rec);
 if(!EMAIL_OTP_TEST_MODE){try{await sendOtpEmail(email,code)}catch(e){console.error('Admin OTP send',e.message);
   data.otps=data.otps.filter(o=>o.id!==rec.id);await save();
   return{code:502,obj:{ok:false,message:'Gmail-এ OTP পাঠানো যায়নি। একটু পরে আবার চেষ্টা করুন।'}}}}
 await save();
 return{code:200,obj:{ok:true,otpRequired:true,step:2,challengeId:rec.id,emailMasked:maskEmail(email),
   expiresIn:300,resendIn:60,testMode:EMAIL_OTP_TEST_MODE,...(EMAIL_OTP_TEST_MODE&&OTP_DEV_EXPOSE?{devCode:code}:{}),
   message:EMAIL_OTP_TEST_MODE?'🧪 টেস্ট মোড: OTP কোডটি এখানেই দেখানো হচ্ছে।':'📧 আপনার Gmail-এ OTP পাঠানো হয়েছে। ইনবক্স (না পেলে Spam) দেখুন।'}};
}
const handler=async(req,res)=>{
 res._dfReq=req;
 if(String(req.url||'').length>8192)return send(res,414,{ok:false,message:'ঠিকানা অনেক বড়'});
 const u=new URL(req.url,'http://x'); const p=u.searchParams.get('__path')?('/'+u.searchParams.get('__path')):u.pathname;
 if(req.method==='OPTIONS')return send(res,200,{ok:true});
 const rlRetry=req.method==='POST'?rateLimitRetry(req,p):0;
 if(rlRetry){res._dfRetry=rlRetry;return send(res,429,{ok:false,retryAfter:rlRetry,message:'অনেকবার চেষ্টা করা হয়েছে। '+rlRetry+' সেকেন্ড পরে আবার চেষ্টা করুন।'})}
 try{
  if(p.startsWith('/api/'))await loadData();
  if(p==='/'||p==='/admin'){const f=path.join(__dirname,p==='/admin'?'admin.html':'website.html');const html=fs.readFileSync(f);res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':html.length,...secHeaders(res,true)});return res.end(req.method==='HEAD'?undefined:html)}
  if(p==='/api/health')return send(res,200,{ok:true,app:'DoorFast',time:new Date().toISOString(),persistence:KV_LOAD_FAILED?'degraded':'ok'});
  if(p==='/api/zones')return send(res,200,{zones:data.zones});
  if(p==='/api/zone-check'&&req.method==='POST'){const b=await body(req);
    if(b.source==='test'){const tz=data.zones.find(x=>x.active&&x.id===b.zoneId)||data.zones.find(x=>x.active);if(tz){b.lat=tz.lat;b.lng=tz.lng}}
    const z=zoneCheck(b.lat,b.lng);return send(res,z.ok?200:403,{ok:z.ok,zone:z.zone||null,message:z.ok?('আপনি '+z.zone.name+' জোনের ভেতরে আছেন ✅'):z.msg})}
  if(p==='/api/home')return send(res,200,{banners:(data.banners||[]).filter(b=>b.active!==false),vouchers:feat('vouchers')?(data.vouchers||[]).filter(v=>v.active!==false).map(({code,desc,min})=>({code,desc,min})):[],restaurants:data.restaurants.filter(r=>!r.blocked).map(r=>pubRest(r)),zones:data.zones,design:designCfg(),control:controlCfg()});
  if(p==='/api/voucher/check'&&req.method==='POST'){if(!feat('vouchers'))return send(res,403,{ok:false,message:'ভাউচার এখন বন্ধ আছে'});const b=await body(req);const sess=auth(req);const sub=Math.max(0,+b.subtotal||0);const r=data.restaurants.find(x=>x.id===b.restaurantId);const fee=b.fulfillment==='pickup'?0:(r?r.fee:40);
    const vc=voucherCalc(b.code,sub,fee,b.phone,sess&&sess.role==='customer'?sess.id:null);if(vc.err)return send(res,400,{ok:false,message:vc.err});
    return send(res,200,{ok:true,code:vc.voucher.code,desc:vc.voucher.desc,discount:vc.discount,freeDel:vc.freeDel,message:'ভাউচার যোগ হয়েছে ✅'})}
  if(p==='/api/restaurants')return send(res,200,{restaurants:data.restaurants.filter(r=>!r.blocked).map(r=>pubRest(r))});
  if(p==='/api/vendors')return send(res,200,{vendors:data.restaurants.filter(r=>!r.blocked).map(r=>({id:r.id,name:r.name,open:r.open}))});
  if(p==='/api/riders')return send(res,200,{riders:data.riders.filter(r=>r.active&&!r.blocked).map(r=>({id:r.id,name:r.name,active:r.active}))});

  if(p==='/api/auth/register'&&req.method==='POST'){const b=await body(req);
    const phone=normPhoneIntl(b.phone);
    if(!b.name||!String(b.name).trim())return send(res,400,{ok:false,message:'আপনার নাম দিন'});
    const regEmail0=normEmail(b.email)||(String(b.phone||'').includes('@')?normEmail(b.phone):'');const regPhone=String(b.phone||'').includes('@')?'':phone;
    if(!regPhone&&!regEmail0)return send(res,400,{ok:false,message:'মোবাইল নম্বর অথবা ইমেইল দিন'});
    if(regPhone&&!validOtpPhone(regPhone))return send(res,400,{ok:false,message:'সঠিক মোবাইল নম্বর দিন (যেমন 01712345678 বা 05xxxxxxxx)'});
    if(!b.password||String(b.password).length<4)return send(res,400,{ok:false,message:'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের দিন'});
    data.users=data.users||[];
    if(regPhone&&data.users.some(u=>phoneEq(u.phone,regPhone)))return send(res,409,{ok:false,message:'এই মোবাইল নম্বরে আগেই অ্যাকাউন্ট আছে। লগইন করুন।'});
    const regEmail=regEmail0;if(regEmail&&!validEmail(regEmail))return send(res,400,{ok:false,message:'সঠিক Gmail/ইমেইল ঠিকানা দিন'});
    if(regEmail&&data.users.some(u=>normEmail(u.email)===regEmail))return send(res,409,{ok:false,message:'এই Gmail-এ আগেই অ্যাকাউন্ট আছে। লগইন করুন।'});
    const u={id:'u'+Date.now(),name:String(b.name).trim(),phone:regPhone,email:regEmail,address:b.address||'',pv:0,createdAt:new Date().toISOString()};
    setPass(u,b.password);u.pv=0;data.users.push(u);await save();
    return send(res,201,{ok:true,token:signToken(custSess(u)),user:pubUser(u),message:'অ্যাকাউন্ট তৈরি হয়েছে 🎉'})}
  if(p==='/api/auth/login'&&req.method==='POST'){const b=await body(req);const role=b.role||'customer';const idf=String(b.identifier||b.phone||b.email||b.username||'').trim();const pass=b.password;
    if(!pass)return send(res,400,{ok:false,message:'পাসওয়ার্ড দিন'});
    if(role==='customer'){const u=(data.users||[]).find(x=>idf.includes('@')?normEmail(x.email)===normEmail(idf):phoneEq(x.phone,idf));
      if(u&&u.blocked)return send(res,403,{ok:false,message:'আপনার অ্যাকাউন্ট বন্ধ করা হয়েছে। এডমিনের সাথে যোগাযোগ করুন।'});
      if(!u||!checkPass(u,pass,null))return send(res,401,{ok:false,message:'মোবাইল নম্বর/ইমেইল বা পাসওয়ার্ড ভুল হয়েছে'});
      return send(res,200,{ok:true,token:signToken(custSess(u)),user:pubUser(u)})}
    if(role==='vendor'){const r=data.restaurants.find(x=>phoneEq(x.phone,idf)||x.id===idf||(idf.includes('@')&&normEmail(x.email)===normEmail(idf)));
      if(r&&r.blocked)return send(res,403,{ok:false,message:'এই Vendor অ্যাকাউন্ট বন্ধ করা হয়েছে। এডমিনের সাথে যোগাযোগ করুন।'});
      if(!r||!checkPass(r,pass,r.pin))return send(res,401,{ok:false,message:'মোবাইল নম্বর/ইমেইল বা পাসওয়ার্ড ভুল হয়েছে'});
      return send(res,200,{ok:true,token:signToken({role:'vendor',id:r.id,name:r.name,pv:r.pv||0}),role:'vendor',id:r.id,name:r.name,phone:r.phone,email:r.email||''})}
    if(role==='rider'){const r=data.riders.find(x=>phoneEq(x.phone,idf)||x.id===idf||(idf.includes('@')&&normEmail(x.email)===normEmail(idf)));
      if(r&&(r.blocked||!r.active))return send(res,403,{ok:false,message:'এই রাইডার অ্যাকাউন্ট বন্ধ করা হয়েছে। এডমিনের সাথে যোগাযোগ করুন।'});
      if(!r||!checkPass(r,pass,r.pin))return send(res,401,{ok:false,message:'মোবাইল নম্বর/ইমেইল বা পাসওয়ার্ড ভুল হয়েছে'});
      return send(res,200,{ok:true,token:signToken({role:'rider',id:r.id,name:r.name,pv:r.pv||0}),role:'rider',id:r.id,name:r.name,phone:r.phone})}
    if(role==='admin'){const ent={passHash:data.adminPassHash,salt:data.adminSalt};
      const idOk=idf.toLowerCase()===String(data.adminUser||'admin').toLowerCase()||normEmail(idf)===adminEmail()||(!!data.adminPhone&&phoneEq(data.adminPhone,idf));if(!idOk||!checkPass(ent,pass,data.adminPin))return send(res,401,{ok:false,message:'User ID/মোবাইল নম্বর/ইমেইল বা পাসওয়ার্ড ভুল হয়েছে'});
      return send(res,200,adminLoginOut('password'))}
    return send(res,400,{ok:false,message:'ভুল অ্যাকাউন্ট ধরন'})}
  if(p==='/api/auth/me'){const s=auth(req);if(!s)return send(res,401,{ok:false,message:'লগইন করুন'});
    if(s.role==='customer'){const u=data.users.find(x=>x.id===s.id);return send(res,200,{ok:true,user:pubUser(u)})}
    return send(res,200,{ok:true,user:{role:s.role,id:s.id||null,name:s.name||'এডমিন',email:s.role==='admin'?adminEmail():(s.email||''),method:s.method||null,expiresAt:s.exp?new Date(s.exp).toISOString():null}})}
  if(p==='/api/auth/profile'&&req.method==='POST'){const s=auth(req);if(!s||s.role!=='customer')return send(res,401,{ok:false,message:'লগইন করুন'});
    const b=await body(req);const u=data.users.find(x=>x.id===s.id);
    if(b.name)u.name=String(b.name).trim();if(b.address!=null)u.address=b.address;
    if(b.email!=null&&normEmail(b.email)!==normEmail(u.email)){const em=normEmail(b.email);if(em&&!validEmail(em))return send(res,400,{ok:false,message:'সঠিক Gmail/ইমেইল ঠিকানা দিন'});if(em&&data.users.some(x=>x.id!==u.id&&normEmail(x.email)===em))return send(res,409,{ok:false,message:'এই ইমেইলে আগেই অ্যাকাউন্ট আছে'});u.email=em}
    if(b.phone!=null&&!phoneEq(u.phone,b.phone)){const ph=normPhoneIntl(b.phone);if(ph&&!validOtpPhone(ph))return send(res,400,{ok:false,message:'সঠিক মোবাইল নম্বর দিন'});if(ph&&data.users.some(x=>x.id!==u.id&&phoneEq(x.phone,ph)))return send(res,409,{ok:false,message:'এই মোবাইলে আগেই অ্যাকাউন্ট আছে'});u.phone=ph}
    await save();
    return send(res,200,{ok:true,user:pubUser(u),message:'প্রোফাইল সেভ হয়েছে ✅'})}
  if(p==='/api/auth/change-password'&&req.method==='POST'){const s=auth(req);if(!s)return send(res,401,{ok:false,message:'লগইন করুন'});
    const b=await body(req);if(!b.newPassword||String(b.newPassword).length<4)return send(res,400,{ok:false,message:'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের দিন'});
    let ent,fallback;
    if(s.role==='customer'){ent=data.users.find(x=>x.id===s.id)}
    if(s.role==='vendor'){ent=data.restaurants.find(x=>x.id===s.id);fallback=ent&&ent.pin}
    if(s.role==='rider'){ent=data.riders.find(x=>x.id===s.id);fallback=ent&&ent.pin}
    if(s.role==='admin'){ent={passHash:data.adminPassHash,salt:data.adminSalt};fallback=data.adminPin}
    if(!ent||!checkPass(ent,b.oldPassword,fallback))return send(res,401,{ok:false,message:'পুরনো পাসওয়ার্ড ভুল হয়েছে'});
    if(s.role==='admin'){const h=hashPass(b.newPassword);data.adminSalt=h.salt;data.adminPassHash=h.hash;data.adminPv=(data.adminPv||0)+1;
      data.adminSv=(data.adminSv||0)+1;data.adminPin=crypto.randomBytes(8).toString('hex');await save();return send(res,200,{...adminLoginOut(s.method||'password'),message:'পাসওয়ার্ড বদল হয়েছে ✅'})}
    setPass(ent,b.newPassword);if(s.role==='vendor'||s.role==='rider')ent.pin=crypto.randomBytes(8).toString('hex');await save();
    const sess=s.role==='customer'?custSess(ent):{role:s.role,id:ent.id,name:ent.name,pv:ent.pv};
    return send(res,200,{ok:true,token:signToken(sess),message:'পাসওয়ার্ড বদল হয়েছে ✅'})}
  if(p==='/api/my/orders'){const s=auth(req);if(!s||s.role!=='customer')return send(res,401,{ok:false,message:'লগইন করুন'});
    const u=data.users.find(x=>x.id===s.id);
    return send(res,200,{orders:data.orders.filter(o=>o.customerId===s.id||normPhone(o.customer&&o.customer.phone)===normPhone(u.phone)).map(o=>pubOrder(o))})}


  if(p==='/api/auth/admin/otp-verify'&&req.method==='POST'){const b=await body(req);
    const code=String(b.code||'').replace(/[^0-9]/g,'');
    if(code.length!==6)return send(res,400,{ok:false,message:'৬ সংখ্যার OTP কোডটি দিন'});
    data.otps=data.otps||[];const now=Date.now();
    const rec=data.otps.find(o=>o.id===String(b.challengeId||'')&&o.role==='admin2');
    if(!rec)return send(res,400,{ok:false,message:'OTP পাওয়া যায়নি। আবার Gmail OTP পাঠান।'});
    if(now>rec.expiresAt){data.otps=data.otps.filter(o=>o.id!==rec.id);await save();
      return send(res,400,{ok:false,expired:true,message:'OTP কোডের সময় শেষ হয়ে গেছে। আবার কোড পাঠান।'})}
    if(rec.attempts>=5){data.otps=data.otps.filter(o=>o.id!==rec.id);await save();
      return send(res,429,{ok:false,message:'অনেকবার ভুল কোড দেওয়া হয়েছে। আবার লগইন করুন।'})}
    const given=otpHash(rec.salt,rec.email,code);
    const match=given.length===rec.codeHash.length&&crypto.timingSafeEqual(Buffer.from(given),Buffer.from(rec.codeHash));
    if(!match){rec.attempts=(rec.attempts||0)+1;const left=Math.max(0,5-rec.attempts);
      if(left===0)data.otps=data.otps.filter(o=>o.id!==rec.id);
      await save();
      return send(res,401,{ok:false,attemptsLeft:left,message:left>0?('OTP কোড ভুল হয়েছে। আর '+left+' বার চেষ্টা করা যাবে।'):'অনেকবার ভুল কোড দেওয়া হয়েছে। আবার লগইন করুন।'})}
    data.otps=data.otps.filter(o=>o.id!==rec.id);await save();
    return send(res,200,adminLoginOut('gmail-otp'))}
  if(p==='/api/auth/admin/otp-resend'&&req.method==='POST'){const b=await body(req);
    data.otps=data.otps||[];
    const rec=data.otps.find(o=>o.id===String(b.challengeId||'')&&o.role==='admin2');
    if(!rec)return send(res,400,{ok:false,message:'OTP পাওয়া যায়নি। আবার Gmail OTP পাঠান।'});
    const out=await issueAdminOtp(rec);return send(res,out.code,out.obj)}
  if(p==='/api/otp/status')return send(res,200,{ok:true,emailOtp:true,mobileOtp:!OTP_TEST_MODE,smsConfigured:!OTP_TEST_MODE,smsTestMode:OTP_TEST_MODE,adminEmailMasked:maskEmail(adminEmail()),emailConfigured:EMAIL_CONFIGURED});

  if(p==='/api/otp/email/send'&&req.method==='POST'){const b=await body(req);
    const role=['customer','vendor','rider','admin'].includes(b.role)?b.role:'customer';
    const email=normEmail(b.email)||(role==='admin'?adminEmail():'');
    if(!validEmail(email))return send(res,400,{ok:false,message:'সঠিক Gmail/ইমেইল ঠিকানা দিন (যেমন name@gmail.com)'});
    if(role==='admin'){if(email!==adminEmail())return send(res,403,{ok:false,message:'শুধু এডমিন Gmail-এ OTP যাবে। সঠিক এডমিন Gmail দিন।'});
      const out=await issueAdminOtp();return send(res,out.code,out.obj)}
    if(EMAIL_OTP_TEST_MODE&&!OTP_DEV_EXPOSE)return send(res,503,{ok:false,emailConfigured:false,message:'Gmail OTP সার্ভিস এখনো চালু হয়নি। মোবাইল নম্বর ও পাসওয়ার্ড দিয়ে লগইন করুন।'});
    if(role==='vendor'&&data.restaurants.some(x=>x.blocked&&x.email&&normEmail(x.email)===email))return send(res,403,{ok:false,message:'এই Vendor অ্যাকাউন্ট বন্ধ করা হয়েছে। এডমিনের সাথে যোগাযোগ করুন।'});
    if(role==='vendor'&&!data.restaurants.some(x=>x.email&&normEmail(x.email)===email))
      return send(res,404,{ok:false,message:'এই Gmail-এ কোনো Vendor অ্যাকাউন্ট নেই। এডমিন প্যানেল থেকে Vendor-এর Gmail যোগ করুন।'});
    if(role==='rider'&&data.riders.some(x=>(x.blocked||!x.active)&&x.email&&normEmail(x.email)===email))return send(res,403,{ok:false,message:'এই রাইডার অ্যাকাউন্ট বন্ধ করা হয়েছে। এডমিনের সাথে যোগাযোগ করুন।'});
    if(role==='rider'&&!data.riders.some(x=>x.active&&x.email&&normEmail(x.email)===email))
      return send(res,404,{ok:false,message:'এই Gmail-এ কোনো রাইডার অ্যাকাউন্ট নেই। এডমিন প্যানেল থেকে রাইডারের Gmail যোগ করুন।'});
    data.otps=data.otps||[];const now=Date.now();
    data.otps=data.otps.filter(o=>now-o.createdAt<60*60*1000);
    const prev=data.otps.find(o=>o.email===email&&o.role===role);
    const sends=prev?(prev.sends||[]).filter(t=>now-t<60*60*1000):[];
    if(prev&&now-prev.lastSentAt<60*1000)
      return send(res,429,{ok:false,retryAfter:Math.ceil((60*1000-(now-prev.lastSentAt))/1000),
        message:'আবার কোড পাঠাতে '+Math.ceil((60*1000-(now-prev.lastSentAt))/1000)+' সেকেন্ড অপেক্ষা করুন'});
    if(sends.length>=5)return send(res,429,{ok:false,message:'এই Gmail-এ অনেকবার কোড পাঠানো হয়েছে। ১ ঘণ্টা পরে আবার চেষ্টা করুন।'});
    const code=String(crypto.randomInt(0,1000000)).padStart(6,'0');
    const salt=crypto.randomBytes(16).toString('hex');
    const rec={id:'eotp'+now+Math.floor(Math.random()*100000),email,role,salt,codeHash:otpHash(salt,email,code),
      attempts:0,createdAt:now,lastSentAt:now,expiresAt:now+5*60*1000,sends:[...sends,now]};
    data.otps=data.otps.filter(o=>!(o.email===email&&o.role===role));data.otps.push(rec);
    if(!EMAIL_OTP_TEST_MODE){try{await sendOtpEmail(email,code)}catch(e){console.error('Email OTP send',e.message);
      data.otps=data.otps.filter(o=>o.id!==rec.id);await save();
      return send(res,502,{ok:false,message:'Gmail-এ OTP পাঠানো যায়নি। একটু পরে আবার চেষ্টা করুন।'})}}
    await save();
    const exists=role==='customer'?(data.users||[]).some(u=>normEmail(u.email)===email):true;
    return send(res,200,{ok:true,testMode:EMAIL_OTP_TEST_MODE,emailConfigured:EMAIL_CONFIGURED,expiresIn:300,resendIn:60,isNew:role==='customer'&&!exists,
      ...(EMAIL_OTP_TEST_MODE&&OTP_DEV_EXPOSE?{devCode:code}:{}),
      message:EMAIL_OTP_TEST_MODE?'🧪 টেস্ট মোড: ইমেইল সার্ভিস যোগ করা হয়নি, OTP কোডটি এখানেই দেখানো হচ্ছে।':'📧 আপনার Gmail-এ OTP পাঠানো হয়েছে। ইনবক্স (না পেলে Spam) দেখুন।',...(role==='admin'?{emailMasked:maskEmail(email)}:{})})}
  if(p==='/api/otp/email/verify'&&req.method==='POST'){const b=await body(req);
    const role=['customer','vendor','rider','admin'].includes(b.role)?b.role:'customer';
    if(role==='admin')return send(res,403,{ok:false,message:'আগে User ID ও পাসওয়ার্ড দিন, তারপর OTP যাচাই করুন।'});
    const email=normEmail(b.email),code=String(b.code||'').replace(/[^0-9]/g,'');
    if(!validEmail(email))return send(res,400,{ok:false,message:'সঠিক Gmail/ইমেইল ঠিকানা দিন'});
    if(code.length!==6)return send(res,400,{ok:false,message:'৬ সংখ্যার OTP কোডটি দিন'});
    data.otps=data.otps||[];const now=Date.now();
    const rec=data.otps.find(o=>o.email===email&&o.role===role);
    if(!rec)return send(res,400,{ok:false,message:'OTP পাওয়া যায়নি। আবার কোড পাঠান।'});
    if(now>rec.expiresAt){data.otps=data.otps.filter(o=>o.id!==rec.id);await save();
      return send(res,400,{ok:false,expired:true,message:'OTP কোডের সময় শেষ হয়ে গেছে। আবার কোড পাঠান।'})}
    if(rec.attempts>=5){data.otps=data.otps.filter(o=>o.id!==rec.id);await save();
      return send(res,429,{ok:false,message:'অনেকবার ভুল কোড দেওয়া হয়েছে। আবার নতুন কোড পাঠান।'})}
    const given=otpHash(rec.salt,email,code);
    const match=given.length===rec.codeHash.length&&crypto.timingSafeEqual(Buffer.from(given),Buffer.from(rec.codeHash));
    if(!match){rec.attempts=(rec.attempts||0)+1;const left=Math.max(0,5-rec.attempts);
      if(left===0)data.otps=data.otps.filter(o=>o.id!==rec.id);
      await save();
      return send(res,401,{ok:false,attemptsLeft:left,message:left>0?('OTP কোড ভুল হয়েছে। আর '+left+' বার চেষ্টা করা যাবে।'):'অনেকবার ভুল কোড দেওয়া হয়েছে। আবার নতুন কোড পাঠান।'})}
    const out=loginByEmail(role,email,b.name,b.address,b.phone);
    if(out.obj.needName)return send(res,out.code,out.obj);
    data.otps=data.otps.filter(o=>o.id!==rec.id);
    if(out.obj.ok)await save();else await save();
    return send(res,out.code,out.obj)}
  if(p==='/api/otp/send'&&req.method==='POST'){const b=await body(req);
    const role=['customer','vendor','rider'].includes(b.role)?b.role:'customer';
    const phone=normPhoneIntl(b.phone);
    if(!validOtpPhone(phone))return send(res,400,{ok:false,message:'সঠিক মোবাইল নম্বর দিন (যেমন 01712345678 বা 05xxxxxxxx)'});
    if(OTP_TEST_MODE&&!OTP_DEV_EXPOSE)return send(res,503,{ok:false,smsConfigured:false,message:'মোবাইল SMS OTP এখনো চালু হয়নি (SMS সার্ভিস ফ্রি নয়)। এখন Gmail OTP দিয়ে লগইন করুন।'});
    if(role==='vendor'&&data.restaurants.some(x=>x.blocked&&phoneEq(x.phone,phone)))return send(res,403,{ok:false,message:'এই Vendor অ্যাকাউন্ট বন্ধ করা হয়েছে।'});
    if(role==='vendor'&&!data.restaurants.some(x=>phoneEq(x.phone,phone)))
      return send(res,404,{ok:false,message:'এই মোবাইলে কোনো Vendor অ্যাকাউন্ট নেই। এডমিনের কাছে নম্বরটি যোগ করুন।'});
    if(role==='rider'&&data.riders.some(x=>(x.blocked||!x.active)&&phoneEq(x.phone,phone)))return send(res,403,{ok:false,message:'এই রাইডার অ্যাকাউন্ট বন্ধ করা হয়েছে।'});
    if(role==='rider'&&!data.riders.some(x=>x.active&&phoneEq(x.phone,phone)))
      return send(res,404,{ok:false,message:'এই মোবাইলে কোনো রাইডার অ্যাকাউন্ট নেই। এডমিনের কাছে নম্বরটি যোগ করুন।'});
    data.otps=data.otps||[];const now=Date.now();
    data.otps=data.otps.filter(o=>now-o.createdAt<60*60*1000);
    const prev=data.otps.find(o=>o.phone===phone&&o.role===role);
    const sends=prev?(prev.sends||[]).filter(t=>now-t<60*60*1000):[];
    if(prev&&now-prev.lastSentAt<60*1000)
      return send(res,429,{ok:false,retryAfter:Math.ceil((60*1000-(now-prev.lastSentAt))/1000),
        message:'আবার কোড পাঠাতে '+Math.ceil((60*1000-(now-prev.lastSentAt))/1000)+' সেকেন্ড অপেক্ষা করুন'});
    if(sends.length>=5)return send(res,429,{ok:false,message:'এই নম্বরে অনেকবার কোড পাঠানো হয়েছে। ১ ঘণ্টা পরে আবার চেষ্টা করুন।'});
    const code=String(crypto.randomInt(0,1000000)).padStart(6,'0');
    const salt=crypto.randomBytes(16).toString('hex');
    const rec={id:'otp'+now+Math.floor(Math.random()*100000),phone,role,salt,codeHash:otpHash(salt,phone,code),
      attempts:0,createdAt:now,lastSentAt:now,expiresAt:now+5*60*1000,sends:[...sends,now]};
    data.otps=data.otps.filter(o=>!(o.phone===phone&&o.role===role));data.otps.push(rec);
    if(!OTP_TEST_MODE){try{await sendSms(phone,code)}catch(e){console.error('SMS send',(e&&e.message)||'error');
      data.otps=data.otps.filter(o=>o.id!==rec.id);await save();
      return send(res,502,{ok:false,message:'SMS পাঠানো যায়নি। একটু পরে আবার চেষ্টা করুন।'})}}
    await save();
    const exists=role==='customer'?(data.users||[]).some(u=>phoneEq(u.phone,phone)):true;
    return send(res,200,{ok:true,testMode:OTP_TEST_MODE,expiresIn:300,resendIn:60,isNew:role==='customer'&&!exists,
      ...(OTP_TEST_MODE&&OTP_DEV_EXPOSE?{devCode:code}:{}),
      message:OTP_TEST_MODE?'টেস্ট মোড: OTP কোডটি এখানেই দেখানো হচ্ছে।':'আপনার মোবাইলে SMS-এ OTP কোড পাঠানো হয়েছে 📱'})}
  if(p==='/api/otp/verify'&&req.method==='POST'){const b=await body(req);
    const role=['customer','vendor','rider'].includes(b.role)?b.role:'customer';
    const phone=normPhoneIntl(b.phone),code=String(b.code||'').replace(/[^0-9]/g,'');
    if(!validOtpPhone(phone))return send(res,400,{ok:false,message:'সঠিক মোবাইল নম্বর দিন'});
    if(code.length!==6)return send(res,400,{ok:false,message:'৬ সংখ্যার OTP কোডটি দিন'});
    data.otps=data.otps||[];const now=Date.now();
    const rec=data.otps.find(o=>o.phone===phone&&o.role===role);
    if(!rec)return send(res,400,{ok:false,message:'OTP পাওয়া যায়নি। আবার কোড পাঠান।'});
    if(now>rec.expiresAt){data.otps=data.otps.filter(o=>o.id!==rec.id);await save();
      return send(res,400,{ok:false,expired:true,message:'OTP কোডের সময় শেষ হয়ে গেছে। আবার কোড পাঠান।'})}
    if(rec.attempts>=5){data.otps=data.otps.filter(o=>o.id!==rec.id);await save();
      return send(res,429,{ok:false,message:'অনেকবার ভুল কোড দেওয়া হয়েছে। আবার নতুন কোড পাঠান।'})}
    const given=otpHash(rec.salt,phone,code);
    const match=given.length===rec.codeHash.length&&crypto.timingSafeEqual(Buffer.from(given),Buffer.from(rec.codeHash));
    if(!match){rec.attempts=(rec.attempts||0)+1;const left=Math.max(0,5-rec.attempts);
      if(left===0)data.otps=data.otps.filter(o=>o.id!==rec.id);
      await save();
      return send(res,401,{ok:false,attemptsLeft:left,message:left>0?('OTP কোড ভুল হয়েছে। আর '+left+' বার চেষ্টা করা যাবে।'):'অনেকবার ভুল কোড দেওয়া হয়েছে। আবার নতুন কোড পাঠান।'})}
    if(role==='customer'){
      data.users=data.users||[];let u=data.users.find(x=>phoneEq(x.phone,phone));let isNew=false;
      if(u&&u.blocked)return send(res,403,{ok:false,message:'আপনার অ্যাকাউন্ট বন্ধ করা হয়েছে। এডমিনের সাথে যোগাযোগ করুন।'});
      if(!u){const name=String(b.name||'').trim();
        if(!name)return send(res,200,{ok:true,needName:true,message:'নতুন অ্যাকাউন্টের জন্য আপনার নাম দিন, তারপর আবার যাচাই করুন।'});
        u={id:'u'+now,name,phone,address:b.address||'',pv:0,createdAt:new Date().toISOString(),otpOnly:true};
        data.users.push(u);isNew=true}
      data.otps=data.otps.filter(o=>o.id!==rec.id);await save();
      return send(res,200,{ok:true,token:signToken(custSess(u)),user:pubUser(u),isNew,
        message:isNew?'অ্যাকাউন্ট তৈরি হয়েছে 🎉 স্বাগতম '+u.name:'স্বাগতম '+u.name+' 🎉'})}
    if(role==='vendor'){const r=data.restaurants.find(x=>phoneEq(x.phone,phone));
      if(r&&r.blocked)return send(res,403,{ok:false,message:'এই Vendor অ্যাকাউন্ট বন্ধ করা হয়েছে।'});
      if(!r)return send(res,404,{ok:false,message:'এই মোবাইলে কোনো Vendor অ্যাকাউন্ট নেই।'});
      data.otps=data.otps.filter(o=>o.id!==rec.id);await save();
      return send(res,200,{ok:true,token:signToken({role:'vendor',id:r.id,name:r.name,pv:r.pv||0}),role:'vendor',id:r.id,name:r.name,phone:r.phone,message:'স্বাগতম '+r.name+' 🎉'})}
    const r=data.riders.find(x=>phoneEq(x.phone,phone));
    if(r&&(r.blocked||!r.active))return send(res,403,{ok:false,message:'এই রাইডার অ্যাকাউন্ট বন্ধ করা হয়েছে।'});
    if(!r)return send(res,404,{ok:false,message:'এই মোবাইলে কোনো রাইডার অ্যাকাউন্ট নেই।'});
    data.otps=data.otps.filter(o=>o.id!==rec.id);await save();
    return send(res,200,{ok:true,token:signToken({role:'rider',id:r.id,name:r.name,pv:r.pv||0}),role:'rider',id:r.id,name:r.name,phone:r.phone,message:'স্বাগতম '+r.name+' 🎉'})}

  if(p==='/api/push/register'&&req.method==='POST'){const b=await body(req);
    const token=String(b.token||'').trim();
    if(token.length<20||token.length>4096)return send(res,400,{ok:false,message:'ভুল পুশ টোকেন'});
    const sess=auth(req);let role,toId='',phone='';
    if(sess){role=sess.role;
      if(role==='customer'){const u=(data.users||[]).find(x=>x.id===sess.id);toId=sess.id;phone=u?u.phone:''}
      else if(role==='vendor'){const r=data.restaurants.find(x=>x.id===sess.id);toId=sess.id;phone=r?r.phone:''}
      else if(role==='rider'){const r=data.riders.find(x=>x.id===sess.id);toId=sess.id;phone=r?r.phone:''}
      else if(role==='admin'){toId='admin'}
      else return send(res,400,{ok:false,message:'ভুল অ্যাকাউন্ট ধরন'})}
    else return send(res,401,{ok:false,message:'আগে লগইন করুন'}); // DF-SEC: push token login-only
    data.pushTokens=(data.pushTokens||[]).filter(t=>t.token!==token);
    data.pushTokens.unshift({token,role,toId:String(toId||''),phone:phone?normPhoneIntl(phone):'',updatedAt:new Date().toISOString()});
    if(data.pushTokens.length>5000)data.pushTokens=data.pushTokens.slice(0,5000);
    await save();return send(res,200,{ok:true,pushConfigured:!!firebaseSA(),message:'🔔 পুশ নোটিফিকেশন চালু হয়েছে'})}
  if(p==='/api/otp/firebase'&&req.method==='POST'){const b=await body(req);
    const role=['customer','vendor','rider'].includes(b.role)?b.role:'customer';
    let claim;
    try{claim=await verifyFirebaseIdToken(b.idToken)}
    catch(e){return send(res,401,{ok:false,message:'SMS যাচাই ব্যর্থ। আবার চেষ্টা করুন।'})}
    const phone=normPhoneIntl(claim.phone_number);
    if(!validOtpPhone(phone))return send(res,400,{ok:false,message:'এই মোবাইল নম্বর দিয়ে লগইন করা যাবে না'});
    const out=loginByPhone(role,phone,b.name,b.address);
    if(out.obj.ok&&!out.obj.needName)await save();
    return send(res,out.code,out.obj)}
  if(p==='/api/login'&&req.method==='POST'){const b=await body(req);let sess=null;
    if(b.role==='admin')return send(res,403,{ok:false,message:'এডমিন PIN লগইন বন্ধ। Gmail OTP অথবা পাসওয়ার্ড দিয়ে লগইন করুন।'});
    if(b.role==='vendor'){const r=data.restaurants.find(x=>x.id===b.id);if(r&&r.blocked)return send(res,403,{ok:false,message:'এই Vendor অ্যাকাউন্ট বন্ধ করা হয়েছে।'});if(r&&safeEq(b.pin,r.pin))sess={role:'vendor',id:r.id,name:r.name,pv:r.pv||0}}
    if(b.role==='rider'){const r=data.riders.find(x=>x.id===b.id);if(r&&(r.blocked||!r.active))return send(res,403,{ok:false,message:'এই রাইডার অ্যাকাউন্ট বন্ধ করা হয়েছে।'});if(r&&safeEq(b.pin,r.pin))sess={role:'rider',id:r.id,name:r.name,pv:r.pv||0}}
    if(!sess)return send(res,401,{ok:false,message:'PIN ভুল হয়েছে'});
    const t=signToken(sess);const {pv,...pub}=sess;return send(res,200,{ok:true,token:t,...pub})}
  if(p==='/api/orders'&&req.method==='POST'){const b=await body(req);
    const sess=auth(req);const acct=sess&&sess.role==='customer'?(data.users||[]).find(x=>x.id===sess.id):null;
    if(acct){b.customer=b.customer||{};b.customer.name=b.customer.name||acct.name;b.customer.phone=b.customer.phone||acct.phone;b.customer.address=b.customer.address||acct.address}
    
    // টেস্ট মোড: বেছে নেওয়া জোনের কেন্দ্রই অর্ডারের লোকেশন (আসল GPS যেখানেই থাকুক)
    if(b.customer&&b.customer.locationSource==='test'){const tz=data.zones.find(x=>x.active&&x.id===b.customer.zoneId)||data.zones.find(x=>x.active);if(tz){b.customer.lat=tz.lat;b.customer.lng=tz.lng;b.customer.zoneId=tz.id}}
    const z=zoneCheck(b.customer&&b.customer.lat,b.customer&&b.customer.lng);
    if(!z.ok)return send(res,403,{ok:false,message:z.msg});
    const r=data.restaurants.find(x=>x.id===b.restaurantId);
    if(!r)return send(res,404,{ok:false,message:'রেস্টুরেন্ট পাওয়া যায়নি'});
    if(!r.open)return send(res,400,{ok:false,message:'রেস্টুরেন্ট এখন বন্ধ আছে'});
    if(!b.customer.name||!b.customer.phone||!b.customer.address)return send(res,400,{ok:false,message:'নাম, মোবাইল ও ঠিকানা দিন'});
    const items=[];let sub=0;
    for(const it of (Array.isArray(b.items)?b.items.slice(0,100):[])){const m=r.menu.find(x=>x.id===it.id);const q=Math.min(20,Math.max(0,parseInt(it.qty)||0));if(m&&m.available&&q>0){items.push({id:m.id,name:m.name,price:m.price,qty:q});sub+=m.price*q}}
    if(!items.length)return send(res,400,{ok:false,message:'এই খাবারগুলো এখন পাওয়া যাচ্ছে না। মেনু আবার লোড করে অর্ডার করুন।'});
    const fulfillment=b.fulfillment==='pickup'?'pickup':'delivery';
     const _ctl=controlCfg();
     if(_ctl.maintenance.on)return send(res,503,{ok:false,message:_ctl.maintenance.message||'রক্ষণাবেক্ষণের জন্য সাময়িক বন্ধ আছে'});
     if(acct&&acct.blocked)return send(res,403,{ok:false,message:'আপনার অ্যাকাউন্ট বন্ধ করা হয়েছে'});
     if(r.blocked)return send(res,403,{ok:false,message:'এই রেস্টুরেন্ট এখন বন্ধ আছে'});
     if(fulfillment==='pickup'&&!feat('pickup'))return send(res,403,{ok:false,message:'পিক-আপ এখন বন্ধ আছে'});
     if(r.cat==='গ্রোসারি'&&!feat('grocery'))return send(res,403,{ok:false,message:'গ্রোসারি এখন বন্ধ আছে'});
     if(b.paymentMethod==='online'&&!feat('onlinePayment'))return send(res,403,{ok:false,message:'অনলাইন পেমেন্ট এখন বন্ধ আছে, ক্যাশে অর্ডার করুন'});
     if(b.voucherCode&&!feat('vouchers'))return send(res,403,{ok:false,message:'ভাউচার এখন বন্ধ আছে'});
     if(_ctl.fees.minOrder&&sub<_ctl.fees.minOrder)return send(res,400,{ok:false,message:'কমপক্ষে ৳'+_ctl.fees.minOrder+' অর্ডার করতে হবে'});
    let fee=fulfillment==='pickup'?0:(sub>=300&&r.id==='r2'?0:r.fee);let discount=0,voucherCode=null;
    if(b.voucherCode){const vc=voucherCalc(b.voucherCode,sub,fee,b.customer.phone,acct?acct.id:null);if(vc.err)return send(res,400,{ok:false,message:vc.err});discount=vc.discount;if(vc.freeDel)fee=0;voucherCode=vc.voucher.code}
    const platformFee=_ctl.fees.platformFee,vat=Math.round((sub-discount)*_ctl.fees.vatPercent/100);
    const paymentMethod=b.paymentMethod==='online'?'online':'cash';
    const o={customerId:acct?acct.id:null,id:'DF'+Date.now().toString().slice(-6)+Math.floor(Math.random()*90+10),restaurantId:r.id,restaurantName:r.name,customer:b.customer,items,subtotal:sub,deliveryFee:fee,discount,platformFee,vat,voucherCode,fulfillment,cutlery:!!b.cutlery,total:Math.max(0,sub-discount+fee+platformFee+vat),paymentMethod,paymentStatus:paymentMethod==='online'?'paid':'collect',payment:paymentMethod==='online'?'অনলাইন পেমেন্ট':'ক্যাশ অন ডেলিভারি',paidAt:paymentMethod==='online'?new Date().toISOString():null,status:'new',vendorAccepted:false,riderAccepted:false,vendorAcceptedAt:null,riderAcceptedAt:null,riderId:null,riderName:null,zoneId:z.zone.id,zoneName:z.zone.name,createdAt:new Date().toISOString(),history:[{status:'new',at:new Date().toISOString()}]};
    data.orders.unshift(o);notifyVendor(o,'🔔 নতুন অর্ডার এসেছে — গ্রহণ করুন',orderBrief(o)+' • '+(o.customer.name||''));notifyAdmin(o,'🔔 নতুন অর্ডার',orderBrief(o));notifyCustomer(o,'🎉 অর্ডার সফল হয়েছে',orderBrief(o)+' — রেস্টুরেন্ট ও রাইডার দুজনের গ্রহণের অপেক্ষায়।');if(o.fulfillment!=='pickup')dispatchOrder(o);await save();return send(res,201,{ok:true,order:pubOrder(o),message:'অর্ডার সফল হয়েছে 🎉'})}
  if(p==='/api/orders'&&req.method==='GET'){const phone=u.searchParams.get('phone'),id=u.searchParams.get('id');
    const sess=auth(req);if(!sess)return send(res,401,{ok:false,message:'অর্ডার দেখতে লগইন করুন'}); // DF-SEC: no unauthenticated order dump
    let list=data.orders;
    if(sess.role==='customer'){const u2=(data.users||[]).find(x=>x.id===sess.id);
      list=list.filter(o=>o.customerId===sess.id||(u2&&u2.phone&&phoneEq(o.customer&&o.customer.phone,u2.phone)))}
    else if(sess.role==='vendor')list=list.filter(o=>o.restaurantId===sess.id);
    else if(sess.role==='rider')list=list.filter(o=>o.riderId===sess.id);
    else if(sess.role!=='admin')return send(res,403,{ok:false,message:'অনুমতি নেই'});
    if(id)list=list.filter(o=>o.id===id);if(phone)list=list.filter(o=>phoneEq(o.customer&&o.customer.phone,phone));
    return send(res,200,{orders:list.slice(0,100).map(o=>pubOrder(o,sess))})}
  if(p==='/api/order-location/customer'&&req.method==='POST'){if(!feat('liveLocation'))return send(res,403,{ok:false,message:'লাইভ লোকেশন এখন বন্ধ আছে'});const b=await body(req);
    const o=data.orders.find(x=>x.id===b.orderId);
    if(!o)return send(res,404,{ok:false,message:'অর্ডার পাওয়া যায়নি'});
    const sess=auth(req);const acct=sess&&sess.role==='customer'?(data.users||[]).find(x=>x.id===sess.id):null;
    if(!acct||!(o.customerId===sess.id||(acct.phone&&phoneEq(o.customer&&o.customer.phone,acct.phone))))
      return send(res,403,{ok:false,message:'লাইভ লোকেশন দিতে নিজের অ্যাকাউন্টে লগইন করুন।'}); // DF-SEC
    if(b.stop){o.customerLocation=null;await save();return send(res,200,{ok:true,message:'লাইভ লোকেশন বন্ধ করা হয়েছে'})}
    if(['delivered','cancelled','rejected'].includes(o.status))
      return send(res,400,{ok:false,message:'অর্ডার শেষ হয়ে গেছে, লাইভ লোকেশন আর লাগবে না।'});
    const lat=+b.lat,lng=+b.lng;
    if(isNaN(lat)||isNaN(lng)||lat<-90||lat>90||lng<-180||lng>180)return send(res,400,{ok:false,message:'সঠিক লোকেশন পাওয়া যায়নি'});
    o.customerLocation={lat,lng,updatedAt:new Date().toISOString()};await save();
    return send(res,200,{ok:true,customerLocation:freshCustomerLoc(o),message:'আপনার লাইভ লোকেশন রাইডার দেখতে পাচ্ছে 📍'})}
  if((p==='/api/order-location'||/^\/api\/orders\/[^/]+\/location$/.test(p))&&req.method==='GET'){
    const sess=auth(req);if(!sess)return send(res,401,{ok:false,location:null,message:'লাইভ লোকেশন দেখতে লগইন করুন'}); // DF-SEC
    const id=u.searchParams.get('id')||decodeURIComponent(p.split('/')[3]||'');
    const o=data.orders.find(x=>x.id===id);
    if(!o)return send(res,404,{ok:false,location:null,message:'অর্ডার পাওয়া যায়নি'});
    const acct=sess&&sess.role==='customer'?(data.users||[]).find(x=>x.id===sess.id):null;
    // DF-VENDOR-TRACK: vendor rider-location only own running assigned order
    const vendorOk=sess.role==='vendor'&&o.restaurantId===sess.id&&!!o.riderId&&RIDER_ACTIVE_STATUSES.includes(o.status);
    const allowed=sess&&(sess.role==='admin'||(sess.role==='customer'&&(o.customerId===sess.id||(acct&&acct.phone&&phoneEq(o.customer&&o.customer.phone,acct.phone))))||vendorOk||(sess.role==='rider'&&o.riderId===sess.id)); // DF-SEC: live location login-only
    if(!allowed)return send(res,sess.role==='vendor'?403:401,{ok:false,location:null,riderLocation:null,message:sess.role==='vendor'?'রাইডার ট্র্যাকিং শুধু চলমান অর্ডারে রাইডার গ্রহণ করার পর পাওয়া যাবে।':'লাইভ লোকেশন দেখতে লগইন করুন'});
    const zone=data.zones.find(z=>z.id===o.zoneId);
    // DF-STAGED-REVEAL: রাইডার কাস্টমারের লোকেশন (live বা pin) শুধু pickup-এর পর দেখবে
    const riderCustHidden=sess.role==='vendor'||(sess.role==='rider'&&!['delivering','delivered'].includes(o.status));
    const cl=riderCustHidden?null:freshCustomerLoc(o);
    const custLive=(cl&&cl.fresh)?cl:null;
    const base={ok:true,orderId:o.id,status:o.status,statusBn:STATUS_BN[o.status]||o.status,riderName:o.riderName||null,
      customer:riderCustHidden?null:(custLive?{lat:custLive.lat,lng:custLive.lng}:(o.customer&&o.customer.lat!=null)?{lat:+o.customer.lat,lng:+o.customer.lng}:null),
      customerLocation:custLive,customerRevealed:!riderCustHidden,
      customerMessage:riderCustHidden?'রেস্টুরেন্ট থেকে পিকআপ করার পর কাস্টমারের লোকেশন দেখা যাবে':(custLive?'কাস্টমারের লাইভ লোকেশন দেখানো হচ্ছে 🏠':'কাস্টমারের লাইভ লোকেশন এখনো পাওয়া যায়নি'),
      zone:zone?{name:zone.name,lat:zone.lat,lng:zone.lng,radiusKm:zone.radiusKm}:null};
    if(!o.riderId)return send(res,200,{...base,location:null,riderLocation:null,message:'রাইডার এখনো নিয়োগ হয়নি, তাই রাইডারের লাইভ লোকেশন নেই।'});
    const l=freshLoc(o.riderId);
    if(!l||!l.fresh)return send(res,200,{...base,location:null,riderLocation:null,message:'রাইডারের লোকেশন এখনো পাওয়া যায়নি। রাইডার অ্যাপ খোলা থাকলে একটু পর দেখা যাবে।'});
    return send(res,200,{...base,location:l,riderLocation:l,message:'রাইডারের লাইভ লোকেশন দেখানো হচ্ছে 🛵'})}

  if(p==='/api/notifications'&&req.method==='GET'){
    const match=notifMatcher(req,u.searchParams.get('phone'));
    if(!match)return send(res,401,{ok:false,message:'লগইন করুন'});
    const list=(data.notifications||[]).filter(match).slice(0,100);
    return send(res,200,{ok:true,notifications:list,unread:list.filter(n=>!n.read).length})}
  if(p==='/api/notifications/read'&&req.method==='POST'){const b=await body(req);
    const match=notifMatcher(req,b.phone);
    if(!match)return send(res,401,{ok:false,message:'লগইন করুন'});
    let changed=0;(data.notifications||[]).forEach(n=>{if(match(n)&&!n.read&&(b.all||n.id===b.id)){n.read=true;changed++}});
    if(changed)await save();
    const list=(data.notifications||[]).filter(match);
    return send(res,200,{ok:true,changed,unread:list.filter(n=>!n.read).length})}
  // order chat: rider <-> vendor এবং rider <-> customer (আলাদা channel)
  if(p==='/api/chat'&&(req.method==='GET'||req.method==='POST')){const s=auth(req);
    if(!s)return send(res,401,{ok:false,message:'চ্যাট করতে লগইন করুন'}); // DF-SEC
    const b=req.method==='POST'?await body(req):{};const oid=b.orderId||u.searchParams.get('orderId');
    const o=data.orders.find(x=>x.id===oid);if(!o)return send(res,404,{ok:false,message:'অর্ডার পাওয়া যায়নি'});
    let role=null,fromId='',fromName='';
    if(s&&s.role==='vendor'&&o.restaurantId===s.id){role='vendor';fromId=String(s.id);fromName=s.name||'Vendor'}
    else if(s&&s.role==='rider'&&o.riderId===s.id){role='rider';fromId=String(s.id);fromName=s.name||'রাইডার'}
    else{const acct=s&&s.role==='customer'?(data.users||[]).find(x=>x.id===s.id):null;
      const custAcct=s&&s.role==='customer'&&(o.customerId===s.id||(acct&&acct.phone&&phoneEq(o.customer&&o.customer.phone,acct.phone)));
      if(custAcct){role='customer';fromId=String(s.id);fromName=(o.customer&&o.customer.name)||'কাস্টমার'}} // DF-SEC: chat login-only
    if(!role)return send(res,403,{ok:false,message:'এই অর্ডারের চ্যাট আপনার নয়। নিজের অ্যাকাউন্টে লগইন করে চেষ্টা করুন।'});
    let channel=b.channel||u.searchParams.get('channel')||(role==='customer'?'customer':'vendor');
    if(!['vendor','customer'].includes(channel))channel='vendor';
    if(role==='vendor'&&channel!=='vendor')return send(res,403,{ok:false,message:'Vendor শুধু রাইডারের সাথে চ্যাট করতে পারবে'});
    if(role==='customer'&&channel!=='customer')return send(res,403,{ok:false,message:'কাস্টমার শুধু রাইডারের সাথে চ্যাট করতে পারবে'});
    // DF-STAGED-REVEAL: রাইডারের চ্যাট — Vendor-এর সাথে accept-এর পর, কাস্টমারের সাথে pickup-এর পর।
    // পড়া (GET) ও পাঠানো (POST) দুটোই সার্ভারে আটকানো; accept-এর আগে role-ই মেলে না (riderId নেই)।
    if(role==='rider'&&channel==='vendor'&&!RIDER_ACTIVE_STATUSES.concat(['delivered']).includes(o.status))
      return send(res,403,{ok:false,message:'অর্ডার গ্রহণ করার পর রেস্টুরেন্টের সাথে চ্যাট করা যাবে।'});
    if(role==='rider'&&channel==='customer'&&!['delivering','delivered'].includes(o.status))
      return send(res,403,{ok:false,message:'রেস্টুরেন্ট থেকে পিকআপ করার পর কাস্টমারের সাথে চ্যাট করা যাবে।'});
    data.messages=data.messages||[];
    if(req.method==='GET')return send(res,200,{channel,messages:data.messages.filter(m=>m.orderId===oid&&(m.channel||'vendor')===channel)});
    if(!feat('chat'))return send(res,403,{ok:false,message:'চ্যাট এখন বন্ধ আছে'});
     const text=String(b.text||'').trim().slice(0,500);if(!text)return send(res,400,{ok:false,message:'মেসেজ লিখুন'});
    const msg={id:'m'+Date.now()+Math.floor(Math.random()*9999),orderId:oid,channel,fromRole:role,fromId,fromName,text,createdAt:new Date().toISOString()};
    data.messages.push(msg);if(data.messages.length>2000)data.messages=data.messages.slice(-2000);
    // DF-STAGED-REVEAL: push নোটিফিকেশনেও মেসেজের লেখা যেন স্টেজের আগে রাইডারের কাছে না যায়
    if(role==='vendor'&&o.riderId&&RIDER_ACTIVE_STATUSES.concat(['delivered']).includes(o.status))notifyRider(o,o.riderId,'💬 Vendor-এর মেসেজ','#'+o.id+': '+text.slice(0,80));
    if(role==='customer'&&o.riderId&&['delivering','delivered'].includes(o.status))notifyRider(o,o.riderId,'💬 কাস্টমারের মেসেজ','#'+o.id+': '+text.slice(0,80));
    if(role==='rider'&&channel==='vendor')notifyVendor(o,'💬 রাইডারের মেসেজ','#'+o.id+': '+text.slice(0,80));
    if(role==='rider'&&channel==='customer')notifyCustomer(o,'💬 রাইডারের মেসেজ','#'+o.id+': '+text.slice(0,80));
    await save();return send(res,201,{ok:true,message:msg})}

  // vendor
  if(p.startsWith('/api/vendor/')){const s=auth(req);if(!s||s.role!=='vendor')return send(res,401,{ok:false,message:'লগইন করুন'});
    const r=data.restaurants.find(x=>x.id===s.id);
    if(p==='/api/vendor/orders'){if(processDispatch())await save();const mine=data.orders.filter(o=>o.restaurantId===s.id);const now=Date.now();
      const stat=days=>{const list=mine.filter(o=>o.status==='delivered'&&now-new Date(o.createdAt).getTime()<=days*86400000);
        return{orders:list.length,sales:list.reduce((a,o)=>a+(o.subtotal||0),0),cashSales:list.filter(o=>payMethod(o)==='cash').reduce((a,o)=>a+(o.total||0),0),paidSales:list.filter(o=>payMethod(o)==='online').reduce((a,o)=>a+(o.total||0),0)}};
      return send(res,200,{orders:mine.map(o=>pubOrder(o,{role:'vendor',id:s.id})),restaurant:pubRest(r,true),stats:{day:stat(1),week:stat(7),month:stat(30)}})}
    let m=p.match(/^\/api\/vendor\/orders\/(.+)\/status$/);
    if(m&&req.method==='POST'){const b=await body(req);const o=data.orders.find(x=>x.id===m[1]&&x.restaurantId===s.id);
      if(!o)return send(res,404,{ok:false,message:'অর্ডার পাওয়া যায়নি'});
      if(!['accepted','preparing','ready','rejected','delivered'].includes(b.status))return send(res,400,{ok:false,message:'ভুল স্ট্যাটাস'});
      const flow={new:['accepted','rejected'],accepted:['preparing','rejected'],preparing:['ready'],ready:(o.fulfillment==='pickup'?['delivered']:[]),rider_assigned:[],delivering:[],delivered:[],rejected:[],cancelled:[]};
      if(!(flow[o.status]||[]).includes(b.status))return send(res,400,{ok:false,message:'এই অবস্থা থেকে এটা করা যাবে না (এখন: '+(STATUS_BN[o.status]||o.status)+')'});
      syncAcceptance(o);
      /* DF-BOTH-ACCEPT: vendor কাজ (preparing/ready) rider accept-এর জন্য আটকাবে না;
         pickup-এ দুজনের accept + ready লাগবে। */
      const offerRiderBefore=o.offerRiderId;
      o.status=b.status;
      if(b.status==='accepted'){o.vendorAccepted=true;o.vendorAcceptedAt=new Date().toISOString()}
      if(b.status==='rejected'){o.vendorAccepted=false;o.offerRiderId=null;o.offerExpiresAt=null;o.pool=false;
        if(offerRiderBefore&&offerRiderBefore!==o.riderId)notifyRider(o,offerRiderBefore,'❌ অর্ডার বাতিল হয়েছে',orderBrief(o)+' — রেস্টুরেন্ট অর্ডারটি বাতিল করেছে।')}
      o.history.push({status:b.status,at:new Date().toISOString()});notifyStatus(o);await save();return send(res,200,{ok:true,order:pubOrder(o,{role:'vendor',id:s.id})})}
    if(p==='/api/vendor/restaurant'&&req.method==='POST'){const b=await body(req);if(typeof b.open==='boolean')r.open=b.open;if(b.image!=null)return send(res,403,{ok:false,message:'ছবি শুধু এডমিন প্যানেল থেকে বদলানো যাবে'});await save();return send(res,200,{ok:true,restaurant:pubRest(r,true)})}
    if(p==='/api/vendor/menu'&&req.method==='POST'){const b=await body(req);const it=r.menu.find(x=>x.id===b.itemId);if(it&&typeof b.available==='boolean')it.available=b.available;await save();return send(res,200,{ok:true,restaurant:pubRest(r,true)})}
    if(p==='/api/vendor/menu/manage'&&req.method==='POST'){return send(res,403,{ok:false,message:'খাবার যোগ/মুছা/দাম বদল শুধু এডমিন প্যানেল থেকে হবে। Vendor শুধু খাবার চালু/বন্ধ করতে পারবে।'})}
  }
  // rider
  if(p.startsWith('/api/rider/')){const s=auth(req);if(!s||s.role!=='rider')return send(res,401,{ok:false,message:'লগইন করুন'});
    if(p==='/api/rider/location'&&req.method==='POST'){if(!feat('liveLocation'))return send(res,403,{ok:false,message:'লাইভ লোকেশন এখন বন্ধ আছে'});const b=await body(req);
      const lat=+b.lat,lng=+b.lng;
      if(isNaN(lat)||isNaN(lng)||lat<-90||lat>90||lng<-180||lng>180)return send(res,400,{ok:false,message:'সঠিক লোকেশন পাওয়া যায়নি'});
      let orderId=b.orderId||null;
      if(orderId){const o=data.orders.find(x=>x.id===orderId);if(!o||o.riderId!==s.id)orderId=null}
      if(!orderId){const act=data.orders.find(x=>x.riderId===s.id&&['rider_assigned','delivering'].includes(x.status));orderId=act?act.id:null}
      data.riderLocations=data.riderLocations||{};
      const loc={riderId:s.id,riderName:s.name,lat,lng,orderId,updatedAt:new Date().toISOString()};
      data.riderLocations[s.id]=loc;processDispatch();await save();
      const zs=riderZoneState(data.riders.find(x=>x.id===s.id)||{id:s.id});
      return send(res,200,{ok:true,location:loc,inZone:zs.inZone,zoneName:zs.zone?zs.zone.name:null,distanceKm:zs.distanceKm,
       message:zs.inZone?'লাইভ লোকেশন পাঠানো হয়েছে 📍 আপনি জোনের ভেতরে আছেন।':'⚠️ আপনি জোনের বাইরে আছেন — জোনের ভেতরে না ফিরলে নতুন অর্ডার আসবে না।'})}
    if(p==='/api/rider/status'&&req.method==='POST'){const b=await body(req);const me=data.riders.find(x=>x.id===s.id);
      if(!me)return send(res,404,{ok:false,message:'রাইডার পাওয়া যায়নি'});
      if(!b.online&&riderBusy(s.id))
        return send(res,409,{ok:false,code:'ACTIVE_ORDER',message:'রানিং অর্ডার ডেলিভারি শেষ না করে Offline হওয়া যাবে না'});
      me.online=!!b.online;if(me.online)processDispatch();await save();
      const zs=riderZoneState(me);
      return send(res,200,{ok:true,online:me.online,inZone:zs.inZone,hasGps:zs.hasGps,
       message:!me.online?'আপনি এখন Offline — নতুন অর্ডার আসবে না'
        :zs.inZone?'আপনি এখন Online — জোনের ভেতরে আছেন, নতুন অর্ডার পাবেন'
        :zs.hasGps?'আপনি Online, কিন্তু জোনের বাইরে আছেন — জোনের ভেতরে ফিরলে তবেই অর্ডার আসবে'
        :'আপনি Online, কিন্তু GPS লোকেশন পাওয়া যায়নি — লোকেশন চালু করে জোনের ভেতরে থাকলে তবেই অর্ডার আসবে'})}
    if(p==='/api/rider/orders'){const today=new Date().toDateString();
      const me=data.riders.find(x=>x.id===s.id)||{};const online=me.online!==false;
      if(processDispatch())await save();const avail=(online&&!riderBusy(s.id))?data.orders.filter(o=>DISPATCH_STATUSES.includes(o.status)&&!o.riderId&&o.fulfillment!=='pickup'&&o.offerRiderId===s.id).map(o=>pubOrder(o,{role:'rider',id:s.id})):[];
      const mineRaw=data.orders.filter(o=>o.riderId===s.id);mineRaw.forEach(ensureRiderCharge);
      const earn=mineRaw.filter(o=>o.status==='delivered'&&new Date(o.createdAt).toDateString()===today).reduce((a,o)=>a+(o.riderCharge||o.deliveryFee||0),0);
      const now=Date.now();const del=mineRaw.filter(o=>o.status==='delivered');
      const wstat=days=>{const l=del.filter(o=>now-new Date(o.createdAt).getTime()<=days*86400000);
        const ch=l.filter(o=>payMethod(o)==='cash'),on=l.filter(o=>payMethod(o)==='online');
        return{deliveries:l.length,earnings:l.reduce((a,o)=>a+(o.riderCharge||o.deliveryFee||0),0),cash:ch.reduce((a,o)=>a+(o.total||0),0),cashCollected:ch.reduce((a,o)=>a+(o.total||0),0),cashEarnings:ch.reduce((a,o)=>a+(o.riderCharge||o.deliveryFee||0),0),paidTotal:on.reduce((a,o)=>a+(o.total||0),0),paidEarnings:on.reduce((a,o)=>a+(o.riderCharge||o.deliveryFee||0),0)}};
      const yday=new Date(Date.now()-86400000).toDateString();
      const yList=del.filter(o=>new Date(o.createdAt).toDateString()===yday);
      const stats={today:{deliveries:del.filter(o=>new Date(o.createdAt).toDateString()===today).length,
          income:del.filter(o=>new Date(o.createdAt).toDateString()===today).reduce((a,o)=>a+(o.riderCharge||o.deliveryFee||0),0)},
        yesterday:{deliveries:yList.length,income:yList.reduce((a,o)=>a+(o.riderCharge||o.deliveryFee||0),0)},
        week:{deliveries:wstat(7).deliveries,income:wstat(7).earnings},
        month:{deliveries:wstat(30).deliveries,income:wstat(30).earnings}};
      const wallet={day:wstat(1),week:wstat(7),month:wstat(30),stats,
        payouts:del.slice(0,30).map(o=>({id:o.id,at:o.createdAt,fee:o.riderCharge||o.deliveryFee,total:o.total,paymentMethod:payMethod(o),paymentStatus:payStatus(o),cashCollect:payMethod(o)==='cash'?o.total:0,km:o.chargeKm?o.chargeKm.total:null}))};
      return send(res,200,{available:avail,mine:mineRaw.map(o=>pubOrder(o,{role:'rider',id:s.id})),earningsToday:earn,
        rider:(()=>{const zs=riderZoneState(me);return{id:me.id,name:me.name,phone:me.phone||'',email:me.email||'',rating:me.rating||null,online,zoneId:zs.zone?zs.zone.id:null,zoneName:zs.zone?zs.zone.name:'',zoneLat:zs.zone?zs.zone.lat:null,zoneLng:zs.zone?zs.zone.lng:null,zoneRadiusKm:zs.zone?zs.zone.radiusKm:null,inZone:zs.inZone,hasGps:zs.hasGps,zoneDistanceKm:zs.distanceKm}})(),wallet})}
    let m=p.match(/^\/api\/rider\/orders\/(.+)\/(accept|pickup|delivered|decline)$/);
    if(m&&req.method==='POST'){const o=data.orders.find(x=>x.id===m[1]);if(!o)return send(res,404,{ok:false,message:'অর্ডার পাওয়া যায়নি'});
      if(m[2]==='decline'){if(o.offerRiderId!==s.id)return send(res,400,{ok:false,message:'এই অফার আপনার নয়'});
        o.offerTried=o.offerTried||[];if(!o.offerTried.includes(s.id))o.offerTried.push(s.id);
        o.offerRiderId=null;o.offerExpiresAt=null;dispatchOrder(o);await save();
        return send(res,200,{ok:true,message:'অফার ছেড়ে দেওয়া হয়েছে — পরের রাইডারের কাছে গেছে'})}
      if(m[2]==='accept'){
        // DF-ONE-ORDER: চলমান ডেলিভারি থাকলে দ্বিতীয় অর্ডার নেওয়া যাবে না (একই অর্ডার আবার accept বাদে)
        if(activeRiderOrder(s.id,o.id))return send(res,409,{ok:false,message:'আপনার একটি ডেলিভারি চলছে। আগে এই অর্ডারটি ডেলিভারি করুন, তারপর নতুন অর্ডার নিতে পারবেন।'});
        const meZone=data.riders.find(x=>x.id===s.id);const zsAccept=meZone?riderZoneState(meZone):{inZone:false,hasGps:false};
        if(!zsAccept.inZone||(o.zoneId&&(!zsAccept.zone||zsAccept.zone.id!==o.zoneId))){
          if(o.offerRiderId===s.id){o.offerRiderId=null;o.offerExpiresAt=null;dispatchOrder(o)}
          await save();
          return send(res,403,{ok:false,code:'OUTSIDE_ZONE',message:zsAccept.hasGps?'আপনি জোনের বাইরে আছেন — জোনের ভেতরে ফিরে অর্ডার নিন।':'GPS লোকেশন পাওয়া যায়নি — লোকেশন চালু করে জোনের ভেতরে থেকে অর্ডার নিন।'})}
        processDispatch();
        if(o.offerRiderId&&o.offerRiderId!==s.id)return send(res,403,{ok:false,message:'এই অর্ডার এখন অন্য রাইডারের কাছে অফার করা হয়েছে'});
        const me2=data.riders.find(x=>x.id===s.id);if(me2&&me2.online===false)return send(res,403,{ok:false,message:'আপনি Offline আছেন। Online হয়ে অর্ডার নিন।'});if(!DISPATCH_STATUSES.includes(o.status)&&o.status!=='rider_assigned')return send(res,400,{ok:false,message:'এই অর্ডার এখন নেওয়া যাবে না'});if(o.riderId&&o.riderId!==s.id)return send(res,400,{ok:false,message:'অন্য রাইডার নিয়েছে'});syncAcceptance(o);o.riderId=s.id;o.riderName=s.name;o.riderAccepted=true;o.riderAcceptedAt=new Date().toISOString();if(o.status==='ready')o.status='rider_assigned';o.pool=false;o.poolAlerted=false;o.offerTried=[];o.offerRetryAt=null;const cc=riderChargeCalc(o,s.id);o.riderCharge=cc.charge;o.chargeKm=cc.km;o.offerRiderId=null;o.offerExpiresAt=null;
        notifyVendor(o,'🛵 রাইডার অর্ডার গ্রহণ করেছেন',orderBrief(o)+' — '+(o.riderName||'রাইডার')+(o.vendorAccepted?'':' — এখন আপনার গ্রহণের অপেক্ষায়।'));
        notifyCustomer(o,'🛵 রাইডার অর্ডার গ্রহণ করেছেন',orderBrief(o)+' — '+(o.riderName||'রাইডার')+(o.vendorAccepted?' — রেস্টুরেন্টও গ্রহণ করেছে, খাবার তৈরি হবে।':' — এখন রেস্টুরেন্টের গ্রহণের অপেক্ষায়।'));
        processDispatch()}
      ensureRiderCharge(o);
      if(m[2]==='pickup'){syncAcceptance(o);if(!bothAccepted(o))return send(res,409,{ok:false,code:'WAITING_BOTH_ACCEPT',message:'রেস্টুরেন্ট ও রাইডার দুজনে গ্রহণ করে খাবার তৈরি না হলে পিকআপ করা যাবে না।'});if(o.status!=='rider_assigned')return send(res,400,{ok:false,message:'আগে ডেলিভারি নিন'});if(o.riderId!==s.id)return send(res,403,{ok:false,message:'এই অর্ডার আপনার নয়'});o.status='delivering'}
      if(m[2]==='delivered'){if(o.status!=='delivering')return send(res,400,{ok:false,message:'আগে পিকআপ করুন'});if(o.riderId!==s.id)return send(res,403,{ok:false,message:'এই অর্ডার আপনার নয়'});o.status='delivered';processDispatch()}
      o.history.push({status:o.status,at:new Date().toISOString()});if(m[2]!=='accept')notifyStatus(o);await save();return send(res,200,{ok:true,order:pubOrder(o,{role:'rider',id:s.id})})}
  }
  // admin
  if(p.startsWith('/api/admin/')){const s=auth(req);if(!s||s.role!=='admin')return send(res,401,{ok:false,message:'এডমিন লগইন করুন'});
    if(p==='/api/admin/backup-status')return send(res,200,{ok:true,persistence:persistenceInfo(),otp:{emailConfigured:EMAIL_CONFIGURED,smsConfigured:!OTP_TEST_MODE}});
    if(p==='/api/admin/logout'&&req.method==='POST'){data.adminRevoked=[...(data.adminRevoked||[]),s.jti].slice(-200);await save();return send(res,200,{ok:true,message:'লগআউট হয়েছে ✅'})}
    if(p==='/api/admin/email'&&req.method==='POST'){const b=await body(req);const email=normEmail(b.email);
      if(!validEmail(email))return send(res,400,{ok:false,message:'সঠিক Gmail ঠিকানা দিন (যেমন name@gmail.com)'});
      const ent={passHash:data.adminPassHash,salt:data.adminSalt};
      if(!b.password||!checkPass(ent,b.password,data.adminPin))return send(res,401,{ok:false,message:'বর্তমান পাসওয়ার্ড ভুল হয়েছে'});
      data.adminEmail=email;data.adminSv=(data.adminSv||0)+1;data.otps=(data.otps||[]).filter(o=>o.role!=='admin');
      await save();return send(res,200,{...adminLoginOut(s.method||'password'),message:'এডমিন Gmail বদল হয়েছে ✅ এখন OTP এই Gmail-এ যাবে: '+email})}
    if(p==='/api/admin/phone'&&req.method==='POST'){const b=await body(req);const phone=normPhoneIntl(b.phone);
      if(b.phone&&!validOtpPhone(phone))return send(res,400,{ok:false,message:'সঠিক মোবাইল নম্বর দিন (যেমন 01712345678 বা 05xxxxxxxx)'});
      const ent={passHash:data.adminPassHash,salt:data.adminSalt};
      if(!b.password||!checkPass(ent,b.password,data.adminPin))return send(res,401,{ok:false,message:'বর্তমান পাসওয়ার্ড ভুল হয়েছে'});
      data.adminPhone=b.phone?phone:'';await save();return send(res,200,{...adminLoginOut(s.method||'password'),message:data.adminPhone?('এডমিন মোবাইল নম্বর সেভ হয়েছে ✅ এখন এই নম্বর দিয়েও লগইন করা যাবে: '+data.adminPhone):'এডমিন মোবাইল নম্বর সরানো হয়েছে'})}
    if(p==='/api/admin/overview'){const today=new Date().toDateString();
      return send(res,200,{zones:data.zones,restaurants:data.restaurants.map(r=>pubRest(r,true)),riders:data.riders.map(({pin,passHash,salt,pv,...x})=>x),customers:(data.users||[]).map(pubUser),
        orders:data.orders.map(o=>pubOrder(o)),banners:data.banners||[],vouchers:data.vouchers||[],design:designCfg(),control:controlCfg(),admin:{email:adminEmail(),emailMasked:maskEmail(adminEmail()),phone:data.adminPhone||'',username:data.adminUser||'admin',method:s.method||null,expiresAt:s.exp?new Date(s.exp).toISOString():null,sessionHours:12},otp:{testMode:EMAIL_OTP_TEST_MODE,emailConfigured:EMAIL_CONFIGURED,emailTestMode:EMAIL_OTP_TEST_MODE,smsConfigured:!OTP_TEST_MODE,pushConfigured:!!firebaseSA()},persistence:persistenceInfo(),riderLocations:data.riders.map(r=>freshLoc(r.id)).filter(Boolean),
        settings:data.settings||{riderBaseFee:30,riderPerKm:10},stats:{totalOrders:data.orders.length,todayOrders:data.orders.filter(o=>new Date(o.createdAt).toDateString()===today).length,
        pending:data.orders.filter(o=>!['delivered','rejected','cancelled'].includes(o.status)).length,
        sales:data.orders.filter(o=>o.status==='delivered').reduce((a,o)=>a+o.total,0),cashSales:data.orders.filter(o=>o.status==='delivered'&&payMethod(o)==='cash').reduce((a,o)=>a+o.total,0),paidSales:data.orders.filter(o=>o.status==='delivered'&&payMethod(o)==='online').reduce((a,o)=>a+o.total,0)}})}
    if(p==='/api/admin/banners'&&req.method==='POST'){const b=await body(req);data.banners=data.banners||[];
      if(b.action==='add'){if(!b.title)return send(res,400,{ok:false,message:'ব্যানারের লেখা দিন'});data.banners.push({id:'b'+Date.now(),title:String(b.title).slice(0,80),sub:String(b.sub||'').slice(0,80),emoji:String(b.emoji||'🎉').slice(0,4),bg:'linear-gradient(120deg,#ea580c,#f59e0b)',active:true})}
      else if(b.action==='toggle'){const x=data.banners.find(y=>y.id===b.id);if(x)x.active=b.active!==false}
      else if(b.action==='delete')data.banners=data.banners.filter(y=>y.id!==b.id);
      await save();return send(res,200,{ok:true,banners:data.banners})}
    if(p==='/api/admin/vouchers'&&req.method==='POST'){const b=await body(req);data.vouchers=data.vouchers||[];
      if(b.action==='add'){const code=String(b.code||'').trim().toUpperCase();if(!code||!(+b.value>0))return send(res,400,{ok:false,message:'কোড ও ছাড়ের % দিন'});
        if(data.vouchers.some(v=>v.code===code))return send(res,409,{ok:false,message:'এই কোড আগেই আছে'});
        data.vouchers.push({code,type:'percent',value:Math.min(90,+b.value),max:+b.max||100,min:+b.min||0,firstOnly:!!b.firstOnly,active:true,desc:code+' — '+b.value+'% ছাড়'})}
      else if(b.action==='toggle'){const x=data.vouchers.find(y=>y.code===b.code);if(x)x.active=b.active!==false}
      else if(b.action==='delete')data.vouchers=data.vouchers.filter(y=>y.code!==b.code);
      await save();return send(res,200,{ok:true,vouchers:data.vouchers})}
    if(p==='/api/admin/zones'&&req.method==='POST'){const b=await body(req);
      if(!b.name||isNaN(+b.lat)||isNaN(+b.lng)||!(+b.radiusKm>0))return send(res,400,{ok:false,message:'জোনের নাম, lat, lng ও radius (km) ঠিকমতো দিন'});
      const z={id:'z'+Date.now(),name:b.name,lat:+b.lat,lng:+b.lng,radiusKm:+b.radiusKm,active:b.active!==false};
      data.zones.push(z);await save();return send(res,201,{ok:true,zone:z})}
    let zm=p.match(/^\/api\/admin\/zones\/(.+)$/);
    if(zm&&req.method==='PUT'){const b=await body(req);const z=data.zones.find(x=>x.id===zm[1]);if(!z)return send(res,404,{ok:false,message:'জোন পাওয়া যায়নি'});
      if(b.name)z.name=b.name;if(b.lat!=null)z.lat=+b.lat;if(b.lng!=null)z.lng=+b.lng;if(b.radiusKm!=null)z.radiusKm=+b.radiusKm;if(typeof b.active==='boolean')z.active=b.active;
      await save();return send(res,200,{ok:true,zone:z})}
    if(zm&&req.method==='DELETE'){data.zones=data.zones.filter(x=>x.id!==zm[1]);await save();return send(res,200,{ok:true})}
    if(p==='/api/admin/riders'&&req.method==='POST'){const b=await body(req);if(!b.name||(!b.pin&&!b.password))return send(res,400,{ok:false,message:'রাইডারের নাম ও পাসওয়ার্ড দিন'});if(b.phone&&!validPhone(b.phone))return send(res,400,{ok:false,message:'রাইডারের সঠিক মোবাইল নম্বর দিন'});if(b.email&&!validEmail(normEmail(b.email)))return send(res,400,{ok:false,message:'রাইডারের সঠিক ইমেইল দিন'});if(b.phone&&data.riders.some(x=>normPhone(x.phone)===normPhone(b.phone)))return send(res,409,{ok:false,message:'এই মোবাইলে আগেই রাইডার অ্যাকাউন্ট আছে'});if(b.email&&data.riders.some(x=>normEmail(x.email)===normEmail(b.email)))return send(res,409,{ok:false,message:'এই ইমেইলে আগেই রাইডার অ্যাকাউন্ট আছে'});const zoneId=b.zoneId||null;if(zoneId&&!data.zones.some(z=>z.id===zoneId))return send(res,400,{ok:false,message:'সিলেক্ট করা জোন পাওয়া যায়নি'});
      const r={id:'d'+Date.now(),name:String(b.name).slice(0,80),phone:normPhone(b.phone)||'',email:normEmail(b.email),pin:b.password?crypto.randomBytes(8).toString('hex'):String(b.pin),active:true,online:true,zoneId,pv:0};if(b.password)setPass(r,b.password),r.pv=0;data.riders.push(r);await save();return send(res,201,{ok:true,rider:{id:r.id,name:r.name,phone:r.phone,email:r.email,zoneId:r.zoneId},message:'নতুন রাইডার আইডি তৈরি হয়েছে 🎉'})}
    if(p==='/api/admin/rider-zone'&&req.method==='POST'){const b=await body(req);const r=data.riders.find(x=>x.id===b.id);if(!r)return send(res,404,{ok:false,message:'রাইডার পাওয়া যায়নি'});const zoneId=b.zoneId||null;if(zoneId&&!data.zones.some(z=>z.id===zoneId))return send(res,400,{ok:false,message:'সিলেক্ট করা জোন পাওয়া যায়নি'});r.zoneId=zoneId;await save();return send(res,200,{ok:true,rider:{id:r.id,name:r.name,zoneId:r.zoneId},message:zoneId?('রাইডারের জোন সিলেক্ট হয়েছে ✅ এখন শুধু এই জোনের অর্ডার পাবে।'):'রাইডার এখন default জেদ্দা জোনের ভেতরে থাকলেই অর্ডার পাবে ✅'})}
    if(p==='/api/admin/restaurants'&&req.method==='POST'){const b=await body(req);if(!b.name)return send(res,400,{ok:false,message:'রেস্টুরেন্টের নাম দিন'});if(b.phone&&data.restaurants.some(x=>normPhone(x.phone)===normPhone(b.phone)))return send(res,409,{ok:false,message:'এই মোবাইলে আগেই Vendor অ্যাকাউন্ট আছে'});if(b.email&&data.restaurants.some(x=>normEmail(x.email)===normEmail(b.email)))return send(res,409,{ok:false,message:'এই ইমেইলে আগেই Vendor অ্যাকাউন্ট আছে'});if((b.lat!=null&&b.lat!==''&&(isNaN(+b.lat)||+b.lat<-90||+b.lat>90))||(b.lng!=null&&b.lng!==''&&(isNaN(+b.lng)||+b.lng<-180||+b.lng>180)))return send(res,400,{ok:false,message:'পিন লোকেশন ঠিক নয় (lat/lng যাচাই করুন)'});
      const r={id:'r'+Date.now(),name:String(b.name).slice(0,80),image:cleanImage(b.image),emoji:b.emoji||'🍽️',cat:b.cat||'খাবার',cuisine:b.cuisine||b.cat||'খাবার',rating:Math.max(0,Math.min(5,+b.rating||4.5)),time:b.time||'30-40 মিনিট',fee:+b.fee||40,minOrder:+b.minOrder||50,offer:b.offer||'',open:b.open!==false,hours:b.hours||'',address:b.address||'',lat:isNaN(+b.lat)?null:+b.lat,lng:isNaN(+b.lng)?null:+b.lng,pin:b.pin?String(b.pin):(b.password?crypto.randomBytes(8).toString('hex'):'1111'),phone:normPhone(b.phone)||'',email:normEmail(b.email),pv:0,menu:[]};
      if(b.password){setPass(r,b.password);r.pv=0}data.restaurants.push(r);await save();return send(res,201,{ok:true,restaurant:pubRest(r,true),message:'রেস্টুরেন্ট তৈরি হয়েছে 🎉 Vendor মোবাইল+পাসওয়ার্ড দিয়ে লগইন করতে পারবে।'})}
    if(p==='/api/admin/restaurant-update'&&req.method==='POST'){const b=await body(req);const r=data.restaurants.find(x=>x.id===b.id);if(!r)return send(res,404,{ok:false,message:'রেস্টুরেন্ট পাওয়া যায়নি'});
      ['name','cat','cuisine','time','offer','hours','address','emoji'].forEach(k=>{if(b[k]!=null)r[k]=String(b[k]).slice(0,120)});
      if(b.fee!=null)r.fee=Math.max(0,+b.fee||0);if(b.minOrder!=null)r.minOrder=Math.max(0,+b.minOrder||0);
      if(b.rating!=null)r.rating=Math.max(0,Math.min(5,+b.rating||0));if(typeof b.open==='boolean')r.open=b.open;
      if(b.lat!=null)r.lat=isNaN(+b.lat)?null:+b.lat;if(b.lng!=null)r.lng=isNaN(+b.lng)?null:+b.lng;
      if(b.image!=null&&b.image!=='')r.image=cleanImage(b.image);if((b.lat!=null&&b.lat!==''&&(isNaN(+b.lat)||+b.lat<-90||+b.lat>90))||(b.lng!=null&&b.lng!==''&&(isNaN(+b.lng)||+b.lng<-180||+b.lng>180)))return send(res,400,{ok:false,message:'পিন লোকেশন ঠিক নয় (lat/lng যাচাই করুন)'});if(b.phone&&data.restaurants.some(x=>x.id!==r.id&&normPhone(x.phone)===normPhone(b.phone)))return send(res,409,{ok:false,message:'এই মোবাইলে আগেই অন্য Vendor অ্যাকাউন্ট আছে'});if(b.email&&data.restaurants.some(x=>x.id!==r.id&&normEmail(x.email)===normEmail(b.email)))return send(res,409,{ok:false,message:'এই ইমেইলে আগেই অন্য Vendor অ্যাকাউন্ট আছে'});if(b.phone)r.phone=normPhone(b.phone)||r.phone;if(b.email!=null)r.email=normEmail(b.email);
      if(b.password){setPass(r,b.password);r.pv=(r.pv||0)+1;if(!b.pin)r.pin=crypto.randomBytes(8).toString('hex')}if(b.pin)r.pin=String(b.pin);
      await save();return send(res,200,{ok:true,restaurant:pubRest(r,true),message:'রেস্টুরেন্ট আপডেট হয়েছে ✅'})}
    if(p==='/api/admin/restaurant-delete'&&req.method==='POST'){const b=await body(req);
      data.removedIds=[...(data.removedIds||[]),b.id];data.restaurants=data.restaurants.filter(x=>x.id!==b.id);await save();return send(res,200,{ok:true,message:'রেস্টুরেন্ট মুছে ফেলা হয়েছে'})}
    if(p==='/api/admin/menu'&&req.method==='POST'){const b=await body(req);const r=data.restaurants.find(x=>x.id===b.restaurantId);
      if(!r)return send(res,404,{ok:false,message:'রেস্টুরেন্ট পাওয়া যায়নি'});r.menu=r.menu||[];
      const clean=()=>{const name=String(b.name||'').trim(),price=Math.round(+b.price);
        if(!name)return{err:'খাবারের নাম দিন'};if(!(price>0))return{err:'সঠিক দাম দিন'};
        return{name,price,cat:String(b.cat||r.cat||'খাবার').slice(0,40),emoji:String(b.emoji||'🍽️').slice(0,4),desc:String(b.desc||'').slice(0,200),image:cleanImage(b.image),discount:Math.max(0,Math.min(90,Math.round(+b.discount||0))),popular:!!b.popular}};
      if(b.action==='add'){const c=clean();if(c.err)return send(res,400,{ok:false,message:c.err});
        const it={id:r.id+'m'+Date.now(),...c,available:b.available!==false};r.menu.push(it);await save();
        return send(res,201,{ok:true,item:it,message:'খাবার যোগ হয়েছে 🎉'})}
      const it=r.menu.find(x=>x.id===b.itemId);if(!it)return send(res,404,{ok:false,message:'খাবার পাওয়া যায়নি'});
      if(b.action==='edit'){const c=clean();if(c.err)return send(res,400,{ok:false,message:c.err});Object.assign(it,c);
        if(typeof b.available==='boolean')it.available=b.available;await save();return send(res,200,{ok:true,item:it,message:'খাবার আপডেট হয়েছে ✅'})}
      if(b.action==='delete'){r.menu=r.menu.filter(x=>x.id!==b.itemId);await save();return send(res,200,{ok:true,message:'খাবার মুছে ফেলা হয়েছে'})}
      if(b.action==='toggle'){it.available=b.available!==false;await save();return send(res,200,{ok:true,item:it})}
      return send(res,400,{ok:false,message:'ভুল কাজ'})}
    let om=p.match(/^\/api\/admin\/orders\/(.+)$/);
    if(om&&req.method==='POST'){const b=await body(req);const o=data.orders.find(x=>x.id===om[1]);if(!o)return send(res,404,{ok:false,message:'অর্ডার পাওয়া যায়নি'});
      // DF-ONE-ORDER: এডমিনও ব্যস্ত রাইডারকে দ্বিতীয় চলমান অর্ডার দিতে পারবেন না
      const _targetRiderId=b.riderId||o.riderId;
      const _targetStatus=(b.status&&STATUS_BN[b.status])?b.status:(b.riderId&&(o.status==='ready'||o.status==='new')?'rider_assigned':o.status);
      if(_targetRiderId&&RIDER_ACTIVE_STATUSES.includes(_targetStatus)&&activeRiderOrder(_targetRiderId,o.id))
        return send(res,409,{ok:false,message:'এই রাইডারের একটি ডেলিভারি চলছে। আগে সেটা ডেলিভারি/বাতিল হোক, তারপর নতুন অর্ডার দেওয়া যাবে।'});
      syncAcceptance(o);
      if(b.riderId){const rd=data.riders.find(x=>x.id===b.riderId);if(rd){o.riderId=rd.id;o.riderName=rd.name;o.riderAccepted=true;o.riderAcceptedAt=o.riderAcceptedAt||new Date().toISOString();o.offerRiderId=null;o.offerExpiresAt=null;if(o.status==='ready')o.status='rider_assigned'}}
      if(b.status&&STATUS_BN[b.status]){o.status=b.status;
        if(['accepted','preparing','ready','rider_assigned','delivering','delivered'].includes(b.status)){o.vendorAccepted=true;o.vendorAcceptedAt=o.vendorAcceptedAt||new Date().toISOString()}}
      o.history=o.history||[];o.history.push({status:o.status,at:new Date().toISOString()});notifyStatus(o);processDispatch();await save();return send(res,200,{ok:true,order:pubOrder(o)})}
    if(p==='/api/admin/set-email'&&req.method==='POST'){const b=await body(req);const email=normEmail(b.email);
      if(email&&!validEmail(email))return send(res,400,{ok:false,message:'সঠিক Gmail/ইমেইল ঠিকানা দিন'});
      const list=b.kind==='rider'?data.riders:data.restaurants;const ent=list.find(x=>x.id===b.id);
      if(!ent)return send(res,404,{ok:false,message:'পাওয়া যায়নি'});
      if(email&&list.some(x=>x.id!==b.id&&normEmail(x.email)===email))return send(res,409,{ok:false,message:'এই Gmail আগেই অন্য অ্যাকাউন্টে আছে'});
      ent.email=email;await save();return send(res,200,{ok:true,id:ent.id,email,message:'Gmail সেভ হয়েছে ✅ এখন এই Gmail-এ OTP যাবে।'})}
    if(p==='/api/admin/vendor-pin'&&req.method==='POST'){const b=await body(req);const r=data.restaurants.find(x=>x.id===b.id);if(!r)return send(res,404,{ok:false,message:'Vendor পাওয়া যায়নি'});const lat=+b.lat,lng=+b.lng;if(isNaN(lat)||isNaN(lng)||lat<-90||lat>90||lng<-180||lng>180)return send(res,400,{ok:false,message:'সঠিক পিন লোকেশন দিন'});r.lat=lat;r.lng=lng;if(b.address!=null)r.address=String(b.address).slice(0,200);await save();return send(res,200,{ok:true,restaurant:pubRest(r,true),message:'Vendor পিন লোকেশন সেভ হয়েছে 📍'})}
    if(p==='/api/admin/restaurant-image'&&req.method==='POST'){const b=await body(req);const r=data.restaurants.find(x=>x.id===b.id);if(!r)return send(res,404,{ok:false,message:'রেস্টুরেন্ট পাওয়া যায়নি'});r.image=cleanImage(b.image);await save();return send(res,200,{ok:true,message:'ছবি সেভ হয়েছে ✅'})}

    if(p==='/api/admin/design'&&req.method==='POST'){const b=await body(req);
      data.design=b.action==='reset'?defaultDesign():cleanDesign(b.design||b);
      await save();return send(res,200,{ok:true,design:data.design,message:'ডিজাইন সেভ হয়েছে ✅ সব অ্যাপে চালু হয়ে যাবে'})}
    if(p==='/api/admin/control'&&req.method==='POST'){const b=await body(req);
      data.control=b.action==='reset'?defaultControl():cleanControl(b.control||b,data.settings);
      data.settings=data.settings||{};data.settings.riderBaseFee=data.control.fees.deliveryBase;data.settings.riderPerKm=data.control.fees.deliveryPerKm;
      await save();return send(res,200,{ok:true,control:data.control,message:'কন্ট্রোল সেভ হয়েছে ✅'})}
    if(p==='/api/admin/people'&&req.method==='POST'){const b=await body(req);
      const coll=b.kind==='customer'?data.users:b.kind==='vendor'?data.restaurants:b.kind==='rider'?data.riders:null;
      if(!coll)return send(res,400,{ok:false,message:'ধরন ঠিক নয়'});
      const ent=coll.find(x=>x.id===b.id);if(!ent)return send(res,404,{ok:false,message:'পাওয়া যায়নি'});
      if(b.action==='block'||b.action==='deactivate'){ent.blocked=true;ent.pv=(ent.pv||0)+1;if(b.kind==='rider'){ent.online=false}}
      else if(b.action==='unblock'||b.action==='activate'){ent.blocked=false;if(b.kind==='rider')ent.active=true}
      else if(b.action==='remove'||b.action==='delete'){
        if(b.confirm!==true)return send(res,400,{ok:false,needConfirm:true,message:'মুছে ফেলার আগে নিশ্চিত করুন'});
        const activeSt=['new','accepted','preparing','ready','rider_assigned','delivering'];
        if(b.kind==='rider'&&(data.orders||[]).some(o=>o.riderId===ent.id&&['rider_assigned','delivering'].includes(o.status)))
          return send(res,409,{ok:false,message:'এই রাইডারের চলমান ডেলিভারি আছে। আগে ডেলিভারি শেষ/বাতিল করুন, তারপর মুছুন।'});
        if(b.kind==='vendor'&&(data.orders||[]).some(o=>o.restaurantId===ent.id&&activeSt.includes(o.status)))
          return send(res,409,{ok:false,message:'এই Vendor-এর চলমান অর্ডার আছে। আগে অর্ডার শেষ/বাতিল করুন, তারপর মুছুন।'});
        if(b.kind==='customer'&&(data.orders||[]).some(o=>o.customerId===ent.id&&activeSt.includes(o.status)))
          return send(res,409,{ok:false,message:'এই কাস্টমারের চলমান অর্ডার আছে। আগে অর্ডার শেষ/বাতিল করুন, তারপর মুছুন।'});
        const nm=ent.name;data.removedIds=[...(data.removedIds||[]),ent.id];
        if(b.kind==='customer')data.users=data.users.filter(x=>x.id!==ent.id);
        if(b.kind==='vendor')data.restaurants=data.restaurants.filter(x=>x.id!==ent.id);
        if(b.kind==='rider'){data.riders=data.riders.filter(x=>x.id!==ent.id);if(data.riderLocations)delete data.riderLocations[ent.id]}
        data.pushTokens=(data.pushTokens||[]).filter(x=>!(x.role===b.kind&&String(x.toId)===String(ent.id)));
        await save();return send(res,200,{ok:true,removed:true,message:nm+' মুছে ফেলা হয়েছে 🗑️'})}
      else if(b.action==='reset-password'){const pw=String(b.password||'');if(pw.length<4)return send(res,400,{ok:false,message:'কমপক্ষে ৪ অক্ষরের নতুন পাসওয়ার্ড দিন'});
        setPass(ent,pw);if(b.kind!=='customer')ent.pin=crypto.randomBytes(8).toString('hex');}
      else return send(res,400,{ok:false,message:'কাজ ঠিক নয়'});
      await save();return send(res,200,{ok:true,message:(b.action==='block'||b.action==='deactivate')?'বন্ধ করা হয়েছে 🚫':(b.action==='unblock'||b.action==='activate')?'চালু করা হয়েছে ✅':'পাসওয়ার্ড বদলানো হয়েছে ✅'})}
    if(p==='/api/admin/order-action'&&req.method==='POST'){const b=await body(req);
      const o=data.orders.find(x=>x.id===b.id);if(!o)return send(res,404,{ok:false,message:'অর্ডার পাওয়া যায়নি'});
      if(b.action==='cancel'){if(o.status==='delivered')return send(res,400,{ok:false,message:'পৌঁছে যাওয়া অর্ডার বাতিল করা যাবে না'});
        o.status='cancelled';o.history=o.history||[];o.history.push({status:'cancelled',at:new Date().toISOString(),by:'admin'});
        notifyCustomer(o,'❌ অর্ডার বাতিল হয়েছে',orderBrief(o));notifyVendor(o,'❌ এডমিন অর্ডার বাতিল করেছে',orderBrief(o));
        if(o.riderId)notifyRider(o,o.riderId,'❌ অর্ডার বাতিল হয়েছে',orderBrief(o));if(o.offerRiderId&&o.offerRiderId!==o.riderId)notifyRider(o,o.offerRiderId,'❌ অর্ডার বাতিল হয়েছে',orderBrief(o));o.offerRiderId=null;o.offerExpiresAt=null;processDispatch();}
      else if(b.action==='refund'){o.refunded=true;o.refundAt=new Date().toISOString();o.paymentStatus='refunded';
        notifyCustomer(o,'💸 টাকা ফেরত (Refund)',orderBrief(o)+' — ৳'+o.total+' ফেরত হিসেবে চিহ্নিত করা হয়েছে।');}
      else if(b.action==='unrefund'){o.refunded=false;o.refundAt=null;o.paymentStatus=payStatus(o)}
      else return send(res,400,{ok:false,message:'কাজ ঠিক নয়'});
      await save();return send(res,200,{ok:true,order:pubOrder(o),message:'হয়ে গেছে ✅'})}
    if(p==='/api/admin/broadcast'&&req.method==='POST'){const b=await body(req);
      const title=String(b.title||'').trim().slice(0,120),text=String(b.body||'').trim().slice(0,500);
      if(!title||!text)return send(res,400,{ok:false,message:'শিরোনাম ও মেসেজ দিন'});
      const aud=['all','customer','vendor','rider'].includes(b.audience)?b.audience:'all';let count=0;
      const sendTo=(role,id,phone)=>{notify(role,id,title,text,null,phone);count++};
      if(aud==='all'||aud==='customer')(data.users||[]).filter(u=>!u.blocked).forEach(u=>sendTo('customer',u.id,u.phone));
      if(aud==='all'||aud==='vendor')data.restaurants.filter(r=>!r.blocked).forEach(r=>sendTo('vendor',r.id));
      if(aud==='all'||aud==='rider')data.riders.filter(r=>!r.blocked).forEach(r=>sendTo('rider',r.id));
      await save();return send(res,200,{ok:true,count,message:count+' জনের কাছে নোটিফিকেশন পাঠানো হয়েছে 📣'})}
    if(p==='/api/admin/export'&&req.method==='GET'){const type=u.searchParams.get('type')||'orders';
      if(type==='backup'){const clone=JSON.parse(JSON.stringify(data));
        const strip=o=>{if(!o||typeof o!=='object')return;delete o.passHash;delete o.salt;delete o.pin;Object.values(o).forEach(strip)};
        strip(clone);delete clone.otps;delete clone.pushTokens;delete clone.adminPin;delete clone.adminPhone;delete clone.adminPassHash;delete clone.adminSalt;delete clone.adminRevoked;delete clone.adminEmail;delete clone.adminUser;
        res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Content-Disposition':'attachment; filename="doorfast-backup.json"',...secHeaders(res,false)});
        return res.end(JSON.stringify({exportedAt:new Date().toISOString(),data:clone},null,2))}
      let rows=[];
      if(type==='orders'){rows=[['Order','Date','Restaurant','Customer','Phone','Address','Items','Subtotal','DeliveryFee','Discount','PlatformFee','VAT','Total','Payment','Status','Refunded','Rider']];
        data.orders.forEach(o=>rows.push([o.id,o.createdAt,o.restaurantName,o.customer&&o.customer.name,o.customer&&o.customer.phone,o.customer&&o.customer.address,(o.items||[]).map(i=>i.name+' x'+i.qty).join('; '),o.subtotal,o.deliveryFee,o.discount||0,o.platformFee||0,o.vat||0,o.total,payMethod(o),o.status,o.refunded?'yes':'',o.riderName||'']))}
      else if(type==='sales'){const byDay={};data.orders.filter(o=>o.status==='delivered').forEach(o=>{const d=String(o.createdAt||'').slice(0,10);byDay[d]=byDay[d]||{orders:0,sales:0,cash:0,paid:0};byDay[d].orders++;byDay[d].sales+=o.total;if(payMethod(o)==='cash')byDay[d].cash+=o.total;else byDay[d].paid+=o.total});
        rows=[['Date','DeliveredOrders','Sales','CashSales','OnlineSales']];Object.keys(byDay).sort().forEach(d=>rows.push([d,byDay[d].orders,byDay[d].sales,byDay[d].cash,byDay[d].paid]))}
      else if(type==='users'){rows=[['Kind','ID','Name','Phone','Email','Blocked']];
        (data.users||[]).forEach(x=>rows.push(['customer',x.id,x.name,x.phone||'',x.email||'',x.blocked?'yes':'']));
        data.restaurants.forEach(x=>rows.push(['vendor',x.id,x.name,x.phone||'',x.email||'',x.blocked?'yes':'']));
        data.riders.forEach(x=>rows.push(['rider',x.id,x.name,x.phone||'',x.email||'',x.blocked?'yes':'']))}
      else return send(res,400,{ok:false,message:'রিপোর্টের ধরন ঠিক নয়'});
      const csv='\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\n');
      res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="doorfast-'+type+'.csv"',...secHeaders(res,false)});
      return res.end(csv)}

    if(p==='/api/admin/dispatch-settings'&&req.method==='POST'){const b=await body(req);
      data.settings=data.settings||{};
      if(b.riderBaseFee!=null)data.settings.riderBaseFee=Math.max(0,Math.min(1000,+b.riderBaseFee||0));
      if(b.riderPerKm!=null)data.settings.riderPerKm=Math.max(0,Math.min(500,+b.riderPerKm||0));
      await save();return send(res,200,{ok:true,settings:data.settings,message:'রাইডার চার্জ সেটিং সেভ হয়েছে ✅'})}
    if(p==='/api/admin/pin'&&req.method==='POST')return send(res,403,{ok:false,message:'এডমিন PIN অপশন বন্ধ। Gmail OTP অথবা পাসওয়ার্ড ব্যবহার করুন।'})
  }
  return send(res,404,{ok:false,message:'পাওয়া যায়নি'});
 }catch(e){if(e&&e.status)return send(res,e.status,{ok:false,message:e.message});console.error('handler',(e&&e.message)||'error');if(res.headersSent)return res.end();return send(res,500,{ok:false,message:'সার্ভার সমস্যা। একটু পরে আবার চেষ্টা করুন।'})}
};
const server=http.createServer(handler);server.headersTimeout=15000;server.requestTimeout=60000;server.keepAliveTimeout=5000;
module.exports=handler;
module.exports._test={sendPush,pushTargets,verifyFirebaseIdToken,loginByPhone,loginByEmail,validEmail,notify,getData:()=>data,setData:d=>{data=normalize(d)},pendingPush:()=>pendingPush};
if(require.main===module)server.listen(PORT,'0.0.0.0',()=>console.log('DoorFast server চলছে: http://localhost:'+PORT+'  Admin: http://localhost:'+PORT+'/admin'));

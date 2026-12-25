// DoorFast server — zero dependencies, Node.js plain http, JSON file DB
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000;
const DB=process.env.VERCEL?'/tmp/doorfast-data.json':path.join(__dirname,'data.json');
function menu(arr,prefix){return arr.map((x,i)=>({id:(prefix||'r')+'m'+(i+1),name:x[0],price:x[1],emoji:x[2]||'🍽️',available:true}))}
function seed(){return{
 adminPin:'1234',adminUser:'admin',adminPassHash:null,adminPv:0,users:[],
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
 ],
 riders:[{id:'d1',name:'রাইডার রহিম',phone:'01700000001',pin:'2222',active:true},{id:'d2',name:'রাইডার করিম',phone:'01700000002',pin:'3333',active:true}],
 orders:[],
 notifications:[],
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
 d.orders=d.orders||[];d.notifications=d.notifications||[];d.otps=d.otps||[];d.riderLocations=d.riderLocations||{};d.users=d.users||[];d.adminUser=d.adminUser||'admin';d.adminPv=d.adminPv||0;
 d.restaurants.forEach((r,i)=>{if(!r.phone)r.phone='0171000000'+(i+1);r.pv=r.pv||0});
 d.riders.forEach(r=>{r.pv=r.pv||0});return d}
async function loadData(){
 if(KV_URL&&KV_TOKEN){try{const r=await fetch(KV_URL+'/get/doorfast-data',{headers:{Authorization:'Bearer '+KV_TOKEN}});
   const j=await r.json();if(j&&j.result){let v=JSON.parse(j.result);if(typeof v==='string')v=JSON.parse(v);data=normalize(v);return}}catch(e){console.error('KV load',e)}}
 try{data=normalize(JSON.parse(fs.readFileSync(DB,'utf8')))}catch(e){data=seed()}
}
async function save(){try{fs.writeFileSync(DB,JSON.stringify(data,null,2))}catch(e){console.error('save',e)}
 if(KV_URL&&KV_TOKEN){try{await fetch(KV_URL+'/set/doorfast-data',{method:'POST',headers:{Authorization:'Bearer '+KV_TOKEN,'Content-Type':'application/json'},body:JSON.stringify(data)})}catch(e){console.error('KV save',e)}}}
const SECRET=process.env.TOKEN_SECRET||'doorfast-test-secret-change-me';
function signToken(sess){const payload=Buffer.from(JSON.stringify({...sess,exp:Date.now()+7*24*3600*1000})).toString('base64url');
 const sig=crypto.createHmac('sha256',SECRET).update(payload).digest('base64url');return payload+'.'+sig}
function verifyToken(t){try{const [payload,sig]=String(t||'').split('.');if(!payload||!sig)return null;
 const exp=crypto.createHmac('sha256',SECRET).update(payload).digest('base64url');
 if(sig.length!==exp.length||!crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(exp)))return null;
 const sess=JSON.parse(Buffer.from(payload,'base64url').toString());if(sess.exp<Date.now())return null;
 // PIN বদলালে পুরনো টোকেন বাতিল
 if(sess.role==='admin'&&sess.pin!=null&&String(sess.pin)!==String(data.adminPin))return null;
 if(sess.role==='admin'&&sess.pv!=null&&sess.pv!==(data.adminPv||0))return null;
 if(sess.role==='customer'){const u=(data.users||[]).find(x=>x.id===sess.id);if(!u||(sess.pv||0)!==(u.pv||0))return null}
 if(sess.role==='vendor'){const r=data.restaurants.find(x=>x.id===sess.id);if(!r||(sess.pin!=null&&String(sess.pin)!==String(r.pin))||(sess.pv!=null&&sess.pv!==(r.pv||0)))return null}
 if(sess.role==='rider'){const r=data.riders.find(x=>x.id===sess.id);if(!r||!r.active||(sess.pin!=null&&String(sess.pin)!==String(r.pin))||(sess.pv!=null&&sess.pv!==(r.pv||0)))return null}
 return sess}catch(e){return null}}
function distKm(a,b,c,d){const R=6371,t=x=>x*Math.PI/180;const x=Math.sin(t(c-a)/2)**2+Math.cos(t(a))*Math.cos(t(c))*Math.sin(t(d-b)/2)**2;return 2*R*Math.asin(Math.sqrt(x))}
function zoneCheck(lat,lng){if(lat==null||lng==null||isNaN(lat)||isNaN(lng))return{ok:false,msg:'লোকেশন পাওয়া যায়নি। লোকেশন চালু করুন বা টেস্ট লোকেশন বেছে নিন।'};
 for(const z of data.zones){if(z.active&&distKm(+lat,+lng,z.lat,z.lng)<=z.radiusKm)return{ok:true,zone:z}}
 return{ok:false,msg:'দুঃখিত, আপনি আমাদের ডেলিভারি জোনের বাইরে আছেন। এই এলাকায় এখনো ডেলিভারি চালু হয়নি।'}}
function send(res,code,obj){const b=JSON.stringify(obj);res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type,x-token','Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS'});res.end(b)}
function body(req){return new Promise(r=>{let s='';req.on('data',c=>{s+=c;if(s.length>200000)req.destroy()});req.on('end',()=>{try{r(JSON.parse(s||'{}'))}catch(e){r({})}})})}
function auth(req){return verifyToken(req.headers['x-token'])}
const STATUS_BN={new:'নতুন অর্ডার',accepted:'Vendor গ্রহণ করেছে',preparing:'তৈরি হচ্ছে',ready:'তৈরি — রাইডারের অপেক্ষায়',rider_assigned:'রাইডার নিয়োগ হয়েছে',delivering:'ডেলিভারি চলছে',delivered:'পৌঁছে গেছে',rejected:'Vendor বাতিল করেছে',cancelled:'বাতিল'};
function freshLoc(riderId){const l=riderId&&data.riderLocations?data.riderLocations[riderId]:null;
 if(!l)return null;const age=Date.now()-new Date(l.updatedAt).getTime();
 return {...l,ageSeconds:Math.max(0,Math.round(age/1000)),fresh:age<5*60*1000}}
function freshCustomerLoc(o){const l=o&&o.customerLocation;if(!l)return null;
 const age=Date.now()-new Date(l.updatedAt).getTime();
 return {...l,ageSeconds:Math.max(0,Math.round(age/1000)),fresh:age<10*60*1000}}
function pubOrder(o){const l=freshLoc(o.riderId),c=freshCustomerLoc(o);
 return{...o,statusBn:STATUS_BN[o.status]||o.status,riderLocation:(l&&l.fresh)?l:null,customerLocation:(c&&c.fresh)?c:null}}
function pubRest(r){const{pin,passHash,salt,pv,...x}=r;return x}

// ---- নোটিফিকেশন সিস্টেম ----
function notify(toRole,toId,title,body,orderId,toPhone){
 data.notifications=data.notifications||[];
 data.notifications.unshift({id:'n'+Date.now()+Math.floor(Math.random()*100000),toRole,toId:String(toId||''),toPhone:toPhone?normPhone(toPhone):null,title,body,orderId:orderId||null,read:false,createdAt:new Date().toISOString()});
 if(data.notifications.length>1000)data.notifications=data.notifications.slice(0,1000)}
function notifyCustomer(o,title,body){notify('customer',o.customerId||normPhone(o.customer&&o.customer.phone),title,body,o.id,o.customer&&o.customer.phone)}
function notifyVendor(o,title,body){notify('vendor',o.restaurantId,title,body,o.id)}
function notifyAdmin(o,title,body){notify('admin','admin',title,body,o&&o.id)}
function notifyRider(o,riderId,title,body){notify('rider',riderId,title,body,o&&o.id)}
function orderBrief(o){return '#'+o.id+' • '+(o.restaurantName||'')+' • মোট ৳'+o.total}
function notifyStatus(o){
 const st=o.status;
 if(st==='accepted')notifyCustomer(o,'✅ অর্ডার গ্রহণ করা হয়েছে',orderBrief(o)+' — রেস্টুরেন্ট আপনার অর্ডার গ্রহণ করেছে।');
 else if(st==='preparing')notifyCustomer(o,'👨‍🍳 খাবার তৈরি হচ্ছে',orderBrief(o)+' — আপনার খাবার তৈরি হচ্ছে।');
 else if(st==='ready'){notifyCustomer(o,'🍽️ খাবার তৈরি',orderBrief(o)+' — খাবার তৈরি, রাইডারের অপেক্ষায়।');
   data.riders.filter(r=>r.active).forEach(r=>notifyRider(o,r.id,'🛵 নতুন ডেলিভারি আছে',orderBrief(o)+' — ডেলিভারি নিতে অ্যাপ খুলুন।'))}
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
function notifMatcher(req,guestPhone){
 const sess=auth(req);
 if(sess){
   if(sess.role==='customer'){const u=(data.users||[]).find(x=>x.id===sess.id);const ph=u?normPhone(u.phone):'';
     return n=>n.toRole==='customer'&&(n.toId===sess.id||(ph&&n.toPhone===ph))}
   if(sess.role==='admin')return n=>n.toRole==='admin';
   return n=>n.toRole===sess.role&&n.toId===String(sess.id)}
 const ph=normPhone(guestPhone||'');
 if(validPhone(ph))return n=>n.toRole==='customer'&&n.toPhone===ph;
 return null}


// ---- অ্যাকাউন্ট সিস্টেম ----
function normPhone(v){let x=String(v||'').replace(/[^0-9]/g,'');if(x.startsWith('880'))x='0'+x.slice(3);return x}
function validPhone(v){return /^01[3-9][0-9]{8}$/.test(normPhone(v))}
function hashPass(pass,salt){salt=salt||crypto.randomBytes(16).toString('hex');return{salt,hash:crypto.scryptSync(String(pass),salt,32).toString('hex')}}
function checkPass(ent,pass,fallback){if(ent&&ent.passHash&&ent.salt){try{return crypto.timingSafeEqual(Buffer.from(hashPass(pass,ent.salt).hash),Buffer.from(ent.passHash))}catch(e){return false}}return fallback!=null&&String(pass)===String(fallback)}
function setPass(ent,pass){const h=hashPass(pass);ent.salt=h.salt;ent.passHash=h.hash;ent.pv=(ent.pv||0)+1}
function pubUser(u){return{id:u.id,name:u.name,phone:u.phone,address:u.address||'',role:'customer'}}
function custSess(u){return{role:'customer',id:u.id,name:u.name,phone:u.phone,pv:u.pv||0}}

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
const handler=async(req,res)=>{
 const u=new URL(req.url,'http://x'); const p=u.searchParams.get('__path')?('/'+u.searchParams.get('__path')):u.pathname;
 if(req.method==='OPTIONS')return send(res,200,{ok:true});
 try{
  if(p.startsWith('/api/'))await loadData();
  if(p==='/'||p==='/admin'){const f=path.join(__dirname,p==='/admin'?'admin.html':'website.html');res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(fs.readFileSync(f))}
  if(p==='/api/health'){let kv='off';if(KV_URL&&KV_TOKEN){try{const r=await fetch(KV_URL+'/set/doorfast-health',{method:'POST',headers:{Authorization:'Bearer '+KV_TOKEN},body:JSON.stringify('ok')});kv='set:'+r.status+':'+(await r.text()).slice(0,80)}catch(e){kv='err:'+e.message}}return send(res,200,{ok:true,app:'DoorFast',kv,time:new Date().toISOString()})}
  if(p==='/api/zones')return send(res,200,{zones:data.zones});
  if(p==='/api/zone-check'&&req.method==='POST'){const b=await body(req);
    if(b.source==='test'){const tz=data.zones.find(x=>x.active&&x.id===b.zoneId)||data.zones.find(x=>x.active);if(tz){b.lat=tz.lat;b.lng=tz.lng}}
    const z=zoneCheck(b.lat,b.lng);return send(res,z.ok?200:403,{ok:z.ok,zone:z.zone||null,message:z.ok?('আপনি '+z.zone.name+' জোনের ভেতরে আছেন ✅'):z.msg})}
  if(p==='/api/restaurants')return send(res,200,{restaurants:data.restaurants.map(pubRest)});
  if(p==='/api/vendors')return send(res,200,{vendors:data.restaurants.map(r=>({id:r.id,name:r.name,open:r.open}))});
  if(p==='/api/riders')return send(res,200,{riders:data.riders.map(r=>({id:r.id,name:r.name,active:r.active}))});

  if(p==='/api/auth/register'&&req.method==='POST'){const b=await body(req);
    const phone=normPhone(b.phone);
    if(!b.name||!String(b.name).trim())return send(res,400,{ok:false,message:'আপনার নাম দিন'});
    if(!validPhone(phone))return send(res,400,{ok:false,message:'সঠিক মোবাইল নম্বর দিন (যেমন 01712345678)'});
    if(!b.password||String(b.password).length<4)return send(res,400,{ok:false,message:'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের দিন'});
    data.users=data.users||[];
    if(data.users.some(u=>normPhone(u.phone)===phone))return send(res,409,{ok:false,message:'এই মোবাইল নম্বরে আগেই অ্যাকাউন্ট আছে। লগইন করুন।'});
    const u={id:'u'+Date.now(),name:String(b.name).trim(),phone,address:b.address||'',pv:0,createdAt:new Date().toISOString()};
    setPass(u,b.password);u.pv=0;data.users.push(u);await save();
    return send(res,201,{ok:true,token:signToken(custSess(u)),user:pubUser(u),message:'অ্যাকাউন্ট তৈরি হয়েছে 🎉'})}
  if(p==='/api/auth/login'&&req.method==='POST'){const b=await body(req);const role=b.role||'customer';const idf=String(b.phone||b.username||'').trim();const pass=b.password;
    if(!pass)return send(res,400,{ok:false,message:'পাসওয়ার্ড দিন'});
    if(role==='customer'){const u=(data.users||[]).find(x=>normPhone(x.phone)===normPhone(idf));
      if(!u||!checkPass(u,pass,null))return send(res,401,{ok:false,message:'মোবাইল নম্বর বা পাসওয়ার্ড ভুল হয়েছে'});
      return send(res,200,{ok:true,token:signToken(custSess(u)),user:pubUser(u)})}
    if(role==='vendor'){const r=data.restaurants.find(x=>normPhone(x.phone)===normPhone(idf)||x.id===idf);
      if(!r||!checkPass(r,pass,r.pin))return send(res,401,{ok:false,message:'মোবাইল নম্বর বা পাসওয়ার্ড ভুল হয়েছে'});
      return send(res,200,{ok:true,token:signToken({role:'vendor',id:r.id,name:r.name,pin:String(r.pin),pv:r.pv||0}),role:'vendor',id:r.id,name:r.name,phone:r.phone})}
    if(role==='rider'){const r=data.riders.find(x=>normPhone(x.phone)===normPhone(idf)||x.id===idf);
      if(!r||!r.active||!checkPass(r,pass,r.pin))return send(res,401,{ok:false,message:'মোবাইল নম্বর বা পাসওয়ার্ড ভুল হয়েছে'});
      return send(res,200,{ok:true,token:signToken({role:'rider',id:r.id,name:r.name,pin:String(r.pin),pv:r.pv||0}),role:'rider',id:r.id,name:r.name,phone:r.phone})}
    if(role==='admin'){const ent={passHash:data.adminPassHash,salt:data.adminSalt};
      if(idf.toLowerCase()!==String(data.adminUser||'admin').toLowerCase()||!checkPass(ent,pass,data.adminPin))return send(res,401,{ok:false,message:'ইউজারনেম বা পাসওয়ার্ড ভুল হয়েছে'});
      return send(res,200,{ok:true,token:signToken({role:'admin',pin:String(data.adminPin),pv:data.adminPv||0}),role:'admin',name:'এডমিন'})}
    return send(res,400,{ok:false,message:'ভুল অ্যাকাউন্ট ধরন'})}
  if(p==='/api/auth/me'){const s=auth(req);if(!s)return send(res,401,{ok:false,message:'লগইন করুন'});
    if(s.role==='customer'){const u=data.users.find(x=>x.id===s.id);return send(res,200,{ok:true,user:pubUser(u)})}
    return send(res,200,{ok:true,user:{role:s.role,id:s.id||null,name:s.name||'এডমিন'}})}
  if(p==='/api/auth/profile'&&req.method==='POST'){const s=auth(req);if(!s||s.role!=='customer')return send(res,401,{ok:false,message:'লগইন করুন'});
    const b=await body(req);const u=data.users.find(x=>x.id===s.id);
    if(b.name)u.name=String(b.name).trim();if(b.address!=null)u.address=b.address;await save();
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
      await save();return send(res,200,{ok:true,token:signToken({role:'admin',pin:String(data.adminPin),pv:data.adminPv}),message:'পাসওয়ার্ড বদল হয়েছে ✅'})}
    setPass(ent,b.newPassword);await save();
    const sess=s.role==='customer'?custSess(ent):{role:s.role,id:ent.id,name:ent.name,pin:String(ent.pin),pv:ent.pv};
    return send(res,200,{ok:true,token:signToken(sess),message:'পাসওয়ার্ড বদল হয়েছে ✅'})}
  if(p==='/api/my/orders'){const s=auth(req);if(!s||s.role!=='customer')return send(res,401,{ok:false,message:'লগইন করুন'});
    const u=data.users.find(x=>x.id===s.id);
    return send(res,200,{orders:data.orders.filter(o=>o.customerId===s.id||normPhone(o.customer&&o.customer.phone)===normPhone(u.phone)).map(pubOrder)})}

  if(p==='/api/otp/status')return send(res,200,{ok:true,testMode:OTP_TEST_MODE,smsConfigured:!OTP_TEST_MODE,
    message:OTP_TEST_MODE?'টেস্ট মোড: SMS provider যোগ করা হয়নি, OTP কোড অ্যাপেই দেখানো হবে।':'SMS দিয়ে OTP পাঠানো হবে।'});
  if(p==='/api/otp/send'&&req.method==='POST'){const b=await body(req);
    const role=['customer','vendor','rider'].includes(b.role)?b.role:'customer';
    const phone=normPhoneIntl(b.phone);
    if(!validOtpPhone(phone))return send(res,400,{ok:false,message:'সঠিক মোবাইল নম্বর দিন (যেমন 01712345678 বা 05xxxxxxxx)'});
    if(role==='vendor'&&!data.restaurants.some(x=>phoneEq(x.phone,phone)))
      return send(res,404,{ok:false,message:'এই মোবাইলে কোনো Vendor অ্যাকাউন্ট নেই। এডমিনের কাছে নম্বরটি যোগ করুন।'});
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
    if(!OTP_TEST_MODE){try{await sendSms(phone,code)}catch(e){console.error('SMS send',e);
      data.otps=data.otps.filter(o=>o.id!==rec.id);await save();
      return send(res,502,{ok:false,message:'SMS পাঠানো যায়নি। একটু পরে আবার চেষ্টা করুন।'})}}
    await save();
    const exists=role==='customer'?(data.users||[]).some(u=>phoneEq(u.phone,phone)):true;
    return send(res,200,{ok:true,testMode:OTP_TEST_MODE,expiresIn:300,resendIn:60,isNew:role==='customer'&&!exists,
      ...(OTP_TEST_MODE?{devCode:code}:{}),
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
      if(!u){const name=String(b.name||'').trim();
        if(!name)return send(res,200,{ok:true,needName:true,message:'নতুন অ্যাকাউন্টের জন্য আপনার নাম দিন, তারপর আবার যাচাই করুন।'});
        u={id:'u'+now,name,phone,address:b.address||'',pv:0,createdAt:new Date().toISOString(),otpOnly:true};
        data.users.push(u);isNew=true}
      data.otps=data.otps.filter(o=>o.id!==rec.id);await save();
      return send(res,200,{ok:true,token:signToken(custSess(u)),user:pubUser(u),isNew,
        message:isNew?'অ্যাকাউন্ট তৈরি হয়েছে 🎉 স্বাগতম '+u.name:'স্বাগতম '+u.name+' 🎉'})}
    if(role==='vendor'){const r=data.restaurants.find(x=>phoneEq(x.phone,phone));
      if(!r)return send(res,404,{ok:false,message:'এই মোবাইলে কোনো Vendor অ্যাকাউন্ট নেই।'});
      data.otps=data.otps.filter(o=>o.id!==rec.id);await save();
      return send(res,200,{ok:true,token:signToken({role:'vendor',id:r.id,name:r.name,pin:String(r.pin),pv:r.pv||0}),role:'vendor',id:r.id,name:r.name,phone:r.phone,message:'স্বাগতম '+r.name+' 🎉'})}
    const r=data.riders.find(x=>x.active&&phoneEq(x.phone,phone));
    if(!r)return send(res,404,{ok:false,message:'এই মোবাইলে কোনো রাইডার অ্যাকাউন্ট নেই।'});
    data.otps=data.otps.filter(o=>o.id!==rec.id);await save();
    return send(res,200,{ok:true,token:signToken({role:'rider',id:r.id,name:r.name,pin:String(r.pin),pv:r.pv||0}),role:'rider',id:r.id,name:r.name,phone:r.phone,message:'স্বাগতম '+r.name+' 🎉'})}
  if(p==='/api/login'&&req.method==='POST'){const b=await body(req);let sess=null;
    if(b.role==='admin'&&String(b.pin)===String(data.adminPin))sess={role:'admin',pin:String(b.pin)};
    if(b.role==='vendor'){const r=data.restaurants.find(x=>x.id===b.id);if(r&&String(b.pin)===String(r.pin))sess={role:'vendor',id:r.id,name:r.name,pin:String(b.pin)}}
    if(b.role==='rider'){const r=data.riders.find(x=>x.id===b.id);if(r&&r.active&&String(b.pin)===String(r.pin))sess={role:'rider',id:r.id,name:r.name,pin:String(b.pin)}}
    if(!sess)return send(res,401,{ok:false,message:'PIN ভুল হয়েছে'});
    const t=signToken(sess);const {pin,...pub}=sess;return send(res,200,{ok:true,token:t,...pub})}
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
    for(const it of (b.items||[])){const m=r.menu.find(x=>x.id===it.id);const q=Math.min(20,Math.max(0,parseInt(it.qty)||0));if(m&&m.available&&q>0){items.push({id:m.id,name:m.name,price:m.price,qty:q});sub+=m.price*q}}
    if(!items.length)return send(res,400,{ok:false,message:'এই খাবারগুলো এখন পাওয়া যাচ্ছে না। মেনু আবার লোড করে অর্ডার করুন।'});
    const fee=sub>=300&&r.id==='r2'?0:r.fee;
    const o={customerId:acct?acct.id:null,id:'DF'+Date.now().toString().slice(-6)+Math.floor(Math.random()*90+10),restaurantId:r.id,restaurantName:r.name,customer:b.customer,items,subtotal:sub,deliveryFee:fee,total:sub+fee,payment:'ক্যাশ অন ডেলিভারি',status:'new',riderId:null,riderName:null,zoneId:z.zone.id,zoneName:z.zone.name,createdAt:new Date().toISOString(),history:[{status:'new',at:new Date().toISOString()}]};
    data.orders.unshift(o);notifyVendor(o,'🔔 নতুন অর্ডার এসেছে',orderBrief(o)+' • '+(o.customer.name||'')+' • '+(o.customer.address||''));notifyAdmin(o,'🔔 নতুন অর্ডার',orderBrief(o));notifyCustomer(o,'🎉 অর্ডার সফল হয়েছে',orderBrief(o)+' — রেস্টুরেন্টের গ্রহণের অপেক্ষায়।');await save();return send(res,201,{ok:true,order:pubOrder(o),message:'অর্ডার সফল হয়েছে 🎉'})}
  if(p==='/api/orders'&&req.method==='GET'){const phone=u.searchParams.get('phone'),id=u.searchParams.get('id');
    let list=data.orders;if(id)list=list.filter(o=>o.id===id);if(phone)list=list.filter(o=>o.customer.phone===phone);
    return send(res,200,{orders:list.map(pubOrder)})}
  if(p==='/api/order-location/customer'&&req.method==='POST'){const b=await body(req);
    const o=data.orders.find(x=>x.id===b.orderId);
    if(!o)return send(res,404,{ok:false,message:'অর্ডার পাওয়া যায়নি'});
    const norm=v=>String(v||'').replace(/[^0-9]/g,'').replace(/^880/,'0');
    if(!b.phone||norm(b.phone)!==norm(o.customer&&o.customer.phone))
      return send(res,403,{ok:false,message:'মোবাইল নম্বর মিলছে না, লাইভ লোকেশন দেওয়া যায়নি। অর্ডারের মোবাইল নম্বরটাই ব্যবহার করুন।'});
    if(b.stop){o.customerLocation=null;await save();return send(res,200,{ok:true,message:'লাইভ লোকেশন বন্ধ করা হয়েছে'})}
    if(['delivered','cancelled','rejected'].includes(o.status))
      return send(res,400,{ok:false,message:'অর্ডার শেষ হয়ে গেছে, লাইভ লোকেশন আর লাগবে না।'});
    const lat=+b.lat,lng=+b.lng;
    if(isNaN(lat)||isNaN(lng)||lat<-90||lat>90||lng<-180||lng>180)return send(res,400,{ok:false,message:'সঠিক লোকেশন পাওয়া যায়নি'});
    o.customerLocation={lat,lng,updatedAt:new Date().toISOString()};await save();
    return send(res,200,{ok:true,customerLocation:freshCustomerLoc(o),message:'আপনার লাইভ লোকেশন রাইডার দেখতে পাচ্ছে 📍'})}
  if((p==='/api/order-location'||/^\/api\/orders\/[^/]+\/location$/.test(p))&&req.method==='GET'){
    const id=u.searchParams.get('id')||decodeURIComponent(p.split('/')[3]||'');
    const o=data.orders.find(x=>x.id===id);
    if(!o)return send(res,404,{ok:false,location:null,message:'অর্ডার পাওয়া যায়নি'});
    const zone=data.zones.find(z=>z.id===o.zoneId);
    const cl=freshCustomerLoc(o);
    const custLive=(cl&&cl.fresh)?cl:null;
    const base={ok:true,orderId:o.id,status:o.status,statusBn:STATUS_BN[o.status]||o.status,riderName:o.riderName||null,
      customer:custLive?{lat:custLive.lat,lng:custLive.lng}:(o.customer&&o.customer.lat!=null)?{lat:+o.customer.lat,lng:+o.customer.lng}:null,
      customerLocation:custLive,
      customerMessage:custLive?'কাস্টমারের লাইভ লোকেশন দেখানো হচ্ছে 🏠':'কাস্টমারের লাইভ লোকেশন এখনো পাওয়া যায়নি',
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
  // vendor
  if(p.startsWith('/api/vendor/')){const s=auth(req);if(!s||s.role!=='vendor')return send(res,401,{ok:false,message:'লগইন করুন'});
    const r=data.restaurants.find(x=>x.id===s.id);
    if(p==='/api/vendor/orders')return send(res,200,{orders:data.orders.filter(o=>o.restaurantId===s.id).map(pubOrder),restaurant:pubRest(r)});
    let m=p.match(/^\/api\/vendor\/orders\/(.+)\/status$/);
    if(m&&req.method==='POST'){const b=await body(req);const o=data.orders.find(x=>x.id===m[1]&&x.restaurantId===s.id);
      if(!o)return send(res,404,{ok:false,message:'অর্ডার পাওয়া যায়নি'});
      if(!['accepted','preparing','ready','rejected'].includes(b.status))return send(res,400,{ok:false,message:'ভুল স্ট্যাটাস'});
      const flow={new:['accepted','rejected'],accepted:['preparing','rejected'],preparing:['ready'],ready:[],rider_assigned:[],delivering:[],delivered:[],rejected:[],cancelled:[]};
      if(!(flow[o.status]||[]).includes(b.status))return send(res,400,{ok:false,message:'এই অবস্থা থেকে এটা করা যাবে না (এখন: '+(STATUS_BN[o.status]||o.status)+')'});
      o.status=b.status;o.history.push({status:b.status,at:new Date().toISOString()});notifyStatus(o);await save();return send(res,200,{ok:true,order:pubOrder(o)})}
    if(p==='/api/vendor/restaurant'&&req.method==='POST'){const b=await body(req);if(typeof b.open==='boolean')r.open=b.open;await save();return send(res,200,{ok:true,restaurant:pubRest(r)})}
    if(p==='/api/vendor/menu'&&req.method==='POST'){const b=await body(req);const it=r.menu.find(x=>x.id===b.itemId);if(it&&typeof b.available==='boolean')it.available=b.available;await save();return send(res,200,{ok:true,restaurant:pubRest(r)})}
    if(p==='/api/vendor/menu/manage'&&req.method==='POST'){const b=await body(req);r.menu=r.menu||[];
      const clean=()=>{const name=String(b.name||'').trim(),price=Math.round(+b.price);
        if(!name)return{err:'খাবারের নাম দিন'};if(!(price>0)||price>100000)return{err:'সঠিক দাম দিন (টাকায়)'};
        return{name,price,cat:String(b.cat||r.cat||'খাবার').trim().slice(0,40),emoji:String(b.emoji||'🍽️').slice(0,4),desc:String(b.desc||'').trim().slice(0,200)}};
      if(b.action==='add'){const c=clean();if(c.err)return send(res,400,{ok:false,message:c.err});
        const it={id:r.id+'m'+Date.now(),...c,available:b.available!==false};r.menu.push(it);await save();
        return send(res,201,{ok:true,item:it,restaurant:pubRest(r),message:'খাবার যোগ হয়েছে 🎉'})}
      const it=r.menu.find(x=>x.id===b.itemId);if(!it)return send(res,404,{ok:false,message:'খাবার পাওয়া যায়নি'});
      if(b.action==='edit'){const c=clean();if(c.err)return send(res,400,{ok:false,message:c.err});Object.assign(it,c);if(typeof b.available==='boolean')it.available=b.available;await save();
        return send(res,200,{ok:true,item:it,restaurant:pubRest(r),message:'খাবার আপডেট হয়েছে ✅'})}
      if(b.action==='delete'){r.menu=r.menu.filter(x=>x.id!==b.itemId);await save();
        return send(res,200,{ok:true,restaurant:pubRest(r),message:'খাবার মুছে ফেলা হয়েছে'})}
      if(b.action==='toggle'){it.available=b.available!==false;await save();return send(res,200,{ok:true,item:it,restaurant:pubRest(r)})}
      return send(res,400,{ok:false,message:'ভুল কাজ'})}
  }
  // rider
  if(p.startsWith('/api/rider/')){const s=auth(req);if(!s||s.role!=='rider')return send(res,401,{ok:false,message:'লগইন করুন'});
    if(p==='/api/rider/location'&&req.method==='POST'){const b=await body(req);
      const lat=+b.lat,lng=+b.lng;
      if(isNaN(lat)||isNaN(lng)||lat<-90||lat>90||lng<-180||lng>180)return send(res,400,{ok:false,message:'সঠিক লোকেশন পাওয়া যায়নি'});
      let orderId=b.orderId||null;
      if(orderId){const o=data.orders.find(x=>x.id===orderId);if(!o||o.riderId!==s.id)orderId=null}
      if(!orderId){const act=data.orders.find(x=>x.riderId===s.id&&['rider_assigned','delivering'].includes(x.status));orderId=act?act.id:null}
      data.riderLocations=data.riderLocations||{};
      const loc={riderId:s.id,riderName:s.name,lat,lng,orderId,updatedAt:new Date().toISOString()};
      data.riderLocations[s.id]=loc;await save();
      return send(res,200,{ok:true,location:loc,message:'লাইভ লোকেশন পাঠানো হয়েছে 📍'})}
    if(p==='/api/rider/orders'){const today=new Date().toDateString();
      const mine=data.orders.filter(o=>o.riderId===s.id);
      const earn=mine.filter(o=>o.status==='delivered'&&new Date(o.createdAt).toDateString()===today).reduce((a,o)=>a+o.deliveryFee,0);
      return send(res,200,{available:data.orders.filter(o=>o.status==='ready'&&!o.riderId).map(pubOrder),mine:mine.map(pubOrder),earningsToday:earn})}
    let m=p.match(/^\/api\/rider\/orders\/(.+)\/(accept|pickup|delivered)$/);
    if(m&&req.method==='POST'){const o=data.orders.find(x=>x.id===m[1]);if(!o)return send(res,404,{ok:false,message:'অর্ডার পাওয়া যায়নি'});
      if(m[2]==='accept'){if(o.status!=='ready'&&o.status!=='rider_assigned')return send(res,400,{ok:false,message:'অর্ডার এখনো তৈরি হয়নি'});if(o.riderId&&o.riderId!==s.id)return send(res,400,{ok:false,message:'অন্য রাইডার নিয়েছে'});o.riderId=s.id;o.riderName=s.name;o.status='rider_assigned'}
      if(m[2]==='pickup'){if(o.status!=='rider_assigned')return send(res,400,{ok:false,message:'আগে ডেলিভারি নিন'});if(o.riderId!==s.id)return send(res,403,{ok:false,message:'এই অর্ডার আপনার নয়'});o.status='delivering'}
      if(m[2]==='delivered'){if(o.status!=='delivering')return send(res,400,{ok:false,message:'আগে পিকআপ করুন'});if(o.riderId!==s.id)return send(res,403,{ok:false,message:'এই অর্ডার আপনার নয়'});o.status='delivered'}
      o.history.push({status:o.status,at:new Date().toISOString()});notifyStatus(o);await save();return send(res,200,{ok:true,order:pubOrder(o)})}
  }
  // admin
  if(p.startsWith('/api/admin/')){const s=auth(req);if(!s||s.role!=='admin')return send(res,401,{ok:false,message:'এডমিন লগইন করুন'});
    if(p==='/api/admin/overview'){const today=new Date().toDateString();
      return send(res,200,{zones:data.zones,restaurants:data.restaurants.map(pubRest),riders:data.riders.map(({pin,passHash,salt,pv,...x})=>x),customers:(data.users||[]).map(pubUser),
        orders:data.orders.map(pubOrder),otp:{testMode:OTP_TEST_MODE,smsConfigured:!OTP_TEST_MODE},riderLocations:data.riders.map(r=>freshLoc(r.id)).filter(Boolean),
        stats:{totalOrders:data.orders.length,todayOrders:data.orders.filter(o=>new Date(o.createdAt).toDateString()===today).length,
        pending:data.orders.filter(o=>!['delivered','rejected','cancelled'].includes(o.status)).length,
        sales:data.orders.filter(o=>o.status==='delivered').reduce((a,o)=>a+o.total,0)}})}
    if(p==='/api/admin/zones'&&req.method==='POST'){const b=await body(req);
      if(!b.name||isNaN(+b.lat)||isNaN(+b.lng)||!(+b.radiusKm>0))return send(res,400,{ok:false,message:'জোনের নাম, lat, lng ও radius (km) ঠিকমতো দিন'});
      const z={id:'z'+Date.now(),name:b.name,lat:+b.lat,lng:+b.lng,radiusKm:+b.radiusKm,active:b.active!==false};
      data.zones.push(z);await save();return send(res,201,{ok:true,zone:z})}
    let zm=p.match(/^\/api\/admin\/zones\/(.+)$/);
    if(zm&&req.method==='PUT'){const b=await body(req);const z=data.zones.find(x=>x.id===zm[1]);if(!z)return send(res,404,{ok:false,message:'জোন পাওয়া যায়নি'});
      if(b.name)z.name=b.name;if(b.lat!=null)z.lat=+b.lat;if(b.lng!=null)z.lng=+b.lng;if(b.radiusKm!=null)z.radiusKm=+b.radiusKm;if(typeof b.active==='boolean')z.active=b.active;
      await save();return send(res,200,{ok:true,zone:z})}
    if(zm&&req.method==='DELETE'){data.zones=data.zones.filter(x=>x.id!==zm[1]);await save();return send(res,200,{ok:true})}
    if(p==='/api/admin/riders'&&req.method==='POST'){const b=await body(req);if(!b.name||(!b.pin&&!b.password))return send(res,400,{ok:false,message:'রাইডারের নাম ও PIN/পাসওয়ার্ড দিন'});if(b.phone&&!validPhone(b.phone))return send(res,400,{ok:false,message:'রাইডারের সঠিক মোবাইল নম্বর দিন'});if(b.phone&&data.riders.some(x=>normPhone(x.phone)===normPhone(b.phone)))return send(res,409,{ok:false,message:'এই মোবাইলে আগেই রাইডার অ্যাকাউন্ট আছে'});
      const r={id:'d'+Date.now(),name:b.name,phone:normPhone(b.phone)||'',pin:String(b.pin||b.password),active:true,pv:0};if(b.password)setPass(r,b.password),r.pv=0;data.riders.push(r);await save();return send(res,201,{ok:true,rider:{id:r.id,name:r.name}})}
    if(p==='/api/admin/restaurants'&&req.method==='POST'){const b=await body(req);if(!b.name)return send(res,400,{ok:false,message:'রেস্টুরেন্টের নাম দিন'});
      const r={id:'r'+Date.now(),name:b.name,emoji:b.emoji||'🍽️',cat:b.cat||'খাবার',rating:4.5,time:b.time||'30-40 মিনিট',fee:+b.fee||40,offer:'',open:true,pin:String(b.pin||b.password||'1111'),phone:normPhone(b.phone)||'',pv:0,menu:menu([['স্পেশাল আইটেম',200,'🍽️']])};
      if(b.password){setPass(r,b.password);r.pv=0}data.restaurants.push(r);await save();return send(res,201,{ok:true,restaurant:pubRest(r)})}
    let om=p.match(/^\/api\/admin\/orders\/(.+)$/);
    if(om&&req.method==='POST'){const b=await body(req);const o=data.orders.find(x=>x.id===om[1]);if(!o)return send(res,404,{ok:false,message:'অর্ডার পাওয়া যায়নি'});
      if(b.riderId){const rd=data.riders.find(x=>x.id===b.riderId);if(rd){o.riderId=rd.id;o.riderName=rd.name;if(o.status==='ready'||o.status==='new')o.status='rider_assigned'}}
      if(b.status&&STATUS_BN[b.status])o.status=b.status;
      o.history.push({status:o.status,at:new Date().toISOString()});notifyStatus(o);await save();return send(res,200,{ok:true,order:pubOrder(o)})}
    if(p==='/api/admin/pin'&&req.method==='POST'){const b=await body(req);if(!b.pin||String(b.pin).length<4)return send(res,400,{ok:false,message:'কমপক্ষে ৪ সংখ্যার PIN দিন'});data.adminPin=String(b.pin);await save();return send(res,200,{ok:true})}
  }
  return send(res,404,{ok:false,message:'পাওয়া যায়নি'});
 }catch(e){console.error(e);return send(res,500,{ok:false,message:'সার্ভার সমস্যা: '+e.message})}
};
const server=http.createServer(handler);
module.exports=handler;
if(require.main===module)server.listen(PORT,'0.0.0.0',()=>console.log('DoorFast server চলছে: http://localhost:'+PORT+'  Admin: http://localhost:'+PORT+'/admin'));

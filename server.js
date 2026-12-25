// DoorFast server — zero dependencies, Node.js plain http, JSON file DB
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000;
const DB=process.env.VERCEL?'/tmp/doorfast-data.json':path.join(__dirname,'data.json');
function menu(arr,prefix){return arr.map((x,i)=>({id:(prefix||'r')+'m'+(i+1),name:x[0],price:x[1],emoji:x[2]||'🍽️',available:true}))}
function seed(){return{
 adminPin:'1234',
 zones:[{id:'z2',name:'উত্তরা, ঢাকা',lat:23.8759,lng:90.3795,radiusKm:5,active:true}],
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
 riderLocations:{}
}}
let data=seed();
const KV_URL=process.env.KV_REST_API_URL||process.env.UPSTASH_REDIS_REST_URL||'';
const KV_TOKEN=process.env.KV_REST_API_TOKEN||process.env.UPSTASH_REDIS_REST_TOKEN||'';
function normalize(d){if(!d||!d.restaurants)return seed();
 d.restaurants.forEach(r=>{(r.menu||[]).forEach((m,i)=>{m.id=r.id+'m'+(i+1)})});
 if(!d.zones||!d.zones.length)d.zones=seed().zones;
 d.zones=d.zones.filter(z=>!z.name.includes('মিরপুর'));if(!d.zones.some(z=>z.name==='উত্তরা, ঢাকা'))d.zones.push({id:'z2',name:'উত্তরা, ঢাকা',lat:23.8759,lng:90.3795,radiusKm:5,active:true});
 d.orders=d.orders||[];d.riderLocations=d.riderLocations||{};return d}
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
 if(sess.role==='admin'&&String(sess.pin)!==String(data.adminPin))return null;
 if(sess.role==='vendor'){const r=data.restaurants.find(x=>x.id===sess.id);if(!r||String(sess.pin)!==String(r.pin))return null}
 if(sess.role==='rider'){const r=data.riders.find(x=>x.id===sess.id);if(!r||!r.active||String(sess.pin)!==String(r.pin))return null}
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
function pubRest(r){const{pin,...x}=r;return x}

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
  if(p==='/api/login'&&req.method==='POST'){const b=await body(req);let sess=null;
    if(b.role==='admin'&&String(b.pin)===String(data.adminPin))sess={role:'admin',pin:String(b.pin)};
    if(b.role==='vendor'){const r=data.restaurants.find(x=>x.id===b.id);if(r&&String(b.pin)===String(r.pin))sess={role:'vendor',id:r.id,name:r.name,pin:String(b.pin)}}
    if(b.role==='rider'){const r=data.riders.find(x=>x.id===b.id);if(r&&r.active&&String(b.pin)===String(r.pin))sess={role:'rider',id:r.id,name:r.name,pin:String(b.pin)}}
    if(!sess)return send(res,401,{ok:false,message:'PIN ভুল হয়েছে'});
    const t=signToken(sess);const {pin,...pub}=sess;return send(res,200,{ok:true,token:t,...pub})}
  if(p==='/api/orders'&&req.method==='POST'){const b=await body(req);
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
    const o={id:'DF'+Date.now().toString().slice(-6)+Math.floor(Math.random()*90+10),restaurantId:r.id,restaurantName:r.name,customer:b.customer,items,subtotal:sub,deliveryFee:fee,total:sub+fee,payment:'ক্যাশ অন ডেলিভারি',status:'new',riderId:null,riderName:null,zoneId:z.zone.id,zoneName:z.zone.name,createdAt:new Date().toISOString(),history:[{status:'new',at:new Date().toISOString()}]};
    data.orders.unshift(o);await save();return send(res,201,{ok:true,order:pubOrder(o),message:'অর্ডার সফল হয়েছে 🎉'})}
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
      o.status=b.status;o.history.push({status:b.status,at:new Date().toISOString()});await save();return send(res,200,{ok:true,order:pubOrder(o)})}
    if(p==='/api/vendor/restaurant'&&req.method==='POST'){const b=await body(req);if(typeof b.open==='boolean')r.open=b.open;await save();return send(res,200,{ok:true,restaurant:pubRest(r)})}
    if(p==='/api/vendor/menu'&&req.method==='POST'){const b=await body(req);const it=r.menu.find(x=>x.id===b.itemId);if(it&&typeof b.available==='boolean')it.available=b.available;await save();return send(res,200,{ok:true,restaurant:pubRest(r)})}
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
      o.history.push({status:o.status,at:new Date().toISOString()});await save();return send(res,200,{ok:true,order:pubOrder(o)})}
  }
  // admin
  if(p.startsWith('/api/admin/')){const s=auth(req);if(!s||s.role!=='admin')return send(res,401,{ok:false,message:'এডমিন লগইন করুন'});
    if(p==='/api/admin/overview'){const today=new Date().toDateString();
      return send(res,200,{zones:data.zones,restaurants:data.restaurants.map(pubRest),riders:data.riders.map(({pin,...x})=>x),
        orders:data.orders.map(pubOrder),riderLocations:data.riders.map(r=>freshLoc(r.id)).filter(Boolean),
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
    if(p==='/api/admin/riders'&&req.method==='POST'){const b=await body(req);if(!b.name||!b.pin)return send(res,400,{ok:false,message:'রাইডারের নাম ও PIN দিন'});
      const r={id:'d'+Date.now(),name:b.name,phone:b.phone||'',pin:String(b.pin),active:true};data.riders.push(r);await save();return send(res,201,{ok:true,rider:{id:r.id,name:r.name}})}
    if(p==='/api/admin/restaurants'&&req.method==='POST'){const b=await body(req);if(!b.name)return send(res,400,{ok:false,message:'রেস্টুরেন্টের নাম দিন'});
      const r={id:'r'+Date.now(),name:b.name,emoji:b.emoji||'🍽️',cat:b.cat||'খাবার',rating:4.5,time:b.time||'30-40 মিনিট',fee:+b.fee||40,offer:'',open:true,pin:String(b.pin||'1111'),menu:menu([['স্পেশাল আইটেম',200,'🍽️']])};
      data.restaurants.push(r);await save();return send(res,201,{ok:true,restaurant:pubRest(r)})}
    let om=p.match(/^\/api\/admin\/orders\/(.+)$/);
    if(om&&req.method==='POST'){const b=await body(req);const o=data.orders.find(x=>x.id===om[1]);if(!o)return send(res,404,{ok:false,message:'অর্ডার পাওয়া যায়নি'});
      if(b.riderId){const rd=data.riders.find(x=>x.id===b.riderId);if(rd){o.riderId=rd.id;o.riderName=rd.name;if(o.status==='ready'||o.status==='new')o.status='rider_assigned'}}
      if(b.status&&STATUS_BN[b.status])o.status=b.status;
      o.history.push({status:o.status,at:new Date().toISOString()});await save();return send(res,200,{ok:true,order:pubOrder(o)})}
    if(p==='/api/admin/pin'&&req.method==='POST'){const b=await body(req);if(!b.pin||String(b.pin).length<4)return send(res,400,{ok:false,message:'কমপক্ষে ৪ সংখ্যার PIN দিন'});data.adminPin=String(b.pin);await save();return send(res,200,{ok:true})}
  }
  return send(res,404,{ok:false,message:'পাওয়া যায়নি'});
 }catch(e){console.error(e);return send(res,500,{ok:false,message:'সার্ভার সমস্যা: '+e.message})}
};
const server=http.createServer(handler);
module.exports=handler;
if(require.main===module)server.listen(PORT,'0.0.0.0',()=>console.log('DoorFast server চলছে: http://localhost:'+PORT+'  Admin: http://localhost:'+PORT+'/admin'));

'use strict';
const http=require('node:http'), fs=require('node:fs'), crypto=require('node:crypto');
const {MongoClient}=require('mongodb');
const {cities,places}=require('node:vm').runInNewContext(fs.readFileSync(__dirname+'/data.js','utf8')+';({cities,places})');
const code=(process.env.ADMIN_PANEL_CODE||'').trim();
const client=process.env.MONGODB_URI?new MongoClient(process.env.MONGODB_URI,{serverSelectionTimeoutMS:4500}):null;
const store=client?.db(process.env.DB_NAME||'darsi').collection('wakelni_restaurants');
const {createService}=require('./order-service');
const orderDB=client?.db(process.env.DB_NAME||'darsi').collection('wakelni_orders');
const reviewDB=client?.db(process.env.DB_NAME||'darsi').collection('wakelni_feedback');
const catalog=require('./catalog');
const defaults={'مشاوي':8,'برغر':1,'بيتزا':2,'شاورما':3,'سمك':9,'دجاج':5,'متنوع':12};
const sessions=new Map(),attempts=new Map(),random=()=>crypto.randomBytes(32).toString('hex');
const fail=(msg,status=400)=>{throw Object.assign(new Error(msg),{status})};
function str(s,n,required=false){
 if(s==null)s='';
 if(typeof s!=='string'||s.trim().length>n||/[<>\x00-\x08]/.test(s)||(required&&!s.trim()))fail('راجع الحقول المطلوبة وطول النصوص وتجنب علامتي < و >');
 return s.trim()
}
function validate(p,prev){
 const n=str(p.n,80,true),k=str(p.k,20,true),c=p.c;
 if(!Object.hasOwn(defaults,k)||!Number.isInteger(c)||!cities[c])fail('اختر المدينة والتصنيف');
 const phone=str(p.phone,22).replace(/[ -]/g,'').replace(/^0(?!0)/,'+964').replace(/^(00)?964/,'+964');
 if(phone&&!/^\+964\d{7,11}$/.test(phone))fail('تحقق من رقم الهاتف العراقي');
 if(!Array.isArray(p.menu)||p.menu.length>120)fail('الحد الأقصى ١٢٠ وجبة');
 const menu=p.menu.map(m=>{
  if(!m||!Number.isSafeInteger(m.price)||m.price<1||m.price>99999999)fail('اكتب سعر كل وجبة بالدينار كعدد صحيح موجب');
  return {...catalog.mealInfo(m,str,fail),name:str(m.name,70,true),details:str(m.details,300),price:m.price,available:m.available!==false}
 });
 if(!prev&&!menu.length&&!p.hidden)fail('أضف وجبة واحدة على الأقل');
 const fee=p.fee??null;
 if(fee!==null&&(!Number.isInteger(fee)||fee<0||fee>1000000))fail('تحقق من أجور التوصيل');
 const item={...catalog.placeInfo(p,str,fail),n,k,c,phone,menu,fee,paused:p.paused===true,a:str(p.a,130),details:str(p.details,700),hours:str(p.hours,100),hidden:p.hidden===true,
 en:prev?.en||'',img:prev?.k===k?prev.img:defaults[k],rev:(prev?.rev||0)+1,updated:Date.now(),photo:prev?.photo||''};
 if(p.photo!=null){
  if(p.photo&&(!/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/=]+$/.test(p.photo)||p.photo.length>340000))fail('الصورة غير صالحة');
  item.photo=p.photo||'';
 }
 return item
}
async function listing(db){
 const map=new Map(places.map(p=>[p.id,{...p,rev:0,menu:[]}]));
 for(const {_id,...p} of await db.find({},{projection:{photo:0}}).toArray())map.set(_id,{...p,id:_id});
 return [...map.values()].sort((a,b)=>(b.updated||0)-(a.updated||0))
}
const types={js:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml',webp:'image/webp'};
function make(db=store,orders=orderDB,feedback=reviewDB){
const service=createService({restaurants:db,orders,places,feedback});
let pending;
function publicList(){
 if(!pending)pending=catalog.directory(db,feedback,listing,places).finally(()=>{pending=null});
 return pending
}
const base=(process.env.PUBLIC_SITE_URL||'https://darsi-ziay.onrender.com').replace(/\/+$/,'')+'/';
return http.createServer(async(req,res)=>{
 const path=req.url.split('?')[0],post=req.method==='POST';
 const send=(s,type='application/json',status=200)=>{
  const raw=typeof s==='string'||Buffer.isBuffer(s)?s:JSON.stringify(s);
  if(!post&&status===200&&type.startsWith('text/')&&raw.length>900&&req.method==='GET'){
   res.setHeader('Vary','Accept-Encoding');
   if(/\bgzip\b/.test(req.headers['accept-encoding']||'')){
    res.writeHead(status,{'Content-Type':type,'Content-Encoding':'gzip'});
    const zip=require('node:zlib').createGzip({level:5});zip.on('error',()=>res.destroy());
    zip.pipe(res);zip.end(raw);return
   }
  }
  res.writeHead(status,{'Content-Type':type});res.end(raw)
 };
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');
 res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Permissions-Policy','geolocation=(self), microphone=(), camera=()');
 try{
 if(path==='/health'||path==='/api/health')return send({ok:true});
 if(path==='/api/order/ready'&&!post){
  if(!db||!code)fail('استقبال الطلبات متوقف',503);
  await service.init();return send({ok:true})
 }
 if(path==='/api/ratings'&&!post){
  return send((await publicList()).filter(p=>p.rating).map(p=>({id:p.id,rating:p.rating})))
 }
 if(path==='/data.js'){
 const records=await publicList();
 return send('const cities='+JSON.stringify(cities)+',places='+JSON.stringify(records)+',requestMenu='+JSON.stringify(catalog.requests)+';','text/javascript; charset=utf-8')
 }
 // The stable /media/ URL works with both the web client and previous Android clients.
 const studio=path.match(/^\/media\/studio7_([1-7]|alex|aref|amiri)$/);
 if(studio){
  if(!['GET','HEAD'].includes(req.method))fail('القراءة فقط',405);
  const font=studio[1].length>1;
  const file=__dirname+'/studio/'+studio[1]+(font?'.woff2':'.webp');
  const raw=await fs.promises.readFile(file);
  res.setHeader('Content-Length',raw.length);
  res.setHeader('Cache-Control','public, max-age=31536000, immutable');
  return send(req.method==='HEAD'?'':raw,font?'font/woff2':'image/webp')
 }
 if(path==='/studio/LICENSE.txt')return send(await fs.promises.readFile(__dirname+'/studio/LICENSE.txt'),'text/plain; charset=utf-8');
 if(path==='/robots.txt')return send('User-agent: *\nDisallow: /api/\nDisallow: /admin\nSitemap: '+base+'sitemap.xml\n','text/plain');
 if(path==='/sitemap.xml'){
  const rows=await publicList();
  return send('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+[base,...rows.map(p=>base+'?restaurant='+encodeURIComponent(p.id))].map(u=>'<url><loc>'+u+'</loc></url>').join('')+'</urlset>','application/xml')
 }
 const picture=path.match(/^\/media\/picture60_([12]|[12][1-8])$/);
 if(picture){
  if(req.method!=='GET'&&req.method!=='HEAD')fail('القراءة فقط',405);
  const file=__dirname+'/season/'+picture[1]+'.webp';
  const raw=await fs.promises.readFile(file);
  res.setHeader('Content-Length',raw.length);
  res.setHeader('Cache-Control','public, max-age=2592000, immutable');
  return send(req.method==='HEAD'?'':raw,'image/webp')
 }
 const reel=path.match(/^\/media\/table(51|60)_([1-8])$/);
 if(reel){
  if(req.method!=='GET'&&req.method!=='HEAD')fail('القراءة فقط',405);
  const file=__dirname+(reel[1]==='60'?'/season/':'/clips/')+reel[2]+'.mp4';
  const {size}=await fs.promises.stat(file);
  const range=req.headers.range;
  const headers={'Content-Type':'video/mp4','Accept-Ranges':'bytes','Cache-Control':'public, max-age=2592000, immutable'};
  let start=0,end=size-1;
  if(range){
   const m=/^bytes=(\d*)-(\d*)$/.exec(range);
   if(m?.[1]){start=Number(m[1]);if(m[2])end=Math.min(Number(m[2]),size-1)}
   else if(m?.[2])start=Math.max(size-Number(m[2]),0);
   else start=size;
   if(start>end||start>=size||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)){
    res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end()
   }
   headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
  }
  res.writeHead(range?206:200,{...headers,'Content-Length':end-start+1});
  if(req.method==='HEAD')return res.end();
  const input=fs.createReadStream(file,{start,end});
  input.on('error',()=>res.destroy());
  res.on('close',()=>input.destroy());
  return input.pipe(res)
 }
 const match=path.match(/^\/media\/([a-zA-Z0-9_-]{1,90})$/);
 if(match){
 const doc=await db.findOne({_id:match[1],hidden:false},{projection:{photo:1}});
 if(!doc?.photo)fail('لا توجد صورة',404);
 return send(Buffer.from(doc.photo.split(',')[1],'base64'),'image/jpeg')
 }
 if(path.startsWith('/api/manager/')||path.startsWith('/api/order/')){
 const customer=path.startsWith('/api/order/');
 if(customer&&!post)fail('استخدم الإرسال',405);
 if(customer&&(!db||!code))fail('خدمة الطلبات غير متاحة حالياً',503);
 if(!db||!code)fail('راجع إعدادات MONGODB_URI و ADMIN_PANEL_CODE في Render',503);
 let now=Date.now(), body={};
 const token=(req.headers.cookie||'').match(/(?:^|; *)wak_session=([a-f0-9]{64})(?:;|$)/)?.[1];
 if(post){
 if(req.headers['x-wak']!=='1'||req.headers['content-type']!=='application/json'||(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host))fail('طلب غير مسموح',403);
 let items=[],bytes=0;for await(const chunk of req){bytes+=chunk.length;if(bytes>(customer?16000:620000))fail('حجم الطلب كبير',413);items.push(chunk)}
 try{body=JSON.parse(Buffer.concat(items).toString())}catch{fail('طلب غير صالح')}
 if(!body||typeof body!=='object')fail('طلب غير صالح')
 }
 if(customer){
   const ip=(req.headers['x-forwarded-for']||req.socket.remoteAddress).split(',').pop().trim();
   return send(await service.customer(path.slice('/api/order/'.length),body,ip))
 }
 const cookie=(v,t)=>res.setHeader('Set-Cookie','wak_session='+v+'; Path=/api/manager/; HttpOnly; Secure; SameSite=Strict; Max-Age='+t);
 if(path==='/api/manager/login'&&post){
 for(const [a,b] of attempts)if(b.until<now)attempts.delete(a);
 for(const [t,end] of sessions)if(end<now)sessions.delete(t);
 const ip=(req.headers['x-forwarded-for']||req.socket.remoteAddress).split(',').pop().trim();
 const rate=attempts.get(ip)||{count:0,until:now+300000};
 if(rate.count>=7)fail('انتظر خمس دقائق قبل المحاولة مجدداً',429);
 const hash=s=>crypto.createHash('sha256').update(s).digest();
 if(typeof body.code!=='string'||!crypto.timingSafeEqual(hash(body.code.trim()),hash(code))){
 rate.count++;attempts.set(ip,rate);fail('رمز الإدارة غير صحيح',401)}
 attempts.delete(ip);const t=random();sessions.set(t,now+8*3600000);cookie(t,28800);return send({ok:true})
 }
 if(!(sessions.get(token)>now))fail('يلزم تسجيل الدخول',401);
 if(path==='/api/manager/orders'&&post)return send(await service.list(body));
 if(path==='/api/manager/advance'&&post)return send(await service.update(body));
 if(path==='/api/manager/logout'&&post){sessions.delete(token);cookie('',0);return send({ok:true})}
 if(path==='/api/manager/list'&&!post)return send({cities,items:await listing(db),categories:Object.keys(defaults)});
 if(path==='/api/manager/save'&&post){
 const id=body.id||crypto.randomUUID();
 if(typeof id!=='string'||!/^[-\w]{1,90}$/.test(id))fail('معرف غير صحيح');
 const old=await db.findOne({_id:id}),prev=old||places.find(p=>p.id===id);
 if(body.id&&!prev)fail('المطعم غير موجود',404);
 if((body.rev||0)!==(prev?.rev||0))fail('تغيّر المطعم، حدّث الصفحة',409);
 const doc=validate(body,prev);doc.hasPhoto=!!doc.photo;
 if(old){const r=await db.replaceOne({_id:id,rev:old.rev},{_id:id,...doc});if(!r.matchedCount)fail('حدّث الصفحة قبل الحفظ',409)}
 else await db.insertOne({_id:id,...doc});
 return send({id,rev:doc.rev})
 }
 fail('غير موجود',404)
 }
 const name=path==='/admin'||path==='/admin/'?'admin.html':path==='/'||path==='/ibn_alhaytham_student_portal.html'?'index.html':path.slice(1);
 if(!/^(index\.html|logo\.svg|style\.css|app\.js|admin\.(html|js|css)|img\/\d+\.webp)$/.test(name))fail('غير موجود',404);
 if(name==='index.html'){
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; frame-src https://www.openstreetmap.org; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
 const html=await fs.promises.readFile(__dirname+'/index.html','utf8');
 let rows;
 try{rows=await publicList()}catch{rows=[]}
 return send(catalog.page(html,new URL(req.url,base),rows,cities,base),'text/html; charset=utf-8')
 }
 if(name==='admin.html')res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
 return send(await fs.promises.readFile(__dirname+'/'+name),types[name.split('.').pop()]+'; charset=utf-8')
 }catch(e){send({error:e.status?e.message:'تعذّر الوصول إلى البيانات. أعد المحاولة.'},'application/json',e.status||503)}
})}
module.exports={make,validate};
if(require.main===module)make().listen(process.env.PORT||3000,'0.0.0.0');

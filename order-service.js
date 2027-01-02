'use strict';
// Restaurant IDs are public. Customer receipts are private, high-entropy capabilities.
// Never return delivery fields or the capability in an unauthenticated response.
const {randomBytes, createHash}=require('node:crypto');
const hash=s=>createHash('sha256').update(s).digest('hex');
const problem=(msg,status=400)=>{throw Object.assign(new Error(msg),{status})};
const day=86400000;
const transition={pending:['accepted','cancelled'],accepted:['preparing','cancelled'],preparing:['delivery','cancelled'],delivery:['done','cancelled']};
const digits=s=>s.replace(/[٠-٩]/g,x=>x.charCodeAt(0)-1632).replace(/[۰-۹]/g,x=>x.charCodeAt(0)-1776);
function text(x,n){
 if(x==null)return '';
 if(typeof x!=='string'||x.length>n||/[<>\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069]/u.test(x))problem('راجع النص والطول المسموح');
 return x.trim();
}
function mobile(x){
 const s=digits(text(x,26)).replace(/[ ()-]/g,'').replace(/^(?:00964|\+?964|0)/,'');
 if(!/^7\d{9}$/.test(s))problem('اكتب رقم موبايل عراقي من ١١ رقم يبدأ بـ 07');
 return '+964'+s;
}
function delivery(body){
 if(body.consent!==true)problem('تحتاج الموافقة على مشاركة بيانات التوصيل');
 const phone=mobile(body.phone),address=text(body.address,210);
 let point=null;
 if(body.point!=null){
  const {lat,lng}=body.point;
  if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat<28||lat>38||lng<38||lng>49.5)problem('الموقع خارج نطاق الخدمة. حدّد عنواناً داخل العراق');
  point={lat:+lat.toFixed(5),lng:+lng.toFixed(5)}
 }
 if(!point&&address.length<6)problem('حدد الموقع أو اكتب المنطقة وأقرب نقطة دالة');
 return {phone,address,point};
}
function quote(body,p){
 if(!p||p.hidden||p.paused||body.rev!==(p.rev||0))problem('تغيّرت القائمة أو توقف استقبال الطلبات. حدّث الصفحة وراجع طلبك',409);
 const custom=text(body.custom,400),note=text(body.note,240);
 if(!Array.isArray(body.lines)||body.lines.length>35)problem('قائمة الطلب غير صالحة');
 const seen=new Set();
 const lines=body.lines.map(x=>{
  if(!Number.isInteger(x?.idx)||x.idx<0||seen.has(x.idx)||!Number.isInteger(x.qty)||x.qty<1||x.qty>30)problem('راجع كميات الوجبات');
  seen.add(x.idx);
  const m=p.menu?.[x.idx];
  if(!m||m.available===false||!Number.isSafeInteger(m.price)||m.price<1)problem('إحدى الوجبات غير متاحة حالياً',409);
  return {name:m.name,qty:x.qty,price:m.price}
 });
 if(custom?(custom.length<3||lines.length>0):!lines.length)problem('أضف وجبة أو اكتب طلباً خاصاً منفصلاً');
 const subtotal=custom?null:lines.reduce((sum,m)=>sum+m.price*m.qty,0),fee=p.fee??null;
 const total=subtotal!=null&&fee!=null?subtotal+fee:null;
 if(total!== (body.total??null)||subtotal!==(body.subtotal??null))problem('السعر تغيّر. راجع القائمة قبل التأكيد',409);
 return {restaurant:p.n,restaurantId:body.id,city:p.c,lines,custom,note,fee,subtotal,total}
}
function receipt(o){
 const {ref,restaurant,status,created,updated,lines,custom,subtotal,fee,total}=o;
 return {ref,restaurant,status,created,updated,lines,custom,subtotal,fee,total};
}
function manager(o){
 return {...receipt(o),city:o.city,address:o.address,phone:o.phone,point:o.point,note:o.note};
}
const limits=new Map();
function limit(key,max){
 const now=Date.now();
 if(limits.size>12000)for(const [k,v] of limits)if(v.until<=now)limits.delete(k);
 let rate=limits.get(key);
 if(!rate||rate.until<=now){rate={count:0,until:now+10*60000};limits.set(key,rate)}
 if(++rate.count>max)problem('طلبات كثيرة. حاول بعد قليل',429)
}
function createService({orders,restaurants,places,feedback}){
 let ready;
 async function init(){
  if(!orders)problem('خدمة الطلبات غير متاحة حالياً',503);
  if(!ready)ready=Promise.all([
   orders.createIndex({expireAt:1},{expireAfterSeconds:0}),
   orders.createIndex({ref:1},{unique:true}),
   orders.createIndex({created:-1})
  ]).catch(e=>{ready=null;throw e});
  await ready
 }
 const current=()=>({expireAt:{$gt:new Date()}});
 async function customer(action,body,ip){
  limit('ip:'+hash(ip),120);
  if(!['create','status','cancel'].includes(action))problem('مسار غير معروف',404);
  if(typeof body.token!=='string'||!/^[a-f0-9]{64}$/.test(body.token))problem('معرّف الطلب غير صالح');
  await init();
  const _id=hash(body.token);
  const filter={_id,...current()};
  const existing=await orders.findOne(filter);
  if(action==='status'||action==='cancel'){
   if(!existing)problem('الطلب غير موجود أو انتهت مدة المتابعة',404);
   if(action==='status'){
    const answer=receipt(existing);
    if(body.review!=null){
     if(!feedback)problem('التقييم غير متاح حالياً',503);
     if(existing.status!=='done')problem('التقييم بعد التسليم فقط',409);
     if(!Number.isInteger(body.review)||body.review<1||body.review>5)problem('اختر من نجمة إلى خمس نجوم');
     try{
      await feedback.insertOne({_id:hash('rating:'+_id),restaurantId:existing.restaurantId,stars:body.review})
     }catch(e){if(e.code!==11000)throw e}
    }
    if(existing.status==='done'&&feedback){
     const prior=await feedback.findOne({_id:hash('rating:'+_id)});
     answer.review=prior?.stars||null
    }
    return answer
   }
   const updated=await orders.findOneAndUpdate({...filter,status:'pending'},{$set:{status:'cancelled',updated:Date.now()},$unset:{phone:'',address:'',point:'',note:''}},{returnDocument:'after'});
   if(!updated)problem('لم يعد الإلغاء متاحاً. حدّث الحالة',409);
   return receipt(updated)
  }
  // Retry with the same key returns the original receipt even after a lost response.
  if(existing)return receipt(existing);
  if(typeof body.id!=='string'||!/^[-\w]{1,90}$/.test(body.id))problem('اختر مطعماً');
  const dest=delivery(body);
  const p=await restaurants.findOne({_id:body.id},{projection:{photo:0}})||places.find(x=>x.id===body.id);
  const order=quote(body,p);
  limit('create:'+hash(ip),15);
  limit('tel:'+hash(dest.phone),5);
  const now=Date.now();
  const doc={_id,ref:randomBytes(6).toString('hex').toUpperCase(),created:now,updated:now,expireAt:new Date(now+7*day),status:'pending',...order,...dest};
  try{await orders.insertOne(doc)}catch(e){
   if(e.code===11000){const same=await orders.findOne(filter);if(same)return receipt(same)}
   throw e;
  }
  return receipt(doc)
 }
 async function list(body){
  await init();
  const filter=current();
  if(body.before!=null){if(!Number.isSafeInteger(body.before))problem('تاريخ غير صالح');filter.created={$lt:body.before}}
  if(body.active===true)filter.status={$in:Object.keys(transition)};
  const data=await orders.find(filter).sort({created:-1}).limit(51).toArray();
  return {items:data.slice(0,50).map(manager),more:data.length>50};
 }
 async function update(body){
  await init();
  if(typeof body.ref!=='string'||!/^[A-F0-9]{12}$/.test(body.ref))problem('رمز غير صالح');
  const filter={ref:body.ref,...current()};
  const o=await orders.findOne(filter);
  if(!o||o.status!==body.prev||!transition[o.status]?.includes(body.status))problem('تغيّرت حالة الطلب. حدّث الطلبات',409);
  const set={status:body.status,updated:Date.now()};
  if(body.status==='accepted'){
   if(body.confirmed!==true)problem('أكد الاتفاق مع الزبون على المبلغ والتوصيل');
   if(o.total==null){
    if(!Number.isSafeInteger(body.total)||body.total<Math.max(1,o.subtotal||0,(o.fee||0)+(o.custom?1:0))||body.total>999999999)problem('أدخل المبلغ النهائي شاملاً التوصيل');
    set.total=body.total;
    if(o.subtotal!=null)set.fee=body.total-o.subtotal
   }
  }
  const change={$set:set};
  if(!transition[body.status])change.$unset={phone:'',address:'',point:'',note:''};
  const updated=await orders.findOneAndUpdate({...filter,status:o.status},change,{returnDocument:'after'});
  if(!updated)problem('تغيّرت حالة الطلب. حدّث الطلبات',409);
  return manager(updated)
 }
 return {customer,list,update,init}
}
module.exports={createService,mobile,quote,delivery};

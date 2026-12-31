'use strict';
const {randomUUID}=require('node:crypto');
const subjects=[
 ['organic','الكيمياء العضوية','د. هدى','Atom'],
 ['inorganic','الكيمياء اللاعضوية','د. رياض','FlaskRound'],
 ['analysis','الكيمياء التحليلية','د. جاسم','FlaskConical'],
 ['biology','علوم الحياة','د. سوزان','Dna'],
 ['safety','السلامة والأمن الكيميائي','أستاذ حيدر','ShieldCheck'],
 ['math','الرياضيات والإحصاء','م.م. إيمان','Calculator'],
 ['computer','حاسوب 1','م. سوسن','Laptop'],
 ['english','اللغة الإنكليزية','د. ميادة','Languages']
].map(([id,title,teacher,symbol])=>({id,title,teacher,symbol}));
function fail(message,status=400){throw Object.assign(Error(message),{clientStatus:status})}
function course(id){return subjects.find(s=>s.id===id)||fail('مادة غير صالحة.')}
function clean(s){
 if(typeof s!=='string'||!s.trim()||s.length>1500)fail('اكتب نصاً من ١ إلى ١٥٠٠ حرف.');
 return s.trim();
}
function register({app,database,auth,currentAccount,publicUser,adminPanelAuth,noCache,sendError,jwt,secret,ObjectId}){
 const boxes=()=>database().collection('faculty_boxes');
 const questions=()=>database().collection('faculty_questions');
 const wrap=fn=>async(req,res)=>{
   noCache(res);
   try{res.json(await fn(req))}
   catch(e){sendError(res,e.clientStatus||500,e.clientStatus?e.message:'تعذّر إتمام الطلب. حاول مجدداً.')}
 };
 async function student(req){
   const u=await currentAccount(req.session);
   if(!u)fail('سجّل الدخول مجدداً.',401);
   return publicUser(u);
 }
 async function list(req,filter,teacher=false){
   const page=Number(req.query.page||1);
   if(!Number.isSafeInteger(page)||page<1||page>100000)fail('صفحة غير صالحة.');
   if(req.query.status==='open')filter.answered=false;
   if(req.query.status==='done')filter.answered=true;
   const projection={subject:1,question:1,created:1,reply:1,replied:1,...(teacher?{name:1}:{})};
   const rows=await questions().find(filter,{projection}).sort({created:-1,_id:-1}).skip((page-1)*15).limit(16).toArray();
   return {items:rows.slice(0,15),more:rows.length>15};
 }
 app.get('/api/faculty',auth,wrap(async req=>{
   const filter={owner:(await student(req)).id};
   if(req.query.subject)filter.subject=course(req.query.subject).id;
   return {subjects,...await list(req,filter)};
 }));
 app.post('/api/faculty',auth,wrap(async req=>{
   const u=await student(req), subject=course(req.body?.subject).id, question=clean(req.body?.question);
   if(await questions().countDocuments({owner:u.id,created:{$gte:new Date(Date.now()-60000)}},{limit:6})>=6)
     fail('انتظر دقيقة قبل إرسال استفسار آخر.',429);
   await questions().insertOne({owner:u.id,name:u.fullName,subject,question,created:new Date(),answered:false});
   return {ok:true};
 }));
 app.get('/api/admin/faculty',adminPanelAuth,wrap(async()=>({subjects})));
 app.post('/api/admin/faculty/:subject',adminPanelAuth,wrap(async req=>{
   const {id}=course(req.params.subject),action=req.body?.action;
   if(!['link','revoke'].includes(action))fail('إجراء غير صالح.');
   const version={version:randomUUID()};
   const box=await boxes().findOneAndUpdate({_id:id},action==='revoke'?{$set:version}:{$setOnInsert:version},
     {upsert:true,returnDocument:'after'});
   if(action==='revoke')return {ok:true};
   return {token:jwt.sign({course:id,version:box.version},secret,{audience:'faculty-inbox',noTimestamp:true})};
 }));
 async function authorize(req){
   const denied=()=>fail('رابط غير صالح أو ملغى. اطلب رابطاً جديداً من الإدارة.',403);
   let payload;
   try{
     const header=req.headers.authorization||'';
     if(!header.startsWith('Bearer '))return denied();
     payload=jwt.verify(header.slice(7),secret,{audience:'faculty-inbox',algorithms:['HS256']});
   }catch{return denied()}
   if(payload.course!==req.params.subject||typeof payload.version!=='string')return denied();
   const item=course(payload.course);
   if((await boxes().findOne({_id:item.id}))?.version!==payload.version)return denied();
   return item;
 }
 app.get('/api/inbox/:subject',wrap(async req=>{
   const item=await authorize(req);
   return {course:item,...await list(req,{subject:item.id},true)};
 }));
 app.post('/api/inbox/:subject/:id',wrap(async req=>{
   const item=await authorize(req);
   if(!/^[a-f0-9]{24}$/.test(req.params.id))fail('استفسار غير صالح.');
   const saved=await questions().updateOne({_id:new ObjectId(req.params.id),subject:item.id,answered:false},
     {$set:{reply:clean(req.body?.reply),replied:new Date(),answered:true}});
   if(!saved.matchedCount)fail('الاستفسار غير متاح أو تمت الإجابة عنه مسبقاً.',409);
   return {ok:true};
 }));
 return async()=>{
   await questions().createIndex({owner:1,created:-1,_id:-1});
   await questions().createIndex({subject:1,created:-1,_id:-1});
 };
}
module.exports={register,subjects,course,clean};

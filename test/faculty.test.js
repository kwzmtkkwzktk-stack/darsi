const test=require('node:test');
const assert=require('node:assert/strict');
const {register,subjects,clean}=require('../faculty');
test('eight named courses and bounded messages',()=>{
 assert.equal(new Set(subjects.map(s=>s.id)).size,8);
 assert.ok(subjects.every(s=>s.teacher&&s.title&&!s.token));
 for(const bad of [' ','a'.repeat(1501),{}])assert.throws(()=>clean(bad));
});
test('student privacy, course isolation, single replies and link rotation',async()=>{
 const routes={},app={},rows=[],boxes={},tokens=new Map();
 const auth=()=>{},adminPanelAuth=()=>{};
 for(const m of ['get','post'])app[m]=(path,...args)=>{
  if(path.startsWith('/api/admin'))assert.equal(args[0],adminPanelAuth);
  if(path==='/api/faculty')assert.equal(args[0],auth);
  routes[m+path]=args.at(-1);
 };
 const matches=(r,q)=>Object.keys(q).every(k=>String(r[k])===String(q[k]));
 const db={collection:n=>n==='faculty_boxes'?{
  findOneAndUpdate:({_id},u)=>boxes[_id]=u.$set||boxes[_id]||u.$setOnInsert,
  findOne:({_id})=>boxes[_id]
 }:{
  countDocuments:()=>0,
  insertOne:r=>rows.push({...r,_id:String(rows.length).padStart(24,'0')}),
  find:q=>({sort(){return this},skip(){return this},limit(){return this},toArray:()=>rows.filter(r=>matches(r,q))}),
  updateOne(q,u){const row=rows.find(r=>matches(r,q));if(row)Object.assign(row,u.$set);return {matchedCount:+!!row}}
 }};
 register({app,auth,adminPanelAuth,database:()=>db,currentAccount:id=>({id,fullName:id}),publicUser:u=>u,
  ObjectId:String,noCache(){},sendError:(r,status)=>r.json({status}),
  jwt:{sign(p){tokens.set(p.version,p);return p.version},verify:t=>tokens.get(t)}});
 async function run(key,body={},subject='math',token='',session='one'){
  let result;
  await routes[key]({session,body,query:{},headers:{authorization:'Bearer '+token},params:{subject,id:rows[0]?._id}},{json:r=>result=r});
  return result;
 }
 await run('post/api/faculty',{subject:'math',question:'test'});
 assert.equal((await run('get/api/faculty',{},'math','','two')).items.length,0);
 const link='post/api/admin/faculty/:subject',get='get/api/inbox/:subject',post='post/api/inbox/:subject/:id';
 const {token}=await run(link,{action:'link'});
 const other=(await run(link,{action:'link'},'english')).token;
 assert.equal((await run(get,{},'math',other)).status,403);
 assert.equal((await run(post,{reply:'no'},'english',other)).status,409);
 assert.equal((await run(get,{},'math',token)).items.length,1);
 assert.ok((await run(post,{reply:'yes'},'math',token)).ok);
 assert.equal((await run(post,{reply:'again'},'math',token)).status,409);
 assert.equal((await run('get/api/faculty')).items[0].reply,'yes');
 await run(link,{action:'revoke'});
 assert.equal((await run(get,{},'math',token)).status,403);
 assert.equal((await run(get,{},'english',other)).items.length,0);
});

'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {page,directory}=require('../catalog');
const {validate}=require('../server');
const {createService}=require('../order-service');
const dish={name:'وجبة',section:'مقبلات',ingredients:'سمسم',price:3500,kcal:350,grams:150,tags:['vegetarian'],contains:['sesame'],checked:true};
const place={n:'اختبار',c:0,k:'متنوع',menu:[dish],geo:[33.31,44.4],story:'قصة التجربة'};
test('Menu measurements and declarations round-trip. Missing declarations stay unknown.',()=>{
 const data=validate(place);
 assert.equal(data.menu[0].kcal,350);
 assert.equal(validate({...place,menu:[{name:'طبق',price:500}]}).menu[0].checked,false);
 for(const update of [{tags:['gf'],contains:['gluten']},{kcal:-1},{grams:1.2},{price:0}]){
  assert.throws(()=>validate({...place,menu:[{...dish,...update}]}),{status:400})
 }
 assert.throws(()=>validate({...place,geo:[90,25]}),{status:400})
});
test('Only public places and posted prices are structured as restaurant offers',async()=>{
 const db=[{...validate(place),id:'one'},{...validate(place),hidden:true,id:'two'}];
 const rows=await directory(db,null,async d=>d,[]);
 assert.equal(rows.length,1);
 const markup=page('<!--seo-->',new URL('https://example.test/?restaurant=one'),rows,['بغداد'],'https://example.test/');
 const data=JSON.parse(markup.split('ld+json">')[1].split('</script>')[0]);
 assert.equal(data['@type'],'Restaurant');
 assert.equal(data.aggregateRating,undefined);
 assert.equal(data.hasMenu.hasMenuSection[0].hasMenuItem[0].offers.price,3500);
 assert.equal(data.geo.latitude,33.31)
});
test('Only a delivered order with a private receipt may create one anonymous rating',async()=>{
 const feedbacks=new Map(),existing={status:'pending',restaurantId:'one',phone:'private',address:'private'};
 const orders={createIndex:async()=>{},findOne:async()=>existing};
 const feedback={insertOne:async row=>{
  if(feedbacks.has(row._id))throw Object.assign(new Error(),{code:11000});
  feedbacks.set(row._id,row)
 },findOne:async q=>feedbacks.get(q._id)};
 const service=createService({orders,feedback});
 const rate=review=>service.customer('status',{token:'a'.repeat(64),review},'local');
 await assert.rejects(rate(5),{status:409});
 existing.status='done';
 await assert.rejects(rate(6),{status:400});
 assert.equal((await rate(4)).review,4);
 assert.equal((await rate(2)).review,4);
 assert.equal(feedbacks.size,1);
 assert.deepEqual(Object.keys([...feedbacks.values()][0]).sort(),['_id','restaurantId','stars'])
});

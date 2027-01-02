'use strict';
const guide=require('./guide.json');
const requests=require('./ideas.json');
const diet=['vegetarian','gf','spicy'];
const allergens=['gluten','milk','nuts','egg','sesame','fish','soy','peanut','shellfish'];
function mealInfo(m,str,fail){
 const list=(v,known)=>known.filter(s=>Array.isArray(v)&&v.includes(s));
 function amount(n){
  if(n==null||n==='')return null;
  if(!Number.isSafeInteger(n)||n<=0||n>50000)fail('راجع السعرات والوزن');
  return n
 }
 const tags=list(m.tags,diet),contains=list(m.contains,allergens);
 if(tags.includes('gf')&&contains.includes('gluten'))fail('لا يمكن تصنيف طبق يحتوي على الغلوتين كخالٍ منه');
 if(tags.includes('vegetarian')&&contains.some(a=>['fish','shellfish'].includes(a)))fail('راجع مكونات الطبق النباتي');
 return {ingredients:str(m.ingredients,300),section:str(m.section,38),kcal:amount(m.kcal),grams:amount(m.grams),tags,contains,checked:m.checked===true}
}
function placeInfo(p,str,fail){
 let geo=null;
 if(p.geo!=null){
  if(!Array.isArray(p.geo)||p.geo.length!==2||!p.geo.every(Number.isFinite)||p.geo[0]<28||p.geo[0]>38||p.geo[1]<38||p.geo[1]>49.5)fail('راجع إحداثيات الفرع داخل العراق');
  geo=p.geo.map(x=>+x.toFixed(6))
 }
 return {geo,story:str(p.story,550),origin:str(p.origin,300)}
}
async function directory(db,feedback,listing,places){
 const list=await (db?listing(db):Promise.resolve(places));
 const ratings=new Map();
 if(feedback)try{
  const scores=await feedback.aggregate([{$group:{_id:'$restaurantId',avg:{$avg:'$stars'},count:{$sum:1}}}]).toArray();
  for(const s of scores)ratings.set(s._id,{avg:+s.avg.toFixed(1),count:s.count})
 }catch{ /* Ratings are optional. Never substitute external scores. */ }
 return list.filter(p=>!p.hidden).map(p=>{
  const initial=places.find(x=>x.id===p.id);
  const info=initial&&initial.c===p.c&&initial.n===p.n&&initial.a===p.a?guide[p.id]:null;
  return {...p,geo:p.geo||info?.geo||null,week:!p.hours&&info?.week?.some(Boolean)?info.week:null,rating:ratings.get(p.id)}
 })
}
const days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
function entity(p,cities,base){
 const url=base+'?restaurant='+encodeURIComponent(p.id);
 const data={'@type':'Restaurant','@id':url+'#place',url,name:p.n,telephone:p.phone||undefined,
  address:{'@type':'PostalAddress',addressCountry:'IQ',addressLocality:cities[p.c],streetAddress:p.a||undefined},
  description:p.details||undefined,servesCuisine:p.k==='متنوع'?undefined:p.k};
 if(p.geo)data.geo={'@type':'GeoCoordinates',latitude:p.geo[0],longitude:p.geo[1]};
 if(p.hasPhoto)data.image=base+'media/'+p.id+'?v='+p.rev;
 if(p.rating)data.aggregateRating={'@type':'AggregateRating',ratingValue:p.rating.avg,ratingCount:p.rating.count,bestRating:5};
 if(p.week)data.openingHoursSpecification=p.week.flatMap((slots,i)=>!slots?[]:slots.split(' / ').map(t=>{
  const [opens,closes]=(t==='24h'?'00:00–23:59':t).split('–');
  return {'@type':'OpeningHoursSpecification',dayOfWeek:'https://schema.org/'+days[i],opens,closes}
 }));
 const groups=new Map();
 for(const m of p.menu||[]){
  const key=m.section||'الأطباق';
  if(!groups.has(key))groups.set(key,[]);
  const diets=(m.tags||[]).filter(t=>t!=='spicy').map(t=>'https://schema.org/'+(t==='gf'?'GlutenFreeDiet':'VegetarianDiet'));
  groups.get(key).push({'@type':'MenuItem',name:m.name,description:[m.ingredients,m.details].filter(Boolean).join(' · ')||undefined,
   suitableForDiet:diets.length?diets:undefined,nutrition:m.kcal||m.grams?{'@type':'NutritionInformation',calories:m.kcal?m.kcal+' kcal':undefined,servingSize:m.grams?m.grams+' g':undefined}:undefined,
   offers:{'@type':'Offer',price:m.price,priceCurrency:'IQD',availability:'https://schema.org/'+(p.paused||m.available===false?'OutOfStock':'InStock')}})
 }
 if(groups.size)data.hasMenu={'@type':'Menu',inLanguage:'ar',name:'قائمة '+p.n,hasMenuSection:[...groups].map(([name,hasMenuItem])=>({'@type':'MenuSection',name,hasMenuItem}))};
 return data
}
function page(html,url,rows,cities,base){
 const selected=rows.find(p=>p.id===url.searchParams.get('restaurant'));
 const graph=selected?entity(selected,cities,base):{'@type':'ItemList',name:'مطاعم العراق على وكلني',itemListElement:rows.map((p,i)=>({'@type':'ListItem',position:i+1,item:entity(p,cities,base)}))};
 const canonical=selected?graph.url:base;
 const title=selected?selected.n+' في '+cities[selected.c]+' | وكلني':'وكلني | أطباق ومطاعم العراق';
 const enc=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const list=selected?null:requests.filter(m=>rows.some(p=>!p.paused&&m.kinds.includes(['','مشاوي','برغر','بيتزا','شاورما','سمك','دجاج','متنوع'].indexOf(p.k))));
 const special=list?.length?{'@type':'Menu','@id':base+'#menu',name:'اقتراحات الطلب الخاص',inLanguage:'ar',description:'وصفات مقترحة بانتظار تأكيد المطبخ للمكونات والسعر والتوفر.',
  hasMenuItem:list.map(m=>({'@type':'MenuItem',name:m.name,description:m.ingredients+' · حصة مقترحة '+m.grams+' غ',image:new URL(m.image,base).href}))}:null;
 const json=JSON.stringify({'@context':'https://schema.org',...special?{'@graph':[graph,special]}:graph}).replaceAll('<','\\u003c');
 return html.replaceAll('وكلني | أطباق ومطاعم العراق',()=>enc(title)).replace('<!--seo-->',()=>'<link rel="canonical" href="'+enc(canonical)+'"><meta property="og:url" content="'+enc(canonical)+'"><meta property="og:image" content="'+enc(graph.image||base+'media/studio7_1?v=1')+'"><script type="application/ld+json">'+json+'</script>')
}
module.exports={requests,mealInfo,placeInfo,directory,page};

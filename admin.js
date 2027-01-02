'use strict';
const $=id=>document.getElementById(id);
let items=[],cities=[],current={},photo,timer;
function notice(text,err=false){clearTimeout(timer);$('status').hidden=!text;$('status').textContent=text;$('status').className=err?'err':'';timer=setTimeout(()=>$('status').hidden=true,6000)}
function screen(id){for(let n of ['login','home','edit','orders'])$(n).hidden=n!==id;$('logout').hidden=id==='login';$('sections').hidden=id==='login'||id==='edit';$('toHome').className=id==='home'?'on':'';$('toOrders').className=id==='orders'?'on':'';
 if(id==='login'){logged=false;$('detail').close();document.querySelector('article').replaceChildren();$('inbox').replaceChildren();queue=[]}
 window.scrollTo(0,0)}
async function api(action,data){
 const r=await fetch('/api/manager/'+action,data?{method:'POST',headers:{'Content-Type':'application/json','X-Wak':'1'},body:JSON.stringify(data)}:{});
 const b=await r.json();
 if(r.status===401){screen('login');if(action==='list')return}
 if(!r.ok)throw Error(b.error||'تعذر إكمال العملية');return b
}
function error(e){notice(e.message,true)}
async function load(){
 const b=await api('list');if(!b)return;items=b.items;cities=b.cities;
 $('city').replaceChildren(...cities.map((c,i)=>new Option(c,i)));$('kind').replaceChildren(...b.categories.map(k=>new Option(k,k)));
 logged=true;screen('home');draw();poll()
}
$('login').onsubmit=async e=>{e.preventDefault();try{await api('login',{code:$('pass').value});$('pass').value='';notice('');await load()}catch(e){error(e)}};
$('logout').onclick=async()=>{try{await api('logout',{});location.reload()}catch(e){error(e)}};
function draw(){
 const shown=items.filter(p=>!p.hidden).length;
 $('stats').textContent=shown+' منشور   •   '+(items.length-shown)+' مخفي   •   '+items.reduce((a,p)=>a+p.menu.length,0)+' وجبة';
 $('rows').replaceChildren();
 for(const p of items.filter(p=>(p.n+' '+cities[p.c]).includes($('filter').value.trim()))){
 const row=document.createElement('div');row.className='item';
 const img=new Image();img.src=pic(p);img.loading='lazy';img.alt='';
 const info=document.createElement('div'),sub=document.createElement('small');info.textContent=p.n;sub.textContent=cities[p.c]+' · '+p.menu.length+' وجبة'+(p.hidden?' · مخفي':p.paused?' · متوقف':'');info.append(sub);
 const btn=document.createElement('button');btn.textContent='تعديل';btn.onclick=()=>edit(p);
 row.append(img,info,btn);$('rows').append(row)
 }
 if(!$('rows').childElementCount)$('rows').textContent='ماكو نتائج'
}
function pic(p){return p.hasPhoto&&!p.hidden?'/media/'+p.id+'?v='+p.rev:'/img/'+(p.img||8)+'.webp'}
$('filter').oninput=draw;
function meal(m={}){
 const box=$('meal').content.firstElementChild.cloneNode(true),[n,v,on]=box.querySelectorAll('input');
 n.value=m.name||'';v.value=m.price||'';on.checked=m.available!==false;box.querySelector('textarea').value=m.details||'';
 for(const key of ['section','ingredients','grams','kcal'])box.querySelector('.'+key).value=m[key]??'';
 for(const el of box.querySelectorAll('input[name]'))el.checked=!!m[el.name]?.includes(el.value);
 box.querySelector('.checked').checked=!!m.checked;
 box.querySelector('button').onclick=()=>{if(!n.value||confirm('إزالة الوجبة من القائمة عند الحفظ؟'))box.remove()};
 $('meals').append(box);return n
}
function edit(p={}){
 current=p;photo=undefined;$('edit').reset();$('title').textContent=p.id?'تعديل المطعم':'مطعم جديد';
 for(const [key,id] of Object.entries({n:'name',c:'city',k:'kind',phone:'phone',a:'address',hours:'hours',story:'story',origin:'origin',details:'description'}))if(p[key]!=null)$(id).value=p[key];
 $('lat').value=p.geo?.[0]??'';$('lng').value=p.geo?.[1]??'';
 $('preview').src=pic(p);$('hidden').checked=!!p.hidden;$('fee').value=p.fee??'';$('paused').checked=!!p.paused;label();$('meals').replaceChildren();(p.menu||[{}]).forEach(meal);
 screen('edit')
}
function label(){$('submit').textContent=$('hidden').checked?'حفظ كمخفي':'حفظ ونشر'}
$('hidden').onchange=label;
$('add').onclick=()=>edit();$('cancel').onclick=()=>{if(confirm('الرجوع بدون حفظ التعديلات؟'))screen('home')};
$('plus').onclick=()=>meal().focus();
$('file').onchange=async()=>{
 const f=$('file').files[0];if(!f)return;
 $('submit').disabled=true;
 try{
 if(f.size>12000000)throw Error();
 const im=await createImageBitmap(f),canvas=document.createElement('canvas');
 const scale=Math.min(1,800/im.width,800/im.height);canvas.width=im.width*scale;canvas.height=im.height*scale;
 canvas.getContext('2d').drawImage(im,0,0,canvas.width,canvas.height);im.close();
 let src=canvas.toDataURL('image/jpeg',.79);if(src.length>340000)src=canvas.toDataURL('image/jpeg',.55);
 if(src.length>340000)throw Error();photo=src;$('preview').src=src
 }catch{notice('تعذّر تجهيز الصورة، اختر صورة أصغر',true);$('file').value=''}finally{$('submit').disabled=false}
};
$('removePic').onclick=()=>{photo='';$('file').value='';$('preview').src='/img/'+(current.img||8)+'.webp'};
const digits=s=>s.replace(/[٠-٩]/g,c=>c.charCodeAt(0)-1632).replace(/[۰-۹]/g,c=>c.charCodeAt(0)-1776);
$('edit').onsubmit=async e=>{
 e.preventDefault();$('submit').disabled=true;
 try{
 const menu=[...$('meals').children].map(box=>{
 const [n,v,on]=box.querySelectorAll('input'),price=digits(v.value.trim());
 if(!/^(?:\d+|\d{1,3}(?:[,٬ ]\d{3})+)$/.test(price))throw Error('اكتب السعر بالدينار، مثلاً ١٢٬٠٠٠');
 const val=k=>box.querySelector('.'+k).value;
 const selected=k=>[...box.querySelectorAll('input[name='+k+']:checked')].map(el=>el.value);
 return {section:val('section'),ingredients:val('ingredients'),grams:val('grams')?Number(val('grams')):null,kcal:val('kcal')?Number(val('kcal')):null,
 tags:selected('tags'),contains:selected('contains'),checked:box.querySelector('.checked').checked,name:n.value,details:box.querySelector('textarea').value,price:Number(price.replace(/[,٬ ]/g,'')),available:on.checked}
 });
 const hidden=$('hidden').checked;
 const f=digits($('fee').value.trim());
 if(f&&!/^(?:\d+|\d{1,3}(?:[,٬ ]\d{3})+)$/.test(f))throw Error('تحقق من أجور التوصيل');
 const fee=f?Number(f.replace(/[,٬ ]/g,'')):null;
 const lat=$('lat').value,lng=$('lng').value;
 if(!!lat!==!!lng)throw Error('أدخل خط الطول وخط العرض معاً');
 await api('save',{geo:lat?[+lat,+lng]:null,story:$('story').value,origin:$('origin').value,id:current.id,rev:current.rev,n:$('name').value,k:$('kind').value,c:Number($('city').value),phone:digits($('phone').value),a:$('address').value,details:$('description').value,hours:$('hours').value,hidden,photo,menu,fee,paused:$('paused').checked});
 $('filter').value='';await load();notice(hidden?'تم الحفظ والمطعم مخفي':'تم نشر المطعم وقائمة الوجبات')
 }catch(e){error(e)}finally{$('submit').disabled=false}
};

let logged=false,queue=[],request=0,pages=[null],lastPending;
const states={pending:'بانتظار التأكيد',accepted:'مؤكد',preparing:'قيد التجهيز',delivery:'بالطريق',done:'تم التسليم',cancelled:'ملغي'};
const next={pending:'accepted',accepted:'preparing',preparing:'delivery',delivery:'done'};
const money=x=>x==null?'بالاتفاق':x.toLocaleString('en-US')+' د.ع';
const stamp=ms=>new Date(ms).toLocaleString('ar-IQ',{timeZone:'Asia/Baghdad',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
function el(tag,txt,cl=''){const node=document.createElement(tag);node.textContent=txt;node.className=cl;return node}
function drawOrders(){
 const root=$('inbox');root.replaceChildren();
 $('pending').textContent=queue.filter(o=>o.status==='pending').length;
 $('work').textContent=queue.filter(o=>['accepted','preparing','delivery'].includes(o.status)).length;
 $('done').textContent=queue.filter(o=>o.status==='done').length;
 const query=$('needle').value.trim().toLowerCase();
 for(const o of queue.filter(o=>(o.restaurant+' '+o.ref).toLowerCase().includes(query))){
  const box=el('div','','order'),summary=el('div','');
  summary.append(el('strong',o.restaurant+' · '+cities[o.city]),el('p',stamp(o.created)+' · '+o.ref),el('b',o.custom?'طلب خاص':o.lines.map(m=>m.name+' × '+m.qty).join('، ')));
  const open=el('button','عرض الطلب');open.onclick=()=>details(o);
  box.append(summary,el('span',states[o.status],'badge '+o.status),el('bdi',money(o.total)),open);root.append(box)
 }
 if(!root.childElementCount)root.append(el('p',query?'ماكو طلب مطابق':'لا توجد طلبات في هذا القسم.'))
}
async function poll(){
 if(!logged||document.hidden)return;
 const visible=!$('orders').hidden,id=++request;
 const opts=visible?{active:$('scope').value==='active',before:pages.at(-1)}:{active:true};
 try{
  const result=await api('orders',opts);if(id!==request||!logged)return;
  if(!opts.before){
   const pending=result.items.filter(o=>o.status==='pending');
   $('badge').textContent=pending.length;$('badge').hidden=!pending.length;
   if(lastPending!==undefined&&pending[0]&&pending[0].ref!==lastPending)notice('وصلك طلب جديد من '+pending[0].restaurant);
   lastPending=pending[0]?.ref||''
  }
  if(!visible||$('orders').hidden)return;
  queue=result.items;drawOrders();
  $('earlier').hidden=pages.length<2;$('older').hidden=!result.more;
  $('time').textContent='إحصائيات الصفحة الحالية · آخر تحديث '+stamp(Date.now())+' · تحديث تلقائي كل ٢٠ ثانية'
 }catch(e){if(visible)$('time').textContent='تعذّر التحديث. '+e.message}
}
function details(o){
 const d=$('detail'),a=d.querySelector('article');
 $('err').textContent='';a.replaceChildren();
 const pair=(k,v)=>{const bar=el('div','','bar');bar.append(el('b',k),el('bdi',v));a.append(bar)};
 const link=(url,label)=>{const l=el('a',label);l.href=url;l.target='_blank';l.rel='noreferrer noopener';a.append(l)};
 a.append(el('h3',o.restaurant+' · '+cities[o.city]),el('span',states[o.status],'badge '+o.status),el('p',o.ref+' · '+stamp(o.created)));
 if(o.custom)a.append(el('b','طلب خاص'),el('p',o.custom));
 for(const m of o.lines)pair(m.name+' × '+m.qty,money(m.qty*m.price));
 if(o.note)a.append(el('p','ملاحظة: '+o.note));
 if(o.subtotal!=null)pair('الوجبات',money(o.subtotal));
 if(o.total==null||o.fee!=null)pair('التوصيل',money(o.fee));
 pair('المبلغ الكلي',money(o.total));
 if(o.phone){
  a.append(el('h3','التوصيل'),el('p',o.address||'حسب النقطة المحددة'));
  link('tel:'+o.phone,'اتصال · '+o.phone);
  if(o.point)link('https://www.google.com/maps/search/?api=1&query='+o.point.lat+','+o.point.lng,'عرض موقع التوصيل على خرائط Google ↗')
 }
 if(next[o.status]){
  let amount,agree;
  if(o.status==='pending'){
   if(o.total==null){
    amount=el('input','');amount.inputMode='numeric';amount.maxLength=12;
    const field=el('label','الإجمالي المتفق عليه مع التوصيل بالدينار');field.append(amount);a.append(field)
   }
   agree=el('input','');agree.type='checkbox';
   const l=el('label',' تأكدت من توفّر الطلب واتفقت مع الزبون على المبلغ والتوصيل');l.prepend(agree);a.append(l)
  }
  const advance=el('button',({pending:'تأكيد الطلب',accepted:'بدء التجهيز',preparing:'خرج للتوصيل',delivery:'تم التسليم'})[o.status],'orange'),reject=el('button','إلغاء الطلب');reject.id='reject';
  async function change(status){
   if(status==='accepted'&&!agree.checked){$('err').textContent='اتصل بالزبون وأكّد المبلغ أولاً';return}
   const raw=digits(amount?.value.trim()||'');
   if(status==='accepted'&&amount&&!/^(?:\d+|\d{1,3}(?:[,٬ ]\d{3})+)$/.test(raw)){$('err').textContent='أدخل الإجمالي بالدينار';return}
   if((status==='cancelled'||status==='done')&&!confirm('تأكيد هذه الخطوة؟ تُحذف بيانات التوصيل بعد إنهاء الطلب.'))return;
   advance.disabled=true;reject.disabled=true;
   try{await api('advance',{ref:o.ref,prev:o.status,status,confirmed:!!agree?.checked,total:amount?Number(raw.replace(/[,٬ ]/g,'')):o.total});d.close();notice('تم تحديث حالة الطلب');await poll()}
   catch(e){$('err').textContent=e.message;advance.disabled=false;reject.disabled=false}
  }
  advance.onclick=()=>change(next[o.status]);reject.onclick=()=>change('cancelled');a.append(advance,reject)
 }
 d.showModal();d.scrollTop=0
}
$('detail').onclose=()=>document.querySelector('article').replaceChildren();
$('dismiss').onclick=()=>$('detail').close();
$('toHome').onclick=()=>{screen('home');draw()};
$('toOrders').onclick=()=>{screen('orders');pages=[null];poll()};
$('scope').onchange=()=>{pages=[null];poll()};$('needle').oninput=drawOrders;
$('reload').onclick=poll;
$('earlier').onclick=()=>{if(pages.length>1)pages.pop();poll()};
$('older').onclick=()=>{if(queue.length){pages.push(queue.at(-1).created);poll()}};
setInterval(poll,20000);document.addEventListener('visibilitychange',poll);
load().catch(e=>{screen('login');error(e)})

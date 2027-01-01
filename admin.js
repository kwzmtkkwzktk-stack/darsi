'use strict';
const $=id=>document.getElementById(id);
let items=[],cities=[],current={},photo,timer;
function notice(text,err=false){clearTimeout(timer);$('status').hidden=!text;$('status').textContent=text;$('status').className=err?'err':'';timer=setTimeout(()=>$('status').hidden=true,6000)}
function screen(id){for(let n of ['login','home','edit'])$(n).hidden=n!==id;$('logout').hidden=id==='login';window.scrollTo(0,0)}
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
 screen('home');draw()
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
 const info=document.createElement('div'),sub=document.createElement('small');info.textContent=p.n;sub.textContent=cities[p.c]+' · '+p.menu.length+' وجبة'+(p.hidden?' · مخفي':'');info.append(sub);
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
 box.querySelector('button').onclick=()=>{if(!n.value||confirm('إزالة الوجبة من القائمة عند الحفظ؟'))box.remove()};
 $('meals').append(box);return n
}
function edit(p={}){
 current=p;photo=undefined;$('edit').reset();$('title').textContent=p.id?'تعديل المطعم':'مطعم جديد';
 for(const [key,id] of Object.entries({n:'name',c:'city',k:'kind',phone:'phone',a:'address',hours:'hours',details:'description'}))if(p[key]!=null)$(id).value=p[key];
 $('preview').src=pic(p);$('hidden').checked=!!p.hidden;label();$('meals').replaceChildren();(p.menu||[{}]).forEach(meal);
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
 return {name:n.value,details:box.querySelector('textarea').value,price:Number(price.replace(/[,٬ ]/g,'')),available:on.checked}
 });
 const hidden=$('hidden').checked;
 await api('save',{id:current.id,rev:current.rev,n:$('name').value,k:$('kind').value,c:Number($('city').value),phone:digits($('phone').value),a:$('address').value,details:$('description').value,hours:$('hours').value,hidden,photo,menu});
 $('filter').value='';await load();notice(hidden?'تم الحفظ والمطعم مخفي':'تم نشر المطعم وقائمة الوجبات')
 }catch(e){error(e)}finally{$('submit').disabled=false}
};
load().catch(e=>{screen('login');error(e)})

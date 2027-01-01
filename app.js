const $=s=>document.querySelector(s),dlg=$('dialog'),q=$('input');
const icons={heart:'M12 21 3 12C-3 4 7 0 12 7 17 0 27 4 21 12Z',arrow:'M21 12H3m7-7-7 7 7 7',pin:'M20 10Q20 15 12 22 4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',down:'M5 9l7 7 7-7',dice:'M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3M7 7h.4M17 7h.4M12 12h.4M7 17h.4M17 17h.4',
'الكل':'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
'برغر':'M2 10Q3 3 12 3t10 7zM2 13q2-2 5 0t5 0 5 0 5 0M3 16h18q0 5-4 5H7q-4 0-4-5M9 7h.1M14 6h.1',
'بيتزا':'M3 5Q12-1 21 5L12 22ZM5 8Q12 4 19 8M10 10h1M14 14h.5',
'مشاوي':'M2 22 6 18M17 7l5-5M4 16l3-3 5 5-3 3zM8 12l3-3 5 5-3 3zM12 8l3-3 5 5-3 3z',
'سمك':'M2 12Q10 1 19 12 10 23 2 12ZM18 12l4-4v8zM7 11h.1M9 7q4 5 0 10',
'شاورما':'M5 8l5 13h5l4-13zM6 8Q4 2 10 4q3-4 6 0 5-1 2 4M8 15l10-5',
'دجاج':'M8 14q-2-9 8-11c8-1 7 15-6 13l-4 5a2 2 0 0 1-3-3q-1-3 2-3z',
'متنوع':'M2 18h20M4 15a8 8 0 0 1 16 0zM12 7V4M10 4h4'};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[k]+'"/></svg>';
document.querySelectorAll('i').forEach(e=>e.innerHTML=icon(e.dataset.i));
const cats=['الكل','مشاوي','برغر','بيتزا','شاورما','سمك','دجاج','متنوع'];
let city=-1,cat=0,fav=false,saved=new Set(),list=[],last='';
try{saved=new Set(JSON.parse(localStorage.wakSaved||'[]'));city=Number(localStorage.wakCity||'-1');if(!cities[city])city=-1}catch{}
const norm=s=>s.toLowerCase().replace(/[أإآ]/g,'ا').replace(/گ/g,'ك').replace(/ة/g,'ه').replace(/[ً-ٟـ ]/g,'');
const escapeText=s=>String(s||'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const menuHTML=p=>'<section class="menu">'+(p.hours?'<p>أوقات العمل · '+escapeText(p.hours)+'</p>':'')+(p.details?'<p>'+escapeText(p.details)+'</p>':'')+((p.menu||[]).length?'<h3>قائمة الوجبات</h3>'+p.menu.map(m=>'<div class="dish"><div>'+escapeText(m.name)+'<div class="note">'+escapeText(m.details)+'</div></div><strong>'+m.price.toLocaleString('en-US')+' د.ع'+(m.available?'':'<br>غير متوفرة')+'</strong></div>').join(''):'')+'</section>';
const loc=p=>'<span class="loc">'+icon('pin')+cities[p.c]+(p.a?' · '+escapeText(p.a):'')+'</span>';
const food=p=>'<img class="food" alt="" src="'+(p.hasPhoto?'/media/'+p.id+'?v='+p.rev:'img/'+p.img+'.webp')+'" onerror="this.onerror=null;this.src=&quot;img/'+p.img+'.webp&quot;">';
$('nav').innerHTML=cats.map((k,i)=>'<button onclick="cat='+i+';render()">'+icon(k)+k+'</button>').join('');
function render(){
 $('#city span').textContent=cities[city]||'كل العراق';$('#fav').classList.toggle('on',fav);$('#fav small').textContent=saved.size;
 document.querySelectorAll('nav button').forEach((b,i)=>{b.classList.toggle('on',cat===i);b.setAttribute('aria-pressed',cat===i)});
 list=places.filter(p=>(city===-1||p.c===city)&&(!fav||saved.has(p.id))&&(!cat||p.k===cats[cat])&&norm([p.n,p.a,p.k,p.en,cities[p.c],p.details,...(p.menu||[]).map(m=>m.name),p.k==='شاورما'?'كص':''].join(' ')).includes(norm(q.value)));
 $('h2').textContent=fav?'مفضّلتي':q.value?'نتائج البحث':city<0?'اكتشف المطاعم':'مطاعم '+cities[city];
 $('#pick').disabled=!list.length;
 $('#cards').innerHTML=list.map((p,i)=>'<div class="card"><button class="open" onclick="details('+i+')">'+food(p)+'<span class="tag">'+p.k+(p.menu?.length?' · '+p.menu.length+' وجبة':'')+'</span><span class="desc"><span class="title">'+escapeText(p.n)+'</span>'+loc(p)+'<span class="go">'+icon('arrow')+'</span></span></button><button class="save '+(saved.has(p.id)?'on':'')+'" aria-label="'+(saved.has(p.id)?'إزالة من المفضلة':'حفظ في المفضلة')+'" onclick="save('+i+')">'+icon('heart')+'</button></div>').join('')||'<div class="empty">'+(fav&&!saved.size?'اضغط على القلب حتى تحفظ مطعمك المفضّل':'ما لگينا مطعم بهالمواصفات')+'<br><button class="secondary" onclick="reset()">عرض كل المطاعم</button></div>';
}
function save(i){const id=list[i].id;saved.has(id)?saved.delete(id):saved.add(id);try{localStorage.wakSaved=JSON.stringify([...saved])}catch{} render()}
function show(html){$('article').innerHTML=html;dlg.showModal()}
function details(i){const p=list[i],url='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent((p.en||p.n)+' '+p.a+' '+cities[p.c]+' العراق')+(p.id.startsWith('ChI')?'&query_place_id='+p.id:'');
show(food(p)+'<div><h2>'+escapeText(p.n)+'</h2>'+loc(p)+'<p>'+p.k+' · <bdi>'+escapeText(p.en)+'</bdi></p>'+menuHTML(p)+'<div class="actions"><a class="primary" href="'+url+'">'+icon('pin')+'فتح الخريطة</a>'+(p.phone?'<a class="secondary" href="tel:'+p.phone+'">اتصل بالمطعم</a>':'')+'</div><p class="note">تحقق من الفرع قبل التوجه إليه.</p></div>')}
function choose(n){city=n;try{localStorage.wakCity=n}catch{}dlg.close();render()}
function reset(){cat=0;fav=false;q.value='';choose(-1)}
$('#brand').onclick=reset;$('#city').onclick=()=>show('<div><h2>اختار المدينة</h2><div class="choices">'+['كل العراق',...cities].map((s,i)=>'<button class="'+(city===i-1?'primary':'secondary')+'" onclick="choose('+(i-1)+')">'+s+'</button>').join('')+'</div></div>');
$('#fav').onclick=()=>{fav=!fav;q.value='';cat=0;choose(-1)};
$('#pick').onclick=()=>{if(list.length){let i=Math.floor(Math.random()*list.length);if(list.length>1&&list[i].id===last)i=(i+1)%list.length;last=list[i].id;details(i)}};
$('#close').onclick=()=>dlg.close();dlg.onclick=e=>{if(e.target===dlg)dlg.close()};q.oninput=render;
$('form').onsubmit=e=>{e.preventDefault();q.blur();$('#results').scrollIntoView({behavior:'smooth'})};
$('#info').onclick=()=>show('<div><h2>عن وكلني</h2><p>دليل مستقل لمطاعم العراق. لا نستقبل طلبات أو مدفوعات. الأسماء ومعلومات الاتصال من أدلة الأماكن العامة وقد تتغيّر.</p><p>نحفظ المفضلة والمدينة محلياً. لا نطلب حساباً أو موقعك. قد يسجل خادم الاستضافة بيانات الاتصال التقنية. عند فتح الخرائط أو الاتصال تنتقل إلى خدمة خارجية.</p><p>صور توضيحية من Unsplash.</p></div>');
render();

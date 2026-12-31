const Faculty=(()=>{
 const screen=()=>'<section id="f-root" class="stack"></section>';
 const tile=(s,i,adminMode)=>`<article class="card f-tile">
  ${glyph(s.symbol,['jade','blue','amber','lilac'][i%4],23)}
  <h3>${esc(s.title)}</h3><p>${esc(s.teacher)}</p>
  <button class="btn soft sm" data-course="${s.id}">${adminMode?'نسخ رابط الإدارة':'اكتب استفساراً'}</button>
  ${adminMode?`<button class="link" data-revoke="${s.id}">إلغاء الرابط الحالي</button>`:''}</article>`;
 async function manage(){
  const host=$('facultyLinks');
  host.innerHTML='<div>جارٍ تحميل المواد…</div>';
  const box=host.firstChild;
  try{
   const {subjects}=await admin('/faculty');
   if(!box.isConnected)return;
   box.innerHTML=`<p>كل من يحمل الرابط يقدر يقرأ الأسئلة وأسماء الطلبة ويرد عليها. شاركه مع تدريسي المادة فقط. بعد الإلغاء انسخ رابطاً جديداً.</p>
    <div class="f-grid">${subjects.map((s,i)=>tile(s,i,true)).join('')}</div>`;
   box.onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    const id=b.dataset.course||b.dataset.revoke;
    const s=subjects.find(x=>x.id===id);
    const run=action=>admin('/faculty/'+id,'POST',{action});
    if(b.dataset.revoke)return confirmAction('إلغاء رابط '+s.title,'يتوقف الرابط السابق فوراً وتبقى الاستفسارات محفوظة.','إلغاء الرابط',async()=>{
     await run('revoke');toast('تم إلغاء الرابط');
    });
    attempt(b,async()=>{
     const {token}=await run('link');
     if(!box.isConnected)return;
     const url=location.origin+'/inbox.html?subject='+id+'#'+token;
     try{await navigator.clipboard.writeText(url);toast('تم نسخ رابط '+s.title)}
     catch{
      if(!box.isConnected)return;
      modal('انسخ رابط '+s.title,'<textarea readonly dir="ltr" rows="5" aria-label="الرابط الخاص" id="f-url"></textarea>');
      $('f-url').value=url;$('f-url').select();
     }
    });
   };
  }catch(e){box.textContent=e.message}
 }
 function mount(teacher=false){
  const root=$('f-root');
  let page=1,status=teacher?'open':'all',subject='',seq=0;
  const id=new URLSearchParams(location.search).get('subject');
  const token=teacher?location.hash.slice(1):'';
  async function inbox(path,body){
   if(!token||!id)throw Error('افتح الرابط الكامل المرسل من الإدارة.');
   const r=await fetch('/api/inbox/'+encodeURIComponent(id)+path,{
    method:body?'POST':'GET',cache:'no-store',credentials:'omit',redirect:'error',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)
   });
   const data=await r.json();
   if(!r.ok)throw Error(data.message||'تعذر فتح الصندوق');
   return data;
  }
  function compose(s,item){
   modal((teacher?'رد على ':'استفسار إلى ')+(teacher?item.name:s.teacher),
    `<form id="f-form" class="form"><strong>${esc(s.title)}</strong>
    ${teacher?`<p class="f-msg">${esc(item.question)}</p>`:'<p>يظهر اسمك مع السؤال لتدريسي المادة. تتابع الجواب هنا ضمن استفساراتي.</p>'}
    <label class="field">${teacher?'الرد النهائي':'سؤالك'}<textarea name="message" rows="5" maxlength="1500" required autofocus></textarea></label>
    <button class="btn">إرسال ${teacher?'الرد':'الاستفسار'}</button></form>`);
   $('f-form').onsubmit=e=>{
    e.preventDefault();
    const form=e.currentTarget;
    attempt(form.querySelector('button'),async()=>{
     const text=form.elements.message.value.trim();
     if(!text)throw Error('اكتب النص أولاً');
     if(teacher)await inbox('/'+item._id,{reply:text});
     else await call('/faculty','POST',{subject:s.id,question:text});
     if(form.isConnected)closeModal();
     if(!root.isConnected)return;
     toast(teacher?'تم إرسال الرد':'وصل استفسارك إلى صندوق المادة');
     page=1;status=teacher?'done':'all';subject='';load(true);
    });
   };
  }
  async function load(scroll=false){
   const n=++seq;
   const qs='?'+new URLSearchParams({page,status,subject});
   root.setAttribute('aria-busy','true');
   if(!root.innerHTML)root.textContent='جارٍ تحميل الاستفسارات…';
   try{
    const data=teacher?await inbox(qs):await call('/faculty'+qs);
    if(n!==seq||!root.isConnected)return;
    const {course,subjects,items,more}=data;
    const title=x=>teacher?x.name:subjects.find(s=>s.id===x.subject)?.title;
    root.innerHTML=`<header class="f-head"><small>قسم الكيمياء · المرحلة الأولى</small>
     <h1>${teacher?esc(course.title):'الدكاترة'}</h1>
     <p>${teacher?esc(course.teacher)+' · صندوق الاستفسارات الخاص':'اختر المادة واكتب سؤالك. ردودك تظهر أسفل المواد.'}</p></header>
     ${teacher?'':`<div class="f-grid">${subjects.map((s,i)=>tile(s,i,false)).join('')}</div>`}
     <section class="stack" id="f-list"><h2>${teacher?'استفسارات الطلاب':'استفساراتي والردود'}</h2>
     <div class="f-row">${teacher?'':`<select aria-label="المادة" id="f-sub"><option value="">كل المواد</option>${subjects.map(s=>`<option value="${s.id}">${esc(s.title)}</option>`).join('')}</select>`}
     <select aria-label="الحالة" id="f-state"><option value="all">الكل</option><option value="open">بانتظار الرد</option><option value="done">تم الرد</option></select>
     <button class="btn sm line" id="f-refresh">تحديث</button></div>
     ${items.map((x,i)=>`<article class="card f-entry"><strong>${esc(title(x))}</strong> · <small>${dateText(x.created)}</small>
      <p class="f-msg">${esc(x.question)}</p>
      ${x.reply?`<div class="f-reply"><b>جواب التدريسي</b> · <small>${dateText(x.replied)}</small><p class="f-msg">${esc(x.reply)}</p></div>`:teacher?`<button class="btn sm" data-answer="${i}">كتابة رد</button>`:'<span class="tag">بانتظار الرد</span>'}</article>`).join('')||'<p class="card f-entry">لا توجد استفسارات ضمن هذا الاختيار.</p>'}
     <div class="f-row">${page>1?'<button class="btn soft" data-step="-1">السابق</button>':''}${more?'<button class="btn soft" data-step="1">التالي</button>':''}</div></section>`;
    $('f-state').value=status;
    if(!teacher)$('f-sub').value=subject;
    root.onchange=()=>{
     status=$('f-state').value;subject=$('f-sub')?.value||'';page=1;load(true);
    };
    root.onclick=e=>{
     const b=e.target.closest('button');
     if(!b)return;
     if(b.dataset.course)return compose(subjects.find(s=>s.id===b.dataset.course));
     if(b.hasAttribute('data-answer'))return compose(course,items[b.dataset.answer]);
     if(b.dataset.step)page+=Number(b.dataset.step);
     b.disabled=true;load(true);
    };
    if(scroll)$('f-list').scrollIntoView({block:'start'});
   }catch(e){
    if(n!==seq)return;
    root.innerHTML='<p role="alert"></p><button class="btn soft">إعادة المحاولة</button>';
    root.firstChild.textContent=e.message;
    root.onclick=e=>{if(e.target.closest('button'))load()};
   }finally{if(n===seq)root.removeAttribute('aria-busy')}
  }
  load();
 }
 if(document.getElementById('teacher-inbox')){
  initUI();mount(true);
  window.addEventListener('hashchange',()=>location.reload());
 }
 return {screen,mount,manage};
})();

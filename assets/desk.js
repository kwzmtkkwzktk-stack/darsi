'use strict';
const StudentDesk = (() => {
  const { elements: all, calculate } = CampusChem;
  function shortcuts() {
    return `<nav class="desk-shortcuts" aria-label="خدمات الطالب">
      <button class="desk-games" data-act="go" data-id="games">
        <img width="80" height="78" alt="" src="assets/campus-cup.svg">
        <span><b>الألعاب والمتصدّرون</b><small>تحدّي اليوم وترتيب الطلبة</small></span>${icon('ArrowLeft',19)}
      </button>
      ${[['elements','Atom','الجدول الدوري','١١٨ عنصراً','jade'],
         ['mass','Calculator','الكتلة المولية','الكتلة والنسب','blue'],
         ['notes','NotebookPen','دفتر ملاحظاتي','كتابة وتثبيت','amber']].map(([id,s,t,n,c]) =>
        `<button data-act="go" data-id="${id}">${glyph(s,c,23)}<span><b>${t}</b><small>${n}</small></span></button>`).join('')}
      </nav>`;
  }
  const act = (name, label, id = '', cls = 'btn line') =>
    `<button type="button" class="${cls}" data-desk="${name}" data-key="${esc(id)}">${label}</button>`;
  const ref = '<a class="desk-src" href="https://www.ciaaw.org/abridged-atomic-weights.htm" target="_blank" rel="noopener noreferrer">الأوزان الذرية المختصرة · CIAAW '+icon('ExternalLink',14)+'</a>';
  const families = ['كل العناصر','الفلزات القلوية','القلويات الترابية','الهالوجينات','الغازات النبيلة','اللانثانيدات','الأكتينيدات','باقي العناصر'];
  function family(e) {
    if (e.series) return e.series + 4;
    if (e.group === 1 && e.z !== 1) return 1;
    return ({ 2:2, 17:3, 18:4 })[e.group] || 7;
  }
  let current = all[5], initial = 'H2O';
  function detail(el) {
    const col = el.group ? 'المجموعة ' + el.group : families[family(el)];
    return `<div class="el-tile ec-${family(el)}"><small>${el.z}</small><strong>${el.symbol}</strong></div>
       <div class="grow"><h2>${el.name}</h2><p>العدد الذري ${el.z} · الدورة ${el.period} · ${col}</p>
       <p>${el.mass ? 'الوزن الذري النسبي ≈ '+el.mass : 'لا يوجد وزن ذري معياري'}</p></div>
       <div class="row wrap">${act('element-card',icon('BookmarkPlus',17)+' بطاقة مراجعة',el.z,'btn line sm')}
       ${el.mass ? act('to-mass',icon('Calculator',17)+' احسب الكتلة',el.symbol,'btn sm') : ''}</div>`;
  }
  function elements() {
    return pageHead('الجدول الدوري','اختر عنصراً لعرض بياناته وحفظه في بطاقاتك.')+`
      <section class="card desk-grid">
        <div class="desk-filter">
          <label class="control">${icon('Search',18)}<input type="search" id="elSearch" maxlength="50" aria-label="ابحث عن عنصر" placeholder="اسم أو رمز أو عدد ذري"></label>
          <select id="elFamily" aria-label="عائلة العناصر">${families.map((n,i)=>`<option value="${i}">${n}</option>`).join('')}</select>
        </div>
        <div class="el-detail" aria-live="polite" id="elInfo">${detail(current)}</div>
        <div class="between"><small id="elFound" role="status">118 عنصراً</small><small class="table-tip">اسحب الجدول أفقياً</small></div>
        <div class="el-scroll" dir="ltr" tabindex="0" aria-label="عناصر الجدول الدوري">
          <div class="el-grid">
          ${Array.from({length:18},(_,i)=>`<small style="grid-column:${i+1};grid-row:1">${i+1}</small>`).join('')}
          ${all.map(el=>{
            const row=el.series ? 8+el.series : el.period+1;
            const col=el.group || el.z-(el.series===1 ? 54 : 86);
            return `<button data-desk="element" data-key="${el.z}" title="${el.name}" aria-label="${el.name} · ${el.symbol} · ${el.z}"
              aria-pressed="${current===el}" class="el-tile ec-${family(el)}" style="grid-column:${col};grid-row:${row}"><small>${el.z}</small><b>${el.symbol}</b></button>`;
          }).join('')}
          <small style="grid-column:3;grid-row:7">57–71</small><small style="grid-column:3;grid-row:8">89–103</small>
          <small style="grid-column:1/3;grid-row:9">اللانثانيدات</small><small style="grid-column:1/3;grid-row:10">الأكتينيدات</small>
          </div>
        </div>
        <div class="row wrap el-legend">${families.slice(1).map((f,i)=>`<span class="ec-${i+1}">${f}</span>`).join('')}</div>
        ${ref}
      </section>`;
  }
  function choose(el,scroll=false) {
    current = el;
    $('elInfo').innerHTML=detail(el);
    for (const b of document.querySelectorAll('.el-grid button')) {
      b.setAttribute('aria-pressed',String(Number(b.dataset.key)===el.z));
      if (scroll && Number(b.dataset.key)===el.z) {
        const parent=b.closest('.el-scroll');
        parent.scrollLeft+=b.getBoundingClientRect().left-parent.getBoundingClientRect().left-parent.clientWidth/2+b.offsetWidth/2;
      }
    }
  }
  function filterTable() {
    const q=norm($('elSearch').value.trim()).replace(/^ال/,'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    const group=Number($('elFamily').value);
    const found=all.filter(el=>(!group||group===family(el)) &&
      (!q || norm(el.name).includes(q) || el.symbol.toLowerCase().includes(q) || String(el.z)===q));
    $('elFound').textContent=found.length ? found.length+' من 118' : 'لا يوجد عنصر مطابق';
    document.querySelectorAll('.el-grid button').forEach((b,i)=>b.disabled=!found.includes(all[i]));
    const best=found.find(e=>e.symbol.toLowerCase()===q || norm(e.name)===q) || found[0];
    if(best)choose(best,true);
    else {
      document.querySelectorAll('.el-grid button').forEach(b=>b.setAttribute('aria-pressed','false'));
      $('elInfo').innerHTML='<p>جرّب رمزاً آخر أو غيّر عائلة العناصر.</p>';
    }
  }
  const num = n => Number(n.toFixed(5)).toLocaleString('en-US',{maximumFractionDigits:5});
  function massResult(input) {
    if(!input.trim())return '<p class="muted">اكتب الصيغة لعرض مساهمة كل عنصر.</p>';
    try {
      const data=calculate(input);
      return `<div class="mass-total"><span>الكتلة المولية التقريبية</span><strong dir="ltr">${num(data.total)} <small>g/mol</small></strong></div>
        <div class="mass-line mass-head"><b>العنصر</b><b>الذرات</b><b dir="ltr">g/mol</b><b>النسبة</b></div>
        ${data.rows.map(e=>`<div class="mass-line"><b>${e.symbol}</b><span>${e.count}</span><bdi>${num(e.contribution)}</bdi><bdi>${(100*e.contribution/data.total).toFixed(2)}%</bdi></div>
            <div class="mass-meter"><i style="width:${100*e.contribution/data.total}%"></i></div>`).join('')}
        ${act('mass-card',icon('BookmarkPlus',18)+' احفظ النتيجة كبطاقة',data.formula,'btn soft')}`;
    } catch(e) { return `<div class="notice" role="alert">${esc(e.message)}</div>`; }
  }
  function mass(){
    const formula=initial;
    initial='H2O';
    return pageHead('حاسبة الكتلة المولية','اكتب صيغة المركّب لمعرفة كتلته المولية والنسبة الكتلية لكل عنصر.')+`
    <div class="split desk-mass">
      <section class="card desk-grid">
        <label class="field">الصيغة الكيميائية<input dir="ltr" id="chemFormula" spellcheck="false" autocomplete="off" autocapitalize="off" maxlength="96" value="${esc(formula)}"></label>
        <div class="row wrap" dir="ltr">${['H2O','NaCl','Ca(OH)2','C₆H₁₂O₆','CuSO4·5H2O'].map(f=>act('formula',f,f,'btn sm line')).join('')}</div>
        <div class="hint">انتبه للحروف الكبيرة والصغيرة. <bdi>Co</bdi> هو الكوبالت، و<bdi>CO</bdi> هو أول أكسيد الكربون. استخدم النقطة الوسطى · لماء التبلور.</div>
        <div class="row wrap"><button class="link" data-act="go" data-id="elements">${icon('Atom',18)} الجدول الدوري</button>${ref}</div>
      </section>
      <section class="card desk-grid" aria-live="polite" id="massResult">${massResult(formula)}</section>
    </div>`;
  }
  let notebook=[], ready=false;
  const subjects = () => courses.map(([s])=>s);
  function notes() {
    return pageHead('دفتر ملاحظاتي','خاص بحسابك. ثبّت المهم وحوّل الملخّصات إلى بطاقات مراجعة.',
      act('write',icon('Plus',18)+' ملاحظة جديدة','','btn'))+
      `<section class="desk-grid"><div class="desk-filter">
        <label class="control">${icon('Search',18)}<input type="search" id="noteSearch" placeholder="ابحث في العناوين والنصوص" aria-label="بحث في الملاحظات"></label>
        <select id="noteSubject" aria-label="تصفية حسب المادة"><option value="">كل المواد</option>${subjects().map(s=>`<option>${esc(s)}</option>`).join('')}</select>
      </div><div id="notesList"><div class="loading">فتح الدفتر…</div></div></section>`;
  }
  function listNotes(){
    if(!$('notesList')||!ready)return;
    const q=norm($('noteSearch').value),subject=$('noteSubject').value;
    const shown=notebook.filter(n=>(!subject||subject===n.subject)&&norm(n.title+' '+n.text+' '+n.subject).includes(q))
      .sort((a,b)=>Number(b.pinned)-Number(a.pinned)||new Date(b.updated)-new Date(a.updated));
    $('notesList').innerHTML=shown.length?`<div class="notes-grid">${shown.map(n=>`
      <article class="card desk-note ${n.pinned?'pinned':''}">
        <div class="between"><span class="tag ${n.pinned?'amber':'jade'}">${n.pinned?'مثبّتة · ':''}${esc(n.subject||'عام')}</span><small>${dateText(n.updated,{day:'numeric',month:'short'})}</small></div>
        <button type="button" class="note-open" data-desk="edit" data-key="${n.id}"><strong dir="auto">${esc(n.title)}</strong><p dir="auto">${esc(n.text)}</p></button>
        <div class="row wrap">${act('edit',icon('PencilLine',16)+' تحرير',n.id,'link')}${act('pin',n.pinned?'إلغاء التثبيت':'تثبيت',n.id,'link')}${act('note-card',icon('Layers',16)+' بطاقة',n.id,'link')}${act('delete',icon('Trash2',16)+' حذف',n.id,'link danger-txt')}</div>
      </article>`).join('')}</div>`:
      empty('NotebookPen',notebook.length?'لا توجد ملاحظات مطابقة':'اكتب أول ملاحظة',notebook.length?'جرّب عبارة بحث أخرى.':'أضف فكرة من المحاضرة، أو مسألة تريد مراجعتها.',act('write','إضافة ملاحظة','','btn'));
  }
  async function loadNotes(){
    const node=$('notesList');
    if (!node) return;
    ready=false;
    try {
      const data=await call('/campus/notes');
      if(!node.isConnected)return;
      notebook=data.notes;ready=true;listNotes();
    }catch(e){node.innerHTML=empty('CircleAlert','تعذّر فتح الدفتر',e.message,act('reload','إعادة المحاولة'));}
  }
  function form(n={}){
    modal(n.id?'تحرير الملاحظة':'ملاحظة جديدة',`
      <form id="noteEditor" class="form">
        <label class="field">عنوان الملاحظة<input required maxlength="100" autofocus dir="auto" name="title" value="${esc(n.title||'')}" placeholder="مثلاً، قوانين الغازات"></label>
        <label class="field">المادة<select name="subject"><option value="">عام</option>${subjects().map(s=>`<option ${s===n.subject?'selected':''}>${esc(s)}</option>`).join('')}</select></label>
        <label class="field">النص<textarea rows="6" dir="auto" name="text" maxlength="1400" required placeholder="اكتب ملخّصك هنا…">${esc(n.text||'')}</textarea></label>
        <label class="row"><input type="checkbox" name="pin" ${n.pinned?'checked':''}> تثبيت أعلى الدفتر</label>
        <button type="submit" class="btn">${icon('Check',18)} حفظ الملاحظة</button>
      </form>`);
    $('noteEditor').onsubmit=e=>{
      e.preventDefault();
      const f=e.target.elements;
      attempt(e.target.querySelector('button'),async()=>{
        const value={...n,title:f.title.value.trim(),text:f.text.value.trim(),subject:f.subject.value,pinned:f.pin.checked};
        if (!value.title||!value.text)throw Error('اكتب العنوان والنص.');
        await save(value);
        if(e.target.isConnected) closeModal();
      });
    };
  }
  async function save(n) {
    const res=await call('/campus/notes'+(n.id?'/'+n.id:''),n.id?'PATCH':'POST',n);
    notebook=[res.note,...notebook.filter(x=>x.id!==res.note.id)];
    if($('notesList')){
      $('noteSearch').value='';$('noteSubject').value='';
      if(ready) listNotes(); else await loadNotes();
    }
    toast('تم حفظ الملاحظة');
  }
  function handle(action,key){
    const n=notebook.find(x=>x.id===key);
    switch(action){
      case 'write':return form();
      case 'edit':return form(n);
      case 'pin':return save({...n,pinned:!n.pinned});
      case 'note-card':return cardForm({ front:n.title,back:n.text });
      case 'delete':return confirmAction('حذف الملاحظة','هل تريد حذف «'+n.title+'»؟','حذف',async()=>{
        await call('/campus/notes/'+n.id,'DELETE',{revision:n.revision});
        notebook=notebook.filter(x=>x.id!==n.id);listNotes();toast('حُذفت الملاحظة');
      });
      case 'reload':return loadNotes();
      case 'element':return choose(all[Number(key)-1]);
      case 'element-card':return cardForm({front:'ما رمز '+current.name+' وعدده الذري؟',back:current.symbol+' · '+current.z});
      case 'to-mass':initial=key;return go('mass');
      case 'formula':$('chemFormula').value=key;$('massResult').innerHTML=massResult(key);return;
      case 'mass-card':return cardForm({front:'ما الكتلة المولية لـ '+key+'؟',back:num(calculate(key).total)+' g/mol'});
    }
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-desk]');
    if(b)attempt(b,()=>handle(b.dataset.desk,b.dataset.key));
  });
  document.addEventListener('input',e=>{
    if(e.target.id==='chemFormula')$('massResult').innerHTML=massResult(e.target.value);
    if(e.target.id==='elSearch')filterTable();
    if(e.target.id==='noteSearch')listNotes();
  });
  document.addEventListener('change',e=>{
    if(e.target.id==='elFamily')filterTable();
    if(e.target.id==='noteSubject')listNotes();
  });
  return {shortcuts,elements,mass,notes,loadNotes};
})();

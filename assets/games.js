'use strict';
const Arena = (() => {
  const modes = {
    daily: ['تحدّي اليوم', 'CampusCup', 'ثمانية أسئلة من الكيمياء وعلوم الحياة. لديك محاولة تنافسية واحدة يومياً.',120],
    ions: ['صيد الإلكترونات','Atom','استنتج عدد الإلكترونات من شحنة الأيون وعدده الذري.',90],
    atoms: ['فكّ الصيغة','Layers','احسب مجموع الذرات وانتبه إلى الأقواس وماء التبلور.',120],
    solutions: ['تحدّي المحاليل','Calculator','بدّل بين حساب التركيز وعدد المولات وحوّل الملليلترات إلى لترات.',150],
    detect: ['كاشف الأخطاء','ShieldCheck','احكم على موقع العنصر في الجدول الدوري بصح أو خطأ.',60],
    flash: ['برق الرموز', 'CampusBolt', 'اختر اسم العنصر أو رمزه في عشرة أسئلة سريعة.',60],
    pairs: ['وصّل الأزواج', 'Layers', 'صل كل مركّب بصيغته الصحيحة. يمكنك تغيير أي زوج قبل التسليم.',90],
    order: ['سلّم العناصر', 'ChartColumn', 'رتّب خمسة عناصر حسب أعدادها الذرية في ثلاث جولات.',90],
    balance: ['ميزان التفاعلات', 'FlaskConical', 'اضبط معاملات ثلاث معادلات حتى تتساوى الذرات على الجانبين.',150],
  };
  const periods = { day:'اليوم', week:'الأسبوع', all:'الكل' };
  let period='week', filter='all', profile=null, game=null, review=null;
  let serial=0, statsSerial=0, timer=null, reload=null, fetching=false, saving=false;
  const btn = (action,label,key='',cls='btn line',attr='') =>
    `<button type="button" data-arena="${action}" data-key="${esc(key)}" class="${cls}" ${attr}>${label}</button>`;
  const loading = '<div class="loading">تحميل النتائج…</div>';
  const apiGame = (path,body) => call('/campus/games/'+path,body?'POST':'GET',body);
  const storeKey = k => 'ih.games.'+state.user.id+'.'+k;
  function saveDraft(){
    if(!game)return;
    const {id,game:kind,answers,at,order,deadline,ranked}=game;
    try {sessionStorage.setItem(storeKey(kind),JSON.stringify({id,answers,at,order,deadline,ranked}));} catch {}
  }
  function draft(kind) {
    try {
      const row=JSON.parse(sessionStorage.getItem(storeKey(kind)));
      if (row && row.deadline>Date.now() && /^[a-f0-9-]{36}$/.test(row.id)) return row;
    } catch {}
    return null;
  }
  function clearDraft(kind) {
    try {sessionStorage.removeItem(storeKey(kind));} catch {}
  }
  function screen(){
    return `<div class="arena">
      <header class="between arena-title">
        <h1>الألعاب</h1>
        <div class="row">${btn('history',icon('ListChecks',17)+' سجلّي','','btn sm line')}
        ${btn('leaders',icon('CampusCup',18)+' المتصدّرون','','btn sm soft')}</div>
      </header>
      <div class="arena-layout">
        <section class="arena-games">
          <div class="arena-hero">
            <div><div class="arena-eyebrow">${icon('CalendarDays',15)} يتجدّد يومياً بتوقيت بغداد</div>
            <h2>تحدّي اليوم</h2><p>٨ أسئلة · دقيقتان · محاولة واحدة</p>
            <div id="dailyBtn">${dailyButton()}</div></div>
            <img src="assets/campus-cup.svg" alt="" width="260" height="235">
          </div>
          <div id="gStats" class="card g-stats">${loading}</div>
          <a class="card g-shield" style="background:linear-gradient(115deg,#123040,#126457);color:white;text-decoration:none" href="assets/outpost.html"><span>${icon("Target",26)}</span><span class="grow"><b>محطة الخريف والواحة • 3D</b><small style="color:#cffae6">اختر خريطتك، اجمع المركّبات وواجه المسيّرات</small></span>${icon("ChevronLeft",20)}</a>
          <div class="between g-label"><h2>اختر لعبتك</h2>${btn('rules',icon('CircleHelp',17)+' كيف تُحسب النقاط؟','','link')}</div>
          <div class="arena-cards">
            ${['ions','atoms','solutions','detect','flash','pairs','order','balance'].map((key,i)=>{
              const [name,symbol,,seconds]=modes[key];
              return `<button class="card arena-pick g-${key}" data-arena="intro" data-key="${key}">
                <span class="g-visual"><span class="g-art" aria-hidden="true">${icon(symbol,38)}</span><small>${icon('Timer',14)} ${seconds} ث</small></span>
                <strong>${name}</strong><span class="g-desc">${['٨ أيونات وشحناتها','٨ صيغ كيميائية','٨ مسائل تركيز','١٠ عبارات صح أو خطأ','١٠ أسئلة عن العناصر','٦ مركّبات وصيغها','٣ جولات ترتيب','٣ معادلات للوزن'][i]}</span>
                <span class="g-foot"><span id="best-${key}">العب الآن</span>${icon('ArrowLeft',17)}</span>
              </button>`;
            }).join('')}
          </div>
          <button data-act="shield" class="card g-shield">
            <span>${icon('Target',26)}</span><span class="grow"><b>درع المختبر 3D</b><small>لعبة تدريبية مستقلة · خارج الترتيب</small></span>${icon('ChevronLeft',20)}
          </button>
        </section>
        <aside id="leaders" class="card g-board" aria-label="المتصدّرون">
          <div class="between"><h2 class="row">${icon('CampusCup',24)} المتصدّرون</h2>
          ${btn('refresh',icon('RefreshCw',18),'','icon-btn','aria-label="تحديث الترتيب"')}</div>
          <div class="segment">${Object.entries(periods).map(([key,label])=>btn('period',label,key,key===period?'on':'',`aria-pressed="${key===period}"`)).join('')}</div>
          <select id="gameFilter" aria-label="ترتيب حسب اللعبة"><option value="all">جميع الألعاب</option>
           ${Object.entries(modes).map(([key,[name]])=>`<option value="${key}" ${key===filter?'selected':''}>${name}</option>`).join('')}</select>
          <div id="gRanks" aria-live="polite">${loading}</div>
          <p class="g-caption" id="gLegend"></p>
        </aside>
      </div></div>`;
  }
  function dailyButton(){
    const status=profile?.day===baghdad().date?profile.daily:'ready';
    if(status==='done')return btn('summary',icon('Check',18)+' نتيجتك '+profile.dailyScore+' نقطة',profile.dailyId,'btn');
    return btn('intro', (status==='active'?'تابع التحدّي':status==='expired'?'تدرّب الآن':'ابدأ التحدّي')+icon('ArrowLeft',18),'daily','btn');
  }
  function showStats() {
    if(!$('gStats')||!profile)return;
    $('dailyBtn').innerHTML=dailyButton();
    const n=key=>profile.records.reduce((s,r)=>s+r[key],0);
    $('gStats').innerHTML=[
      ['جولة تنافسية',n('count'),'CampusPad'], ['دقّة الإجابات',n('total')?Math.round(n('correct')*100/n('total'))+'%':'—','Target'],
      ['أيام متتالية',profile.streak,'CampusBolt'],
    ].map(([label,value,symbol])=>`<span>${icon(symbol,20)}<bdi>${value}</bdi><small>${label}</small></span>`).join('');
    for (const kind of Object.keys(modes).slice(1)) {
      const r=profile.records.find(item=>item._id===kind);
      $('best-'+kind).textContent=draft(kind)?'تابع جولتك':r?'أفضل نتيجة '+r.best:'العب الآن';
    }
  }
  async function stats() {
    const node=$('gStats'), request=++statsSerial;
    if(!node)return;
    try {
      const data=await apiGame('me');
      if(!node.isConnected||request!==statsSerial)return;
      profile=data;
      showStats();
    }catch(e) {
      if (node.isConnected&&request===statsSerial) node.innerHTML=btn('refresh','أعد تحميل إحصائياتك','','link');
    }
  }
  function leaderboard(data) {
    const row=(p,extra='')=>`<div class="rank-line ${p.me?'my-line':''} ${extra}">
      <bdi class="rank-place">${p.rank}</bdi>
      <span class="grow"><bdi>${esc(p.name)}</bdi>${p.administrative?'<sup aria-label="نقاط مضافة">∗</sup>':''}${p.me?' <small>أنت</small>':''}</span><bdi>${p.points}</bdi></div>`;
    const group=data.leaders;
    if (!group.length) return empty('CampusCup','كن أول المتصدّرين','لا توجد جولات تنافسية مكتملة في هذا الاختيار.',
      btn('intro','ابدأ جولة',filter==='all'?'flash':filter,'btn sm soft'));
    const top=group.slice(0,3);
    return `<div class="g-podium count-${top.length}">${top.map((p,i)=>
      `<div class="g-winner pos-${i+1}"><div class="g-disc">${icon('Award',23)}<b>${p.rank}</b></div>
      <bdi>${esc(p.name)}</bdi>${p.administrative?'<sup aria-label="نقاط مضافة">∗</sup>':''}<strong>${p.points}</strong>${p.me?'<small>أنت</small>':''}</div>`).join('')}</div>
      <div class="between board-label"><small>عدد المشاركين ${data.total}</small>${group.length>3?'<small>النقاط</small>':''}</div>
      ${group.slice(3).map(p=>row(p)).join('')}
      ${data.mine ? `<div class="my-line rank-line"><span class="grow">مركزك <bdi>#${data.mine.rank}</bdi></span><strong>${data.mine.points} نقطة</strong></div>` :
      '<p class="hint">العب جولة تنافسية ليظهر مركزك هنا.</p>'}`;
  }
  async function board(quiet=false){
    const request=++serial, node=$('gRanks');
    if (!node) return;
    if (!quiet) node.innerHTML=loading;
    try {
      const data=await apiGame('board?period='+period+'&game='+filter);
      if(request!==serial||!node.isConnected)return;
      const html=leaderboard(data);
      if (node.innerHTML!==html)node.innerHTML=html;
      $('gLegend').textContent=(filter==='all'?'مجموع أفضل نتيجة لكل لعبة. ':'أفضل نتيجة في اللعبة. ')+
        (period==='week'?'الأسبوع يبدأ الأحد بتوقيت بغداد.':period==='day'?'يتجدّد عند منتصف الليل في بغداد.':'منذ بداية المنافسة.');
    } catch(e) {
      if(request===serial && node.isConnected && !quiet)node.innerHTML=empty('CircleAlert','تعذّر تحميل الترتيب',e.message,btn('refresh','إعادة المحاولة'));
    }
  }
  function mount(){
    clearInterval(reload);
    stats(); board();
    reload=setInterval(()=>{
      if (document.hidden || $('modal').open) return;
      board(true);
      if(profile?.day!==baghdad().date)stats();
    },45000);
  }
  function leave(){
    serial++;statsSerial++; clearInterval(reload);clearInterval(timer);game=null;review=null;profile=null;
  }
  function rules(){
    modal('كيف تُحسب النقاط؟',`<div class="hint">تُحسب أفضل نتيجة لكل لعبة ضمن الفترة المختارة. الوصول إلى ٩٠٠٠ نقطة ممكن عبر الألعاب التسع. تشير علامة ∗ إلى نقاط أضافتها إدارة المنصة في الترتيب العام.</div>
      <p>كل جولة تنافسية تعطي حتى ٩٠٠ نقطة للدقّة و١٠٠ نقطة للوقت المتبقي، بحسب نسبة إجاباتك الصحيحة. تحدّد المنصة الوقت من بدء الجولة إلى استلام الإجابات.</p>
      <p>يبدأ الأسبوع يوم الأحد. عند تساوي النقاط يتساوى المركز. التحدّي اليومي محاولة واحدة، ويمكن إعادة الألعاب الثماني الأخرى لتحسين نتيجتك.</p>
      <p>تُظهر المنافسة للطلبة اسمك المختصر ونقاطك. يمكنك اختيار التدريب دون مؤقّت أو ظهور في الترتيب. النتائج لا تؤثر على درجاتك الدراسية.</p>
      <button class="btn" data-act="close">فهمت</button>`);
  }
  async function history(){
    await stats();
    if(state.page!=='games')return;
    if (!profile) throw Error('تعذّر جلب سجلّك.');
    const count=profile.records.reduce((s,r)=>s+r.count,0);
    const badges=[['أول جولة',count>0],['متعدّد المهارات',profile.records.length>=4],
      ['ثلاثة أيام',profile.streak>=3],['دقّة عالية',profile.records.some(r=>r.best>=900)]];
    modal('سجلّي في الألعاب',`<h3>إنجازاتي</h3>
      <div class="row wrap">${badges.map(([n,yes])=>`<span class="tag ${yes?'amber':''}">${icon(yes?'Award':'LockKeyhole',15)} ${n}</span>`).join('')}</div>
      <h3>آخر الجولات التنافسية</h3>
      ${profile.history.map(r=>btn('summary',`${icon(modes[r.game][1],19)}<span class="grow">${modes[r.game][0]}<small class="block">${dateText(r.day)} · ${r.result.correct} من ${r.result.total}</small></span><b>${r.result.points} نقطة</b>${icon('ChevronLeft',17)}`,r._id,'selection')).join('')||
      '<p class="muted">أكمل جولة تنافسية لرؤية النتيجة ومراجعة إجاباتك هنا.</p>'}`);
  }
  function intro(kind) {
    const [title,symbol,note,time]=modes[kind];
    const resume=draft(kind);
    const single=kind==='daily' && profile?.day===baghdad().date;
    const blocked=single&&['expired','done'].includes(profile.daily);
    const tag=profile?.name ? ' باسم «'+esc(profile.name)+'»' : ' باسمك المختصر';
    modal(title,`<div class="g-intro g-${kind}"><div class="g-art">${icon(symbol,38)}</div><b>${time} ثانية</b></div>
      <p>${note}</p>
      ${blocked?'<p class="hint">انتهت محاولتك اليوم. يتجدّد التحدّي عند منتصف الليل بتوقيت بغداد.</p>':
        `<small>في المنافسة تظهر نتيجتك${tag} للطلبة. يستمرّ الوقت عند إغلاق نافذة الجولة.</small>`}
      ${resume?btn('resume','استئناف الجولة السابقة',kind,'btn soft'):''}
      ${blocked?'':btn('ranked',(single&&profile.daily==='active'?'تابع التحدّي':'ابدأ المنافسة')+icon('ArrowLeft',18),kind,'btn')}
      ${btn('practice','تدريب بلا مؤقّت أو ترتيب',kind)}`);
  }

  async function start(kind,mode){
    if(fetching||saving)return;
    fetching=true;
    const dialog=$('modal').querySelector('.modal-body');
    const previous=draft(kind);
    try {
      const data=mode==='resume'&&previous ? await apiGame('run/'+previous.id) :
        await apiGame('start',{game:kind,mode});
      if(!dialog?.isConnected||!$('modal').open)return;
      if(data.result){clearDraft(kind);return resultScreen(data.result);}
      const saved=previous?.id===data.id?previous:null;
      game={...data,at:saved?.at||0,answers:saved?.answers||data.items.map(()=>null),order:saved?.order||[],picked:null,
        deadline:Date.now()+(data.remaining??86400000)};
      if (kind==='daily'&&data.ranked && profile) profile.daily='active';
      modal(modes[kind][0],'<div id="arenaPlay"></div>',true);
      saveDraft();draw();
      clearInterval(timer);
      if(data.ranked){timer=setInterval(tick,250);tick();}
    } catch(e){
      if (e.status===410||e.status===404){clearDraft(kind);stats();}
      throw e;
    } finally {fetching=false;}
  }
  function tick(){
    if(!game||!$('arenaPlay')||!$('modal').open){clearInterval(timer);return;}
    const left=Math.max(0,Math.ceil((game.deadline-Date.now())/1000));
    const clock=$('arenaClock');
    if(clock){
      clock.textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
      clock.classList.toggle('g-urgent',left<=10);
    }
    if(left===0)finish();
  }
  const answerTxt = value => `<bdi dir="auto">${esc(value)}</bdi>`;
  function pairs(){
    const lines = side => game.items.map((item,i)=>{
      const index = side==='compound'?i:game.answers.indexOf(i);
      const linked = index>=0&&game.answers[index]!==null;
      const active = side==='compound'&&game.picked===i;
      const text = side==='compound'?item.prompt:item.choices[i];
      return btn(side, `<span class="pair-num">${linked?index+1:'·'}</span>${answerTxt(text)}`,i,
        'pair-opt'+(active?' selected':'')+(linked?' linked pair-'+index:''),
        `aria-pressed="${active||linked}"`);
    }).join('');
    return `<p class="g-ask">اختر اسم المركّب ثم المس صيغته</p><div class="pair-grid"><div>${lines('compound')}</div><div>${lines('formula')}</div></div>
      <div class="between"><small role="status">${game.picked===null?'لتصحيح زوج، اختر الاسم مجدداً.':'اختر صيغة '+esc(game.items[game.picked].prompt)}</small>${btn('reset','مسح الكل','','link')}</div>`;
  }
  function ordering(item) {
    const a=game.order;
    return `<h3 class="g-ask">${esc(item.prompt)}</h3>
      <div class="order-line" dir="ltr" aria-label="الترتيب المختار">${item.choices.map((_,i)=>`<b>${i<a.length?item.choices[a[i]]:'…'}</b>`).join('<span>&lt;</span>')}</div>
      <div class="order-line" dir="ltr">${item.choices.map((x,i)=>btn('order',x,i,'order-tile',a.includes(i)?'disabled':'')).join('')}</div>
      <div class="between">${btn('undo',icon('Undo2',16)+' تراجع','','link',a.length?'':'disabled')}
      ${btn('reset','ابدأ الترتيب من جديد','','link')}</div>`;
  }
  function balance(item){
    const a=game.answers[game.at]||item.choices.map(()=>1);
    const atoms = [new Map(),new Map()];
    const terms = item.choices.map((v,i)=>{
      const map=atoms[Number(i>=item.split)];
      for(const atom of CampusChem.calculate(v).rows)map.set(atom.symbol,(map.get(atom.symbol)||0)+a[i]*atom.count);
      const sep = !i?'':i===item.split?'→':'+';
      return `${sep?'<span>'+sep+'</span>':''}<div class="g-term">
        ${btn('plus','+',i,'step-coef',`aria-label="زيادة معامل ${v}" ${a[i]>=9?'disabled':''}`)}
        <div><b>${a[i]}</b>${v}</div>
        ${btn('minus','−',i,'step-coef',`aria-label="تقليل معامل ${v}" ${a[i]<=1?'disabled':''}`)}</div>`;
    }).join('');
    const counts=[...new Set([...atoms[0].keys(),...atoms[1].keys()])].map(s=>{
      const [a,b]=atoms.map(m=>m.get(s)||0);
      return `<bdi dir="ltr" class="tag ${a===b?'jade':'amber'}">${s} · ${a} ${a===b?'=':'≠'} ${b}</bdi>`;
    }).join('');
    return `<h3 class="g-ask">${esc(item.prompt)}</h3><div class="balance-line" dir="ltr">${terms}</div>
      <div class="row wrap g-counts" dir="ltr">${counts}</div><div class="between"><small>عدد الذرات في الطرفين</small>${btn('reset','إعادة الضبط','','link')}</div>`;
  }
  function draw(){
    if(!game||!$('arenaPlay'))return;
    const {game:kind,items,answers,at,ranked}=game;
    const item=items[at], isPair=kind==='pairs';
    const count=isPair?answers.filter(v=>v!==null).length:at+1;
    const last=isPair||at===items.length-1;
    const content=isPair?pairs():kind==='order'?ordering(item):kind==='balance'?balance(item):
      `<h3 class="g-ask">${esc(item.prompt)}</h3><div class="g-options">${item.choices.map((v,i)=>
        btn('choice',answerTxt(v),i,'g-choice'+(answers[at]===i?' selected':''),`aria-pressed="${answers[at]===i}"`)).join('')}</div>`;
    const canAdvance=isPair?count===items.length:kind==='balance'||answers[at]!==null;
    $('arenaPlay').innerHTML=`<div class="between"><small>${isPair?'الأزواج':'السؤال'} ${count} من ${items.length}</small>
       ${ranked?'<bdi dir="ltr" role="timer" id="arenaClock"></bdi>':'<span class="tag jade">تدريب</span>'}</div>
       <progress class="round-progress" aria-label="تقدّم الجولة" value="${count}" max="${items.length}"></progress>
       ${content}
       <div class="g-next">${!isPair&&at?btn('prev','السابق'):''}${btn('next',(last?'تسليم الجولة':'التالي')+icon('ArrowLeft',16),'','btn',canAdvance?'':'disabled')}</div>`;
    if(ranked)tick();
  }
  function input(act,index){
    if(!game||saving)return;
    const a=game.answers, pos=game.at, item=game.items[pos];
    switch(act) {
      case 'choice': a[pos]=index;break;
      case 'compound': game.picked=game.picked===index?null:index;break;
      case 'formula': {
        if(game.picked===null)return toast('اختر اسم المركّب أولاً');
        const old=a.indexOf(index);
        if(old>=0)a[old]=null;
        a[game.picked]=index;game.picked=null;break;
      }
      case 'order':
        if(game.order.includes(index))return;
        game.order.push(index);
        if(game.order.length===item.choices.length)a[pos]=[...game.order];
        break;
      case 'undo':game.order.pop();a[pos]=null;break;
      case 'reset':
        if(game.game==='pairs')a.fill(null);else a[pos]=null;
        game.picked=null;game.order=[];break;
      case 'minus':
      case 'plus':
        if(!a[pos])a[pos]=item.choices.map(()=>1);
        a[pos][index]=Math.max(1,Math.min(9,a[pos][index]+(act==='plus'?1:-1)));
        break;
      case 'next':
      case 'prev':
        if(act==='next'&&game.game==='balance'&&!a[pos])a[pos]=item.choices.map(()=>1);
        if(act==='next'&&(game.game==='pairs'||pos===game.items.length-1))return finish();
        game.at+=act==='next'?1:-1;
        game.order=game.game==='order'?[...(a[game.at]||[])]:[];
        break;
    }
    saveDraft();draw();
    if (act==='next'||act==='prev') $('modal').scrollTop=0;
  }
  async function finish(){
    if(!game||saving)return;
    clearInterval(timer);
    const node=$('arenaPlay'), sent=game;
    if(!node)return;
    saving=true;
    node.innerHTML='<div class="loading">تصحيح الإجابات…</div>';
    try {
      const data=await apiGame('run/'+sent.id,{answers:sent.answers});
      clearDraft(sent.game);
      if (game===sent&&node.isConnected&&$('modal').open) resultScreen(data.result);
      if(state.page==='games'){stats();board();}
    } catch(e){
      if(game!==sent||!node.isConnected||!$('modal').open)return;
      const expired=e.status===410||e.status===404;
      if(expired) {clearDraft(sent.game);stats();}
      node.innerHTML=empty('CircleAlert','تعذّر استلام النتيجة',e.message,expired?'<button class="btn" data-act="close">العودة للألعاب</button>':btn('retry','أعد الإرسال','','btn'));
    } finally {saving=false;}
  }
  function resultScreen(result) {
    clearInterval(timer);game=null;review=result;
    const {game:kind,points,total,correct,ranked,speed}=result;
    modal(modes[kind][0],`<div class="g-score">
      ${icon('CampusCup',38)}<h2>${points} <small>من 1000 نقطة</small></h2>
      <p>الإجابات الصحيحة ${correct} من ${total} · ${ranked?speed+' نقطة سرعة ضمن النتيجة':'تدريب خارج الترتيب'}</p></div>
      <div class="row wrap">${ranked?btn('leaders','شوف ترتيبك','','btn'):btn('intro','ابدأ المنافسة',kind,'btn')}
      ${btn('intro',kind==='daily'?'تدرّب':'العب مجدداً',kind)}
      ${btn('copy',icon('Files',16)+' نسخ النتيجة','','link')}</div>
      <div class="g-feedback"><h3>مراجعة الإجابات</h3>${result.review.map((r,i)=>
        `<details class="${r.ok?'correct':'wrong'}" ${r.ok?'':'open'}><summary>${icon(r.ok?'CircleCheck':'CircleAlert',17)} <bdi>${esc(r.ask)}</bdi></summary>
        ${r.ok?'':`<p>إجابتك <bdi dir="auto">${esc(r.picked)}</bdi></p>`}
        <p>الجواب الصحيح <strong><bdi dir="auto">${esc(r.answer)}</bdi></strong></p>
        <small dir="auto" class="block">${esc(r.why)}</small>
        ${btn('flashcard',icon('BookmarkPlus',16)+' أضف لبطاقات المراجعة',i,'link')}</details>`).join('')}</div>`,true);
  }
  async function action(b){
    const {arena:a,key:k}=b.dataset;
    switch(a){
      case 'rules':return rules();
      case 'intro':return intro(k);
      case 'resume':
      case 'ranked':
      case 'practice':return start(k,a);
      case 'history':return history();
      case 'summary':{
        const data=await apiGame('run/'+k);
        if(data.result && state.page==='games')resultScreen(data.result);
        return;
      }
      case 'retry':return finish();
      case 'copy':{
        const message=`حصلت على ${review.points}/1000 في ${modes[review.game][0]}${review.ranked?'':' (تدريب)'} · كيمياء ابن الهيثم\n${location.origin}/index.html#games`;
        try {await navigator.clipboard.writeText(message);toast('نُسخت النتيجة');}
        catch {modal('نسخ النتيجة',`<textarea readonly>${esc(message)}</textarea>`);}
        return;
      }
      case 'flashcard':{
        const row=review.review[Number(k)];
        const front=row.ask,back=[row.answer,row.why].filter(Boolean).join('\n');
        if(state.planner.cards?.some(c=>c.front===front&&c.back===back))return toast('البطاقة موجودة عندك');
        state.planner=await call('/campus/cards','POST',{front,back});
        return toast('أُضيفت إلى بطاقات المراجعة');
      }
      case 'refresh':return Promise.all([stats(),board()]);
      case 'period':
        period=k;
        document.querySelectorAll('[data-arena=period]').forEach(x=>{
          x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',String(x===b));
        });
        return board();
      case 'leaders':
        if(review && $('modal').open){
          filter=review.game;
          $('gameFilter').value=filter;
          period='week';
          document.querySelectorAll('[data-arena=period]').forEach(x=>{
            x.classList.toggle('on',x.dataset.key===period);x.setAttribute('aria-pressed',String(x.dataset.key===period));
          });
          board();
        }
        closeModal();$('leaders').scrollIntoView({block:'start'});return;
      default:return input(a,Number(k));
    }
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('button[data-arena]');
    if(b)attempt(b,()=>action(b));
  });
  document.addEventListener('change',e=>{
    if(e.target.id==='gameFilter'){filter=e.target.value;board();}
  });
  $('modal').addEventListener('close',()=>{
    if($('modal').open)return;
    clearInterval(timer);game=null;review=null;
    if(state.page==='games')showStats();
  });
  return {screen,mount,leave};
})();

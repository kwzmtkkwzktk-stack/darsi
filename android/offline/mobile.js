'use strict';
const campusURL = 'https://darsi-ziay.onrender.com';
function deviceLessons() {
  return [
    ...Object.entries(bioData.movies).map(([key,[title,description,duration]]) => ({
      _id:'bio-'+key, title, subject:'علوم الحياة', description, time:duration,
      stage:'فيديو', image:'assets/bio/'+key+'.webp', url:'biology#watch-'+key
    })),
    ...LabCatalog.cases.map(c=>({
      _id:'mix-'+c.id,title:c.name,subject:'التجارب',description:c.title,time:15,
      stage:'محاكاة',url:'experiments#'+c.id
    }))
  ];
}
function liveButton(label, page='home', symbol='LogIn') {
  return '<a class="btn live" href="'+campusURL+'/ibn_alhaytham_student_portal.html#'+page+'">'+icon(symbol,18)+label+'</a>';
}
function filesButton() {
  return '<a class="btn soft" href="/my-books">'+icon('FolderOpen',19)+'ملفاتي</a>';
}
function activeHeader() {
  const here=mainNav.includes(state.page)?state.page:'more';
  $('nav').innerHTML=mainNav.map(id=>'<button data-act="go" data-id="'+id+'" '+(here===id?'aria-current="page"':'')+'>'+icon(screens[id][1],21)+screens[id][0]+'</button>').join('');
  $('tools').innerHTML=smallBtn('search','Search','البحث في المنصة')+smallBtn('profile','Settings','إعدادات الجهاز')+liveButton('حسابي','home','UserRound');
}
function deviceHero() {
  const next=nextClass();
  return '<div class="device-hero"><div class="device-copy"><span class="device-pill">'+icon('CircleCheck',15)+'متاح بدون نت</span>'+
    '<h1>كيمياء ابن الهيثم</h1><p>'+dateText(Date.now(),{weekday:'long',day:'numeric',month:'long'})+' · المرحلة الأولى</p>'+
    '<button data-act="watchIntro">'+icon('CirclePlay',19)+'فيلم القسم</button></div></div>'+
    '<button data-act="nextClass" class="next-card">'+glyph('CalendarDays','blue')+'<span class="grow"><small>المحاضرة القادمة</small><b>'+esc(next.subject)+'</b></span>'+
    '<span class="date-info">'+next.relative+' '+range(next)+'</span>'+icon('ChevronLeft',16)+'</button>';
}
function deviceHome() {
  const items=[
    ['experiments','تجارب الكيمياء','٢٠ تجربة تفاعلية','FlaskConical','mix'],
    ['molecules','الجزيئات','٦٤ مجسّمًا','Atom','mol'],
    ['biology','الأحياء','خلايا ومجهر','Microscope','bio'],
    ['hand','اليد','تتبّع بالكاميرا','Hand','hand'],
    ['shield','درع المختبر','تحدّي الأسئلة ثلاثي الأبعاد','Target','shield']
  ];
  return '<section id="welcome">'+deviceHero()+'</section>'+
    '<div class="between lab-caption"><h2>المختبرات</h2><button class="link" data-act="go" data-id="library">'+icon('CirclePlay',17)+'دروس الفيديو</button></div>'+
    '<nav class="device-labs" aria-label="المختبرات واللعبة">'+
    items.map(([action,title,detail,symbol,tone])=>'<button class="lab-tile '+tone+'" data-act="'+action+'"><i>'+icon(symbol,25)+'</i><span><b>'+title+'</b><small>'+detail+'</small></span>'+icon('ChevronLeft',16)+'</button>').join('')+
    '</nav><div class="between lab-caption"><h2>أدوات الدراسة</h2><button data-act="assistant" class="link">'+icon('Sparkles',17)+'مساعد الدراسة</button></div>'+
    studyTools()+'<div class="split home-grid"><section class="stack">'+quizCard()+taskSummary()+'</section><aside class="stack">'+
    sectionTitle('المحاضرات','CalendarDays','عرض الجدول','schedule')+scheduleCard()+serviceCard()+'</aside></div>';
}
function deviceProfile() {
  const dark=document.documentElement.dataset.theme==='dark';
  modal('إعدادات الجهاز',
    '<p class="muted">تُحفظ مهامك وبطاقاتك وسجلّك هنا على الجهاز فقط. حساب الموقع له سجلّ مستقل. حذف بيانات التطبيق يزيل ما حفظته هنا.</p>'+
    '<button class="selection" data-act="theme">'+icon(dark?'Sun':'Moon')+'<span class="grow">'+(dark?'الوضع الفاتح':'الوضع الليلي')+'</span>'+icon('ChevronLeft',17)+'</button>'+
    '<button class="selection" data-act="lab">'+icon('FlaskConical')+'<span class="grow">المجموعة المختبرية</span><small>'+groups[state.planner.group]+'</small></button>'+
    '<div class="row wrap">'+filesButton()+liveButton('حسابي على الموقع')+'</div>'+
    '<a class="selection" href="/simple">'+icon('CirclePlay')+'<span class="grow">عارض الدروس المبسّط</span>'+icon('ChevronLeft',17)+'</a>'+
    '<a class="link" href="'+campusURL+'/admin">'+icon('LockKeyhole',16)+'دخول الإدارة عبر الإنترنت</a>');
}
function deviceGate(page) {
  const admin=page==='requests';
  return pageHead(admin?'الطلبات الإدارية':'مجتمع القسم','هذه الخدمة تحتاج إلى الإنترنت.')+
    '<section class="card device-gate">'+glyph(admin?'FileText':'UsersRound','lilac',28)+
    '<h2>'+(admin?'تقديم الطلبات ومتابعتها':'ابقَ على تواصل مع زملائك')+'</h2>'+
    '<p class="muted">'+(admin?'افتح حسابك على الموقع لإرسال طلبك ومتابعة رد الإدارة.':'افتح حسابك للاطّلاع على الإعلانات، ونشر الصور والمشاركة في النقاشات.')+'</p>'+
    liveButton('فتح '+(admin?'طلباتي':'المجتمع'),page)+
    '<button class="link" data-act="go" data-id="home">العودة للدراسة بدون نت</button></section>';
}
function lessonCard(b) {
  return '<article class="card device-lesson"><a href="'+b.url+'">'+
    (b.image?'<img loading="lazy" alt="" src="'+b.image+'">':glyph('FlaskConical','jade',23))+
    '<span class="grow"><b>'+esc(b.title)+'</b><small>'+esc(b.description)+'</small><small class="duration">'+icon('CirclePlay',14)+' '+Math.floor(b.time/60)+':'+String(b.time%60).padStart(2,'0')+'</small></span></a>'+saveButton('book:'+b._id)+'</article>';
}
function deviceLibrary() {
  return pageHead('مكتبة الجهاز','دروس وتجارب تفتح بدون إنترنت.',filesButton())+
    '<div class="stack"><section class="card library-access"><div class="grow"><b>ملازم القسم</b><small>نزّل الملزمة من حسابك مرة واحدة، ثم افتحها من «ملفاتي».</small></div>'+
    liveButton('الملازم','library','Download')+'</section>'+
    '<div class="book-tools"><label class="control">'+icon('Search',18)+'<input type="search" id="bookQuery" aria-label="بحث في المكتبة" placeholder="ابحث عن درس أو تجربة…" value="'+esc(state.bookQuery)+'"></label>'+
    '<select id="bookSubject" aria-label="المادة">'+['','علوم الحياة','التجارب'].map(s=>'<option value="'+s+'" '+(state.bookSubject===s?'selected':'')+'>'+(s||'كل المواد')+'</option>').join('')+'</select>'+
    '<button class="btn '+(state.onlySaved?'soft':'line')+'" aria-pressed="'+state.onlySaved+'" data-act="bookmarks">'+icon(state.onlySaved?'BookmarkCheck':'Bookmark',18)+' المحفوظات</button></div>'+
    '<div id="bookList">'+bookList()+'</div></div>';
}
function connectService(page) {
  modal('خدمة متصلة بالإنترنت','<p class="muted">افتح حسابك على المنصّة لاستخدام هذه الخدمة ومتابعة آخر التحديثات.</p>'+liveButton('فتح حسابي',page));
}
const baseAction=press;
async function deviceAction(btn) {
  const {act,id}=btn.dataset;
  if(['photo','compose','askCourse','news','saved','alerts'].includes(act))
    return connectService(act==='news'?'community/news':act==='saved'?'community/saved':'community');
  if(act==='courseBooks' && id!=='') {
    closeModal(); resetBooks(); state.bookSubject=Number(id)===3?'علوم الحياة':Number(id)<3?'التجارب':'';
    if(state.page==='library') render(); else location.hash='library';
    return;
  }
  return baseAction(btn);
}
screens.home[2]=deviceHome;
screens.community[2]=()=>deviceGate('community');
screens.requests[2]=()=>deviceGate('requests');
screens.library[2]=deviceLibrary;
hero=deviceHero;
profile=deviceProfile;
refreshNav=activeHeader;
bookCard=lessonCard;
press=deviceAction;
initUI();
startPortal();


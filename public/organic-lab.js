(function () {
  'use strict';
  var exam = null, answers = {}, studentName = '', studentId = '';
  function esc(v) { var d=document.createElement('div'); d.textContent=v==null?'':String(v); return d.innerHTML; }
  function request(url, opts) {
    return fetch(url, Object.assign({credentials:'same-origin',cache:'no-store'},opts||{})).then(async function(r){
      var j=await r.json().catch(function(){return {};});
      if(!r.ok) throw Error(j.error||'تعذر تنفيذ الطلب'); return j;
    });
  }
  function makeId(){
    var id=''; try{id=localStorage.getItem('organicLabStudentId')||'';}catch(_){}
    if(!/^[a-zA-Z0-9_-]{12,80}$/.test(id)){
      id='bio_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,14);
      try{localStorage.setItem('organicLabStudentId',id);}catch(_){}
    }
    return id;
  }
  function shell(){var el=document.getElementById('organicLabExam'); if(!el){el=document.createElement('div');el.id='organicLabExam';document.body.appendChild(el);}return el;}
  function card(content){return '<main style="width:min(760px,100%);margin:0 auto;padding:20px 14px 40px;box-sizing:border-box">'+content+'</main>';}
  function hero(sub){return '<header style="background:linear-gradient(135deg,#174c79,#078b79);color:white;border-radius:24px;padding:24px 20px;margin-bottom:16px;box-shadow:0 12px 30px #174c7925"><div style="font-size:13px;opacity:.9">منصة دَرسي التعليمية</div><h1 style="margin:8px 0;font-size:27px">مختبر العضوية 🔬</h1><p style="margin:0;line-height:1.9">'+sub+'</p></header>';}
  function renderName(){
    shell().innerHTML=card(hero('أهلاً بك في مختبر العضوية. اكتب اسمك الثلاثي قبل بدء الاختبار.')+
      '<section style="background:white;border:1px solid #e0e8f0;border-radius:20px;padding:20px;box-shadow:0 8px 24px #16385a0d">'+
      '<label for="organicStudentName" style="display:block;font-weight:900;margin-bottom:9px">اسم الطالب</label>'+
      '<input id="organicStudentName" maxlength="100" autocomplete="name" placeholder="اكتب اسمك هنا" style="width:100%;box-sizing:border-box;padding:15px;border:1px solid #d8e3ee;border-radius:13px;font:inherit;font-size:16px;outline-color:#078b79">'+
      '<button id="organicStart" style="width:100%;margin-top:14px;padding:15px;border:0;border-radius:14px;background:#087e69;color:white;font:inherit;font-size:17px;font-weight:900">ابدأ مختبر العضوية</button>'+
      '<p id="organicNameError" style="color:#c0392b;font-size:13px"></p></section>');
    var input=document.getElementById('organicStudentName');
    try{input.value=localStorage.getItem('organicLabStudentName')||'';}catch(_){}
    document.getElementById('organicStart').onclick=async function(){
      var n=input.value.trim().replace(/\s+/g,' ');
      if(n.length<2){document.getElementById('organicNameError').textContent='يرجى كتابة اسمك بشكل صحيح.';input.focus();return;}
      studentName=n; try{localStorage.setItem('organicLabStudentName',n);}catch(_){}
      studentId=makeId(); this.disabled=true;this.textContent='جارٍ تحميل الأسئلة...';
      try{
        var data=await request('/api/study/organic-lab?studentId='+encodeURIComponent(studentId));
        if(data.submitted){renderResult(data.result);return;}
        if(!Array.isArray(data.questions)||!data.questions.length)throw Error('لا توجد أسئلة متاحة حالياً.');
        exam=data;answers={};renderExam();
      }catch(e){document.getElementById('organicNameError').textContent=e.message;this.disabled=false;this.textContent='ابدأ مختبر العضوية';}
    };
  }
  function renderExam(){
    var letters=['أ','ب','ج','د'];
    shell().innerHTML=card(hero('الطالب: '+esc(studentName)+' — أجب عن جميع الأسئلة ثم اضغط تسليم الامتحان.')+
      '<div style="background:#e7f4f1;color:#087e69;padding:12px 15px;border-radius:13px;font-weight:800;margin-bottom:12px">عدد الأسئلة: '+exam.questions.length+'</div>'+ 
      '<div id="organicQuestions"></div><button id="organicSubmit" style="width:100%;padding:16px;border:0;border-radius:14px;background:#087e69;color:white;font:inherit;font-size:17px;font-weight:900;margin:14px 0 30px">تسليم الامتحان</button>');
    var host=document.getElementById('organicQuestions');
    host.innerHTML=exam.questions.map(function(q,i){return '<section style="background:white;border:1px solid #e0e8f0;border-radius:17px;padding:17px;margin:12px 0"><b style="display:block;line-height:1.8;margin-bottom:12px">'+(i+1)+'. '+esc(q.q)+'</b>'+q.options.map(function(a,j){return '<label style="display:flex;align-items:center;gap:10px;padding:11px;margin:7px 0;border:1px solid #e3eaf1;border-radius:12px;cursor:pointer"><input type="radio" name="bioq'+i+'" value="'+j+'" style="width:18px;height:18px;accent-color:#087e69"><span>'+letters[j]+'. '+esc(a)+'</span></label>';}).join('')+'</section>';}).join('');
    host.querySelectorAll('input[type=radio]').forEach(function(r){r.addEventListener('change',function(){answers[Number(r.name.replace('bioq',''))]=Number(r.value);});});
    document.getElementById('organicSubmit').onclick=async function(){
      var missing=exam.questions.map(function(_,i){return i;}).filter(function(i){return !Number.isInteger(answers[i]);});
      if(missing.length){alert('أجب عن جميع الأسئلة أولاً. بقي '+missing.length+' سؤال.');host.children[missing[0]].scrollIntoView({behavior:'smooth',block:'center'});return;}
      if(!confirm('هل أنت متأكد من تسليم الامتحان؟'))return;
      this.disabled=true;this.textContent='جارٍ تصحيح الإجابات...';
      try{var result=await request('/api/study/organic-lab/submit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({studentName:studentName,studentId:studentId,answers:answers})});renderResult(result);}
      catch(e){alert(e.message);this.disabled=false;this.textContent='تسليم الامتحان';}
    };
  }
  function renderResult(r){
    var review=Array.isArray(r.review)?r.review:[];
    var rows=review.map(function(x,i){return '<section style="background:white;border:1px solid '+(x.isCorrect?'#b9e5d1':'#f0c7c7')+';border-radius:15px;padding:15px;margin:10px 0;text-align:right"><b>'+ (i+1)+'. '+esc(x.question)+'</b><p style="margin:9px 0;color:'+(x.isCorrect?'#087e69':'#b33')+';font-weight:900">'+(x.isCorrect?'✓ إجابتك صحيحة':'✗ إجابتك خاطئة')+'</p>'+(x.isCorrect?'':'<p style="margin:5px 0;line-height:1.8"><b>الإجابة الصحيحة:</b> '+esc(x.correctText)+'</p>')+'</section>';}).join('');
    shell().innerHTML=card('<section style="background:white;padding:25px;border-radius:22px;text-align:center;box-shadow:0 12px 40px #16385a18"><div style="font-size:54px">'+(r.score>=r.total*.7?'🎉':'📘')+'</div><h1 style="color:#173b61">تم تسليم الامتحان</h1><p style="font-weight:900">الطالب: '+esc(r.studentName||studentName)+'</p><h2 style="font-size:36px;color:#078b79;margin:12px">'+esc(r.score)+' / '+esc(r.total)+'</h2><p style="font-size:20px;font-weight:900">النسبة: '+esc(r.percent)+'%</p><p style="color:#526579;line-height:1.9">تم حفظ درجتك. راجع التصحيح أدناه لمعرفة الإجابات الصحيحة.</p></section><h2 style="margin:24px 4px 10px">تصحيح الإجابات</h2>'+rows);
  }
  studentId=makeId();renderName();
})();

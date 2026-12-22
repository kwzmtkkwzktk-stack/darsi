(function(){'use strict';
var qs=[],host=document.getElementById('questions'),btn=document.getElementById('submit'),out=document.getElementById('result'),nameBox=document.getElementById('studentName'),letters=['أ','ب','ج','د'],id='';
try{id=localStorage.getItem('arabicExamStudentId')||'';}catch(_){}
if(!id){id='ar_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,14);try{localStorage.setItem('arabicExamStudentId',id);}catch(_){}}
async function request(url,opt){var r=await fetch(url,opt),d=await r.json().catch(function(){return {};});if(!r.ok)throw Error(d.error||d.message||'تعذر الاتصال بالخادم.');return d;}
function show(x){host.innerHTML='';btn.disabled=true;btn.textContent='تم تسليم الامتحان';out.innerHTML='<div class="result"></div>';out.firstChild.style.whiteSpace='pre-line';out.firstChild.textContent='الطالب: '+x.studentName+'\nالدرجة: '+x.score+' / '+x.total+'\nالنسبة: '+x.percent+'%';}
async function load(){btn.disabled=true;btn.textContent='جارٍ تحميل الأسئلة...';
try{var d=await request('/api/study/arabic-exam?studentId='+encodeURIComponent(id));if(d.submitted){show(d.result);return;}qs=d.questions;
host.innerHTML=qs.map(function(q,i){return '<section class="q"><b>'+(i+1)+'. '+q.q+'</b>'+q.o.map(function(o,j){return '<label class="opt"><input type="radio" name="q'+i+'" value="'+j+'"><span>'+letters[j]+'. '+o+'</span></label>';}).join('')+'</section>';}).join('');
btn.disabled=false;btn.textContent='تسليم الامتحان';}
catch(e){btn.disabled=false;btn.textContent='إعادة المحاولة';alert(e.message);}}
btn.onclick=async function(){if(!qs.length){load();return;}
var name=nameBox.value.trim();if(name.length<2){alert('يرجى كتابة اسم الطالب.');return;}
var answers={};qs.forEach(function(q,i){var x=document.querySelector('input[name="q'+i+'"]:checked');if(x)answers[i]=Number(x.value);});
var missing=qs.length-Object.keys(answers).length;if(missing){alert('أجب عن جميع الأسئلة أولاً. بقي '+missing+' سؤال.');return;}
btn.disabled=true;btn.textContent='جارٍ التصحيح...';
try{show(await request('/api/study/arabic-exam/submit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({studentName:name,studentId:id,answers:answers})}));out.scrollIntoView({behavior:'smooth'});}
catch(e){btn.disabled=false;btn.textContent='تسليم الامتحان';alert(e.message);}};
load();
})();

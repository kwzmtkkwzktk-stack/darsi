(function(){'use strict';
var qs=[
{q:'من هو الشاعر الذي تتحدث عنه المادة؟',o:['امرؤ القيس','عنترة بن شداد','المتنبي','زهير بن أبي سلمى'],a:1},
{q:'بماذا اشتهر عنترة بن شداد؟',o:['الشجاعة والفروسية','الطب','التجارة','الخطابة فقط'],a:0},
{q:'ما معنى «المنية»؟',o:['الحياة','الموت','السفر','القوة'],a:1},
{q:'ما معنى «كتيبة»؟',o:['جماعة من الجنود أو الجيش','ناقة سريعة','سيف لامع','مكان مرتفع'],a:0},
{q:'ما معنى «باسلة»؟',o:['شديدة الحزن','شديدة الشجاعة','سريعة الجري','كثيرة العدد'],a:1},
{q:'ما معنى «الكماة» بحسب جدول المفردات؟',o:['الشجعان الأبطال في الحرب','الفرسان الصغار','الخيول السريعة','السيوف اللامعة'],a:0},
{q:'ما الفكرة التي تبرز في شرح الأبيات؟',o:['الخوف من القتال','شجاعة عنترة وثباته أمام الموت','وصف الطبيعة','الحنين إلى الوطن'],a:1},
{q:'كيف تصف المادة شخصية عنترة؟',o:['ضعيفة ومترددة','شجاعة وفارساً مشهوراً','تاجراً معروفاً','شاعراً بعيداً عن الحرب'],a:1},
{q:'ما المقصود بـ«ساج» في جدول المفردات؟',o:['سريع الجري','شديد الحرارة','كثير السلاح','شديد الخوف'],a:0},
{q:'ما الذي يميز عنترة في وصف الشاعر؟',o:['الفروسية والإقدام','العزلة عن الناس','الزراعة','السفر البحري'],a:0}
];
var host=document.getElementById('questions'),letters=['أ','ب','ج','د'];
host.innerHTML=qs.map(function(q,i){return '<section class="q"><b>'+(i+1)+'. '+q.q+'</b>'+q.o.map(function(o,j){return '<label class="opt"><input type="radio" name="q'+i+'" value="'+j+'"><span>'+letters[j]+'. '+o+'</span></label>';}).join('')+'</section>';}).join('');
document.getElementById('submit').onclick=function(){var name=document.getElementById('studentName').value.trim();if(name.length<2){alert('يرجى كتابة اسم الطالب.');return;}var score=0,missing=0;qs.forEach(function(q,i){var x=document.querySelector('input[name="q'+i+'"]:checked');if(!x)missing++;else if(Number(x.value)===q.a)score++;});if(missing){alert('أجب عن جميع الأسئلة أولاً. بقي '+missing+' سؤال.');return;}var pct=Math.round(score/qs.length*100);document.getElementById('result').innerHTML='<div class="result">الطالب: '+name+'<br>الدرجة: '+score+' / '+qs.length+'<br>النسبة: '+pct+'%</div>';this.disabled=true;this.textContent='تم تسليم الامتحان';document.getElementById('result').scrollIntoView({behavior:'smooth'});};
})();

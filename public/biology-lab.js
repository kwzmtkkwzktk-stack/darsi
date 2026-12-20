
(function () {
  'use strict';

  var started = false;
  var exam = null;
  var answers = {};

  function esc(v) {
    var d = document.createElement('div');
    d.textContent = v == null ? '' : String(v);
    return d.innerHTML;
  }

  function request(url, opts) {
    return fetch(url, Object.assign({
      credentials: 'same-origin',
      cache: 'no-store'
    }, opts || {})).then(async function (r) {
      var j = await r.json().catch(function () {
        return {};
      });

      if (!r.ok) {
        throw Error(j.error || 'تعذر تنفيذ الطلب');
      }

      return j;
    });
  }

  function shell() {
    var old = document.getElementById('biologyLabExam');

    if (old) return old;

    var el = document.createElement('div');
    el.id = 'biologyLabExam';

    el.style.cssText =
      'position:fixed;inset:0;z-index:1000000;' +
      'background:#f3f7fc;overflow:auto;direction:rtl;' +
      'font-family:inherit;padding:18px;box-sizing:border-box;';

    document.body.appendChild(el);

    return el;
  }

  function showMessage(msg) {
    var el = shell();

    el.innerHTML = `
      <div style="max-width:650px;margin:8vh auto;background:white;
      padding:28px;border-radius:22px;text-align:center;
      box-shadow:0 12px 40px #16385a18">

        <div style="font-size:48px">🔬</div>

        <h2 style="color:#173b61">
          علم الأحياء مختبر
        </h2>

        <p style="line-height:1.9">${esc(msg)}</p>

      </div>
    `;
  }

  function render() {
    var el = shell();

    var letters = ['أ', 'ب', 'ج', 'د'];

    el.innerHTML = `
      <div style="max-width:760px;margin:0 auto">

        <header style="background:linear-gradient(135deg,#174c79,#078b79);
        color:white;border-radius:22px;padding:22px;margin-bottom:16px">

          <div style="font-size:13px">
            امتحان إلكتروني إلزامي
          </div>

          <h1 style="margin:7px 0;font-size:25px">
            علم الأحياء مختبر 🔬
          </h1>

          <p style="line-height:1.8">
            اكتب اسمك أولاً، ثم أجب عن جميع الأسئلة واضغط تسليم الامتحان.
          </p>

          <label for="bioStudentName" style="display:block;margin:12px 0 6px;font-weight:800">اسم الطالب</label>
          <input id="bioStudentName" type="text" maxlength="100"
            value="${esc(exam.studentName || '')}" placeholder="اكتب اسمك الكامل"
            style="width:100%;padding:13px;border:1px solid #d8e3ec;border-radius:12px;font:inherit;box-sizing:border-box;color:#173b61">

          <div style="margin-top:10px;font-size:13px">
            عدد الأسئلة: ${exam.questions.length}
          </div>

        </header>

        <div id="bioQuestions"></div>

        <button id="bioSubmit"
        style="width:100%;padding:16px;border:0;border-radius:14px;
        background:#087e69;color:white;font-size:17px;font-weight:900;
        margin:14px 0 30px">

          تسليم الامتحان

        </button>

      </div>
    `;

    var host = el.querySelector('#bioQuestions');

    host.innerHTML = exam.questions.map(function (q, i) {

      return `
        <section style="background:white;border:1px solid #e0e8f0;
        border-radius:17px;padding:17px;margin:12px 0">

          <b style="display:block;line-height:1.8;margin-bottom:12px">
            ${i + 1}. ${esc(q.q)}
          </b>

          ${q.options.map(function (a, j) {

            return `
              <label style="display:flex;align-items:center;gap:10px;
              padding:11px;margin:7px 0;border:1px solid #e3eaf1;
              border-radius:12px;cursor:pointer">

                <input type="radio"
                name="bioq${i}"
                value="${j}"
                ${answers[i] === j ? 'checked' : ''}
                style="width:18px;height:18px;accent-color:#087e69">

                <span>${letters[j] || ''}. ${esc(a)}</span>

              </label>
            `;

          }).join('')}

        </section>
      `;

    }).join('');

    host.querySelectorAll('input[type=radio]').forEach(function (r) {

      r.addEventListener('change', function () {
        answers[Number(r.name.replace('bioq', ''))] =
          Number(r.value);
      });

    });

    el.querySelector('#bioSubmit').onclick = async function () {

      var studentName = (el.querySelector('#bioStudentName').value || '').trim();
      if (studentName.length < 2) {
        alert('اكتب اسمك الكامل قبل تسليم الامتحان.');
        el.querySelector('#bioStudentName').focus();
        return;
      }

      var missing = exam.questions
        .map(function (_, i) { return i; })
        .filter(function (i) {
          return !Number.isInteger(answers[i]);
        });

      if (missing.length) {

        alert('أجب عن جميع الأسئلة أولاً. بقي ' +
          missing.length + ' سؤال.');

        host.children[missing[0]].scrollIntoView({
          behavior: 'smooth',
          block: 'center'
        });

        return;
      }

      if (!confirm('هل أنت متأكد من تسليم الامتحان؟')) {
        return;
      }

      this.disabled = true;
      this.textContent = 'جارٍ تصحيح الإجابات...';

      try {

        var result = await request(
          '/api/study/biology-lab/submit',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              answers: answers,
              studentName: studentName
            })
          }
        );

        renderResult(result);

      } catch (e) {

        alert(e.message);

        this.disabled = false;
        this.textContent = 'تسليم الامتحان';

      }

    };
  }

  function renderResult(r) {

    var el = shell();

    el.innerHTML = `
      <div style="max-width:620px;margin:8vh auto;background:white;
      padding:28px;border-radius:22px;text-align:center;
      box-shadow:0 12px 40px #16385a18">

        <div style="font-size:54px">
          ${r.score >= 5 ? '🎉' : '📘'}
        </div>

        <h1 style="color:#173b61">
          تم تسليم الامتحان
        </h1>

        <h2 style="font-size:34px;color:#078b79">
          ${esc(r.score)} / ${esc(r.total)}
        </h2>

        <p style="font-size:20px;font-weight:900">
          النسبة: ${esc(r.percent)}%
        </p>

        <p style="line-height:1.9;color:#526579">
          تم حفظ درجتك. راجع التصحيح أدناه حتى تعرف الإجابات الصحيحة.
        </p>

        ${Array.isArray(r.review) ? r.review.map(function (item, i) {
          return `
            <section style="text-align:right;background:${item.isCorrect ? '#effaf3' : '#fff4f2'};
              border:1px solid ${item.isCorrect ? '#b8e2c6' : '#f0c5bd'};
              border-radius:14px;padding:13px;margin:10px 0">
              <b>${i + 1}. ${esc(item.question)}</b>
              <p style="margin:8px 0;color:${item.isCorrect ? '#187344' : '#b42318'}">
                إجابتك: ${esc(item.chosen || 'لم تتم الإجابة')}
              </p>
              <p style="margin:0;color:#187344;font-weight:800">
                الإجابة الصحيحة: ${esc(item.correct)}
              </p>
            </section>
          `;
        }).join('') : ''}

        <button id="bioContinue"
        style="width:100%;padding:15px;border:0;
        border-radius:13px;background:#087e69;color:white;
        font-size:16px;font-weight:900">

          الدخول إلى المنصة

        </button>

      </div>
    `;

    el.querySelector('#bioContinue').onclick = function () {
      el.remove();
    };

  }

  async function start() {

    if (started) return;

    started = true;

    showMessage('جارٍ تحميل أسئلة الامتحان...');

    try {

      var data = await request('/api/study/biology-lab');

      if (data.submitted) {
        renderResult(data.result);
        return;
      }

      if (!Array.isArray(data.questions) ||
          data.questions.length === 0) {
        throw Error('لا توجد أسئلة متاحة حالياً');
      }

      exam = data;
      answers = {};

      render();

    } catch (e) {

      started = false;

      showMessage(e.message);

      var el = shell();
      var b = document.createElement('button');

      b.textContent = 'إعادة المحاولة';

      b.style.cssText =
        'display:block;margin:15px auto;padding:12px 25px;' +
        'border:0;border-radius:12px;background:#087e69;color:white';

      b.onclick = start;

      el.firstChild.appendChild(b);

    }

  }

  window.addEventListener(
    'darsi-student-authenticated',
    start
  );

  if (window.STUDENT_GATE_READY &&
      (document.body.getAttribute('data-open-biology-lab') === '1' ||
       location.pathname === '/biology-lab.html' ||
       new URLSearchParams(location.search).get('openBiology') === '1')) {
    start();
  }

  window.startBiologyLabExam = start;

})();

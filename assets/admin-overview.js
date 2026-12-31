'use strict';

const AdminOverview = (() => {
  const metrics = {
    registrations: ['طلبة جدد', 'التسجيلات', 'UserRoundCheck', 'jade'],
    posts: ['منشورات المجتمع', 'المنشورات', 'MessagesSquare', 'blue'],
    games: ['جولات تنافسية', 'الألعاب', 'CampusPad', 'lilac'],
  };
  const gameNames = { daily:'تحدّي اليوم', flash:'برق الرموز', pairs:'وصّل الأزواج', order:'سلّم العناصر', balance:'ميزان التفاعلات' };
  const postNames = { discussion:'نقاشات', question:'أسئلة', poll:'استطلاعات' };
  const providers = { google:'Google', manual:'البريد الإلكتروني' };
  const format = n => n.toLocaleString('en-US');
  const size = () => Number($('period').value);
  const labelDate = day => dateText(day, { day:'numeric', month:'short' });
  const loading = title => `<div class="loading" role="status">${title}…</div>`;
  const daysText = n => n === 7 ? '٧ أيام' : n === 30 ? '٣٠ يوماً' : '٩٠ يوماً';
  let visible = false, report = null, metric = 'registrations', page = 1;
  let reportSeq = 0, namesSeq = 0, typing, sessionTimer;
  let plot = null;

  function setEye(visible) {
    $('code').type = visible ? 'text' : 'password';
    $('showCode').innerHTML = icon(visible ? 'EyeOff' : 'Eye', 18);
    $('showCode').setAttribute('aria-label',visible ? 'إخفاء الرمز' : 'إظهار الرمز');
    $('showCode').setAttribute('aria-pressed', String(visible));
  }
  function themeIcon() {
    const dark = document.documentElement.dataset.theme === 'dark';
    $('themeSwitch').innerHTML = icon(dark ? 'Sun' : 'Moon', 19);
    $('themeSwitch').setAttribute('aria-label', dark ? 'المظهر الفاتح' : 'المظهر الليلي');
  }
  $('themeSwitch').onclick = () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    localSet('theme', next);
    setTheme(next);
    themeIcon();
  };
  $('showCode').onclick = () => setEye($('code').type === 'password');
  themeIcon();
  setEye(false);

  const total = key => report.series.reduce((sum, row) => sum + row[key], 0);
  function cards() {
    const count = report.providers.google + report.providers.manual;
    const summary = `<button class="card kpi total-students" data-directory="all">
      <span class="between"><span>حسابات الطلبة</span>${glyph('UsersRound','',21)}</span>
      <strong>${format(count)}</strong>
      <span class="row">كل المسجّلين ${icon('ArrowLeft',16)}</span>
    </button>`;
    return summary + Object.entries(metrics).map(([key, [title,,symbol,tone]]) => {
      const value = total(key), diff = value - report.previous[key];
      const note = diff ? `<bdi class="${diff>0?'up':'down'}">${diff>0?'+':'−'}${format(Math.abs(diff))}</bdi> عن الفترة السابقة` : 'مثل الفترة السابقة';
      const action = key === 'registrations' ? 'data-directory="period"' : `data-jump="${key}"`;
      return `<button class="card kpi" ${action}><span class="between"><span>${title}</span>${glyph(symbol, tone, 20)}</span>
        <strong>${format(value)}</strong><span class="row">${note}</span></button>`;
    }).join('');
  }
  function providerPanel() {
    const counts = report.providers, count = counts.google + counts.manual;
    const share = count ? 100 * counts.google / count : 0;
    return `<section class="card distribution">
      <h2>طرق التسجيل</h2><small>جميع حسابات الطلبة</small>
      <div class="donut ${count?'':'unfilled'}" style="--angle:${share}%">
        <div><strong>${format(count)}</strong><small>حساب</small></div>
      </div>
      ${Object.entries(providers).map(([key, label]) => `<button class="provider-row" data-directory="${key}">
        <i class="${key}"></i><span class="grow">${label}</span>
        <b>${format(counts[key])}</b><small dir="ltr">${count?(key==='google'?share:100-share).toFixed(1)+'%':'—'}</small>
        ${icon('ChevronLeft',15)}</button>`).join('')}
    </section>`;
  }
  function trendCard() {
    return `<section class="card trends" id="trends">
      <div class="between wrap">
        <h2>النشاط اليومي</h2>
        <div class="segment" role="group" aria-label="مؤشر الرسم">
          ${Object.entries(metrics).map(([key,val])=>`<button data-metric="${key}">${val[1]}</button>`).join('')}
        </div>
      </div>
      <div id="plotBody"></div>
    </section>`;
  }
  function selectPoint(index) {
    if (!plot) return;
    const { values, ceiling, rows } = plot;
    const slider = $('plotRange');
    const i = Math.min(rows.length - 1, Math.max(0,index));
    slider.value = String(i);
    $('pointLine').style.left = (100 * i / (rows.length-1)) + '%';
    $('pointDot').style.bottom = (100 * values[i] / ceiling) + '%';
    const when = dateText(rows[i].date, { weekday:'short',day:'numeric',month:'short' });
    $('pointDate').textContent = when;
    $('pointCount').textContent = format(values[i]);
    slider.setAttribute('aria-valuetext', when + '، ' + values[i]);
  }
  function drawChart() {
    if (!visible || !report) return;
    document.querySelectorAll('[data-metric]').forEach(button => {
      const active = metric === button.dataset.metric;
      button.classList.toggle('on',active);
      button.setAttribute('aria-pressed',String(active));
    });
    const rows = report.series;
    const values = rows.map(row => row[metric]);
    const peak = Math.max(...values);
    const ceiling = Math.max(2, Math.ceil(peak / 2) * 2);
    const last = rows.length - 1;
    const points = values.map((n,i)=>`${600 * i / last},${144 - 144 * n / ceiling}`).join(' ');
    plot = { values, ceiling, rows };
    const message = {
      registrations: 'حسابات الطلبة الجديدة',
      games: 'الجولات التنافسية المكتملة',
      posts: 'المنشورات الباقية دون الإعلانات',
    }[metric];
    $('plotBody').innerHTML = `<div class="between plot-heading">
        <span class="plot-value"><i></i><span id="pointDate"></span><bdi id="pointCount"></bdi></span>
        <small>المجموع <b>${format(total(metric))}</b></small>
      </div>
      <div class="chart" dir="ltr">
        <div class="y-axis"><span>${format(ceiling)}</span><span>${format(ceiling/2)}</span><span>0</span></div>
        <div class="graph">
          <svg viewBox="0 0 600 144" preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id="areaFade" x2="0" y2="1">
              <stop stop-color="currentColor" stop-opacity=".26"/>
              <stop offset="1" stop-color="currentColor" stop-opacity=".02"/>
            </linearGradient></defs>
            <polygon points="0,144 ${points} 600,144" fill="url(#areaFade)"/>
            <polyline points="${points}" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.8" vector-effect="non-scaling-stroke"/>
          </svg>
          ${peak?'':'<span class="no-points">لا يوجد نشاط خلال الفترة</span>'}
          <i id="pointLine"><i id="pointDot"></i></i>
          <input id="plotRange" aria-label="${message} حسب اليوم" type="range" min="0" max="${last}" step="1">
        </div>
        <div class="x-axis">${[0, Math.floor(last/2),last].map(i => `<span dir="rtl">${labelDate(rows[i].date)}</span>`).join('')}</div>
      </div>
      <small class="plot-caption">${message} · حرّك المؤشّر أو المس الرسم لاختيار يوم.</small>`;
    const slider = $('plotRange');
    slider.oninput = () => selectPoint(Number(slider.value));
    slider.onpointermove = e => {
      if (e.pointerType !== 'mouse') return;
      const box = slider.getBoundingClientRect();
      if (box.width) selectPoint(Math.round(last * (e.clientX-box.left)/box.width));
    };
    selectPoint(last);
  }

  function bars(title, map, counts) {
    const entries = Object.entries(map).sort(([a],[b]) => (counts[b]||0) - (counts[a]||0));
    const sum = entries.reduce((n,[id])=>n+(counts[id]||0),0);
    return `<section class="card breakdown"><h2>${title}</h2><small>آخر ${daysText(report.days)}</small>
      ${sum ? entries.map(([id, name])=>`<div class="bar">
        <div class="between"><span>${name}</span><bdi>${format(counts[id]||0)}</bdi></div>
        <div><i style="width:${100*(counts[id]||0)/sum}%"></i></div>
      </div>`).join('') : '<p class="muted no-data">لا توجد مشاركات خلال الفترة.</p>'}
    </section>`;
  }
  function details() {
    const links = [
      ['requests','طلبات مفتوحة',report.openRequests,'FileText','amber'],
      ['community','منشورات مبلّغ عنها',report.reportedPosts,'Flag','rose'],
      ['booklets','ملازم منشورة',report.booklets,'LibraryBig','blue'],
    ];
    return `${bars('جولات الألعاب',gameNames,report.breakdown.games)}
      ${bars('منشورات المجتمع',postNames,report.breakdown.posts)}
      <section class="card quick"><h2>متابعة الإدارة</h2><small>الحالة الحالية</small>
        ${links.map(([id,label,num,symbol,tone])=>`<a class="row" href="admin-${id}.html">
          ${glyph(symbol,tone,18)}<span class="grow">${label}</span><bdi>${format(num)}</bdi>${icon('ChevronLeft',16)}
        </a>`).join('')}
      </section>`;
  }
  async function fetchOverview() {
    const seq = ++reportSeq;
    report = plot = null;
    $('asOf').textContent = 'بتوقيت بغداد';
    $('details').innerHTML = '';
    $('analytics').innerHTML = loading('تحميل تحليلات المنصّة');
    try {
      const data = await admin('/overview?days=' + size());
      if (!visible || seq !== reportSeq) return;
      report = data;
      $('analytics').innerHTML = `<div class="kpi-grid">${cards()}</div>
        <div class="chart-grid">${trendCard()}${providerPanel()}</div>`;
      $('details').innerHTML = details();
      $('asOf').textContent = 'آخر تحديث ' + dateText(data.asOf,{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})+' بتوقيت بغداد';
      drawChart();
    } catch (err) {
      if (!visible || seq !== reportSeq) return;
      $('analytics').innerHTML = empty('CircleAlert','تعذّر تحميل التحليلات',err.message,
        '<button class="btn sm line" id="retryOverview">أعد المحاولة</button>');
      $('retryOverview').onclick = fetchOverview;
    }
  }

  function listRows({students,total,pageSize,page}) {
    const last = Math.max(1, Math.ceil(total/pageSize));
    const from = (page-1)*pageSize;
    $('studentCount').textContent = format(total)+' حساب';
    if (!students.length) {
      $('students').innerHTML = empty('UsersRound',filtersActive() ? 'لا توجد نتائج مطابقة' : 'لا توجد حسابات طلبة حالياً',
        filtersActive() ? 'جرّب جزءاً من الاسم أو امسح الفلاتر.' : 'ستظهر التسجيلات هنا عند إنشاء حسابات الطلبة.');
      return;
    }
    $('students').innerHTML = `<table aria-label="أسماء الطلبة المسجلين">
      <thead><tr><th scope="col">اسم الطالب</th><th scope="col">طريقة التسجيل</th><th scope="col">تاريخ التسجيل</th></tr></thead>
      <tbody>${students.map(s => {
        const provider = s.provider === 'google' ? 'google':'manual';
        return `<tr>
          <th scope="row"><span class="row">${avatar(s.name)}<bdi>${esc(s.name)}</bdi></span></th>
          <td><span class="tag ${provider === 'google' ? 'blue' : 'jade'}">
            ${icon(provider === 'google' ? 'UserRoundCheck':'Mail',14)}${providers[provider]}</span></td>
          <td>${s.createdAt ? `<time datetime="${esc(s.createdAt)}">${dateText(s.createdAt)}
            <small>${dateText(s.createdAt,{hour:'numeric',minute:'2-digit'})}</small></time>` : 'غير متوفر'}</td>
        </tr>`;
      }).join('')}</tbody></table>
      <div class="between pages">
        <small><bdi>${format(from+1)}–${format(from+students.length)}</bdi> من ${format(total)}</small>
        <div class="row">
          <button id="prevPage" aria-label="الصفحة السابقة" class="icon-btn" ${page<=1?'disabled':''}>${icon('ChevronRight',17)}</button>
          <span>صفحة ${format(page)} من ${format(last)}</span>
          <button id="nextPage" aria-label="الصفحة التالية" class="icon-btn" ${page>=last?'disabled':''}>${icon('ChevronLeft',17)}</button>
        </div>
      </div>`;
    const goTo = p => {
      $('directory').scrollIntoView({block:'start'});
      fetchNames(p);
    };
    $('prevPage').onclick = () => goTo(page - 1);
    $('nextPage').onclick = () => goTo(page + 1);
  }
  const filtersActive = () => $('studentName').value.trim() || $('provider').value !== 'all' ||
    $('cohort').value !== 'all' || $('sort').value !== 'recent';
  async function fetchNames(target=1) {
    clearTimeout(typing);
    if (!visible) return;
    const seq = ++namesSeq;
    page = target;
    $('resetSearch').hidden = !filtersActive();
    $('studentCount').textContent = '…';
    $('students').innerHTML = loading('تحميل أسماء الطلبة');
    try {
      const result = await admin('/students','POST',{
        q:$('studentName').value.trim(), provider:$('provider').value,
        sort:$('sort').value, days:$('cohort').value === 'period' ? size() : 0, page:target,
      });
      if (!visible || seq !== namesSeq) return;
      const last = Math.max(1,Math.ceil(result.total/result.pageSize));
      if (target>last) return fetchNames(last);
      listRows(result);
    } catch (err) {
      if (!visible || seq !== namesSeq) return;
      $('studentCount').textContent = '—';
      $('students').innerHTML = empty('CircleAlert','تعذّر فتح السجل',err.message,
        '<button class="btn sm line" id="retryNames">أعد المحاولة</button>');
      $('retryNames').onclick = () => fetchNames(target);
    }
  }
  function resetDirectory() {
    $('studentName').value = '';
    $('provider').value = 'all';
    $('cohort').value = 'all';
    $('sort').value = 'recent';
    page = 1;
  }
  $('analytics').addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button || !report) return;
    const { directory, metric: key, jump } = button.dataset;
    if (directory) {
      resetDirectory();
      if (directory==='period') $('cohort').value='period';
      else $('provider').value = directory;
      fetchNames();
      $('directory').scrollIntoView({block:'start'});
    } else if (key || jump) {
      metric = key || jump;
      drawChart();
      if (jump) $('trends').scrollIntoView({block:'start'});
    }
  });
  $('studentName').oninput = () => {
    clearTimeout(typing);
    ++namesSeq;
    page = 1;
    $('resetSearch').hidden = !filtersActive();
    typing = setTimeout(() => fetchNames(), 300);
  };
  for (const id of ['sort','provider','cohort']) $(id).onchange = () => fetchNames();
  $('resetSearch').onclick = () => {resetDirectory();fetchNames();};
  function changePeriod() {
    $('cohort').options[1].textContent = 'آخر ' + daysText(size());
    fetchOverview();
    if ($('cohort').value==='period') fetchNames();
  }
  $('period').onchange = changePeriod;
  $('reload').onclick = () => attempt($('reload'), () => Promise.all([fetchOverview(),fetchNames(page)]));

  function clear() {
    $('facultyLinks').replaceChildren();
    $('facultyLinks').parentElement.open = false;
    visible = false;
    ++reportSeq; ++namesSeq;
    clearTimeout(typing); clearInterval(sessionTimer);
    report = plot = null;
    metric = 'registrations';
    setEye(false);
    resetDirectory();
    for (const id of ['analytics','details','students','studentCount','asOf']) $(id).textContent = '';
  }
  function checkSession() {
    if (visible && !document.hidden) admin('/panel-session').catch(() => {
      if (visible) showLogin();
    });
  }
  function show() {
    visible = true;
    Faculty.manage();
    setEye(false);
    resetDirectory();
    changePeriod();
    fetchNames();
    clearInterval(sessionTimer);
    sessionTimer = setInterval(checkSession,60000);
  }
  document.addEventListener('visibilitychange',checkSession);
  window.addEventListener('pagehide', () => { if (visible) showLogin(); });
  return { show, clear };
})();

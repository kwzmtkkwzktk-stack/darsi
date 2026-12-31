'use strict';
initUI();
let signup = false;
const destination = () => /^#(post\/[a-f0-9]{24}|games|faculty|mass|elements|notes)$/.test(location.hash) ? location.hash : '';
function showGamesEntry() {
  if (location.hash !== '#games') return;
  document.querySelector('.entry-form')?.scrollIntoView({ block: 'start' });
  $('subtitle').textContent = 'سجّل دخولك لبدء الألعاب ورؤية ترتيبك بين زملائك.';
}
window.addEventListener('hashchange', showGamesEntry);
$('gamesLink').addEventListener('click', () => requestAnimationFrame(showGamesEntry));
showGamesEntry();
const enter = () =>
  location.replace(
    'ibn_alhaytham_student_portal.html' +
      (window.moleculeLab?.linkId() ? '?lab=' + moleculeLab.linkId() : destination())
  );
api('/auth/me')
  .then(enter)
  .catch((e) => {
    if (window.moleculeLab?.linkId()) moleculeLab.open(moleculeLab.linkId());
    else if (e.status === 401 && !$('moleculeLab')) departmentFilm.welcome();
  });
$('introLink').onclick = departmentFilm.replay;
if (window.moleculeLab) $('labLink').onclick = () => moleculeLab.open();
else $('labLink').hidden = true;
function toggleMode(create) {
  signup = create;
  for (const id of ['nameField', 'typeField', 'confirmField']) $(id).hidden = !create;
  for (const id of ['fullName', 'confirmPassword']) {
    $(id).disabled = !create;
    $(id).required = create;
  }
  for (const id of ['signupTab', 'loginTab']) {
    const active = (id === 'signupTab') === create;
    $(id).classList.toggle('on', active);
    $(id).setAttribute('aria-pressed', active);
  }
  $('password').autocomplete = create ? 'new-password' : 'current-password';
  $('password').placeholder = create ? '8 أحرف على الأقل' : 'أدخل كلمة المرور';
  $('heading').textContent = create ? 'انضم إلى مجتمع القسم' : 'أهلاً بعودتك';
  $('subtitle').textContent = create ? 'يظهر اسمك لزملائك عند المشاركة.' : 'سجّل دخولك وتابع يومك الدراسي.';
  $('submitBtn').innerHTML = (create ? 'إنشاء الحساب' : 'دخول إلى المنصة') + icon('ArrowLeft', 19);
  notice($('notice'), '');
}
$('signupTab').onclick = () => toggleMode(true);
$('loginTab').onclick = () => toggleMode(false);
document.querySelectorAll('[data-show]').forEach(
  (btn) =>
    (btn.onclick = () => {
      const input = $(btn.dataset.show);
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.setAttribute('aria-label', show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
      btn.innerHTML = icon(show ? 'EyeOff' : 'Eye', 19);
    })
);
$('authForm').onsubmit = async (e) => {
  e.preventDefault();
  const payload = { email: $('email').value.trim(), password: $('password').value };
  if (signup) {
    if (payload.password !== $('confirmPassword').value)
      return notice($('notice'), 'كلمتا المرور غير متطابقتين.');
    payload.fullName = $('fullName').value.trim();
    payload.accountType = $('accountType').value;
  }
  const buttons = [$('submitBtn'), $('loginTab'), $('signupTab')];
  buttons.forEach((btn) => (btn.disabled = true));
  const old = $('submitBtn').innerHTML;
  $('submitBtn').textContent = signup ? 'جارٍ إنشاء حسابك…' : 'جارٍ تسجيل الدخول…';
  notice($('notice'), '');
  try {
    await api(signup ? '/auth/register' : '/auth/login', 'POST', payload);
    enter();
  } catch (err) {
    notice($('notice'), err.message);
    buttons.forEach((btn) => (btn.disabled = false));
    $('submitBtn').innerHTML = old;
  }
};
async function configureGoogle() {
  if (window.CampusGoogle) return;
  if (/; wv\)/i.test(navigator.userAgent)) {
    $('googleWrap').hidden = false;
    $('googleStatus').textContent = 'استخدم البريد داخل هذه النسخة، أو افتح المنصة في Chrome لتسجيل Google في المتصفح.';
    return;
  }
  const cfg = await api('/auth/google/config');
  if (!cfg.configured) return;
  $('googleWrap').hidden = false;
  const script = document.createElement('script');
  script.src = 'https://accounts.google.com/gsi/client?hl=ar';
  script.async = true;
  script.onerror = () => {
    $('googleStatus').textContent = 'تعذّر تحميل Google. يمكنك الدخول بالبريد الإلكتروني.';
  };
  script.onload = () => {
    if (!window.google?.accounts?.id) return script.onerror();
    google.accounts.id.initialize({
      client_id: cfg.clientId,
      use_fedcm_for_button: true,
      callback: async ({ credential }) => {
        try {
          $('googleStatus').textContent = 'جارٍ التحقق من حسابك…';
          await api('/auth/google', 'POST', { credential });
          await api('/auth/me');
          enter();
        } catch (err) {
          $('googleStatus').textContent = err.message;
        }
      },
    });
    google.accounts.id.renderButton($('googleButton'), {
      theme: 'outline',
      size: 'large',
      shape: 'rectangular',
      text: 'continue_with',
      width: Math.min(380, $('authForm').clientWidth - 2),
      locale: 'ar',
    });
  };
  document.head.append(script);
}
configureGoogle().catch(() => {
  $('googleWrap').hidden = false;
  $('googleStatus').textContent = 'تعذر الاتصال بخدمة تسجيل Google. أعد تحميل الصفحة أو استخدم البريد.';
});
function appearanceIcon() {
  const dark = document.documentElement.dataset.theme === 'dark';
  $('appearance').innerHTML = icon(dark ? 'Sun' : 'Moon', 20);
  $('appearance').setAttribute('aria-label', dark ? 'تفعيل المظهر الفاتح' : 'تفعيل المظهر الليلي');
}
$('appearance').onclick = () => {
  setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  appearanceIcon();
};
appearanceIcon();

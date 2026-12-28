'use strict';
const postPhotos = (() => {
  const picture =
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.85" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.4" cy="8.6" r="1.7"/><path d="m3.5 17 4.6-4 3.1 2.6 5.3-5 4.5 4.2"/></svg>';
  const accept = 'image/jpeg,image/png,image/webp';
  const chooser = `<div class="photo-chooser">
  <input hidden id="postFile" aria-label="صورة المنشور" type="file" accept="${accept}">
  <div class="photo-preview" hidden><img alt="معاينة الصورة قبل النشر"></div>
  <div class="photo-actions"><button type="button" id="addPhoto">${picture}<b>إرفاق صورة</b></button>
  <small dir="ltr">JPG · PNG · WebP<br>12 MB</small>
  <button type="button" id="removePhoto" hidden>${icon('Trash2', 16)} إزالة</button></div>
  <small id="photoNotice" role="status" hidden></small></div>`;
  const selected = new WeakMap();
  function update(form) {
    const image = selected.get(form);
    const body = form.elements.body,
      optional = !!image && form.elements.kind.value !== 'poll';
    body.required = !optional;
    body.minLength = optional ? 0 : 3;
    if (optional) body.placeholder = 'أضف وصفًا للصورة أو انشرها وحدها…';
  }
  function prepare(form, auto = false) {
    const file = $('postFile'),
      remove = $('removePhoto'),
      add = $('addPhoto'),
      box = form.querySelector('.photo-preview'),
      preview = box.firstElementChild,
      notice = $('photoNotice'),
      submit = form.querySelector('[type=submit]');
    let url = '',
      seq = 0;
    const release = () => {
      if (url) URL.revokeObjectURL(url);
      url = '';
    };
    const sync = () => {
      const active = !!selected.get(form);
      remove.hidden = box.hidden = !active;
      add.querySelector('b').textContent = active ? 'تغيير الصورة' : 'إرفاق صورة';
      add.nextElementSibling.hidden = active;
      selectKind(form.elements.kind.value);
    };
    const message = (v) => {
      notice.textContent = v;
      notice.hidden = !v;
    };
    const busy = (value) => {
      submit.disabled = value;
      add.disabled = value;
      remove.disabled = value;
    };
    function clear() {
      seq++;
      release();
      selected.delete(form);
      preview.removeAttribute('src');
      file.value = '';
      message('');
    }
    $('modal').addEventListener('close', clear, { once: true });
    add.onclick = () => file.click();
    remove.onclick = () => {
      clear();
      sync();
      add.focus();
    };
    file.onchange = async () => {
      const choice = file.files[0];
      if (!choice) return;
      file.value = '';
      if (!accept.split(',').includes(choice.type)) return message('اختر صورة JPG أو PNG أو WebP.');
      if (choice.size > 12 * 1024 * 1024) return message('اختر صورة لا تتجاوز 12 ميغابايت.');
      const current = ++seq;
      const sample = new Image(),
        candidate = URL.createObjectURL(choice);
      sample.src = candidate;
      busy(true);
      message('جارٍ تجهيز الصورة…');
      try {
        await sample.decode();
        if (current !== seq || !form.isConnected) return;
        if (sample.naturalWidth * sample.naturalHeight > 48000000) throw Error();
        release();
        url = candidate;
        preview.src = url;
        selected.set(form, choice);
        sync();
        message('');
      } catch {
        if (current === seq) message('تعذّر عرض الصورة. اختر صورة أخرى بأبعاد أصغر.');
      } finally {
        if (url !== candidate) URL.revokeObjectURL(candidate);
        if (current === seq) busy(false);
      }
    };
    if (auto) {
      form.elements.body.blur();
      add.focus({ preventScroll: true });
      file.click();
    }
  }
  function thumbnail(p, admin = false) {
    if (!p.image) return '';
    const path = '/api/' + (admin ? 'admin/community/' : 'campus/') + 'posts/' + p._id + '/image';
    return `<button type="button" class="post-photo" data-photo="${path}" aria-label="تكبير صورة المنشور"><img src="${path}?size=thumb" width="${p.image.width}" height="${p.image.height}" alt="صورة منشور ${esc(p.name)}" decoding="async" loading="lazy"><span>${icon('Search', 17)}</span></button>`;
  }
  // The full size image opens over either the feed or a comment thread.
  document.addEventListener('click', (ev) => {
    const button = ev.target.closest('button[data-photo]');
    if (!button) return;
    const viewer = document.createElement('dialog');
    viewer.className = 'post-viewer';
    viewer.setAttribute('aria-label', 'صورة المنشور');
    viewer.innerHTML = `<div><button autofocus type="button" aria-label="إغلاق الصورة">${icon('X', 21)}</button>
  <a target="_blank" rel="noopener">فتح الصورة ${icon('ExternalLink', 17)}</a></div>
  <img alt="صورة المنشور"><p role="status">جارٍ فتح الصورة…</p>`;
    const image = viewer.querySelector('img'),
      note = viewer.querySelector('p');
    viewer.querySelector('a').href = button.dataset.photo;
    image.onload = () => {
      note.hidden = true;
    };
    image.onerror = () => {
      note.textContent = 'تعذّر تحميل الصورة. حدّث الصفحة وحاول مجددًا.';
      image.hidden = true;
    };
    image.src = button.dataset.photo;
    viewer.addEventListener('close', () => viewer.remove(), { once: true });
    viewer.onclick = (e) => {
      if (e.target === viewer || e.target.closest('button')) viewer.close();
    };
    document.body.append(viewer);
    viewer.showModal();
  });
  return { picture, chooser, prepare, update, thumbnail, read: (form) => selected.get(form) };
})();

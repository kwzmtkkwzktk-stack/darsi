'use strict';
// Used only on the packaged origin. The live website keeps its own authenticated API.
(() => {
  const storageKey = 'ih.device.records.1';
  function read() {
    const raw = localStorage.getItem(storageKey);
    return raw ? JSON.parse(raw) : {entries:[], cards:[], group:0, saved:[], seen:null};
  }
  function write(data) {
    try { localStorage.setItem(storageKey, JSON.stringify(data)); }
    catch { throw Error('لم يتم الحفظ. تحقّق من المساحة المتوفرة على جهازك.'); }
    return data;
  }
  const id = () => Array.from(crypto.getRandomValues(new Uint8Array(12)),
    n => n.toString(16).padStart(2,'0')).join('');
  window.deviceApi = async function (path, method='GET', body={}) {
    const records = read();
    if(path==='/auth/me') return {user:{id:'device',fullName:'على جهازي',email:''}};
    if(path==='/booklets') return {booklets:deviceLessons()};
    if(path==='/campus/planner') {
      if(method==='GET') return records;
      if(method==='PUT') {
        if(Number.isInteger(body.group) && body.group>=0 && body.group<4) records.group=body.group;
        if(body.key) {
          const saved = new Set(records.saved);
          if(body.active) saved.add(body.key);
          else saved.delete(body.key);
          records.saved=Array.from(saved);
        }
        return write(records);
      }
    }
    const m=path.match(/^\/campus\/(entries|cards)(?:\/([0-9a-f]{24}))?$/);
    if(m) {
      const list=records[m[1]], index=list.findIndex(e=>e._id===m[2]);
      if(method==='POST' && !m[2]) {
        if(m[1]==='cards' && list.length>=250) throw Error('وصلت إلى ٢٥٠ بطاقة. احذف بطاقة قديمة أولاً.');
        list.push({...body,_id:id()});
      } else if(index>=0 && method==='DELETE') list.splice(index,1);
      else if(index>=0 && method==='PATCH') list[index]={...list[index],...body,_id:m[2]};
      else throw Error('لم نعثر على هذا السجل على جهازك.');
      return write(records);
    }
    throw Error('هذه الخدمة تحتاج إلى اتصال. افتح حسابك على المنصّة.');
  };
})();


// A normal navigation works consistently even if WebView ignores the download attribute.
document.addEventListener('click',function(event){
  const a=event.target.closest('a[download],a#raw');
  if(!a || !a.href) return;
  const url=new URL(a.href);
  if(url.origin!==location.origin || !url.pathname.endsWith('.mp4'))return;
  event.preventDefault();
  window.location.assign('/export'+url.pathname);
},true);

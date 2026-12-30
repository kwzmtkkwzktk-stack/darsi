"""Prepare a student-only offline copy. Never include server code, database files or credentials."""
from pathlib import Path
import gzip, shutil, sys, hashlib
src, out = map(lambda s: Path(s).resolve(), sys.argv[1:3])
here = Path(__file__).resolve().parent
out.mkdir(parents=True, exist_ok=True)
if any(out.iterdir()):
    raise SystemExit('Choose an empty destination for the offline bundle.')
pages = ['ibn_alhaytham_student_portal', 'hand', 'biology', 'experiments', 'shield']
for name in pages:
    shutil.copyfile(src / (name+'.html'), out/(name+'.html'))
static = 'alexandria-arabic-wght-normal.woff2 alexandria-latin-wght-normal.woff2 baghdad-lab.webp base.css community.js conformers.js department-lite.webm department-mobile.mp4 department.mp4 department.webp film-scenes.webp icons.js intro.css intro.js lab.css lab.js mark.svg molecule-data.js molecule-view.js photos.css photos.js portal.css portal.js schedule.js shared.js studio.css studio.js study.js'.split()
a=out/'assets'
a.mkdir()
for name in static:
    shutil.copyfile(src/'assets'/name,a/name)
for name in ['Alexandria-LICENSE.txt','Lucide-LICENSE.txt','bio/THREE-LICENSE.txt']:
    lic=src/'assets'/name
    (a/name).parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(lic,a/name)
for sub in ['bio','experiments','hand','shield']:
    for path in sorted((src/'assets'/sub).rglob('*')):
        if path.is_symlink() or not path.is_file(): continue
        rel=path.relative_to(src)
        dest=out/rel
        dest.parent.mkdir(exist_ok=True,parents=True)
        if path.name.endswith('.wasm.gz'):
            dest.with_suffix('').write_bytes(gzip.decompress(path.read_bytes()))
        elif path.suffix in {'.js','.css','.vtt','.webp','.woff2','.png','.jpg','.bin','.mp4','.webm','.task','.json','.txt'}:
            shutil.copyfile(path,dest)
assert len(list((a/'experiments').glob('*.mp4')))==20
assert len(list((a/'bio').glob('*.mp4')))==7
assert len(list((a/'hand/vendor').glob('*.wasm')))==2
assert hashlib.sha256((a/'hand/vendor/hand_landmarker.task').read_bytes()).hexdigest()=='fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1'
for item in (here/'offline').iterdir():
    if item.suffix in {'.css','.js'}: shutil.copyfile(item,a/item.name)

def change(path, old, new):
    file=out/path
    data=file.read_text()
    if old not in data: raise ValueError('Expected template changed in '+path+' at '+old[:70])
    file.write_text(data.replace(old,new))
def section(path, start, end, new):
    data=(out/path).read_text()
    i=data.index(start)
    change(path,data[i:data.index(end,i)],new)

portal='ibn_alhaytham_student_portal.html'
change(portal,'</head>','<link rel="stylesheet" href="assets/mobile.css"></head>')
change(portal,'</body>','''<script src="assets/bio/content.js"></script>
    <script src="assets/experiments/catalog.js"></script>
    <script src="assets/mobile.js"></script></body>''')
for name in [portal, 'shield.html']:
    change(name,'<script src="assets/shared.js"></script>','<script src="assets/shared.js"></script><script src="assets/storage.js"></script>')
change('assets/shared.js','if (window.previewApi) return window.previewApi(path, method, body);','if (window.deviceApi) return window.deviceApi(path, method, body);')
change('assets/portal.js','initUI();\nstartPortal();','')
change('assets/portal.js',"  if (state.page === 'requests') loadRequests();",'')
section('assets/portal.js',"  if (page === 'community' || page === 'home')", "  if (page === 'library') {", '')
section('assets/portal.js',"  box.innerHTML = matches.join('') +",'\n}\nfunction assistantDialog()',"""  box.innerHTML = matches.join('') || empty('Search', 'ماكو نتائج مطابقة', 'جرّب كلمة أقصر أو ابحث باسم المادة.');""")
section('assets/portal.js','async function updateActivity()', 'async function showAlerts()', 'function updateActivity() {}\n')
change('assets/portal.js','مادة، ملزمة، منشور أو خدمة…','مادة، تجربة، درس أو خدمة…')
change('assets/portal.js','مكتبة الملازم','مكتبة الجهاز')
change('assets/portal.js','هل تريد حذف هذا السجل من حسابك؟','هل تريد حذف هذا السجل من الجهاز؟')
change('assets/portal.js','حسابي والإعدادات','إعدادات الجهاز')
change('assets/portal.js',"else departmentFilm.welcome();","else if (!localGet('intro.seen')) departmentFilm.welcome();")
change('assets/intro.js',"sessionStorage.setItem(flag, '1');","sessionStorage.setItem(flag, '1'); localSet('intro.seen','1');")
change('assets/intro.js','index < choices.length && navigator.onLine !== false','index < choices.length')
section('assets/intro.js','navigator.onLine === false',"'تعذّر تشغيل الفيديو.","")
change('assets/bio/biology.js','تعذّر تشغيل الفيديو على هذا الاتصال.','تعذّر تشغيل الدرس داخل العارض. جرّب فتح الفيديو.')
change('assets/lab.js',"const url = new URL('./', location.href);","const url = new URL('https://darsi-ziay.onrender.com/');")
change('assets/study.js','هذا السجل خاص بحسابك ولا يُرسل إلى الكلية.','يُحفظ السجل على جهازك فقط.')
change('assets/study.js','لا توجد ملازم محفوظة هنا','لا توجد دروس محفوظة هنا')
change('assets/studio.js','في حسابك فقط','على جهازك فقط')
change('assets/studio.js','حذف هذه البطاقة من حسابك','حذف هذه البطاقة من الجهاز')
change('assets/shield/app.js','هذا المتصفّح','هذا الجهاز')
change('assets/shield/app.js','يحفظ المتصفّح','يحفظ الجهاز')
for name in ['experiments.html','biology.html']:
    change(name,'</body>','<script src="assets/save.js"></script></body>')
print('Student bundle:',sum(f.is_file() for f in out.rglob('*')),'files')

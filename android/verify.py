"""Check the final APK, including the assets Android's native player will seek in."""
import json, sys, zipfile, hashlib
from pathlib import Path, PurePosixPath
apk = Path(sys.argv[1])
with zipfile.ZipFile(apk) as z:
    names = set(z.namelist())
    assert z.testzip() is None and len(names) == len(z.namelist())
    assert {'AndroidManifest.xml','classes.dex','resources.arsc'} <= names
    for name in names:
        p = PurePosixPath(name)
        assert not p.is_absolute() and '..' not in p.parts
        assert name in {'AndroidManifest.xml','classes.dex','resources.arsc','META-INF/PORTAL.SF',
                        'META-INF/PORTAL.RSA','META-INF/MANIFEST.MF'} or name.startswith(('res/','assets/www/'))
        assert not p.name.startswith('.') and p.suffix not in {'.p12','.jks','.keystore','.pem','.key','.env'}
        assert p.name not in {'server.js','community-image.js','campus.js','pass'}
    root='assets/www/'
    data=json.loads(z.read(root+'native.json'))
    assert [len(data[k]) for k in ('videos','experiments','molecules','questions','timetable')]==[7,20,64,60,5]
    assert all(q['answer'] in q['options'] for q in data['questions'])
    for key in ('videos','experiments'):
        assert len({row['path'] for row in data[key]})==len(data[key])
        for row in data[key]:
            assert row['info'] and row['name']
            assert z.getinfo(root+row['path']).compress_type==zipfile.ZIP_STORED
    for page in ('ibn_alhaytham_student_portal','biology','hand','shield','experiments'):
        assert root+page+'.html' in names
    a=root+'assets/'
    for file in ('mobile.css','mobile.js','save.js','storage.js','department-mobile.mp4','department-lite.webm',
                 'hand/vendor/hand_landmarker.task','hand/vendor/vision_wasm_internal.wasm',
                 'hand/vendor/vision_wasm_nosimd_internal.wasm','Alexandria-LICENSE.txt','Lucide-LICENSE.txt',
                 'hand/vendor/LICENSE.txt','bio/THREE-LICENSE.txt'):
        assert z.getinfo(a+file).file_size>0
    assert b'navigator.onLine' not in z.read(a+'intro.js')
    assert b'/simple' in z.read(a+'mobile.js')
print('Verified',len(names),'entries.',apk.stat().st_size,'bytes. SHA-256',hashlib.sha256(apk.read_bytes()).hexdigest())

import shutil,os,re,json,hashlib,cv2
S='site/';O='Morgenring-App/';shutil.rmtree(O,ignore_errors=True);shutil.copytree(S,O)
T='node_modules/three/';os.makedirs(O+'lib/loaders');os.makedirs(O+'lib/utils')
for f in('three.module.js','three.core.js'):shutil.copy(T+'build/'+f,O+'lib/'+f)
todo=['loaders/GLTFLoader.js','utils/BufferGeometryUtils.js'];seen=set()
while todo:
  f=todo.pop();
  if f in seen:continue
  seen.add(f);s=open(T+'examples/jsm/'+f).read();os.makedirs(os.path.dirname(O+'lib/'+f),exist_ok=True);open(O+'lib/'+f,'w').write(s)
  for r in re.findall(r"from '(\.[^']+)'",s):todo.append(os.path.normpath(os.path.join(os.path.dirname(f),r)))
shutil.copy(T+'LICENSE',O+'lib/LICENSE-three.txt')
os.makedirs(O+'fonts');css=''
for fam,p,w in(('Saira','saira',(400,500,600)),('Saira Condensed','saira-condensed',(500,600,700))):
  for x in w:
    n=f'{p}-latin-{x}-normal.woff2';shutil.copy(f'node_modules/@fontsource/{p}/files/{n}',O+'fonts/'+n);css+=f"@font-face{{font-family:'{fam}';font-weight:{x};font-display:swap;src:url(fonts/{n}) format('woff2')}}"
for f in('icon-180.png','icon-192.png','icon-512.jpg'):shutil.copy('build/'+f,O+f)
p=open(O+'index.html').read()
p=re.sub(r'<link rel="stylesheet" href="https://fonts[^>]+>',f'''<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-180.png"><link rel="icon" href="icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Morgenring"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="theme-color" content="#221d18">
<style>{css}</style>''',p)
p=re.sub(r'<script type="importmap">.*?</script>','<script type="importmap">{"imports":{"three":"./lib/three.module.js","three/addons/":"./lib/"}}</script>',p)
p=p.replace('</body>','<script>if("serviceWorker" in navigator)addEventListener("load",()=>navigator.serviceWorker.register("sw.js"));</script>\n</body>')
open(O+'index.html','w').write(p)
m=open(O+'main.js').read();a='ob Bewegungssensoren für claude.ai erlaubt sind';assert a in m
m=m.replace(a,'ob diese Seite Bewegungssensoren nutzen darf (auf dem iPhone: Seite schließen, neu öffnen und „Erlauben“ wählen)');open(O+'main.js','w').write(m)
json.dump({"name":"Morgenring","short_name":"Morgenring","description":"3D-Autorennen bei Sonnenaufgang","lang":"de","start_url":"./","scope":"./","display":"fullscreen","orientation":"landscape","background_color":"#221d18","theme_color":"#221d18","icons":[{"src":"icon-192.png","sizes":"192x192","type":"image/png"},{"src":"icon-512.jpg","sizes":"512x512","type":"image/jpeg"}]},open(O+'manifest.webmanifest','w'),ensure_ascii=False,indent=1)
F=sorted(os.path.relpath(os.path.join(d,f),O) for d,_,fs in os.walk(O) for f in fs);H=hashlib.sha1(b''.join(open(O+f,'rb').read() for f in F)).hexdigest()[:10]
open(O+'sw.js','w').write(f'''// Offline-Speicher: lädt beim ersten Besuch alle Dateien
const V='morgenring-{H}',F={json.dumps(['./']+[f for f in F if 'LICENSE' not in f])};
addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F)).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('morgenring-')&&x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{{if(e.request.method==='GET'&&new URL(e.request.url).origin===location.origin)e.respondWith(caches.match(e.request,{{ignoreSearch:true}}).then(r=>r||fetch(e.request)));}});
''')
print(re.findall(r'https?://[^"\'\s)<]+',p))

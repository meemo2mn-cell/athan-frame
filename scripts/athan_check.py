# Downloads every athan in index.html, transcribes it (Arabic speech recognition), and looks for
# "As-salatu khayrun min an-nawm" (prayer is better than sleep), which only the Fajr athan has.
import re, subprocess, urllib.parse, urllib.request
from faster_whisper import WhisperModel
src = open('index.html', encoding='utf-8').read()
block = src[src.index('const ATHANS=['):src.index('].map(([id,n,f])')]
AB = 'https://cdn.jsdelivr.net/gh/abodehq/Athan-MP3@master/Sounds/'
items = re.findall(r"\['([^']+)','([^']+)','([^']+)'\]", block)
model = WhisperModel('small', device='cpu', compute_type='int8')
norm = lambda t: re.sub('[\u064b-\u0652\u0670\u0640]', '', t).replace('أ','ا').replace('إ','ا').replace('آ','ا').replace('ة','ه')
out = []
for aid, name, f in items:
    url = f if f.startswith('http') else AB + urllib.parse.quote(f) + '.mp3'
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        open('a.mp3', 'wb').write(urllib.request.urlopen(req, timeout=120).read())
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', 'a.mp3', '-ac', '1', '-ar', '16000', 'a.wav'], check=True)
        segs, info = model.transcribe('a.wav', language='ar', beam_size=5)
        text = ' '.join(s.text.strip() for s in segs)
        n = norm(text)
        fajr = ('النوم' in n) or ('خير من' in n) or ('نوم' in n)
        out.append(f"{aid} | {name} | {info.duration:.0f}s | {'FAJR' if fajr else 'regular'} | {text[:400]}")
    except Exception as e:
        out.append(f"{aid} | {name} | ERROR {e}")
    print(out[-1], flush=True)
open('athan-check.txt', 'w', encoding='utf-8').write('\n'.join(out) + '\n')

# One-time: transcribe the LAST 30 seconds of every athan in index.html (Arabic and English)
# to find recordings that end with a channel tag such as "Quran TV" / "قناة القرآن".
import re, json, subprocess, urllib.parse, urllib.request
from faster_whisper import WhisperModel
src = open('index.html', encoding='utf-8').read()
block = src[src.index('const ATHANS=['):src.index('].map(([id,n,f])')]
AB = 'https://cdn.jsdelivr.net/gh/abodehq/Athan-MP3@master/Sounds/'
items = re.findall(r"\['([^']+)','([^']+)','([^']+)'\]", block)
model = WhisperModel('small', device='cpu', compute_type='int8')
res = []
for aid, name, f in items:
    url = f if f.startswith('http') else AB + urllib.parse.quote(f) + '.mp3'
    r = {'id': aid, 'name': name}
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        open('t.mp3', 'wb').write(urllib.request.urlopen(req, timeout=120).read())
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-sseof', '-30', '-i', 't.mp3', '-ac', '1', '-ar', '16000', 't.wav'], check=True)
        for lang in ('ar', 'en'):
            segs, _ = model.transcribe('t.wav', language=lang, beam_size=5)
            r[lang] = ' '.join(f"[{s.start:.0f}s] {s.text.strip()}" for s in segs)
    except Exception as e:
        r['error'] = str(e)
    print(json.dumps(r, ensure_ascii=False), flush=True); res.append(r)
json.dump(res, open('athan-tail.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

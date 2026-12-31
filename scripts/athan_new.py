# Checks candidate athans from IslamWeb before they are added to the frame: follows each download link to the
# real mp3, checks it plays (duration), and transcribes it to find "As-salatu khayrun min an-nawm" (Fajr only).
import re, json, subprocess, urllib.request
from faster_whisper import WhisperModel
C = [(2,'Makkah · Haram athan 2'),(3,'Makkah · Haram athan 3'),(4,'Makkah · Haram athan 7'),(85149,'Makkah · Haram athan 4'),
 (85158,'Makkah · Haram athan 5'),(85173,'Makkah · Haram athan 6'),(122646,'Makkah · Fajr athan'),(5,'Madinah · Haram athan 1'),
 (122652,'Madinah · Fajr athan'),(206930,'Mishary Alafasy · 1'),(206931,'Mishary Alafasy · 2'),(197594,'Abdul Basit Abdul Samad · 3'),
 (88639,'Mohamed Siddiq Al-Minshawi'),(122665,'Muhammad Refaat'),(122666,'Mohammed Al-Banna'),(122663,'Ahmed Naina'),
 (122662,'Cairo · Shuaisha'),(122661,'Cairo · Fajr athan'),(7,'Al-Aqsa · Naji Qazzaz 1'),(8,'Al-Aqsa · Naji Qazzaz 2'),
 (11,'Qatar · Ahmad Al-Imadi'),(202250,'Hamdan Al-Malki · 2'),(253116,'Muhammad Al-Damardash · King Fahd Mosque, Hail'),
 (317311,'Nasser Al-Qatami · 2'),(317546,'Ahmad Al-Batal'),(285101,'Morocco · Kamal Al-Maroosh'),(122644,'Turkey · 1'),
 (122645,'Turkey · 2'),(122639,'Kuwait'),(122640,'Kuwait · Fajr athan'),(122649,'Dubai'),(122676,'Indonesia'),(122657,'Algeria · Fajr athan')]
model = WhisperModel('small', device='cpu', compute_type='int8')
norm = lambda t: re.sub('[\u064b-\u0652\u0670\u0640]', '', t).replace('أ','ا').replace('إ','ا').replace('آ','ا').replace('ة','ه')
res = []
for aid, name in C:
    r = {'audioid': aid, 'name': name}
    try:
        req = urllib.request.Request(f'https://audio.islamweb.net/audio/download/{aid}', headers={'User-Agent': 'Mozilla/5.0'})
        resp = urllib.request.urlopen(req, timeout=120)
        r['url'] = resp.geturl(); r['type'] = resp.headers.get('Content-Type', '')
        open('n.mp3', 'wb').write(resp.read())
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', 'n.mp3', '-ac', '1', '-ar', '16000', 'n.wav'], check=True)
        segs, info = model.transcribe('n.wav', language='ar', beam_size=5)
        text = ' '.join(s.text.strip() for s in segs); n = norm(text)
        r.update(seconds=round(info.duration), fajr=('النوم' in n) or ('خير من' in n) or ('نوم' in n), text=text[:300])
    except Exception as e:
        r['error'] = str(e)
    print(json.dumps(r, ensure_ascii=False), flush=True); res.append(r)
json.dump(res, open('athan-new.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

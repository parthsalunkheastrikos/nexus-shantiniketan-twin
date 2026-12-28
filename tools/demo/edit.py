import json, os, subprocess, wave, re
ROOT = 'C:/Users/parth/OneDrive/Desktop/Astrikos AI/Nexus Mall'
AUD = ROOT + '/docs/demo/audio'
NAR = {x['id']: x['text'] for x in json.load(open(ROOT + '/tools/demo/narration.json', encoding='utf-8'))}
# (narration id that starts here or None, [(clip, from, to)])
SCENES = [
    ('01-arrival', [('arrival', 0.0, 15.2)]),
    ('02-inside',  [('inside', 0.0, 14.0)]),
    ('03-store',   [('store', 0.0, 11.5)]),
    ('04-search',  [('search', 0.0, 20.0)]),
    ('05a-queue',  [('hero', 1.0, 4.6), ('hero', 11.0, 17.0)]),
    ('05b-why',    [('hero', 18.0, 23.8)]),
    ('05c-act',    [('hero', 25.0, 29.5), ('hero', 30.5, 36.0), ('hero', 71.0, 77.0)]),
    ('05d-prevent',[('hero', 133.0, 141.5)]),
    ('06a-ask',    [('ask', 0.0, 11.7)]),
    ('06b-energy', [('energy', 0.0, 7.0)]),
    ('07-care',    [('care', 0.0, 3.7), ('tenant', 0.0, 7.4)]),
    ('07b-approve',[('approve', 0.0, 7.1), ('shared', 0.0, 7.7)]),
    ('08-close',   [('close', 0.0, 9.4)]),
]
def run(a): subprocess.run(['ffmpeg', '-y', '-loglevel', 'error'] + a, check=True)
os.makedirs('cut', exist_ok=True)
parts, starts, t = [], [], 0.0
for si, (nid, segs) in enumerate(SCENES):
    starts.append((nid, t))
    for gi, (clip, a, b) in enumerate(segs):
        j = json.load(open(f'clips/{clip}/times.json'))
        fr = [(n, ts - j['t0']) for n, ts in j['frames']]
        b = min(b, j['end'] - j['t0'])
        before = [f for f in fr if f[1] <= a]
        sel = [(before[-1][0] if before else fr[0][0], a)] + [f for f in fr if a < f[1] < b]
        lst = f'cut/{si:02d}_{gi}.txt'
        with open(lst, 'w') as o:
            for k, (n, ts) in enumerate(sel):
                nxt = sel[k + 1][1] if k + 1 < len(sel) else b
                o.write(f"file '../clips/{clip}/{n}'\nduration {max(nxt - ts, 0.001):.4f}\n")
            o.write(f"file '../clips/{clip}/{sel[-1][0]}'\n")
        out = f'cut/{si:02d}_{gi}.mp4'
        dur = round((b - a) * 30) / 30
        run(['-f', 'concat', '-safe', '0', '-i', lst, '-vf', 'fps=30,scale=1920:1080:flags=lanczos:in_range=pc:out_range=tv,format=yuv420p', '-t', f'{dur:.4f}', '-c:v', 'libx264', '-preset', 'fast', '-crf', '17', out])
        parts.append(out); t += dur
# end card over the last picture
END = 4.5
run(['-sseof', '-0.2', '-i', parts[-1], '-frames:v', '1', 'cut/last.png'])
font = "fontfile='C\\:/Windows/Fonts/segoeuib.ttf'"; thin = "fontfile='C\\:/Windows/Fonts/segoeui.ttf'"
run(['-loop', '1', '-framerate', '30', '-t', str(END), '-i', 'cut/last.png', '-vf',
     f"gblur=sigma=18,drawbox=color=0x3d1440@0.82:t=fill,drawtext={font}:text='Nexus Shantiniketan':fontsize=84:fontcolor=white:x=(w-tw)/2:y=390,"
     f"drawtext={thin}:text='Digital twin on Astrikos S!aP':fontsize=46:fontcolor=white:x=(w-tw)/2:y=520,"
     f"drawtext={thin}:text='Live readings shown are simulated for this demonstration.':fontsize=32:fontcolor=0xdddddd:x=(w-tw)/2:y=660,fade=in:0:15,format=yuv420p",
     '-c:v', 'libx264', '-crf', '17', 'cut/end.mp4'])
parts.append('cut/end.mp4'); total = t + END
open('cut/all.txt', 'w').write(''.join(f"file '{os.path.basename(p)}'\n" for p in parts))
run(['-f', 'concat', '-safe', '0', '-i', 'cut/all.txt', '-c', 'copy', 'cut/video.mp4'])
# narration and subtitles
def stamp(s): ms = int(round(s * 1000)); return f'{ms//3600000:02d}:{ms//60000%60:02d}:{ms//1000%60:02d},{ms%1000:03d}'
inputs, flt, srt, n, free = [], [], [], 0, 0.0
for i, (nid, st) in enumerate(starts):
    w = wave.open(f'{AUD}/{nid}.wav'); d = w.getnframes() / w.getframerate(); w.close()
    at = max(st + 0.6, free); free = at + d + 0.2
    if at - st > 1.5: print('late', nid, round(at - st, 1))
    inputs += ['-i', f'{AUD}/{nid}.wav']; flt.append(f'[{i}]aresample=48000,adelay={int(at*1000)}:all=1[a{i}]')
    bits = [b for b in re.split(r'(?<=[.?])\s+', NAR[nid]) if b]
    chunks = []
    for b in bits:
        while len(b) > 80:
            cut = b.rfind(', ', 20, 80); cut = cut + 1 if cut > 0 else b.rfind(' ', 0, 80)
            chunks.append(b[:cut]); b = b[cut:].strip()
        chunks.append(b)
    chars = sum(map(len, chunks)); c = at
    for ch in chunks:
        e = c + d * len(ch) / chars; n += 1
        srt.append(f'{n}\n{stamp(c)} --> {stamp(e)}\n{ch}\n'); c = e
open('cut/demo.srt', 'w', encoding='utf-8').write('\n'.join(srt))
mix = ';'.join(flt) + ';' + ''.join(f'[a{i}]' for i in range(len(starts))) + f'amix=inputs={len(starts)}:normalize=0,apad,atrim=0:{total:.3f},loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[a]'
run(inputs + ['-filter_complex', mix, '-map', '[a]', '-ac', '2', 'cut/audio.wav'])
style = 'FontName=Segoe UI Semibold,FontSize=12,PrimaryColour=&H00FFFFFF,OutlineColour=&H30201018,BackColour=&H30201018,BorderStyle=3,Outline=3,Shadow=0,MarginV=14,Alignment=2'
os.makedirs(ROOT + '/docs/demo', exist_ok=True)
out = ROOT + '/docs/demo/Nexus-Shantiniketan-demo.mp4'
run(['-i', 'cut/video.mp4', '-i', 'cut/audio.wav', '-vf', f"subtitles=cut/demo.srt:force_style='{style}'", '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', out])
import shutil; shutil.copy('cut/demo.srt', ROOT + '/docs/demo/Nexus-Shantiniketan-demo.srt')
print('total', round(total, 1), 'MB', round(os.path.getsize(out) / 1e6, 1))

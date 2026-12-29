# Cuts the frames of record-advisory.mjs into the film: captions in a band under the picture, voice if there is one,
# and the end card of the other films. usage, from the repo root: python3 tools/demo/edit-advisory.py
import json, os, re, subprocess, wave

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORK = os.path.join(ROOT, 'docs/demo/work-advisory')
AUDIO = os.path.join(ROOT, 'docs/demo/audio-advisory')
OUT = os.path.join(ROOT, 'docs/demo/Nexus-Shantiniketan-advisory')
TEXT = {x['id']: x['text'] for x in json.load(open(os.path.join(ROOT, 'tools/demo/narration-advisory.json'), encoding='utf-8'))}
os.chdir(WORK)
plan = json.load(open('plan.json'))
BAND = '0x24102a'
def run(a): subprocess.run(['ffmpeg', '-y', '-loglevel', 'error'] + a, check=True)
def seconds(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], capture_output=True, text=True, check=True)
    return float(out.stdout)

# The phone screen stands in the middle of the picture area, with a dark edge.
PHONE = 'scale=-2:900:flags=lanczos:in_range=pc:out_range=tv,format=yuv420p,pad=iw+28:ih+28:14:14:color=0x1d1420,pad=1920:960:(ow-iw)/2:(oh-ih)/2:color=0xf4efe9'
parts, starts, t = [], [], 0.0
for s in plan:
    lst = f"{s['id']}.txt"
    with open(lst, 'w') as o:
        for name, dur in s['frames']:
            o.write(f"file '{s['id']}/{name}'\nduration {dur:.4f}\n")
        o.write(f"file '{s['id']}/{s['frames'][-1][0]}'\n")
    fit = PHONE if s['phone'] else 'scale=1920:960:flags=lanczos:in_range=pc:out_range=tv,format=yuv420p'
    out = f"{s['id']}.mp4"
    run(['-f', 'concat', '-safe', '0', '-i', lst, '-vf', f'fps=30,{fit},pad=1920:1080:0:0:color={BAND},setsar=1,format=yuv420p', '-t', f"{s['time']:.4f}", '-c:v', 'libx264', '-preset', 'fast', '-crf', '17', out])
    starts.append((s['id'], t))
    parts.append(out)
    t += seconds(out)

# end card over the last picture
END = 5.0
run(['-sseof', '-0.2', '-i', parts[-1], '-frames:v', '1', '-update', '1', 'last.png'])
CARD = [('Nexus Shantiniketan', 'Bold', 84, 'white', 390), ('Advice for management, shops and parking on Astrikos S!aP', 'Regular', 46, 'white', 520),
        ('All data shown is simulated. Expected effects are estimates.', 'Regular', 32, '0xdddddd', 660)]
text = ''
for i, (line, weight, size, colour, y) in enumerate(CARD):
    open(f'card{i}.txt', 'w', encoding='utf-8').write(line)
    text += f",drawtext=fontfile=/usr/share/fonts/truetype/liberation/LiberationSans-{weight}.ttf:textfile=card{i}.txt:expansion=none:fontsize={size}:fontcolor={colour}:x=(w-tw)/2:y={y}"
run(['-loop', '1', '-framerate', '30', '-t', str(END), '-i', 'last.png', '-vf', f'gblur=sigma=18,drawbox=color=0x3d1440@0.82:t=fill{text},fade=in:0:15,format=yuv420p', '-c:v', 'libx264', '-crf', '17', 'end.mp4'])
parts.append('end.mp4')
total = t + seconds('end.mp4')
open('all.txt', 'w').write(''.join(f"file '{p}'\n" for p in parts))
run(['-f', 'concat', '-safe', '0', '-i', 'all.txt', '-c', 'copy', 'video.mp4'])

# narration and subtitles
def stamp(s): ms = int(round(s * 1000)); return f'{ms//3600000:02d}:{ms//60000%60:02d}:{ms//1000%60:02d},{ms%1000:03d}'
inputs, flt, srt, n, voiced = [], [], [], 0, 0
for nid, st in starts:
    bits = [b for b in re.split(r'(?<=[.?])\s+', TEXT[nid]) if b]
    chunks = []
    for b in bits:
        while len(b) > 84:
            cut = b.rfind(', ', 20, 84); cut = cut + 1 if cut > 0 else b.rfind(' ', 0, 84)
            chunks.append(b[:cut]); b = b[cut:].strip()
        chunks.append(b)
    wav = os.path.join(AUDIO, f'{nid}.wav')
    at = st + 0.4
    if os.path.exists(wav):
        w = wave.open(wav); d = w.getnframes() / w.getframerate(); w.close()
        inputs += ['-i', wav]
        flt.append(f'[{voiced}]aresample=48000,adelay={int(at*1000)}:all=1[a{voiced}]')
        voiced += 1
    else:
        d = max(3.0, len(TEXT[nid]) / 15)
    chars = sum(map(len, chunks)); c = at
    for ch in chunks:
        e = c + d * len(ch) / chars; n += 1
        srt.append(f'{n}\n{stamp(c)} --> {stamp(e)}\n{ch}\n'); c = e
open('demo.srt', 'w', encoding='utf-8').write('\n'.join(srt))
style = 'FontName=Liberation Sans,FontSize=13,Bold=1,PrimaryColour=&H00FFFFFF,OutlineColour=&H002A1024,BorderStyle=1,Outline=0,Shadow=0,MarginV=9,Alignment=2'
video = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-pix_fmt', 'yuv420p', '-movflags', '+faststart']
burn = ['-vf', f"subtitles=demo.srt:force_style='{style}'"]
if voiced:
    mix = ';'.join(flt) + ';' + ''.join(f'[a{i}]' for i in range(voiced)) + f'amix=inputs={voiced}:normalize=0,apad,atrim=0:{total:.3f},loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[a]'
    run(inputs + ['-filter_complex', mix, '-map', '[a]', '-ac', '2', 'audio.wav'])
    run(['-i', 'video.mp4', '-i', 'audio.wav'] + burn + video + ['-c:a', 'aac', '-b:a', '192k', '-shortest', OUT + '.mp4'])
else:
    run(['-i', 'video.mp4'] + burn + video + [OUT + '.mp4'])
import shutil; shutil.copy('demo.srt', OUT + '.srt')
print('total', round(seconds(OUT + '.mp4'), 1), 's', round(os.path.getsize(OUT + '.mp4') / 1e6, 1), 'MB', 'voice' if voiced else 'captions only')

"""Prepare narration, record real mobile UI, and render the vertical demo.

Run from the project root: python -X utf8 scripts/video/vertical_demo.py prepare|capture|render|verify
Uses local playwright-cli, edge-tts, Pillow, numpy and ffmpeg. Generated media stays in output/.
"""
import argparse
import asyncio
import json
import math
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'output/playwright/documentary'
OUT.mkdir(parents=True, exist_ok=True)
sys.path.insert(0, r'D:\CodexTools\video-python')
import imageio_ffmpeg
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
FFPROBE = Path(r'D:\CodexProjects\.pnpm-store\v11\projects\3f7b9ed05bfb32628a24a571341d864c\node_modules\.pnpm\@remotion+compositor-win32-x64-msvc@4.0.542\node_modules\@remotion\compositor-win32-x64-msvc\ffprobe.exe')
VOICE = 'zh-CN-YunyangNeural'
SCENES = [
    ('带爸妈来武汉', '两天，怎么安排？', ['带爸妈来武汉，两天怎么安排？', '江城搭子，陪你慢慢安排。']),
    ('01 / 认识武汉', '先认识，你的武汉', ['认识武汉，从山水、街巷和一顿过早开始。', '点开喜欢的主题，就能继续聊。']),
    ('02 / 说出需求', '先问清，再安排', ['两天，带爸妈，少走路。', '先记住你的偏好，再补问住在哪里。']),
    ('03 / 生成行程', '一句回答，变成行程', ['回答住江汉路，两天行程随即展开。', '时间、地点和参考费用，一目了然。']),
    ('04 / 局部修改', '下雨了？只改这一段', ['第二天下午，改成室内。', '换成博物馆和茶歇，其他安排继续保留。']),
    ('05 / 撤销与下载', '每次调整，都能回头', ['改了主意，可以撤销恢复。', '行程还能下载，方便出发前查看。']),
    ('06 / 走进社区', '带着问题，遇见可能', ['想学人工智能？切换身份，了解社区的项目实践。', '带上参访清单，再提前联系确认。']),
    ('07 / SPU 与大赛', '从了解，到新的连接', ['这里还能了解超级个体和大赛。', '资料出处随时可查，赛程以主办方通知为准。']),
    ('江城搭子 / 武汉城市接待员', '初来武汉，这一路我陪你', ['当前为资料交互原型，尚未接入在线大模型。', '初来武汉，这一路我陪你。']),
]

def run(args, **kwargs):
    return subprocess.run([str(a) for a in args], cwd=ROOT, check=True, **kwargs)

def probe(path):
    return json.loads(subprocess.check_output([str(FFPROBE), '-v','error','-show_format','-show_streams','-of','json',str(path)], text=True, encoding='utf-8'))

def duration(path):
    return float(probe(path)['format']['duration'])

async def prepare():
    import edge_tts
    timeline=[]
    semaphore=asyncio.Semaphore(2)
    async def speak(i,j,line):
        audio=OUT/f'voice-{i:02d}-{j}.mp3'
        if audio.exists() and audio.stat().st_size>1000:
            return
        async with semaphore:
            for attempt in range(3):
                try:
                    await edge_tts.Communicate(line,VOICE,rate='-8%',pitch='-4Hz',connect_timeout=15,receive_timeout=45).save(str(audio))
                    print(f'voice {i:02d}-{j} ready',flush=True)
                    return
                except Exception:
                    if attempt==2: raise
                    await asyncio.sleep(1+attempt)
    await asyncio.gather(*(speak(i,j,line) for i,(_,_,lines) in enumerate(SCENES) for j,line in enumerate(lines)))
    start=0
    for i,(kicker,title,lines) in enumerate(SCENES):
        parts=[]
        offset=.45
        for j,line in enumerate(lines):
            audio=OUT/f'voice-{i:02d}-{j}.mp3'
            length=duration(audio)
            parts.append(dict(text=line,file=audio.name,start=round(offset,3),duration=length))
            offset+=length+.24
        length=math.ceil((offset+.45)*25)/25
        minimum=[7,10,9,10,10,8,12,11,8][i]
        length=max(length,minimum)
        timeline.append(dict(id=i,kicker=kicker,title=title,parts=parts,duration=length,start=round(start,3)))
        start+=length
    (OUT/'timeline.json').write_text(json.dumps(timeline,ensure_ascii=False,indent=2),encoding='utf-8')
    (OUT/'旁白文稿.txt').write_text('\n\n'.join(f'{i+1}. {s[1]}\n'+''.join(s[2]) for i,s in enumerate(SCENES)),encoding='utf-8')
    print(json.dumps({'duration':round(start,2),'scenes':len(timeline),'voice':VOICE},ensure_ascii=False),flush=True)

def cli(*args):
    # On Windows, invoke the actual Node entry point; avoids cmd quoting of Chinese text.
    executable=Path(os.environ['APPDATA'])/'npm/node_modules/@playwright/cli/playwright-cli.js'
    if not executable.exists():
        executable=Path(os.environ['APPDATA'])/'npm/node_modules/@playwright/cli/cli.js'
    if not executable.exists():
        # Resolve from the npm shim used by the installed CLI.
        shim=(Path(os.environ['APPDATA'])/'npm/playwright-cli.cmd').read_text(encoding='utf-8')
        import re
        match=re.search(r'%dp0%\\([^"\r\n]+\.js)',shim)
        if not match:raise RuntimeError('Cannot resolve playwright-cli node entry point')
        executable=Path(os.environ['APPDATA'])/'npm'/match.group(1)
    session=os.environ.get('JIANGCHENG_VIDEO_SESSION','vertical-film')
    result=subprocess.run(['node',str(executable),f'-s={session}',*args],cwd=ROOT,capture_output=True,text=True,encoding='utf-8')
    (OUT/'capture.log').open('a',encoding='utf-8').write(result.stdout+'\n'+result.stderr)
    if result.returncode or '### Error' in result.stdout:raise RuntimeError((result.stdout+result.stderr)[-3000:])
    return result.stdout

COMMON = r'''
  const delay = ms => outerPage.waitForTimeout(ms);
  const nav = async name => {
    await page.getByRole('button',{name:'展开导航'}).click();
    await page.getByRole('navigation',{name:'主要导航'}).getByRole('link',{name,exact:true}).click();
  };
  const tab = name => page.getByRole('tab',{name,exact:true}).click();
  const type = async text => {
    const input=page.getByRole('textbox',{name:'给江城搭子发送消息'});
    await input.click();
    await input.pressSequentially(text,{delay:95});
    await delay(250);
    await page.getByRole('button',{name:'发送消息',exact:true}).click();
  };
  const scroll = async (selector,target,ms=1000) => {
    await page.evaluate(({selector,target,ms})=>new Promise(resolve=>{
      const el=document.querySelector(selector);const from=el.scrollTop;const start=performance.now();
      function frame(now){const p=Math.min(1,(now-start)/ms);const e=p<.5?2*p*p:1-Math.pow(-2*p+2,2)/2;el.scrollTop=from+(target-from)*e;if(p<1)requestAnimationFrame(frame);else resolve();}
      requestAnimationFrame(frame);
    }),{selector,target,ms});
  };
'''

STEPS = [
    "await delay(600);",
    """await page.getByRole('navigation',{name:'首页服务入口'}).getByRole('link',{name:'认识武汉',exact:true}).click();
    await tab('武汉小手册'); await delay(1300); await scroll('#result-pane',480,1600); await delay(1000);
    await page.getByRole('button',{name:'了解从一顿过早开始'}).click(); await tab('和搭子聊聊'); await delay(1000);""",
    """await nav('安排行程'); await delay(500); await type('两天，带爸妈，少走路'); await delay(1000);
    const s=await page.evaluate(()=>JSON.parse(localStorage.getItem('jiangcheng-dazi:v1')));
    if(s.plan||s.profile.days!==2||s.profile.pace!=='少走路')throw new Error('需求补问失败');""",
    """await type('住江汉路'); await delay(800); await tab('我的行程'); await delay(1700);
    await scroll('#result-pane',330,1300); await delay(500);
    const s=await page.evaluate(()=>JSON.parse(localStorage.getItem('jiangcheng-dazi:v1')));
    if(s.plan.days.length!==2)throw new Error('两天行程生成失败');
    await page.evaluate(()=>window.__filmBefore=localStorage.getItem('jiangcheng-dazi:v1'));""",
    """await tab('和搭子聊聊'); await type('第二天下午改成室内'); await delay(650); await tab('我的行程'); await delay(1400);
    const ok=await page.evaluate(()=>{const b=JSON.parse(window.__filmBefore),a=JSON.parse(localStorage.getItem('jiangcheng-dazi:v1'));return JSON.stringify(b.plan.days[0])===JSON.stringify(a.plan.days[0])&&JSON.stringify(b.plan.days[1].items.slice(0,2))===JSON.stringify(a.plan.days[1].items.slice(0,2))&&a.plan.days[1].items.slice(2).every(i=>i.kind==='indoor')&&JSON.stringify(b.profile)===JSON.stringify(a.profile)});
    if(!ok)throw new Error('局部修改改变了其他安排');""",
    """await delay(600); await page.getByRole('button',{name:'撤销',exact:true}).click(); await delay(1000);
    const ok=await page.evaluate(()=>JSON.stringify(JSON.parse(window.__filmBefore).plan)===JSON.stringify(JSON.parse(localStorage.getItem('jiangcheng-dazi:v1')).plan));
    if(!ok)throw new Error('撤销未精确恢复');
    await scroll('#result-pane',0,1000); await delay(900);
    const download=outerPage.waitForEvent('download'); await page.getByRole('button',{name:'下载我的行程'}).click();
    await (await download).saveAs('output/playwright/documentary/演示导出-武汉行程.txt');""",
    """await nav('逛逛社区'); await tab('社区与参访'); await delay(900); await scroll('#result-pane',260,1100);
    await page.getByRole('button',{name:'想学习',exact:true}).click(); await delay(1100); await scroll('#result-pane',440,1000);
    const download=outerPage.waitForEvent('download'); await page.getByRole('button',{name:'带上这份参访清单'}).click();
    await (await download).saveAs('output/playwright/documentary/演示导出-社区参访清单.txt');""",
    """await nav('SPU 与大赛'); await tab('SPU 与赛程'); await delay(1600); await scroll('#result-pane',380,1300); await delay(1200);
    await scroll('#result-pane',1000,1000);
    await page.getByRole('button',{name:'SAIG数命SPU国际AI大赛说明',exact:true}).last().click(); await delay(1400);
    await page.getByRole('button',{name:'关闭资料说明'}).click();""",
    """await page.getByRole('link',{name:'江城搭子，返回首页'}).click();
    await page.evaluate(()=>scrollTo({top:0,behavior:'instant'})); await delay(1000);""",
]

def capture(record=True,start=0):
    if not record:os.environ['JIANGCHENG_VIDEO_SESSION']='vertical-rehearsal'
    timeline=json.loads((OUT/'timeline.json').read_text(encoding='utf-8'))
    config=OUT/'recording-config.json'
    config.write_text(json.dumps({'browser':{'contextOptions':{'viewport':{'width':936,'height':1440},'deviceScaleFactor':1}}}),encoding='utf-8')
    # Chromium screencast is recorded at CSS pixels. Scale a real mobile iframe
    # in the outer recording viewport so browser text rasterizes at video size.
    stage=OUT/'record-stage.html'
    stage.write_text('<!doctype html><meta charset="utf-8"><title>江城搭子手机录制舞台</title><style>html,body{margin:0;width:936px;height:1440px;overflow:hidden;background:#faf6f0}iframe{border:0;width:390px;height:600px;transform:scale(2.4);transform-origin:0 0;display:block}</style><iframe title="江城搭子实际页面" src="/#home"></iframe>',encoding='utf-8')
    if start==0:
        cli('close')
        print(cli('open','http://127.0.0.1:4317/output/playwright/documentary/record-stage.html','--browser','chrome','--config',str(config))[-600:],flush=True)
        cli('resize','936','1440')
        cli('localstorage-clear')
        cli('reload')
    for scene in timeline:
        i=scene['id']
        if i<start:continue
        script=OUT/f'capture-{i:02d}.js'
        hold=round(scene['duration']*1000) if record else 0
        prefix='scene' if record else 'mobile-rehearsal'
        script.write_text('async outerPage => {\nconst page=outerPage.frames()[1];\n'+COMMON+'\nconst started=Date.now();\n'+STEPS[i]+f"\nawait delay(Math.max(300,{hold}-(Date.now()-started)));\nawait outerPage.screenshot({{path:'output/playwright/documentary/{prefix}-{i:02d}.png'}});\nreturn {{scene:{i},elapsed:(Date.now()-started)/1000}};\n}}",encoding='utf-8')
        cli('snapshot')
        if record:cli('video-start',f'output/playwright/documentary/raw-{i:02d}.webm','--size','936x1440','--fps','25')
        try:
            print(cli('run-code',f'--filename={script.relative_to(ROOT).as_posix()}')[:400],flush=True)
        finally:
            if record:cli('video-stop')
        print(f"{'recorded' if record else 'rehearsed'} {i:02d}: {scene['duration']:.2f}s",flush=True)

def stamp(seconds,ass=False):
    millis=round(seconds*1000)
    h,m=divmod(millis,3600000);m,s=divmod(m,60000);s,ms=divmod(s,1000)
    return f'{h}:{m:02}:{s:02}.{ms//10:02}' if ass else f'{h:02}:{m:02}:{s:02},{ms:03}'

def render():
    from PIL import Image,ImageDraw,ImageFont
    timeline=json.loads((OUT/'timeline.json').read_text(encoding='utf-8'))
    music=OUT/'航拍中国-Intro-王备.mp3'
    if not music.exists():raise FileNotFoundError('请先将《航拍中国》Intro 配乐保存到 '+str(music))
    font=lambda n,bold=False:ImageFont.truetype(r'C:\Windows\Fonts\msyhbd.ttc' if bold else r'C:\Windows\Fonts\msyh.ttc',n)
    for scene in timeline:
        i=scene['id']; d=scene['duration']
        frame=Image.new('RGB',(1080,1920),'#f4f0e8'); draw=ImageDraw.Draw(frame)
        draw.line((64,66,126,66),fill='#1b5a6e',width=4)
        draw.text((146,47),scene['kicker'],font=font(26),fill='#1b5a6e')
        size=48 if i==8 else 54
        draw.text((64,108),scene['title'],font=font(size,True),fill='#164759')
        draw.rounded_rectangle((55,201,1001,1652),radius=25,fill='#deded4')
        draw.rounded_rectangle((48,194,994,1645),radius=22,fill='#fffdf9',outline='#d7d7cc',width=2)
        draw.text((64,1852),'江城搭子  ·  资料交互演示  ·  AI 合成旁白',font=font(22),fill='#75817c')
        if i==8:
            draw.text((64,1790),'在线模型尚未接入',font=font(30),fill='#1b5a6e')
        frame.save(OUT/f'frame-{i:02d}.png')
        subtitles=[]
        for part in scene['parts']:
            text=part['text']
            # Keep each subtitle to <=19 Chinese characters per line.
            import re
            chunks=re.findall('.{1,19}',text)
            if len(chunks)>1 and all(c in '，。！？、；：' for c in chunks[-1]):
                punctuation=chunks.pop()
                chunks[-1]+=punctuation
            text=r'\N'.join(chunks)
            subtitles.append(f"Dialogue: 0,{stamp(part['start'],True)},{stamp(part['start']+part['duration'],True)},Default,,0,0,0,,{text}")
        ass='''[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Microsoft YaHei,42,&H002D3025,&H002D3025,&H00F4F0E8,&H00F4F0E8,0,0,0,0,100,100,1,0,1,0,0,5,50,110,0,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
'''
        # Explicit position sits below the UI, so captions never cover a click or input.
        ass+='\n'.join(line.replace(',,0,0,0,,',r',,0,0,0,,{\pos(520,1720)}') for line in subtitles)+'\n'
        (OUT/f'scene-{i:02d}.ass').write_text(ass,encoding='utf-8-sig')
        cmd=[FFMPEG,'-hide_banner','-loglevel','error','-y','-i',OUT/f'raw-{i:02d}.webm','-loop','1','-i',OUT/f'frame-{i:02d}.png']
        for part in scene['parts']:cmd+=['-i',OUT/part['file']]
        # Trim the idle time before the first action; keep the final result visible.
        raw_duration=duration(OUT/f'raw-{i:02d}.webm')
        trim=min(.2,max(0,raw_duration-d-.35))
        filters=[f'[0:v]trim=start={trim},setpts=PTS-STARTPTS,fps=25,scale=936:1440:flags=lanczos,tpad=stop_mode=clone:stop_duration=2[v]',
                 f'[1:v][v]overlay=53:199:shortest=1,ass=scene-{i:02d}.ass,fade=t=in:st=0:d=0.18,fade=t=out:st={d-.18}:d=0.18,format=yuv420p[video]']
        for j,part in enumerate(scene['parts']):
            filters.append(f'[{j+2}:a]aresample=48000,adelay={round(part["start"]*1000)}:all=1[a{j}]')
        inputs=''.join(f'[a{j}]' for j in range(len(scene['parts'])))
        filters.append(f'{inputs}amix=inputs={len(scene["parts"])}:normalize=0,apad,atrim=duration={d},loudnorm=I=-17:TP=-2:LRA=7[audio]')
        cmd+=['-filter_complex',';'.join(filters),'-map','[video]','-map','[audio]','-t',str(d),'-c:v','libx264','-preset','fast','-crf','19','-c:a','aac','-b:a','192k','-ar','48000','-movflags','+faststart',OUT/f'chapter-{i:02d}.mp4']
        # ASS relative paths are resolved in OUT.
        subprocess.run([str(x) for x in cmd],cwd=OUT,check=True)
        print(f'rendered chapter {i:02d}',flush=True)
    concat=OUT/'chapters.txt'
    concat.write_text(''.join(f"file 'chapter-{s['id']:02d}.mp4'\n" for s in timeline),encoding='utf-8')
    run([FFMPEG,'-hide_banner','-loglevel','error','-y','-f','concat','-safe','0','-i',concat,'-c','copy',OUT/'assembled.mp4'])
    total=sum(s['duration'] for s in timeline)
    mix=f'[0:a]asplit=2[voice][side];[1:a]atrim=duration={total},asetpts=PTS-STARTPTS,loudnorm=I=-23:TP=-3:LRA=11,volume=0.55,afade=t=in:st=0:d=1.5,afade=t=out:st={total-3}:d=3[music];[music][side]sidechaincompress=threshold=0.035:ratio=4:attack=50:release=350[bed];[voice][bed]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.9[a]'
    run([FFMPEG,'-hide_banner','-loglevel','error','-y','-i',OUT/'assembled.mp4','-i',music,'-filter_complex',mix,'-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','192k','-ar','48000','-movflags','+faststart',OUT/'江城搭子-竖屏纪录片演示.mp4'])
    srt=[]
    for s in timeline:
        for p in s['parts']:
            srt.append(f"{len(srt)+1}\n{stamp(s['start']+p['start'])} --> {stamp(s['start']+p['start']+p['duration'])}\n{p['text']}\n")
    (OUT/'江城搭子-中文字幕.srt').write_text('\n'.join(srt),encoding='utf-8-sig')
    run([FFMPEG,'-hide_banner','-loglevel','error','-y','-i',OUT/'assembled.mp4','-vn','-af','aresample=async=1:first_pts=0','-c:a','libmp3lame','-b:a','192k',OUT/'江城搭子-纪录片旁白.mp3'])
    run([FFMPEG,'-hide_banner','-loglevel','error','-y','-ss','2','-i',OUT/'江城搭子-竖屏纪录片演示.mp4','-frames:v','1',OUT/'视频封面.png'])
    print('Final video ready',flush=True)

def verify():
    path=OUT/'江城搭子-竖屏纪录片演示.mp4'
    data=probe(path);timeline=json.loads((OUT/'timeline.json').read_text(encoding='utf-8'))
    video=next(s for s in data['streams'] if s['codec_type']=='video')
    audio=next(s for s in data['streams'] if s['codec_type']=='audio')
    assert (video['width'],video['height'])==(1080,1920)
    assert video['codec_name']=='h264' and audio['codec_name']=='aac'
    assert abs(float(data['format']['duration'])-sum(s['duration'] for s in timeline))<.3
    run([FFMPEG,'-v','error','-i',path,'-f','null','-'])
    from PIL import Image,ImageDraw
    contact=Image.new('RGB',(1080,640*3),'#f4f0e8')
    for scene in timeline:
        i=scene['id'];pos=scene['start']+scene['duration']*.72
        target=OUT/f'verify-{i:02d}.png'
        run([FFMPEG,'-hide_banner','-loglevel','error','-y','-ss',str(pos),'-i',path,'-frames:v','1',target])
        im=Image.open(target).convert('RGB').resize((360,640))
        contact.paste(im,((i%3)*360,(i//3)*640))
    contact.save(OUT/'成片抽帧总览.jpg',quality=92)
    summary={'file':path.name,'duration_seconds':float(data['format']['duration']),'width':1080,'height':1920,'fps':video['r_frame_rate'],'video_codec':video['codec_name'],'audio_codec':audio['codec_name'],'bytes':path.stat().st_size,'chapters':len(timeline),'decode':'passed','narrator':VOICE,'voice_rate':'-8%','voice_pitch':'-4Hz'}
    (OUT/'验收结果.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps(summary,ensure_ascii=False,indent=2),flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('phase',choices=['prepare','rehearse','capture','render','verify']);parser.add_argument('--from-scene',type=int,default=0);args=parser.parse_args()
    os.chdir(ROOT)
    if args.phase=='prepare':asyncio.run(prepare())
    elif args.phase=='rehearse':capture(record=False)
    elif args.phase=='capture':capture(start=args.from_scene)
    elif args.phase=='render':render()
    else:verify()

// Record the actual editor and dock with disposable data. No Spotify or OBS commands leave the page.
import { fork, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { args, page, sleep } from './lib.mjs';

const out=args.out, ff=process.env.FFMPEG || 'ffmpeg', fps=12;
if(!out || args.cdp || args.mock) throw Error('Use --out=NEW_DIRECTORY');
if(spawnSync(ff,['-version']).status!==0) throw Error('Need FFmpeg');
mkdirSync(out);
const server=fork(new URL('./server.mjs',import.meta.url),['0']);
let browser,encoder;
function fixture(){
  if(window!==top) return;
  const original=window.fetch, air={toast:{view:'hidden',why:['','Спрятан']},card:{obs:true,on:false,why:['','Спрятана']}};
  const now={source:'spicetify',player:true,hasTrack:true,title:'TUNAMATICA',artist:'femtunyl',playing:true,art:1,
    toastAgoMs:30,toasts:1,settingsRev:1,pinned:false,liked:false};
  const json=(v,status=200)=>Response.json(v,{status});
  window.fetch=async (path,options={})=>{
    if(path==='/api/now') return json(now);
    if(path==='/api/log?brief') return json(air);
    if(path==='/api/settings' && options.method==='POST'){
      await new Promise(r=>setTimeout(r,350));
      window.testSaved=JSON.parse(options.body);
      return json({ok:true});
    }
    if(path==='/api/settings' && window.testSaved) return json(window.testSaved);
    if(path==='/api/cmd'||path==='/api/control'){
      const {cmd}=JSON.parse(options.body);
      if(window.testTimeout) return json({},202);
      if(cmd==='toggle') now.playing=!now.playing;
      if(cmd==='next') now.title='Длинное название трека для проверки пульта';
      if(cmd==='prev') now.title='TUNAMATICA';
      if(cmd==='like') now.liked=!now.liked;
      if(cmd==='toast.pin'||cmd==='toast.unpin') now.pinned=cmd==='toast.pin';
      if(cmd==='toast.show'||cmd==='toast.hide'){
        air.toast.view=cmd==='toast.show'?'full':'hidden';
        air.toast.why[1]=cmd==='toast.show'?'Показан':'Спрятан';
      }
      if(cmd.startsWith('card.')){
        air.card.on=cmd==='card.show';air.card.why[1]=air.card.on?'Показана':'Спрятана';
      }
      return json({ok:true});
    }
    return original(path,options);
  };
}
const editor=[
  ['Старт','', 'S.width===430'],
  ['Шаблоны','#presetBtn','drawer.open || !!drawer.offsetWidth'],
  ['Стекло','.pc[data-id=glass] .pcard','S.preset==="glass"'],
  ['Отмена','#undo','S.width===430'],['Повтор','#redo','S.preset==="glass"'],
  ['Вернуть исходный вид','#undo','S.width===430'],
  ['Светлый фон','[data-bg=paper].bgb','stage.dataset.bg==="paper"'],
  ['Шахматка','[data-bg=checker].bgb','stage.dataset.bg==="checker"'],
  ['Графит','[data-bg=plan].bgb','stage.dataset.bg==="plan"'],
  ['С направляющими','#guides'],['Без направляющих','#guides'],
  ['Натуральный размер','#actualSize'],['Вписать','#actualSize'],
  ['Палитра','.bgpick > .sw'],['Закрыть','Escape'],
  ['Пример трека','#track>button'],['Длинная строка','#track [data-v="19"]','demoTitle().includes("lost coast")'],
  ['Пауза','#pause'],['Воспроизведение','#pause'],['Повтор движения','#repeatPreview',null,2],
  ['Все настройки','[data-expert="1"]','EXPERT'],['Карточка QR','[data-focus=card]','FOCUS==="card"'],
  ['Найти время показа','.find','find.value==="Сколько висит"',1,'Сколько висит'],
  ['Очистить','.find','!find.value',1,''],['Тост','[data-focus=toast]','FOCUS==="toast"'],
  ['Простой режим','[data-expert="0"]','!EXPERT'],
  ['Ширина 456','input[aria-label="Ширина"]','S.width===456',1,'456'],
  ['Применить к моку','#save','window.testSaved?.width===456 && !dirty'],
  ['Журнал','#journal-open','document.querySelector("#journal").open'],['Закрыть','#journal-close']
];
const dock=[
  ['Старт','','!document.querySelector("#toggle").disabled'],
  ['Название','#now'],['Свернуть','Escape'],['Пауза','#toggle','!now.playing'],
  ['Продолжить','#toggle','now.playing'],['Следующий','[data-sp=next]','now.title.includes("Длинное")'],
  ['Полное название','#now','!document.querySelector("#full").hidden'],['Свернуть','Escape'],
  ['Лайк','#like','now.liked'],['Назад','[data-sp=prev]','now.title==="TUNAMATICA"'],
  ['Тост','#toast','onAir.toast()'],['QR','#card','onAir.card()'],
  ['Закрепить','#pin','now.pinned'],['Открепить','#pin','!now.pinned'],
  ['Скрыть QR','#card','!onAir.card()'],['Скрыть тост','#toast','!onAir.toast()'],
  ['Нет подтверждения','[data-sp=next]','document.querySelector("#said").innerText.includes("не нажимайте")',2]
];
try{
  const [url]=await once(server,'message');
  browser=await page('/empty',new URL('/api/now',url).href);
  const {ev,call}=browser;
  await call('Page.enable');
  await call('Page.addScriptToEvaluateOnNewDocument',{source:'('+fixture+')()'});
  const version=(await call('Browser.getVersion')).product;
  const press=async(key,code)=>{for(const type of ['rawKeyDown','keyUp']) await call('Input.dispatchKeyEvent',{type,key,windowsVirtualKeyCode:code})};
  for(const [name,width,height,steps] of [['settings',1440,900,editor],['dock',320,420,dock]]){
    const path=join(out,name+'.mp4'), plan={version,width,height,fps,steps};
    if(args.before && JSON.stringify(JSON.parse(readFileSync(join(args.before,name+'.json'))).plan)!==JSON.stringify(plan))
      throw Error('Different workflow or browser');
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    await call('Page.navigate',{url:new URL('/'+name+'.html',url).href});
    await sleep(2200);
    await ev(`document.fonts.ready.then(()=>{window.demoTitle=()=>document.querySelector('#track>button').innerText;
      window.dot=document.createElement('div');dot.style.cssText='position:fixed;z-index:2147483647;pointer-events:none;width:14px;height:14px;border:2px solid white;border-radius:50%;background:#ff6750a0;transform:translate(-50%,-50%);left:-50px';document.body.append(dot)})`);
    encoder=spawn(ff,['-v','error','-f','image2pipe','-framerate',String(fps),'-i','pipe:0','-c:v','libx264','-threads','2','-crf','16','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart',path],{stdio:['pipe','ignore','inherit']});
    const done=once(encoder,'exit'), checks=[];
    let frame=0;
    for(const [label,selector,expect,seconds=1,value] of steps){
      const start=frame/fps;
      if(label==='Нет подтверждения') await ev('window.testTimeout=true');
      if(selector==='Escape') await press('Escape',27);
      else if(selector){
        const [x,y]=await ev(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(selector)})].find(b=>b.getClientRects().length);
          if(!e||e.disabled)throw Error('Missing or disabled: '+${JSON.stringify(selector)});
          e.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
          const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
          dot.style.left=x+'px';dot.style.top=y+'px';(e.closest('dialog[open]')||document.body).append(dot);
          return [x,y]})()`);
        for(const type of ['mouseMoved','mousePressed','mouseReleased'])
          await call('Input.dispatchMouseEvent',{type,x,y,button:type==='mouseMoved'?'none':'left',clickCount:1});
        if(value!==undefined){
          await ev('document.activeElement.select()');
          if(value) await call('Input.insertText',{text:value}); else await press('Backspace',8);
          if(value==='456')await press('Enter',13);
        }
      }
      const t=performance.now();
      for(let i=0;i<fps*seconds;i++){
        await sleep(Math.max(0,t+1000*i/fps-performance.now()));
        const jpeg=await call('Page.captureScreenshot',{format:'jpeg',quality:94});
        if(!encoder.stdin.write(Buffer.from(jpeg.data,'base64')))await once(encoder.stdin,'drain');
        frame++;
      }
      const ok=expect?await ev('Boolean('+expect+')'):null;
      if(ok===false) console.log(await ev(name==='settings'?'[loaded,asleep,dirty,document.getElementById("status").textContent,fetch.toString().slice(0,45)]':'[now,document.body.innerText]'));
      console.log(name,start,label,ok===false?'FAIL':'');
      checks.push({start,label,ok,elapsedMs:Math.round(performance.now()-t)});
    }
    encoder.stdin.end();if((await done)[0]) throw Error('FFmpeg failed');
    writeFileSync(join(out,name+'.json'),JSON.stringify({plan,checks},null,2));
    if(checks.some(c=>c.ok===false))process.exitCode=1;
    if(args.before){
      const r=spawnSync(ff,['-v','error','-i',join(args.before,name+'.mp4'),'-i',path,
        '-filter_complex',name==='dock'?'hstack':'vstack','-threads','2','-crf','16','-preset','veryfast',join(out,name+'-compare.mp4')],{stdio:'inherit'});
      if(r.status)throw Error('FFmpeg comparison failed');
    }
  }
}finally{browser?.close();server.kill();if(encoder?.exitCode===null)encoder.kill()}

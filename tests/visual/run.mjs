// node tests/visual/run.mjs --out=/tmp/run1 [--quick] [--before=/tmp/run0]
import { fork, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { args, page, sleep } from './lib.mjs';
import { APP, ROOT } from '../out.mjs';

if (!args.out || args.cdp || args.mock) throw Error('Use --out=NEW_DIRECTORY with a private browser');
const ff = process.env.FFMPEG || 'ffmpeg';
if (spawnSync(ff,['-version']).status!==0) throw Error('Set FFMPEG to ffmpeg with libx264');
const out=args.out, fps=25, step=1000/fps;
const hash=file=>createHash('sha256').update(readFileSync((file.startsWith('tests/')?ROOT:APP)+(file.startsWith('settings')?'/editor/':'/')+file)).digest('hex');
const files=['settings.html','settings.css','settings-data.js','settings-controls.js','settings-templates.js','settings-save.js','settings-preview.js','settings-tools.js','settings-report.js','settings-main.js','toast.html','presets.js','look.js','demo-tracks.js','fonts.js','tests/visual/visual.html','tests/visual/server.mjs','tests/visual/run.mjs'];
const hashes=Object.fromEntries(files.map(f=>[f,hash(f)]));
const before=args.before && JSON.parse(readFileSync(join(args.before,'run.json')));
mkdirSync(out);
const server=fork(new URL('./server.mjs',import.meta.url),['0']);
let browser, encoder;
const video=join(out,'motion.mp4');
const codec=['-c:v','libx264','-threads','2','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart'];
try {
  const [url]=await once(server,'message');
  browser=await page('/visual.html',url+(args.quick?'?quick':''));
  const {call,ev}=browser;
  await call('Emulation.setDeviceMetricsOverride',{width:1400,height:720,deviceScaleFactor:1,mobile:false});
  await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  for(let i=0;i<60 && !await ev('window.ready');i++) await sleep(200);
  if (!await ev('window.ready')) throw Error(await ev('window.failure') || 'Fixture did not load');
  const {plan,durations,entry}=await ev('({plan,durations,entry})');
  const version=(await call('Browser.getVersion')).product;
  const config={plan,durations,entry,fps,version,platform:process.platform};
  if (before && (JSON.stringify(config)!==JSON.stringify(before.config) ||
      files.some(f=>f.startsWith('tests/') && hashes[f]!==before.hashes[f]))) throw Error('Different test plan, browser or platform');
  const capture=async()=>Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:96})).data,'base64');
  const samples=[], changes=[], chapters=[], frames=[], pixels=[];
  encoder=spawn(ff,['-loglevel','error','-f','image2pipe','-framerate',String(fps),'-i','pipe:0',...codec,video],{stdio:['pipe','ignore','inherit']});
  const done=once(encoder,'exit');
  encoder.stdin.on('error',()=>{});
  for(const key of plan){
    const start=samples.length*step;
    chapters.push({key,start});
    console.log(start/1000,key);
    await ev('prepare('+JSON.stringify(key)+')');
    for(let ms=0;ms<durations[plan.indexOf(key)];ms+=step){
      if(ms>entry && ms-step<entry && !key.startsWith('idle/')) await ev('sample('+entry+')');
      const row=await ev('sample('+ms+')');
      const i=samples.length;
      if(before && JSON.stringify(row)!==JSON.stringify(before.samples[i]))
        changes.push({key,ms,objects:row.map((obj,j)=>JSON.stringify(obj)===JSON.stringify(before.samples[i][j])?null:j).filter(j=>j!==null)});
      samples.push(row);
      if(encoder.stdin.destroyed) throw Error('Encoder stopped');
      const frame=await capture();
      frames.push(createHash('sha256').update(frame).digest('hex'));
      if(before && frames[i]!==before.frames[i]) pixels.push({key,ms});
      if(!encoder.stdin.write(frame)) await once(encoder.stdin,'drain');
    }
  }
  encoder.stdin.end();
  if((await done)[0]!==0) throw Error('Video encoding failed');
  writeFileSync(join(out,'chapters.txt'),chapters.map(({key,start})=>start/1000+'s '+key).join('\n')+'\n');
  // Full-size checkpoints use the editor alone, with its own initial state.
  await call('Page.navigate',{url:new URL('/settings.html',url).href});
  await sleep(2000);
  await ev('document.fonts.ready.then(()=>true)');
  const ui={};
  const steps=[
    ['simple'],['paper','[data-bg=paper]'],['checker','[data-bg=checker]'],['graphite','[data-bg=plan]'],
    ['guides','#guides'],['no-guides','#guides'],['actual','#actualSize'],['fit','#actualSize'],
    ['expert','[data-expert="1"]'],['qr','[data-focus=card]'],['toast','[data-focus=toast]'],
    ['tracks','#track>button'],['long','#track .pop button:nth-of-type(20)'],
    ['narrow',null,960,640],['small',null,320,568],['restored',null,1440,900]
  ];
  for(const [name,selector,width,height] of steps){
    if(width || name==='simple') await call('Emulation.setDeviceMetricsOverride',{width:width||1440,height:height||900,deviceScaleFactor:1,mobile:false});
    if(selector) await ev('document.querySelector('+JSON.stringify(selector)+').click()');
    await sleep(600);
    // Freeze only time-dependent content in the UI checkpoints.
    await ev(`(async()=>{
      const win=document.querySelector('#preview').contentWindow;
      win.eval('cur.playing=false; cur.positionMs=15000');
      for(const a of win.document.getAnimations()){
        if(['marquee','mfade','ticker'].includes(a.animationName)){a.pause();a.currentTime=0;}
      }
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    })()`);
    const png=Buffer.from((await call('Page.captureScreenshot',{format:'png'})).data,'base64');
    writeFileSync(join(out,name+'.png'),png);
    ui[name]=createHash('sha256').update(png).digest('hex');
  }
  writeFileSync(join(out,'run.json'),JSON.stringify({config,hashes,chapters,samples,frames,ui}));
  if(before){
    writeFileSync(join(out,'changes.json'),JSON.stringify({motion:changes,pixels,ui:Object.keys(ui).filter(k=>ui[k]!==before.ui[k])},null,2));
    console.log(changes.length,'changed measurements,',pixels.length,'changed images of',samples.length);
    const result=spawnSync(ff,['-loglevel','error','-i',join(args.before,'motion.mp4'),'-i',video,
      '-filter_complex','[0:v][1:v]vstack',...codec,join(out,'before-after.mp4')],{stdio:'inherit'});
    if(result.status!==0) throw Error('Comparison failed');
  }
} finally {
  browser?.close(); server.kill(); if(encoder?.exitCode===null) encoder.kill();
}

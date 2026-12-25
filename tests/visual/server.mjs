// Fixed input, no user settings or access to OBS.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { publicFile, HOST } from '../live/pub.mjs';
import { APP, ROOT } from '../out.mjs';

const cover = readFileSync(APP + '/demo-covers.js','utf8').match(/w: 'data:image\/jpeg;base64,([^']+)/)[1];
const track = { settingsRev:1, hasTrack:true, playing:true, title:'TUNAMATICA', artist:'femtunyl',
  durationMs:127000, positionMs:15000, art:1 };
const server = createServer((req,res) => {
  const [path,q=''] = req.url.split('?');
  const send = (type,data) => { res.setHeader('content-type',type); res.end(data); };
  const json = data => send('application/json',JSON.stringify(data));
  if (path === '/api/log') return json({entries:[]});
  if (req.method !== 'GET') { res.writeHead(405); return res.end(); }
  if (path === '/api/art') return send('image/jpeg',Buffer.from(cover,'base64'));
  if (path === '/api/now') return json(track);
  if (path === '/api/settings') return json({});
  if (path === '/api/presets') return json({format:'tunatoast-presets',v:1,presets:[]});
  try {
    if (path === '/fonts/css') {
      const name = createHash('md5').update(q).digest('hex');
      return send('text/css',readFileSync(APP+'/fonts/'+name+'.css','utf8').replaceAll('https://fonts.gstatic.com/','/fonts/file/'));
    }
    if (/^\/fonts\/file\/[a-zA-Z0-9_/-]+\.woff2$/.test(path))
      return send('font/woff2',readFileSync(APP+'/fonts/files/'+path.slice(12)));
    const file = path === '/visual.html' ? ROOT+'/tests/visual/visual.html' : publicFile(path);
    if (file) return send(file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.css')?'text/css':'application/javascript',readFileSync(file));
  } catch (e) { console.warn(path,e.message); }
  res.writeHead(404); res.end();
});
server.listen(Number(process.argv[2] ?? 8799),HOST,()=>{
  const url = 'http://'+HOST+':'+server.address().port+'/visual.html';
  if (process.send) process.send(url);
  else console.log(url+'?live');
});
process.on('disconnect',()=>process.exit());

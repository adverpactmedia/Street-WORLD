import { spawn } from 'node:child_process'; import { once } from 'node:events';
const port=3217+Math.floor(Math.random()*1000), child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port),MAPILLARY_TOKEN:'',DATA_DIR:`/tmp/streetworld-test-${port}`},stdio:'ignore'});
try{let ready=false;for(let i=0;i<40;i++){try{const r=await fetch(`http://127.0.0.1:${port}/health`);if(r.ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,150));}if(!ready)throw Error('server did not become ready');
const h=await fetch(`http://127.0.0.1:${port}/health`).then(r=>r.json());if(!h.ok||h.version!=='0.6.0')throw Error('health endpoint failed');
const w=await fetch(`http://127.0.0.1:${port}/api/world?s=46&w=-61&n=47&e=-60`).then(r=>r.json());if(!Array.isArray(w.cells))throw Error('world map API failed');
const c=await fetch(`http://127.0.0.1:${port}/api/coverage`).then(r=>r.json());if(!Array.isArray(c.tiles))throw Error('coverage API failed');
const missions=await fetch(`http://127.0.0.1:${port}/api/missions`).then(r=>r.json());if(missions.missions.length<3||!missions.missions.every(m=>m.source&&m.objectives.length>=2))throw Error('story mission catalog failed');
const html=await fetch(`http://127.0.0.1:${port}/`).then(r=>r.text());if(!html.includes('id=\"mode\"')||!html.includes('speed=T.MathUtils.clamp'))throw Error('driving baseline not wired into default route');
const gameplay=await fetch(`http://127.0.0.1:${port}/gameplay.html`).then(r=>r.text());if(!gameplay.includes('worldmap')||!gameplay.includes('leaflet'))throw Error('map assets not wired into gameplay frontend');
console.log('✓ health endpoint');console.log('✓ explored-world map API');console.log('✓ photo-coverage API');console.log('✓ sourced story mission API');console.log('✓ default driving baseline');console.log('✓ gameplay map integration');
}finally{child.kill('SIGTERM');await Promise.race([once(child,'exit'),new Promise(r=>setTimeout(r,1000))]);}

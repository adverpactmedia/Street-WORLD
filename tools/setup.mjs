#!/usr/bin/env node
// Streetworld bootstrap/doctor. Does not deploy, spend money, or require paid APIs.
// npm run setup; npm run setup -- --yes; npm run doctor; npm run setup -- --yes --scan 1
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import readline from 'node:readline/promises'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2), doctor = args.includes('--doctor'), yes = doctor || args.includes('--yes') || !process.stdin.isTTY;
const flag = (x) => args.includes('--' + x), value = (x, d) => { const i = args.indexOf('--' + x); return i >= 0 ? args[i + 1] : d; };
const ok = (s) => console.log(`  ✓ ${s}`), warn = (s) => console.log(`  ! ${s}`), fail = (s) => console.log(`  ✗ ${s}`); let failures = 0;
console.log('\nSTREETWORLD · setup & diagnostics\n');
if (Number(process.versions.node.split('.')[0]) < 18) { fail(`Node 18+ required; found ${process.version}`); failures++; } else ok(`Node ${process.version}`);
for (const f of ['server.js','package.json','public/index.html','public/js/main.js','public/js/worldmap.js','public/style.css','.env.example']) { if (fs.existsSync(path.join(root,f))) ok(`Found ${f}`); else { fail(`Missing ${f}`); failures++; } }
const envPath = path.join(root,'.env'); if (!fs.existsSync(envPath) && !doctor) { fs.copyFileSync(path.join(root,'.env.example'),envPath); ok('Created .env from .env.example'); }
let envText = fs.existsSync(envPath) ? fs.readFileSync(envPath,'utf8') : '';
const read = (k) => (new RegExp(`^${k}=(.*)$`,'m').exec(envText)?.[1] || process.env[k] || '').trim();
const write = (k,v) => { const re = new RegExp(`^${k}=.*$`,'m'); envText = re.test(envText) ? envText.replace(re,`${k}=${v}`) : `${envText.trimEnd()}\n${k}=${v}\n`; };
const rl = yes ? null : readline.createInterface({input:process.stdin,output:process.stdout});
const ask = async (label,current) => { if (!rl) return current; const a=(await rl.question(`  ${label}${current ? ` [${current.length>18?current.slice(0,6)+'…':current}]`:''}: `)).trim(); return a || current; };
if (!doctor) {
  const token=await ask('Optional Mapillary token (3D world works without it)',read('MAPILLARY_TOKEN'));
  const ai=await ask('Anthropic API key (optional; canned NPC replies work without it)',read('ANTHROPIC_API_KEY'));
  const lat=await ask('Start latitude',read('START_LAT')||'46.1375'), lon=await ask('Start longitude',read('START_LON')||'-60.1903');
  let admin=read('ADMIN_KEY'); if (!admin && rl && (await rl.question('Enable face submissions/moderation? [y/N]: ')).trim().toLowerCase()==='y') admin=crypto.randomBytes(24).toString('hex');
  write('MAPILLARY_TOKEN',token); write('ANTHROPIC_API_KEY',ai); write('START_LAT',lat); write('START_LON',lon); write('ADMIN_KEY',admin); fs.writeFileSync(envPath,envText.trimEnd()+'\n'); ok('Saved local .env');
  if (!token) warn('No Mapillary token: the 3D world remains playable; optional photo references are disabled.'); if (!ai) warn('No AI key: NPCs use canned replies.'); if (admin) warn('Face submissions enabled; keep ADMIN_KEY private.');
}
rl?.close();
for (const d of ['data','data/faces_pending','data/faces_ok']) fs.mkdirSync(path.join(root,d),{recursive:true}); ok('Runtime data directories ready');
if (!fs.existsSync(path.join(root,'node_modules'))) warn('Dependencies are not installed; run npm ci.'); else ok('node_modules exists');
const token=read('MAPILLARY_TOKEN');
if (token && !doctor) { try { const lat=Number(read('START_LAT')||46.1375),lon=Number(read('START_LON')||-60.1903),bbox=[lon-.002,lat-.002,lon+.002,lat+.002].join(','); const u=`https://graph.mapillary.com/images?access_token=${encodeURIComponent(token)}&fields=id&bbox=${bbox}&limit=1`; const r=await fetch(u,{signal:AbortSignal.timeout(15000)}); if(r.ok){const j=await r.json();ok(`Mapillary token accepted; ${j.data?.length?'imagery found near start':'no imagery in the small start-area sample'}`);}else{fail(`Mapillary request failed (HTTP ${r.status})`);failures++;} } catch(e){warn(`Mapillary check unavailable: ${e.message}`);} }
if (flag('scan')) {
  if(!token){fail('Coverage scan requires MAPILLARY_TOKEN');failures++;} else {
    const km=Math.min(2.5,Math.max(.25,Number(value('scan','1'))||1)),lat=Number(read('START_LAT')||46.1375),lon=Number(read('START_LON')||-60.1903),dLat=km/111,dLon=km/(111*Math.cos(lat*Math.PI/180)),step=.008,tile=.002,tiles=new Map();let calls=0;
    console.log(`\nScanning Mapillary metadata within ${km} km. Counts only; no photos are downloaded.`);
    for(let a=lat-dLat;a<lat+dLat;a+=step)for(let b=lon-dLon;b<lon+dLon;b+=step){try{const u=`https://graph.mapillary.com/images?access_token=${encodeURIComponent(token)}&fields=id,computed_geometry,geometry,is_pano&bbox=${b},${a},${b+step},${a+step}&limit=2000`;const r=await fetch(u,{signal:AbortSignal.timeout(20000)});calls++;if(r.ok)for(const im of (await r.json()).data||[]){const g=im.computed_geometry||im.geometry;if(!g?.coordinates)continue;const x=Math.floor(g.coordinates[1]/tile),y=Math.floor(g.coordinates[0]/tile),k=`${x},${y}`,v=tiles.get(k)||{pano:0,flat:0};im.is_pano?v.pano++:v.flat++;tiles.set(k,v);}}catch{}await new Promise(r=>setTimeout(r,450));}
    const list=[...tiles].map(([k,v])=>[...k.split(',').map(Number),v.pano,v.flat]),hotspots=list.map(([x,y,pano,flat])=>({lat:(x+.5)*tile,lon:(y+.5)*tile,pano,flat})).sort((a,b)=>b.pano*2+b.flat-(a.pano*2+a.flat)).slice(0,12).filter(x=>x.pano+x.flat>3);
    fs.writeFileSync(path.join(root,'data','coverage.json'),JSON.stringify({generated:new Date().toISOString(),tile,center:{lat,lon},tiles:list,hotspots},null,2));ok(`Saved coverage from ${calls} requests; ${list.reduce((n,x)=>n+x[2],0)} panoramas, ${list.reduce((n,x)=>n+x[3],0)} flat photos, ${hotspots.length} hotspots.`);
  }
}
if(doctor){const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));for(const dep of Object.keys(pkg.dependencies||{})){try{await import(dep);ok(`Dependency available: ${dep}`);}catch{fail(`Dependency missing: ${dep}`);failures++;}}if(!token){warn('MAPILLARY_TOKEN is empty; the 3D world remains playable without street-photo references.');}else{try{const lat=Number(read('START_LAT')||46.1375),lon=Number(read('START_LON')||-60.1903),bbox=[lon-.001,lat-.001,lon+.001,lat+.001].join(','),url=`https://graph.mapillary.com/images?access_token=${encodeURIComponent(token)}&fields=id&bbox=${bbox}&limit=1`;const r=await fetch(url,{signal:AbortSignal.timeout(15000)});if(r.ok){const j=await r.json();ok(`Mapillary token accepted; ${j.data?.length?'sample imagery found near start':'token accepted, but no imagery found in the small start-area sample'}`);}else{fail(`Mapillary token check failed (HTTP ${r.status})`);failures++;}}catch(e){warn(`Mapillary check unavailable: ${e.message}`);}}}
console.log('\nNext: npm ci → npm run doctor → npm test → npm start'); console.log('Open http://localhost:3000. Press M or WORLD MAP to open the map.'); if(failures)process.exitCode=1;

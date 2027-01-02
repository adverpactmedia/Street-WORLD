#!/usr/bin/env node
// Audits the live OSM-backed Whitney Pier geometry used by the browser world.
const origin = { lat: 46.1551961, lon: -60.1827915 };
const base = process.env.STREETWORLD_URL || 'http://127.0.0.1:3002';
const url = new URL('/api/roads', base);
url.searchParams.set('lat', String(origin.lat));
url.searchParams.set('lon', String(origin.lon));
url.searchParams.set('r', '0.009');

const rad = d => d * Math.PI / 180;
const local = (p, ref) => ({
  x: (p.lon - ref.lon) * 111320 * Math.cos(rad(ref.lat)),
  z: -(p.lat - ref.lat) * 110540,
});
function pointSegmentDistance(p, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const den = dx * dx + dz * dz;
  const t = den ? Math.max(0, Math.min(1, ((p.x-a.x)*dx + (p.z-a.z)*dz) / den)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
}
function nearestRoadDistance(point, roads, name) {
  const p = local(point, origin);
  let best = Infinity;
  for (const road of roads.filter(r => r.name === name)) {
    for (let i = 1; i < (road.geometry || []).length; i++) {
      best = Math.min(best, pointSegmentDistance(p, local(road.geometry[i-1], origin), local(road.geometry[i], origin)));
    }
  }
  return Number.isFinite(best) ? Number(best.toFixed(2)) : null;
}
function segmentsIntersect(a,b,c,d) {
  const p=local(a,origin),q=local(b,origin),r=local(c,origin),s=local(d,origin);
  const cross=(u,v,w)=>(v.x-u.x)*(w.y-u.y)-(v.y-u.y)*(w.x-u.x);
  const on=(u,v,w)=>w.x>=Math.min(u.x,v.x)-1e-7&&w.x<=Math.max(u.x,v.x)+1e-7&&w.y>=Math.min(u.y,v.y)-1e-7&&w.y<=Math.max(u.y,v.y)+1e-7;
  const o1=cross(p,q,r),o2=cross(p,q,s),o3=cross(r,s,p),o4=cross(r,s,q);
  if (((o1<0&&o2>0)||(o1>0&&o2<0))&&((o3<0&&o4>0)||(o3>0&&o4<0))) return true;
  return (Math.abs(o1)<1e-7&&on(p,q,r))||(Math.abs(o2)<1e-7&&on(p,q,s))||
    (Math.abs(o3)<1e-7&&on(r,s,p))||(Math.abs(o4)<1e-7&&on(r,s,q));
}
function polylinesIntersect(a,b) {
  for(let i=1;i<a.length;i++)for(let j=1;j<b.length;j++)if(segmentsIntersect(a[i-1],a[i],b[j-1],b[j]))return true;
  return false;
}
function pointInRing(point, ring) {
  let inside = false;
  for (let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const a=ring[i],b=ring[j];
    const cross=((a.lon>point.lon)!==(b.lon>point.lon)) &&
      (point.lat<(b.lat-a.lat)*(point.lon-a.lon)/(b.lon-a.lon)+a.lat);
    if(cross)inside=!inside;
  }
  return inside;
}
function nearestRingDistance(point, ring) {
  const p=local(point,origin);let best=Infinity;
  for(let i=1;i<ring.length;i++)best=Math.min(best,pointSegmentDistance(p,local(ring[i-1],origin),local(ring[i],origin)));
  return Number.isFinite(best)?Number(best.toFixed(2)):null;
}
function roadGraph(roads) {
  const parent=new Map(),roadNodeIds=new Map();
  const find=x=>{if(!parent.has(x))parent.set(x,x);let p=parent.get(x);if(p!==x){p=find(p);parent.set(x,p);}return p;};
  const union=(a,b)=>{const x=find(a),y=find(b);if(x!==y)parent.set(y,x);};
  let edges=0,waysWithoutNodeIds=0,waysUsingGeometry=0;
  for(const road of roads){
    let ids=road.nodes||[];
    if(ids.length<2) {
      const points=road.geometry||[];
      ids=points.map(p=>p.lat.toFixed(7)+','+p.lon.toFixed(7));
      if(ids.length>=2)waysUsingGeometry++;
      else {waysWithoutNodeIds++;continue;}
    }
    roadNodeIds.set(road.id,ids);
    for(const id of ids)find(id);
    for(let i=1;i<ids.length;i++){union(ids[i-1],ids[i]);edges++;}
  }
  const groups=new Map();
  for(const node of parent.keys()){
    const root=find(node);
    if(!groups.has(root))groups.set(root,{nodes:0,wayIds:[],highwayTypes:new Set()});
    groups.get(root).nodes++;
  }
  for(const road of roads){
    const ids=roadNodeIds.get(road.id);if(!ids?.length)continue;
    const root=find(ids[0]),group=groups.get(root);
    group.wayIds.push(Number(road.id));group.highwayTypes.add(road.highway||'unknown');
  }
  const components=[...groups.values()].map(g=>({nodes:g.nodes,ways:g.wayIds.length,wayIds:g.wayIds.sort((a,b)=>a-b),highwayTypes:[...g.highwayTypes].sort()})).sort((a,b)=>b.nodes-a.nodes);
  return {nodes:parent.size,edges,connectedComponents:components.length,waysWithoutNodeIds,waysUsingGeometry,components};
}

const response = await fetch(url);
if (!response.ok) throw new Error(`OSM endpoint failed: HTTP ${response.status} at ${url}`);
const data = await response.json();
const roads=data.roads||[],buildings=data.buildings||[],relations=data.buildingRelations||[];
const railways=data.railways||[],power=data.power||[],landmarks=data.landmarks||[];
const names=[...new Set(roads.map(r=>r.name).filter(Boolean))].sort();
const requiredRoads=['Victoria Road','Henry Street','Bay Street','Hankard Street','Laurier Street','Church Street','Jameson Street','Webster Street','Galicia Street','Summit Street','Francis Street'];
const missingRoads=requiredRoads.filter(name=>!names.includes(name));
const buildingIds=new Set(buildings.map(x=>Number(x.id)));
const landmarkIds=new Set(landmarks.map(x=>Number(x.id)));
const bridge=roads.find(x=>Number(x.id)===162492894);
const bridgeRailway=railways.find(x=>Number(x.id)===162493660);
const pubPoi=landmarks.find(x=>Number(x.id)===3499738426);
const pubBuilding=buildings.find(x=>Number(x.id)===585144720);
const gasBuilding=buildings.find(x=>Number(x.id)===1582520844);
const gasFuel=landmarks.find(x=>Number(x.id)===1582520846);
const muralBuilding=buildings.find(x=>Number(x.id)===585144752);
const closedBuildings=buildings.filter(x=>{
 const g=x.geometry||[];
 return g.length>=4&&Math.abs(g[0].lat-g[g.length-1].lat)<1e-8&&Math.abs(g[0].lon-g[g.length-1].lon)<1e-8;
});
const pubBuildingOffset=pubPoi&&pubBuilding?nearestRingDistance(pubPoi.geometry[0],pubBuilding.geometry):null;
const pubNearFootprint=pubBuildingOffset!==null&&pubBuildingOffset<=8;
const heightTagged=buildings.filter(x=>x.height||x.tags?.height||x.levels||x.tags?.['building:levels']);
const materialTagged=buildings.filter(x=>x.material||x.tags?.['building:material']||x.tags?.material);
const graph=roadGraph(roads);
const checks={
  victoriaRoadPresent:names.includes('Victoria Road'),
  mainRoadNetworkConnected:graph.components[0]?.ways===261&&graph.components[0]?.nodes===1365,
  isolatedComponentIsNonStreetTrack:graph.components[1]?.wayIds?.length===1&&graph.components[1]?.wayIds[0]===162493385&&graph.components[1]?.highwayTypes.includes('track'),
  coreCrossStreetsPresent:missingRoads.length===0,
  buildingFootprintsClosed:closedBuildings.length===buildings.length&&buildings.length>0,
  gasPlusBuildingAndFuelAreaPresent:!!gasBuilding&&!!gasFuel,
  henryPubBuildingAndPoiPresent:!!pubBuilding&&!!pubPoi,
  henryPubPoiWithin8mOfMappedBuilding:pubNearFootprint,
  muralStoreFootprintPresent:!!muralBuilding,
  overpassBridgeWayPresent:!!bridge&&bridge.bridge==='yes'&&(bridge.layer==='1'||bridge.tags?.layer==='1'),
  overpassCrossesMappedRailway:!!(bridge&&bridgeRailway&&polylinesIntersect(bridge.geometry,bridgeRailway.geometry)),
  railwayGeometryPresent:railways.length>0,
  powerInfrastructurePresent:power.length>0,
  buildingHeightEvidencePresent:heightTagged.length>0,
  buildingMaterialEvidencePresent:materialTagged.length>0,
  welcomeSignsGeoreferenced:false,
  mappedTreeInventoryPresent:(landmarks.filter(x=>x.feature==='tree').length)>0,
};
const blockers=Object.entries(checks).filter(([,ok])=>!ok).map(([name])=>name);
const report={
 origin,queryRadiusDegrees:0.009,queryBounds:data.queryBounds||null,
 source:data.source||'unknown',license:data.license||'unknown',osmTimestamp:data.osmTimestamp||null,fetchedAt:data.fetchedAt||null,
 counts:{roadSegments:roads.length,uniqueNamedRoads:names.length,buildingFootprints:buildings.length,closedBuildingFootprints:closedBuildings.length,buildingRelations:relations.length,railwayWays:railways.length,powerWays:power.length,landmarkFeatures:landmarks.length,buildingsWithHeightEvidence:heightTagged.length,buildingsWithMaterialEvidence:materialTagged.length},
 namedRoads:names,missingRequiredRoads:missingRoads,roadGraph:graph,
 landmarkFeatureIds:{gasBuilding:gasBuilding?.id||null,gasFuelArea:gasFuel?.id||null,henryPubBuilding:pubBuilding?.id||null,henryPubPoi:pubPoi?.id||null,muralStoreBuilding:muralBuilding?.id||null,overpassBridgeWay:bridge?.id||null},
 checks,blockers,acceptanceStatus:blockers.length?'BLOCKED':'CORE_GEOMETRY_PASS',
 limitations:['OSM building heights and facade materials are not populated in the current area extract.','A mapped bridge tag does not establish deck elevation or rail clearance.','Welcome sign and complete tree inventories are not present in this source extract.','This audit verifies data presence and internal geometry only; it is not a survey or orthophoto alignment test.']
};
console.log(JSON.stringify(report,null,2));
if(blockers.length)process.exitCode=1;

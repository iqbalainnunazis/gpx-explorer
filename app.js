/* GPX Explorer West Java PWA */
const $=id=>document.getElementById(id);let route=[],total=0,selected=0,map=null,protocol=null,baseArchive=null,demArchive=null,routeSourceReady=false;let routes=[],activeRouteId=null,routeSerial=0,routeTerrain=null,fontScale=1,waypointMarkers=[];const ROUTE_COLORS=['#55c98b','#68aef2','#d78be8','#f0b35a','#e77f8f','#75c8cc'];const SLOPE_COLORS={uphill:'#f16e4b',flat:'#42c98a',downhill:'#4da7f0',unknown:'#a5b0a8'};
const DB='gpx-explorer-db',STORE='maps';
function openDB(){return new Promise((res,rej)=>{const q=indexedDB.open(DB,1);q.onupgradeneeded=()=>q.result.createObjectStore(STORE);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}
async function dbPut(k,v){const d=await openDB();return new Promise((res,rej)=>{let t=d.transaction(STORE,'readwrite');t.objectStore(STORE).put(v,k);t.oncomplete=()=>{d.close();res()};t.onerror=()=>rej(t.error)})}
async function dbGet(k){const d=await openDB();return new Promise((res,rej)=>{let q=d.transaction(STORE).objectStore(STORE).get(k);q.onsuccess=()=>{d.close();res(q.result)};q.onerror=()=>rej(q.error)})}
async function dbDel(k){const d=await openDB();return new Promise(res=>{let t=d.transaction(STORE,'readwrite');t.objectStore(STORE).delete(k);t.oncomplete=()=>{d.close();res()}})}
function hav(a,b){const r=Math.PI/180,dl=(b.lat-a.lat)*r,dn=(b.lon-a.lon)*r,h=Math.sin(dl/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dn/2)**2;return 6371008.8*2*Math.asin(Math.sqrt(h))}
function parseGPX(s){let x=new DOMParser().parseFromString(s,'application/xml');if(x.querySelector('parsererror'))throw Error('XML GPX tidak valid');let ns=[...x.getElementsByTagNameNS('*','trkpt'),...x.getElementsByTagNameNS('*','rtept')];let a=ns.map(n=>({lat:+n.getAttribute('lat'),lon:+n.getAttribute('lon'),ele:n.getElementsByTagNameNS('*','ele')[0]?.textContent==null?null:+n.getElementsByTagNameNS('*','ele')[0].textContent,km:0})).filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon));if(a.length<2)throw Error('Tidak ada cukup titik GPX');let d=0;for(let i=0;i<a.length;i++){if(i)d+=hav(a[i-1],a[i])/1000;a[i].km=d}return a}
function gainLoss(v){let up=0,dn=0;for(let i=1;i<v.length;i++){if(v[i]==null||v[i-1]==null)continue;let z=v[i]-v[i-1];if(z>0)up+=z;else dn-=z}return[up,dn]}
function smoothed(radius){let v=route.map(p=>p.ele);if(!radius)return v;return v.map((_,i)=>{let lo=i,hi=i;while(lo>0&&(route[i].km-route[lo-1].km)*1000<=radius)lo--;while(hi<v.length-1&&(route[hi+1].km-route[i].km)*1000<=radius)hi++;let a=v.slice(lo,hi+1).filter(Number.isFinite);return a.length?a.reduce((x,y)=>x+y,0)/a.length:null})}
function status(t){$('routeStatus').textContent=t}
function setNetwork(){let on=navigator.onLine;$('net').textContent=on?'Online · offline-ready':'Offline mode';$('net').style.color=on?'#42cf8b':'#f4ad51'}
window.addEventListener('online',setNetwork);window.addEventListener('offline',setNetwork);setNetwork();
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('SW',e));
function initMap(){if(!window.maplibregl||!window.pmtiles){$('mapStatus').textContent='Map engine belum termuat. Hubungkan internet sekali lalu refresh.';return}
protocol=new pmtiles.Protocol();maplibregl.addProtocol('pmtiles',protocol.tile);
map=new maplibregl.Map({container:'map',style:{version:8,sources:{},layers:[{id:'bg',type:'background',paint:{'background-color':'#dce6d9'}}]},center:[107.5,-6.8],zoom:7,attributionControl:false});
map.addControl(new maplibregl.NavigationControl(),'top-right');map.addControl(new maplibregl.AttributionControl({compact:true,customAttribution:'© OpenStreetMap contributors'}),'bottom-right');
map.on('load',()=>{if(demArchive)addTerrain(demArchive);if(baseArchive)addVectorBase(baseArchive);drawAllRoutes();if(route.length)select(selected,false);renderWaypoints()});
map.on('click',ev=>{if(!route.length)return;let best=Infinity,idx=0;const cos=Math.cos(ev.lngLat.lat*Math.PI/180);route.forEach((p,i)=>{const dx=(p.lon-ev.lngLat.lng)*cos,dy=p.lat-ev.lngLat.lat,d=dx*dx+dy*dy;if(d<best){best=d;idx=i}});$('waypointKm').value=route[idx].km.toFixed(2);status('Posisi titik dipilih di KM '+route[idx].km.toFixed(2)+'. Pilih jenis titik lalu tekan Tambah titik.')});
}
function addVectorBase(item){if(!map||!map.isStyleLoaded())return false;try{
  const removeIds=['base-path','base-roads','base-water-line','base-water','base-landuse','base-landcover','base-earth'];
  removeIds.forEach(id=>{if(map.getLayer(id))map.removeLayer(id)});
  if(map.getSource('base'))map.removeSource('base');
  protocol.add(item.archive);
  map.addSource('base',{type:'vector',url:'pmtiles://'+item.archive.source.getKey(),attribution:'© OpenStreetMap contributors'});
  const polygon=['==',['geometry-type'],'Polygon'];
  const line=['==',['geometry-type'],'LineString'];
  const fill=(id,layer,color,filter=polygon)=>map.addLayer({id,type:'fill',source:'base','source-layer':layer,filter,paint:{'fill-color':color,'fill-opacity':.9}});
  fill('base-earth','earth','#e9e5d5');
  fill('base-landcover','landcover',['match',['get','kind'],'forest','#9dbb91','grassland','#c4d6a8','scrub','#aebd88','farmland','#d7d5a8','#c6d2b5']);
  fill('base-landuse','landuse',['match',['get','kind'],'forest','#a9c59b','wood','#a9c59b','park','#b8d2a5','national_park','#a5c99d','residential','#e5e1d5','farmland','#d7d5a8','#d5dbc9']);
  fill('base-water','water','#91c5df');
  map.addLayer({id:'base-water-line',type:'line',source:'base','source-layer':'water',filter:line,paint:{'line-color':'#78b7d7','line-width':1.5}});
  map.addLayer({id:'base-roads',type:'line',source:'base','source-layer':'roads',filter:line,paint:{'line-color':['match',['get','kind'],'highway','#fff5d8','major_road','#f5d8a5','path','#a77c55','minor_road','#fffdf1','#f6e8c8'],'line-width':['interpolate',['linear'],['zoom'],5,.3,12,1.4,15,3]}});
  map.addLayer({id:'base-path',type:'line',source:'base','source-layer':'roads',filter:['all',line,['in',['get','kind_detail'],['literal',['path','track','footway','bridleway','steps']]]],paint:{'line-color':'#a36c4d','line-width':['interpolate',['linear'],['zoom'],10,.7,16,2.5],'line-dasharray':[2,1]}});
  if(map.getLayer('track-casing'))map.moveLayer('track-casing');
  if(map.getLayer('track-line'))map.moveLayer('track-line');
  if(map.getLayer('cursor-dot'))map.moveLayer('cursor-dot');
  $('mapStatus').textContent=(map.getSource('dem')?'Basemap + terrain hillshade aktif':'Basemap offline aktif')+' · © OpenStreetMap contributors';
  return true;
}catch(e){$('mapStatus').textContent='Gagal menampilkan basemap: '+e.message;console.error(e);return false}}
function addTerrain(archive){
  if(!map)return;
  // Adding the basemap starts vector tile requests and can temporarily make
  // isStyleLoaded() false. Wait until MapLibre is idle before adding DEM.
  if(!map.isStyleLoaded()){
    map.once('idle',()=>addTerrain(archive));
    return;
  }
  try{
    protocol.add(archive.archive);
    if(!map.getSource('dem'))map.addSource('dem',{type:'raster-dem',url:'pmtiles://'+archive.source.getKey(),encoding:'terrarium',tileSize:512});
    if(!map.getLayer('hillshade'))map.addLayer({id:'hillshade',type:'hillshade',source:'dem',paint:{'hillshade-exaggeration':.65,'hillshade-shadow-color':'#52634e','hillshade-highlight-color':'#fff7df','hillshade-illumination-direction':315}},map.getLayer('base-water')?'base-water':undefined);
    if(map.getLayer('track-casing'))map.moveLayer('track-casing');
    if(map.getLayer('track-line'))map.moveLayer('track-line');
    if(map.getLayer('cursor-dot'))map.moveLayer('cursor-dot');
    $('mapStatus').textContent='Basemap + terrain hillshade aktif · © OpenStreetMap contributors';
  }catch(e){$('mapStatus').textContent='DEM tidak dapat dibaca: '+e.message;console.error('Terrain restore/render error:',e)}
}
function activeItem(){return routes.find(x=>x.id===activeRouteId)||null}
function buildTerrain(points){
  const n=points.length,windowM=+$('terrainWindow').value||100,threshold=+$('terrainThreshold').value||3;
  if(n<2)return {edgeTypes:[],grades:[],runs:[],stats:{uphill:0,flat:0,downhill:0,unknown:0},hasElevation:false};
  const hasElevation=points.every(p=>Number.isFinite(p.ele));
  let edgeTypes=[],grades=[],left=0,right=1;
  for(let i=0;i<n-1;i++){
    const mid=(points[i].km+points[i+1].km)/2,half=windowM/2000;
    while(left<i&&points[left].km<mid-half)left++;
    if(right<i+1)right=i+1;
    while(right<n-1&&points[right].km<mid+half)right++;
    let a=left,b=right;
    if(b<=a){a=i;b=i+1}
    const pa=points[a],pb=points[b],dist=(pb.km-pa.km)*1000;
    const grade=Number.isFinite(pa.ele)&&Number.isFinite(pb.ele)&&dist>0?(pb.ele-pa.ele)/dist*100:null;
    grades.push(grade);
    edgeTypes.push(grade==null?'unknown':grade>=threshold?'uphill':grade<=-threshold?'downhill':'flat');
  }
  function makeRuns(types){
    const out=[];let start=0,type=types[0];
    for(let i=1;i<types.length;i++)if(types[i]!==type){out.push({type,startIndex:start,endIndex:i,startKm:points[start].km,endKm:points[i].km,distanceKm:points[i].km-points[start].km});start=i;type=types[i]}
    out.push({type,startIndex:start,endIndex:n-1,startKm:points[start].km,endKm:points[n-1].km,distanceKm:points[n-1].km-points[start].km});
    return out;
  }
  let initial=makeRuns(edgeTypes);
  for(let i=0;i<initial.length;i++){
    const r=initial[i];
    if(initial.length>1&&r.distanceKm<.06){
      const replacement=i>0?initial[i-1].type:initial[i+1].type;
      for(let k=r.startIndex;k<r.endIndex;k++)edgeTypes[k]=replacement;
    }
  }
  const runs=makeRuns(edgeTypes);
  const stats={uphill:0,flat:0,downhill:0,unknown:0};
  for(const r of runs){
    const a=points[r.startIndex],b=points[r.endIndex];
    let gain=0,loss=0,gradeSum=0,gradeCount=0;
    for(let k=r.startIndex;k<r.endIndex;k++){
      const x=points[k].ele,y=points[k+1].ele;
      if(Number.isFinite(x)&&Number.isFinite(y)){const d=y-x;if(d>0)gain+=d;else loss-=d}
      if(Number.isFinite(grades[k])){gradeSum+=grades[k];gradeCount++}
    }
    r.gain=gain;r.loss=loss;r.avgGrade=gradeCount?gradeSum/gradeCount:null;
    r.elevationChange=Number.isFinite(a.ele)&&Number.isFinite(b.ele)?b.ele-a.ele:null;
    stats[r.type]+=r.distanceKm;
  }
  return {edgeTypes,grades,runs,stats,hasElevation};
}
function routeFeatureCollection(item){
  const runs=item.terrain.runs;
  return {type:'FeatureCollection',features:runs.map(r=>({
    type:'Feature',properties:{slope:r.type},
    geometry:{type:'LineString',coordinates:item.points.slice(r.startIndex,r.endIndex+1).map(p=>[p.lon,p.lat])}
  }))};
}
function renderRouteLayer(item){
  if(!map||!map.isStyleLoaded())return;
  const sid='route-'+item.id, lid='route-line-'+item.id, cid='route-casing-'+item.id;
  if(!item.visible){
    if(map.getLayer(lid))map.setLayoutProperty(lid,'visibility','none');
    if(map.getLayer(cid))map.setLayoutProperty(cid,'visibility','none');
    return;
  }
  const data=routeFeatureCollection(item);
  if(map.getSource(sid))map.getSource(sid).setData(data);
  else{
    map.addSource(sid,{type:'geojson',data});
    map.addLayer({id:cid,type:'line',source:sid,paint:{'line-color':'#18221d','line-width':item.id===activeRouteId?7:5,'line-opacity':.62},layout:{'line-cap':'round','line-join':'round'}});
    map.addLayer({id:lid,type:'line',source:sid,paint:{'line-color':['match',['get','slope'],'uphill',SLOPE_COLORS.uphill,'downhill',SLOPE_COLORS.downhill,'flat',SLOPE_COLORS.flat,SLOPE_COLORS.unknown],'line-width':item.id===activeRouteId?4.8:3.2,'line-opacity':item.id===activeRouteId?.98:.78},layout:{'line-cap':'round','line-join':'round'}});
  }
  map.setLayoutProperty(lid,'visibility','visible');map.setLayoutProperty(cid,'visibility','visible');
  map.setPaintProperty(lid,'line-width',item.id===activeRouteId?4.8:3.2);
  map.setPaintProperty(cid,'line-width',item.id===activeRouteId?7:5);
  map.moveLayer(cid);map.moveLayer(lid);
}
function drawAllRoutes(){if(!map||!map.isStyleLoaded())return;routes.forEach(renderRouteLayer)}
function fitVisibleRoutes(){
  if(!map||!routes.some(r=>r.visible))return;
  const pts=routes.filter(r=>r.visible).flatMap(r=>r.points);
  if(!pts.length)return;
  const coords=pts.map(p=>[p.lon,p.lat]),bounds=coords.reduce((b,c)=>b.extend(c),new maplibregl.LngLatBounds(coords[0],coords[0]));
  map.fitBounds(bounds,{padding:35,duration:0,maxZoom:14});
}
function renderRouteList(){
  const el=$('routeList');el.innerHTML='';
  if(!routes.length){const empty=document.createElement('div');empty.className='route-empty';empty.textContent='Belum ada GPX. Lo bisa pilih beberapa file sekaligus.';el.append(empty);$('routeName').textContent='Belum ada rute dipilih';return}
  routes.forEach(item=>{
    const row=document.createElement('div');row.className='route-item'+(item.id===activeRouteId?' active':'');
    const toggle=document.createElement('input');toggle.type='checkbox';toggle.checked=item.visible;toggle.title='Tampilkan rute di peta';
    toggle.onchange=()=>{item.visible=toggle.checked;renderRouteLayer(item);renderRouteList();if(item.id===activeRouteId)renderWaypoints()};
    const swatch=document.createElement('span');swatch.className='route-swatch';swatch.style.background=item.color;
    const name=document.createElement('button');name.type='button';name.className='route-select';name.textContent=item.name;name.title='Pilih rute untuk grafik dan statistik';
    name.onclick=()=>setActiveRoute(item.id);
    const info=document.createElement('small');info.className='route-meta';info.textContent=item.distance.toFixed(2)+' km · '+item.points.length.toLocaleString()+' titik';
    const textWrap=document.createElement('div');textWrap.className='route-info';textWrap.append(name,info);
    const remove=document.createElement('button');remove.type='button';remove.className='route-remove';remove.textContent='×';remove.title='Hapus rute';remove.onclick=()=>removeRoute(item.id);
    row.append(toggle,swatch,textWrap,remove);el.append(row);
  });
  const active=activeItem();$('routeName').textContent=active?'Aktif: '+active.name:'Pilih rute untuk dianalisis';
}
function removeRoute(id){
  const item=routes.find(x=>x.id===id);if(!item)return;
  if(map){['route-line-'+id,'route-casing-'+id].forEach(x=>{if(map.getLayer(x))map.removeLayer(x)});if(map.getSource('route-'+id))map.removeSource('route-'+id)}
  routes=routes.filter(x=>x.id!==id);
  if(activeRouteId===id){activeRouteId=routes[0]?.id||null;if(activeRouteId)setActiveRoute(activeRouteId);else{route=[];routeTerrain=null;total=0;$('slider').disabled=true;['prev','next','reset'].forEach(x=>$(x).disabled=true);updateStats();drawProfile();renderTerrainAnalysis();renderWaypoints()}}
  renderRouteList();drawAllRoutes();status(routes.length+' rute GPX tersimpan di sesi ini.');
}
function setActiveRoute(id){
  const item=routes.find(x=>x.id===id);if(!item)return;
  activeRouteId=id;route=item.points;total=item.distance;routeTerrain=item.terrain;selected=0;
  $('slider').disabled=false;$('slider').max=route.length-1;
  ['prev','next','reset'].forEach(x=>$(x).disabled=false);
  $('slider').value=0;$('waypointKm').value='0.00';
  renderRouteList();drawAllRoutes();updateStats();renderTerrainAnalysis();renderWaypoints();select(0,false);
  if(item.visible&&map)fitVisibleRoutes();
  status('Rute aktif: '+item.name+' · '+route.length.toLocaleString()+' titik GPS.');
  window.dispatchEvent(new Event('gpx-route-change'));
}
function updateFontScale(value){
  fontScale=Math.max(.85,Math.min(1.35,Number(value)||1));
  document.documentElement.style.setProperty('--font-scale',fontScale);
  try{localStorage.setItem('gpx-font-scale',String(fontScale))}catch(e){}
  const control=$('fontScale');if(control)control.value=String(fontScale);
}
function loadFontScale(){
  let value=1;try{value=Number(localStorage.getItem('gpx-font-scale'))||1}catch(e){}
  updateFontScale(value);
}
function waypointStorageKey(item){
  const a=item.points[0],b=item.points[item.points.length-1];
  return 'gpx-waypoints-v1:'+encodeURIComponent(item.name)+'|'+item.points.length+'|'+item.distance.toFixed(3)+'|'+a.lat.toFixed(4)+','+a.lon.toFixed(4)+'|'+b.lat.toFixed(4)+','+b.lon.toFixed(4);
}
function loadWaypoints(item){
  try{const raw=localStorage.getItem(item.waypointKey);item.waypoints=raw?JSON.parse(raw):[];if(!Array.isArray(item.waypoints))item.waypoints=[]}
  catch(e){item.waypoints=[]}
}
function saveWaypoints(item){
  try{localStorage.setItem(item.waypointKey,JSON.stringify(item.waypoints))}
  catch(e){status('Titik tersimpan sementara saja. Penyimpanan browser penuh atau dibatasi.')}
}
function waypointTypeInfo(type){
  return ({
    ws:{label:'Water Station',short:'WS',color:'#279cdb'},
    cp:{label:'Checkpoint',short:'CP',color:'#a78bfa'},
    posko:{label:'Posko',short:'P',color:'#f59e0b'},
    toilet:{label:'Toilet',short:'WC',color:'#5cc5a1'},
    start:{label:'Start',short:'S',color:'#42c98a'},
    finish:{label:'Finish',short:'F',color:'#f16e4b'},
    custom:{label:'Titik khusus',short:'★',color:'#f4ad51'}
  })[type]||{label:'Titik khusus',short:'★',color:'#f4ad51'};
}
function clearWaypointMarkers(){waypointMarkers.forEach(m=>m.remove());waypointMarkers=[]}
function renderWaypoints(){
  const el=$('waypointList');if(!el)return;
  clearWaypointMarkers();el.innerHTML='';
  const item=activeItem();
  if(!item){el.textContent='Pilih rute GPX terlebih dahulu.';return}
  if(!item.waypoints)item.waypoints=[];
  if(!item.waypoints.length){el.textContent='Belum ada titik untuk rute ini. Tambahkan WS, CP, posko, dan titik lainnya.'}
  item.waypoints.forEach((wp,index)=>{
    const info=waypointTypeInfo(wp.type),row=document.createElement('div');row.className='waypoint-item';
    const pin=document.createElement('span');pin.className='waypoint-pin';pin.textContent=info.short;pin.style.background=info.color;
    const details=document.createElement('button');details.type='button';details.className='waypoint-detail';
    const title=document.createElement('b');title.textContent=wp.name;
    const sub=document.createElement('small');sub.textContent=info.label+' · KM '+wp.km.toFixed(2);
    details.append(title,sub);
    details.onclick=()=>{select(wp.index,false);if(map)map.easeTo({center:[wp.lon,wp.lat],zoom:Math.max(map.getZoom(),12),duration:250})};
    const remove=document.createElement('button');remove.type='button';remove.className='waypoint-remove';remove.textContent='×';remove.title='Hapus titik';remove.onclick=()=>{item.waypoints.splice(index,1);saveWaypoints(item);renderWaypoints()};
    row.append(pin,details,remove);el.append(row);
    if(map&&item.visible){
      const marker=document.createElement('div');marker.className='map-waypoint';marker.textContent=info.short;marker.style.background=info.color;marker.title=wp.name+' · KM '+wp.km.toFixed(2);
      const popup=new maplibregl.Popup({offset:18,closeButton:false}).setText(wp.name+' · '+info.label+' · KM '+wp.km.toFixed(2));
      const m=new maplibregl.Marker({element:marker,anchor:'bottom'}).setLngLat([wp.lon,wp.lat]).setPopup(popup).addTo(map);
      waypointMarkers.push(m);
    }
  });
}
function addWaypoint(){
  const item=activeItem();if(!item){status('Upload dan pilih rute GPX dulu.');return}
  const type=$('waypointType').value,rawKm=Number($('waypointKm').value);
  if(!Number.isFinite(rawKm)||rawKm<0||rawKm>item.distance){status('KM harus berada di antara 0 dan '+item.distance.toFixed(2)+' km.');return}
  let idx=item.points.findIndex(p=>p.km>=rawKm);if(idx<0)idx=item.points.length-1;
  if(idx>0&&Math.abs(item.points[idx-1].km-rawKm)<Math.abs(item.points[idx].km-rawKm))idx--;
  const p=item.points[idx],info=waypointTypeInfo(type);
  const count=item.waypoints.filter(w=>w.type===type).length+1;
  const entered=$('waypointName').value.trim();
  const autoName=type==='start'?'Start':type==='finish'?'Finish':info.short+(type==='custom'?' '+count:' '+count);
  const wp={id:'wp-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),type,name:entered||autoName,index:idx,km:p.km,lat:p.lat,lon:p.lon};
  item.waypoints.push(wp);item.waypoints.sort((a,b)=>a.km-b.km);saveWaypoints(item);
  $('waypointName').value='';$('waypointKm').value=p.km.toFixed(2);
  renderWaypoints();select(idx,false);
  if(map)map.easeTo({center:[p.lon,p.lat],zoom:Math.max(map.getZoom(),12),duration:250});
  status(wp.name+' ditambahkan pada KM '+p.km.toFixed(2)+'.');
}
function useSliderKm(){if(!route.length){status('Pilih rute GPX dulu.');return}$('waypointKm').value=route[selected].km.toFixed(2)}
function refreshTerrainAnalysis(){
  routes.forEach(item=>{item.terrain=buildTerrain(item.points)});
  const active=activeItem();if(active)routeTerrain=active.terrain;
  drawAllRoutes();drawProfile();renderTerrainAnalysis();window.dispatchEvent(new Event('gpx-route-change'));
}
function select(i,pan=false){
  if(!route.length)return;
  selected=Math.max(0,Math.min(route.length-1,i));const p=route[selected];
  $('slider').value=selected;$('rkm').textContent=p.km.toFixed(2)+' km';$('cursorKm').textContent=p.km.toFixed(2)+' km';
  $('rele').textContent=p.ele==null?'N/A':Math.round(p.ele)+' mdpl';
  const a=route[Math.max(0,selected-2)],b=route[Math.min(route.length-1,selected+2)];
  const grade=p.ele==null||a.ele==null||b.ele==null?null:(b.ele-a.ele)/Math.max(.001,(b.km-a.km)*1000)*100;
  $('rgrade').textContent=grade==null?'N/A':(grade>0?'+':'')+grade.toFixed(1)+'%';
  $('rcoord').textContent=p.lat.toFixed(5)+', '+p.lon.toFixed(5);
  if(map){
    const feature={type:'Feature',geometry:{type:'Point',coordinates:[p.lon,p.lat]}};
    if(map.getSource('cursor'))map.getSource('cursor').setData(feature);
    else if(map.isStyleLoaded()){map.addSource('cursor',{type:'geojson',data:feature});map.addLayer({id:'cursor-dot',type:'circle',source:'cursor',paint:{'circle-radius':8,'circle-color':'#f4ad51','circle-stroke-color':'#fff','circle-stroke-width':3}})}
    if(pan)map.easeTo({center:[p.lon,p.lat],duration:0});
    if(map.getLayer('cursor-dot'))map.moveLayer('cursor-dot');
  }
  drawProfile();
}
function drawProfile(){
  const c=$('profile'),r=c.getBoundingClientRect(),dpr=devicePixelRatio||1,w=r.width,h=190;
  c.width=w*dpr;c.height=h*dpr;const g=c.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);
  if(!route.length)return;
  const v=route.map(p=>p.ele);
  if(v.some(x=>x==null)){g.fillStyle='#9eafa3';g.font=(11*fontScale)+'px system-ui';g.fillText('File GPX tidak memiliki elevasi.',10,30);return}
  let mn=Math.min(...v),mx=Math.max(...v);if(mn===mx)mx++;
  const l=42,t=13,b=25,cw=w-l-10,ch=h-t-b,X=i=>l+route[i].km/total*cw,Y=e=>t+(mx-e)/(mx-mn)*ch;
  g.strokeStyle='#2b3c31';g.fillStyle='#9eafa3';g.font=(10*fontScale)+'px system-ui';
  for(let j=0;j<5;j++){const e=mx-(mx-mn)*j/4,y=Y(e);g.beginPath();g.moveTo(l,y);g.lineTo(w-10,y);g.stroke();g.fillText(Math.round(e),3,y+3)}
  g.beginPath();route.forEach((p,i)=>i?g.lineTo(X(i),Y(p.ele)):g.moveTo(X(i),Y(p.ele)));g.lineTo(X(route.length-1),t+ch);g.lineTo(l,t+ch);g.closePath();g.fillStyle='rgba(66,207,139,.10)';g.fill();
  for(let i=0;i<route.length-1;i++){
    const type=routeTerrain?.edgeTypes?.[i]||'unknown';
    g.beginPath();g.moveTo(X(i),Y(v[i]));g.lineTo(X(i+1),Y(v[i+1]));
    g.strokeStyle=SLOPE_COLORS[type]||SLOPE_COLORS.unknown;g.lineWidth=2.4;g.stroke();
  }
  const x=X(selected),y=Y(v[selected]);g.beginPath();g.moveTo(x,t);g.lineTo(x,t+ch);g.setLineDash([4,4]);g.strokeStyle='#f4ad51';g.stroke();g.setLineDash([]);
  g.beginPath();g.arc(x,y,5,0,Math.PI*2);g.fillStyle='#f4ad51';g.fill();
  g.fillStyle='#9eafa3';g.fillText('0 km',l,h-5);g.fillText(total.toFixed(1)+' km',w-52,h-5);
}
function updateStats(){
  if(!route.length){
    ['distance','gain','high','low','sgain','sloss','avggrade','points'].forEach(id=>$(id).textContent='—');
    $('segments').innerHTML='';return;
  }
  const values=route.map(p=>p.ele),valid=values.filter(Number.isFinite),raw=gainLoss(values);
  $('distance').textContent=total.toFixed(2)+' km';
  $('gain').textContent=valid.length===route.length?Math.round(raw[0]).toLocaleString()+' m':'N/A';
  $('high').textContent=valid.length?Math.max(...valid).toFixed(0)+' m':'N/A';
  $('low').textContent=valid.length?Math.min(...valid).toFixed(0)+' m':'N/A';
  $('points').textContent=route.length.toLocaleString();
  const sm=smoothed(+$('smooth').value),gl=gainLoss(sm);
  $('sgain').textContent=Math.round(gl[0]).toLocaleString()+' m';
  $('sloss').textContent=Math.round(gl[1]).toLocaleString()+' m';
  $('avggrade').textContent=total>0?((gl[0]-gl[1])/(total*1000)*100).toFixed(1)+'%':'—';
  renderSegments();
}
function renderSegments(){
  if(!route.length)return;const size=+$('segSize').value,el=$('segments');el.innerHTML='';
  for(let s=0;s<total;s+=size){
    const e=Math.min(total,s+size),a=route.findIndex(p=>p.km>=s);let b=route.findIndex(p=>p.km>=e);if(b<0)b=route.length-1;
    const vals=smoothed(+$('smooth').value).slice(a,b+1),gl=gainLoss(vals),bt=document.createElement('button');
    bt.textContent=s.toFixed(0)+'–'+e.toFixed(1)+' km · +'+Math.round(gl[0])+'/−'+Math.round(gl[1])+' m';bt.onclick=()=>select(a);el.append(bt);
  }
}
function renderTerrainAnalysis(){
  const summary=$('terrainSummary'),list=$('terrainSegments');summary.innerHTML='';list.innerHTML='';
  if(!route.length){summary.textContent='Upload GPX untuk melihat klasifikasi medan.';return}
  if(!routeTerrain?.hasElevation){summary.textContent='File GPX ini tidak memiliki data elevasi yang cukup untuk mengklasifikasikan tanjakan, datar, dan turunan.';list.textContent='';return}
  const labels={uphill:'Tanjakan',flat:'Datar',downhill:'Turunan',unknown:'Tanpa data'};
  const entries=['uphill','flat','downhill'];
  entries.forEach(type=>{
    const km=routeTerrain.stats[type]||0,pct=total?km/total*100:0;
    const card=document.createElement('div');card.className='terrain-stat '+type;
    const name=document.createElement('small');name.textContent=labels[type];
    const value=document.createElement('b');value.textContent=km.toFixed(2)+' km';
    const percent=document.createElement('span');percent.textContent=pct.toFixed(0)+'% dari rute';
    card.append(name,value,percent);summary.append(card);
  });
  const title=document.createElement('div');title.className='terrain-list-title';title.textContent='Urutan segmen medan · '+routeTerrain.runs.length+' segmen';list.append(title);
  routeTerrain.runs.slice(0,100).forEach((run,index)=>{
    if(run.type==='unknown')return;
    const btn=document.createElement('button');btn.type='button';btn.className='terrain-run '+run.type;
    const left=document.createElement('span');left.className='terrain-run-main';
    const name=document.createElement('b');name.textContent=labels[run.type]+' · '+run.startKm.toFixed(2)+'–'+run.endKm.toFixed(2)+' km';
    const detail=document.createElement('small');detail.textContent=run.distanceKm.toFixed(2)+' km · '+(run.avgGrade==null?'grade N/A':(run.avgGrade>0?'+':'')+run.avgGrade.toFixed(1)+'%')+' · '+(run.elevationChange==null?'Δ N/A':'Δ '+(run.elevationChange>0?'+':'')+Math.round(run.elevationChange)+' m');
    left.append(name,detail);const chip=document.createElement('span');chip.className='terrain-chip';chip.textContent='Lihat';
    btn.append(left,chip);btn.onclick=()=>select(run.startIndex);list.append(btn);
  });
  if(routeTerrain.runs.length>100){const note=document.createElement('small');note.className='tiny';note.textContent='Menampilkan 100 segmen pertama dari '+routeTerrain.runs.length+'.';list.append(note)}
}
async function importMap(kind,file){if(!file)return;try{let blob=file;await dbPut(kind,{blob,name:file.name,size:file.size});let f=new File([blob],file.name,{type:'application/octet-stream'});let source=new pmtiles.FileSource(f);let archive=new pmtiles.PMTiles(source);await archive.getHeader();let obj={source,archive,name:file.name};if(kind==='basemap'){baseArchive=obj;addVectorBase(obj);$('baseName').textContent='Basemap: '+file.name;$('baseSize').textContent=(file.size/1048576).toFixed(1)+' MB';$('exportBase').disabled=false}else{demArchive=obj;addTerrain(obj);$('demName').textContent='Terrain DEM: '+file.name;$('demSize').textContent=(file.size/1048576).toFixed(1)+' MB';$('exportDem').disabled=false} if(!map||!map.isStyleLoaded())$('mapStatus').textContent=file.name+' berhasil disimpan. Menyiapkan tampilan peta…';}catch(e){$('mapStatus').textContent='Gagal memuat map pack: '+e.message;alert('Map pack gagal dibaca: '+e.message)}}
async function restoreMap(kind){let o=await dbGet(kind);if(!o)return;let f=new File([o.blob],o.name,{type:'application/octet-stream'}),source=new pmtiles.FileSource(f),archive=new pmtiles.PMTiles(source);await archive.getHeader();let obj={source,archive,name:o.name};if(kind==='basemap'){baseArchive=obj;$('baseName').textContent='Basemap: '+o.name;$('baseSize').textContent=(o.size/1048576).toFixed(1)+' MB';$('exportBase').disabled=false}else{demArchive=obj;$('demName').textContent='Terrain DEM: '+o.name;$('demSize').textContent=(o.size/1048576).toFixed(1)+' MB';$('exportDem').disabled=false}if(map&&map.isStyleLoaded()){if(kind==='basemap')addVectorBase(obj);else addTerrain(obj)}}
function exportMap(kind){dbGet(kind).then(o=>{if(!o)return;let a=document.createElement('a'),u=URL.createObjectURL(o.blob);a.href=u;a.download=o.name;a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)})}
$('gpxFile').onchange=async e=>{
  const files=[...e.target.files];if(!files.length)return;
  let added=0,errors=[];
  for(const file of files){
    try{
      const points=parseGPX(await file.text()),id='r'+(++routeSerial),distance=points[points.length-1].km;
      const item={id,name:file.name,points,distance,color:ROUTE_COLORS[(routeSerial-1)%ROUTE_COLORS.length],visible:true,terrain:null,waypoints:[]};
      item.waypointKey=waypointStorageKey(item);loadWaypoints(item);
      item.terrain=buildTerrain(points);routes.push(item);added++;
      if(!activeRouteId)activeRouteId=id;
    }catch(err){errors.push(file.name+': '+err.message)}
  }
  renderRouteList();drawAllRoutes();
  if(added&&activeRouteId)setActiveRoute(activeRouteId);
  status(added+' file GPX berhasil ditambahkan'+(errors.length?'. Gagal: '+errors.join(' | '):'.'));
  e.target.value='';
};
$('baseFile').onchange=e=>importMap('basemap',e.target.files[0]);
$('demFile').onchange=e=>importMap('dem',e.target.files[0]);
$('smooth').onchange=updateStats;
$('segSize').onchange=renderSegments;
$('terrainThreshold').onchange=refreshTerrainAnalysis;
$('terrainWindow').onchange=refreshTerrainAnalysis;
$('fontScale').onchange=e=>updateFontScale(e.target.value);
$('slider').oninput=e=>select(+e.target.value,true);
$('prev').onclick=()=>{if(route.length)select(route.findIndex(p=>p.km>=Math.max(0,route[selected].km-1)))};
$('next').onclick=()=>{if(route.length){let i=route.findIndex(p=>p.km>=route[selected].km+1);select(i<0?route.length-1:i)}};
$('reset').onclick=()=>select(0);
$('fitRoute').onclick=fitVisibleRoutes;
$('centerCursor').onclick=()=>{if(route.length&&map){const p=route[selected];map.easeTo({center:[p.lon,p.lat],zoom:Math.max(map.getZoom(),12),duration:250})}};
$('addWaypoint').onclick=addWaypoint;
$('useSliderKm').onclick=useSliderKm;
$('removeBase').onclick=async()=>{await dbDel('basemap');baseArchive=null;$('baseName').textContent='Basemap: belum ada';$('baseSize').textContent='—';$('exportBase').disabled=true;location.reload()};
$('removeDem').onclick=async()=>{await dbDel('dem');demArchive=null;$('demName').textContent='Terrain DEM: belum ada';$('demSize').textContent='—';$('exportDem').disabled=true;location.reload()};
$('exportBase').onclick=()=>exportMap('basemap');$('exportDem').onclick=()=>exportMap('dem');

// Read-only state bridge for the optional performance/race-planner module.
window.GPXExplorerState=()=>({
  hasRoute:route.length>1,
  routeName:activeItem()?.name||'',
  totalKm:total,
  runs:(routeTerrain?.runs||[]).map(r=>({
    type:r.type,startKm:r.startKm,endKm:r.endKm,distanceKm:r.distanceKm,
    gainM:r.gain,lossM:r.loss,avgGradePct:r.avgGrade
  }))
});

loadFontScale();
window.addEventListener('resize',drawProfile);
(async()=>{try{await restoreMap('basemap')}catch(e){console.error('Basemap restore failed',e);$('mapStatus').textContent='Basemap gagal dipulihkan: '+e.message}try{await restoreMap('dem')}catch(e){console.error('DEM restore failed',e);$('mapStatus').textContent='DEM gagal dipulihkan: '+e.message}initMap();if(navigator.storage?.persist){let p=await navigator.storage.persist();$('storageState').textContent=p?'Persistent storage granted':'Browser-managed storage'} })();

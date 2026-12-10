/* GPX Explorer · Local FIT performance engine
   Parses .FIT files in-browser. Only derived activity summaries are persisted. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const PROFILE_KEY='gpx-fit-performance-v1';
const FIT_MODULE_URL='https://esm.sh/fit-file-parser@6.2.12?bundle&standalone';
let fitHistory=loadHistory();
let parserPromise=null;
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const firstFinite=(...values)=>values.find(finite);
function loadHistory(){
  try{const v=JSON.parse(localStorage.getItem(PROFILE_KEY)||'[]');return Array.isArray(v)?v.filter(x=>x&&x.id):[]}
  catch(_){return []}
}
function saveHistory(){
  try{localStorage.setItem(PROFILE_KEY,JSON.stringify(fitHistory));return true}
  catch(e){setStatus('Profil gagal disimpan: penyimpanan browser penuh atau dibatasi. Hapus beberapa aktivitas atau ekspor data lain terlebih dahulu.');return false}
}
function setStatus(message,isError=false){
  const el=$('fitStatus');if(!el)return;
  el.textContent=message;el.style.color=isError?'#f1a08e':'';
  el.style.borderColor=isError?'#a84b3d':'';
}
function fmtNum(v,d=1){return finite(v)?v.toLocaleString('id-ID',{maximumFractionDigits:d,minimumFractionDigits:d}):'—'}
function fmtTime(sec){
  if(!finite(sec)||sec<=0)return '—';
  const s=Math.round(sec),h=Math.floor(s/3600),m=Math.floor((s%3600)/60);
  return h>0?h+'j '+String(m).padStart(2,'0')+'m':m+'m '+String(s%60).padStart(2,'0')+'d';
}
function fmtPace(secPerKm){
  if(!finite(secPerKm)||secPerKm<=0)return '—';
  const s=Math.round(secPerKm);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')+' /km';
}
function asDate(v){
  if(v instanceof Date&&Number.isFinite(v.getTime()))return v;
  if(typeof v==='string'||typeof v==='number'){const d=new Date(v);if(Number.isFinite(d.getTime()))return d}
  return null;
}
function haversine(a,b){
  const rad=Math.PI/180,dl=(b.lat-a.lat)*rad,dn=(b.lon-a.lon)*rad;
  const z=Math.sin(dl/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dn/2)**2;
  return 6371008.8*2*Math.asin(Math.sqrt(z));
}
function makeSamples(records){
  const out=[];let cumulative=0,prevLat=null,prevLon=null,prevDist=null;
  for(const r of records||[]){
    const lat=firstFinite(r.position_lat),lon=firstFinite(r.position_long);
    if(finite(r.distance)){
      let d=r.distance;
      if(prevDist!=null&&d<prevDist-100)cumulative+=prevDist;
      if(cumulative>0)d+=cumulative;
      prevDist=r.distance;
    }else{
      if(finite(lat)&&finite(lon)&&finite(prevLat)&&finite(prevLon))cumulative+=haversine({lat:prevLat,lon:prevLon},{lat,lon});
      d=cumulative;
    }
    if(finite(lat)&&finite(lon)){prevLat=lat;prevLon=lon}
    const ele=firstFinite(r.enhanced_altitude,r.altitude);
    out.push({d:finite(d)?d:null,ele,hr:firstFinite(r.heart_rate),speed:firstFinite(r.enhanced_speed,r.speed),time:asDate(r.timestamp),timer:finite(r.timer_time)?r.timer_time:null});
  }
  const withDistance=out.filter(x=>finite(x.d));
  if(withDistance.length<2)return out;
  let last=0;
  for(const p of out){if(finite(p.d)){last=Math.max(last,p.d);p.d=last}}
  return out;
}
function smoothElevations(samples){
  const n=samples.length,out=new Array(n).fill(null);let left=0,right=0,sum=0,count=0;
  for(let i=0;i<n;i++){
    if(!finite(samples[i].d))continue;
    const low=samples[i].d-15,high=samples[i].d+15;
    while(left<n&&finite(samples[left].d)&&samples[left].d<low){if(finite(samples[left].ele)){sum-=samples[left].ele;count--}left++}
    if(right<left)right=left;
    while(right<n&&finite(samples[right].d)&&samples[right].d<=high){
      if(finite(samples[right].ele)){sum+=samples[right].ele;count++}
      right++;
    }
    out[i]=count?sum/count:samples[i].ele;
  }
  return out;
}
function calculateBands(samples){
  const bands={up_3_8:emptyBand(),up_8_12:emptyBand(),up_12_plus:emptyBand(),down_3_8:emptyBand(),down_8_12:emptyBand(),down_12_plus:emptyBand()};
  if(samples.length<3)return {bands,derivedGain:0,derivedLoss:0};
  const smooth=smoothElevations(samples);let derivedGain=0,derivedLoss=0;
  for(let i=0;i<samples.length-1;i++){
    const a=samples[i],b=samples[i+1],d=b.d-a.d;
    if(!finite(d)||d<=0||d>50||!finite(smooth[i])||!finite(smooth[i+1]))continue;
    const de=smooth[i+1]-smooth[i],grade=de/d*100;
    let dt=null;
    if(a.timer!=null&&b.timer!=null&&b.timer>a.timer)dt=b.timer-a.timer;
    else if(a.time&&b.time)dt=(b.time-a.time)/1000;
    if(!finite(dt)||dt<=0||dt>60)continue;
    const speed=d/dt;
    if(speed<0.25||speed>12)continue;
    if(grade>=3)derivedGain+=Math.max(0,de);
    if(grade<=-3)derivedLoss+=Math.max(0,-de);
    let key=null;
    if(grade>=3&&grade<8)key='up_3_8';
    else if(grade>=8&&grade<12)key='up_8_12';
    else if(grade>=12)key='up_12_plus';
    else if(grade<=-3&&grade>-8)key='down_3_8';
    else if(grade<=-8&&grade>-12)key='down_8_12';
    else if(grade<=-12)key='down_12_plus';
    if(!key)continue;
    const band=bands[key];band.distanceM+=d;band.timeS+=dt;
    if(finite(a.hr)&&finite(b.hr)){band.hrTime+=((a.hr+b.hr)/2)*dt;band.hrSeconds+=dt}
    band.gainM+=Math.max(0,de);band.lossM+=Math.max(0,-de);band.samples++;
  }
  return {bands,derivedGain,derivedLoss};
}
function emptyBand(){return {distanceM:0,timeS:0,hrTime:0,hrSeconds:0,gainM:0,lossM:0,samples:0}}
function shortSport(v){
  if(!v)return 'Aktivitas';
  const s=String(v).replace(/_/g,' ').toLowerCase();
  return s.replace(/\b\w/g,x=>x.toUpperCase());
}
function hashId(s){
  let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}
  return (h>>>0).toString(16);
}
function summarizeFit(data,fileName){
  const sessions=Array.isArray(data.sessions)?data.sessions:[];
  const session=sessions[0]||{};
  const records=Array.isArray(data.records)?data.records:[];
  const samples=makeSamples(records);
  const bandData=calculateBands(samples);
  const sampleDistance=samples.length?firstFinite(samples[samples.length-1].d):null;
  const sessionDistance=sessions.reduce((a,x)=>a+(finite(x.total_distance)?x.total_distance:0),0);
  const distanceM=sessionDistance>0?sessionDistance:sampleDistance;
  const totalTimer=sessions.reduce((a,x)=>a+(finite(x.total_timer_time)?x.total_timer_time:0),0);
  const moving=sessions.reduce((a,x)=>a+(finite(x.total_moving_time)?x.total_moving_time:0),0);
  const elapsed=sessions.reduce((a,x)=>a+(finite(x.total_elapsed_time)?x.total_elapsed_time:0),0);
  const duration=firstFinite(totalTimer>0?totalTimer:null,moving>0?moving:null,elapsed>0?elapsed:null);
  const avgHrWeighted=sessions.reduce((a,x)=>a+(finite(x.avg_heart_rate)&&finite(x.total_timer_time)?x.avg_heart_rate*x.total_timer_time:0),0);
  const hrTime=sessions.reduce((a,x)=>a+(finite(x.avg_heart_rate)&&finite(x.total_timer_time)?x.total_timer_time:0),0);
  const recordHrs=records.map(x=>x.heart_rate).filter(finite);
  const avgHr=hrTime>0?avgHrWeighted/hrTime:recordHrs.length?recordHrs.reduce((a,b)=>a+b,0)/recordHrs.length:firstFinite(session.avg_heart_rate);
  const maxHr=firstFinite(...sessions.map(x=>x.max_heart_rate).filter(finite),...(recordHrs.length?[recordHrs.reduce((a,b)=>Math.max(a,b),0)]:[]));
  const ascent=sessions.reduce((a,x)=>a+(finite(x.total_ascent)?x.total_ascent:0),0);
  const descent=sessions.reduce((a,x)=>a+(finite(x.total_descent)?x.total_descent:0),0);
  const distanceKm=finite(distanceM)?distanceM/1000:null;
  const ascentM=ascent>0?ascent:bandData.derivedGain;
  const descentM=descent>0?descent:bandData.derivedLoss;
  const avgSpeed=firstFinite(
    sessions.find(x=>finite(x.avg_speed))?.avg_speed,
    duration>0&&distanceM>0?distanceM/duration:null
  );
  const start=asDate(session.start_time)||asDate(records[0]?.timestamp)||asDate(data.activity?.timestamp);
  const sport=shortSport(session.sport||data.sports?.[0]?.sport||data.activity?.type);
  const source=fileName||'FIT activity';
  if(!sessions.length&&!records.length)throw new Error('File tidak berisi session atau record aktivitas.');
  if(!finite(distanceKm)||distanceKm<=0)throw new Error('Jarak aktivitas tidak tersedia.');
  const id=hashId(source+'|'+(start?start.toISOString():'')+'|'+distanceKm.toFixed(3)+'|'+(duration||0).toFixed(1));
  const bands={};
  Object.keys(bandData.bands).forEach(k=>bands[k]=bandData.bands[k]);
  return {
    id,fileName:source,sport,startTime:start?start.toISOString():null,
    distanceKm,durationS:finite(duration)?duration:null,
    elapsedS:elapsed>0?elapsed:null,movingS:moving>0?moving:null,
    ascentM:finite(ascentM)?ascentM:null,descentM:finite(descentM)?descentM:null,
    avgHr:finite(avgHr)?avgHr:null,maxHr:finite(maxHr)?maxHr:null,
    avgSpeed:finite(avgSpeed)?avgSpeed:null,
    avgPaceS:duration>0?duration/distanceKm:null,
    recordCount:records.length,bands,
    derived: {
      uphillDistanceM:Object.keys(bands).filter(k=>k.startsWith('up_')).reduce((a,k)=>a+bands[k].distanceM,0),
      uphillTimeS:Object.keys(bands).filter(k=>k.startsWith('up_')).reduce((a,k)=>a+bands[k].timeS,0),
      downhillDistanceM:Object.keys(bands).filter(k=>k.startsWith('down_')).reduce((a,k)=>a+bands[k].distanceM,0),
      downhillTimeS:Object.keys(bands).filter(k=>k.startsWith('down_')).reduce((a,k)=>a+bands[k].timeS,0),
      derivedGainM:bandData.derivedGain,derivedLossM:bandData.derivedLoss
    }
  };
}
function mergeBands(items){
  const keys=['up_3_8','up_8_12','up_12_plus','down_3_8','down_8_12','down_12_plus'];
  const result={};keys.forEach(k=>result[k]=emptyBand());
  for(const item of items)for(const k of keys){
    const src=item.bands?.[k];if(!src)continue;
    for(const field of ['distanceM','timeS','hrTime','hrSeconds','gainM','lossM','samples'])result[k][field]+=(finite(src[field])?src[field]:0);
  }
  return result;
}
function aggregate(){
  const n=fitHistory.length;
  if(!n)return null;
  const sum=k=>fitHistory.reduce((a,x)=>a+(finite(x[k])?x[k]:0),0);
  const durations=sum('durationS');
  const hrActivities=fitHistory.filter(x=>finite(x.avgHr)&&finite(x.durationS)&&x.durationS>0);
  const avgHrWeight=hrActivities.reduce((a,x)=>a+x.avgHr*x.durationS,0);
  const hrs=hrActivities.reduce((a,x)=>a+x.durationS,0);
  const longest=fitHistory.reduce((a,x)=>!a||((x.durationS||0)>(a.durationS||0))?x:a,null);
  const bands=mergeBands(fitHistory);
  const getBand=prefix=>{
    const list=Object.keys(bands).filter(k=>k.startsWith(prefix)).map(k=>bands[k]);
    const dist=list.reduce((a,x)=>a+x.distanceM,0),time=list.reduce((a,x)=>a+x.timeS,0);
    const gain=list.reduce((a,x)=>a+x.gainM,0),hrTime=list.reduce((a,x)=>a+x.hrTime,0),hrSeconds=list.reduce((a,x)=>a+x.hrSeconds,0);
    return {dist,time,gain,hr:hrSeconds>0?hrTime/hrSeconds:null,pace:dist>0?time/(dist/1000):null,vam:time>0?gain/time*3600:null};
  };
  return {
    count:n,distanceKm:sum('distanceKm'),durationS:durations,
    ascentM:sum('ascentM'),descentM:sum('descentM'),
    avgHr:hrs>0?avgHrWeight/hrs:null,
    maxHr:fitHistory.map(x=>x.maxHr).filter(finite).reduce((a,b)=>Math.max(a,b),0)||null,
    longest, bands,up:getBand('up_'),down:getBand('down_')
  };
}
function addStat(parent,label,value,sub){
  const card=document.createElement('div');card.className='fit-stat';
  const small=document.createElement('small');small.textContent=label;
  const b=document.createElement('b');b.textContent=value;
  const span=document.createElement('span');span.textContent=sub||'';
  card.append(small,b,span);parent.append(card);
}
function renderBand(parent,key,label,band){
  const card=document.createElement('div');card.className='fit-band';
  const small=document.createElement('small');small.textContent=label;
  const dist=document.createElement('b');dist.textContent=band.distanceM>=1000?fmtNum(band.distanceM/1000,2)+' km':fmtNum(band.distanceM,0)+' m';
  const detail=document.createElement('span');
  detail.textContent='Pace '+fmtPace(band.distanceM>0?band.timeS/(band.distanceM/1000):null)+' · '+(band.samples||0)+' segmen';
  card.append(small,dist,detail);parent.append(card);
}
function render(){
  const stats=$('fitDashboard'),list=$('fitActivities'),count=$('fitFileCount');
  if(!stats||!list)return;
  stats.innerHTML='';list.innerHTML='';
  count.textContent=fitHistory.length+' aktivitas tersimpan di profil';
  if(!fitHistory.length){
    list.textContent='Belum ada data latihan. Upload file FIT untuk memulai.';
    list.className='fit-activities fit-empty';
    return;
  }
  list.className='fit-activities';
  const a=aggregate();
  addStat(stats,'ACTIVITIES',String(a.count),'File aktivitas dianalisis');
  addStat(stats,'TOTAL DISTANCE',fmtNum(a.distanceKm,1)+' km','Akumulasi semua file');
  addStat(stats,'TOTAL ASCENT','+'+fmtNum(a.ascentM,0)+' m','Total tanjakan tercatat/terestimasi');
  addStat(stats,'AVG HEART RATE',a.avgHr?Math.round(a.avgHr)+' bpm':'—','Rata-rata berbobot durasi');
  addStat(stats,'MAX HEART RATE',a.maxHr?Math.round(a.maxHr)+' bpm':'—','Maksimum dari aktivitas yang diimpor');
  addStat(stats,'CLIMBING VAM',a.up.vam?Math.round(a.up.vam)+' m/jam':'—','Dihitung dari segmen tanjakan ≥3%');
  addStat(stats,'UPHILL PACE',fmtPace(a.up.pace),'Gabungan segmen tanjakan ≥3%');
  addStat(stats,'DOWNHILL PACE',fmtPace(a.down.pace),'Gabungan segmen turunan ≤−3%');
  const title=document.createElement('div');title.className='fit-subhead';title.textContent='Pace berdasarkan tingkat kemiringan';stats.append(title);
  const bandGrid=document.createElement('div');bandGrid.className='fit-band-grid';
  renderBand(bandGrid,'up_3_8','Uphill · 3–8%',a.bands.up_3_8);
  renderBand(bandGrid,'up_8_12','Uphill · 8–12%',a.bands.up_8_12);
  renderBand(bandGrid,'up_12_plus','Uphill · >12%',a.bands.up_12_plus);
  renderBand(bandGrid,'down_3_8','Downhill · 3–8%',a.bands.down_3_8);
  renderBand(bandGrid,'down_8_12','Downhill · 8–12%',a.bands.down_8_12);
  renderBand(bandGrid,'down_12_plus','Downhill · >12%',a.bands.down_12_plus);
  stats.append(bandGrid);
  const ordered=[...fitHistory].sort((x,y)=>(y.startTime||'').localeCompare(x.startTime||''));
  for(const item of ordered){
    const row=document.createElement('div');row.className='fit-activity';
    const main=document.createElement('div');main.className='fit-activity-main';
    const name=document.createElement('b');name.textContent=item.fileName;
    const meta=document.createElement('small');
    const dt=item.startTime?new Date(item.startTime).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'}):'Tanggal tidak tersedia';
    meta.textContent=item.sport+' · '+dt+' · '+fmtTime(item.durationS);
    const values=document.createElement('div');values.className='fit-activity-values';
    values.textContent=fmtNum(item.distanceKm,2)+' km · +'+fmtNum(item.ascentM,0)+' m · HR '+(item.avgHr?Math.round(item.avgHr):'—')+' bpm · '+fmtPace(item.avgPaceS);
    main.append(name,meta,values);
    const remove=document.createElement('button');remove.className='fit-activity-remove';remove.type='button';remove.textContent='Hapus';remove.title='Hapus ringkasan aktivitas';
    remove.onclick=()=>{fitHistory=fitHistory.filter(x=>x.id!==item.id);saveHistory();render();setStatus('Ringkasan aktivitas dihapus dari profil.')};
    row.append(main,remove);list.append(row);
  }
}
async function getParser(){
  if(!parserPromise){
    parserPromise=import(FIT_MODULE_URL).then(mod=>{
      if(!mod.default)throw new Error('Modul FIT parser tidak menyediakan decoder.');
      return mod.default;
    });
  }
  return parserPromise;
}
async function handleUpload(event){
  const input=event.target,files=Array.from(input.files||[]);
  if(!files.length)return;
  const existing=new Set(fitHistory.map(x=>x.id));
  let added=0,skipped=0,errors=[];
  input.disabled=true;
  try{
    setStatus('Memuat decoder FIT…');
    const FitParser=await getParser();
    for(let i=0;i<files.length;i++){
      const file=files[i];
      setStatus('Menganalisis '+(i+1)+'/'+files.length+': '+file.name);
      try{
        let bytes=await file.arrayBuffer();
        const parser=new FitParser({force:false,elapsedRecordField:true,mode:'list'});
        let data=await parser.parseAsync(bytes);
        bytes=null;
        const summary=summarizeFit(data,file.name);
        data=null;
        if(existing.has(summary.id)){skipped++;continue}
        fitHistory.push(summary);existing.add(summary.id);added++;
      }catch(err){
        errors.push(file.name+': '+String(err&&err.message?err.message:err));
      }
    }
    if(added)saveHistory();
    render();
    const bits=[];
    if(added)bits.push(added+' aktivitas berhasil dianalisis');
    if(skipped)bits.push(skipped+' duplikat dilewati');
    if(errors.length)bits.push(errors.length+' file gagal: '+errors.slice(0,3).join(' | '));
    setStatus(bits.join('. ')||'Tidak ada aktivitas baru yang ditambahkan.',errors.length>0);
  }catch(err){
    setStatus('Decoder FIT gagal dimuat. Hubungkan internet sekali, buka ulang aplikasi, lalu coba lagi. Detail: '+String(err&&err.message?err.message:err),true);
  }finally{
    files.length=0;
    input.value='';
    input.disabled=false;
  }
}
function clearProfile(){
  if(!fitHistory.length){setStatus('Profil masih kosong.');return}
  if(!confirm('Hapus seluruh ringkasan performa FIT dari browser ini? File FIT asli tidak tersimpan.'))return;
  fitHistory=[];saveHistory();render();setStatus('Seluruh ringkasan performa FIT dihapus.');
}
function init(){
  const input=$('fitFiles'),clear=$('clearFitProfile');
  if(!input||!clear)return;
  input.addEventListener('change',handleUpload);
  clear.addEventListener('click',clearProfile);
  render();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
/* GPX Explorer · Basic Performance Profile + Race Planner
   Accepts compact analysis JSON only; no workout files or raw GPS are retained. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const PROFILE_KEY='gpx-basic-performance-profile-v1';
const HISTORY_KEY='gpx-basic-performance-history-v1';
let profile=loadJson(PROFILE_KEY,null);
let history=loadJson(HISTORY_KEY,[]);
function loadJson(key,fallback){try{const v=JSON.parse(localStorage.getItem(key));return v==null?fallback:v}catch(_){return fallback}}
function save(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch(e){setStatus('Penyimpanan browser gagal: '+(e.message||e));return false}}
function finite(v){return typeof v==='number'&&Number.isFinite(v)}
function fmt(v,d=1){return finite(v)?v.toLocaleString('id-ID',{minimumFractionDigits:d,maximumFractionDigits:d}):'—'}
function fmtTime(sec){
 if(!finite(sec)||sec<=0)return '—';
 const n=Math.round(sec),h=Math.floor(n/3600),m=Math.floor(n%3600/60);
 return h+'j '+String(m).padStart(2,'0')+'m';
}
function fmtPace(sec){
 if(!finite(sec)||sec<=0)return '—';
 const n=Math.round(sec);return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')+'/km';
}
function safeText(value,fallback='—'){return value==null||value===''?fallback:String(value)}
function setStatus(message,error=false){
 const el=$('performanceStatus');if(!el)return;
 el.textContent=message;el.style.color=error?'#f1a08e':'';
 el.style.borderColor=error?'#a84b3d':'';
}
function validateBand(band,label){
 if(!band||typeof band!=='object')throw new Error(label+' harus berupa object.');
 if(!finite(band.minGradePct)||band.minGradePct<0)throw new Error(label+' memiliki minGradePct tidak valid.');
 if(band.maxGradePct!=null&&(!finite(band.maxGradePct)||band.maxGradePct<=band.minGradePct))throw new Error(label+' memiliki maxGradePct tidak valid.');
 for(const key of ['paceSecPerKm','vamMPerHour','avgHeartRateBpm','sampleDistanceKm','sampleCount']){
  if(band[key]!=null&&(!finite(band[key])||band[key]<0))throw new Error(label+' memiliki '+key+' tidak valid.');
 }
}
function validateProfile(p){
 if(!p||typeof p!=='object'||Array.isArray(p))throw new Error('JSON harus berupa object profil.');
 if(p.schema!=='gpx-explorer-performance-profile')throw new Error('Schema tidak dikenali. Gunakan Basic Performance Profile dari ChatGPT.');
 if(p.schemaVersion!==1)throw new Error('Versi profil tidak didukung. Versi yang diterima: 1.');
 if(!p.period||typeof p.period!=='object')throw new Error('Bagian period tidak ditemukan.');
 if(!p.summary||typeof p.summary!=='object')throw new Error('Bagian summary tidak ditemukan.');
 for(const key of ['activityCount','distanceKm','movingHours','elevationGainM','elevationLossM']){
  if(p.summary[key]!=null&&(!finite(p.summary[key])||p.summary[key]<0))throw new Error('summary.'+key+' tidak valid.');
 }
 if(p.flat!=null){
  if(typeof p.flat!=='object')throw new Error('flat harus berupa object.');
  for(const key of ['paceSecPerKm','avgHeartRateBpm','sampleDistanceKm','sampleCount']){
   if(p.flat[key]!=null&&(!finite(p.flat[key])||p.flat[key]<0))throw new Error('flat.'+key+' tidak valid.');
  }
 }
 for(const [key,label] of [['climbingBands','climbingBands'],['downhillBands','downhillBands']]){
  if(p[key]!=null&&!Array.isArray(p[key]))throw new Error(label+' harus berupa array.');
  (p[key]||[]).forEach((b,i)=>validateBand(b,label+' #'+(i+1)));
 }
 if(p.fatigueFactors!=null){
  if(!Array.isArray(p.fatigueFactors))throw new Error('fatigueFactors harus berupa array.');
  p.fatigueFactors.forEach((f,i)=>{
   if(!finite(f.afterHours)||f.afterHours<0||!finite(f.paceMultiplier)||f.paceMultiplier<0.8||f.paceMultiplier>3)
    throw new Error('fatigueFactors #'+(i+1)+' tidak valid.');
  });
 }
 if(p.prediction?.uncertaintyPct!=null&&(!finite(p.prediction.uncertaintyPct)||p.prediction.uncertaintyPct<0||p.prediction.uncertaintyPct>60))
  throw new Error('prediction.uncertaintyPct harus 0–60.');
 if(p.confidence?.level&&!['low','medium','high'].includes(p.confidence.level))throw new Error('confidence.level harus low, medium, atau high.');
 return p;
}
function el(tag,cls,text){
 const node=document.createElement(tag);
 if(cls)node.className=cls;
 if(text!=null)node.textContent=String(text);
 return node;
}
function addStat(parent,label,value,note){
 const card=el('div','performance-stat');
 card.append(el('small','',label),el('b','',value),el('span','',note||''));
 parent.append(card);
}
function saveSnapshot(old){
 const snap={
  importedAt:new Date().toISOString(),
  generatedAt:old.generatedAt||null,
  period:old.period||{},
  summary:old.summary||{},
  confidence:old.confidence||{}
 };
 history.unshift(snap);history=history.slice(0,12);
 save(HISTORY_KEY,history);
}
function renderProfile(){
 const summary=$('performanceSummary'),bands=$('performanceBands'),hist=$('performanceHistory');
 summary.innerHTML='';bands.innerHTML='';hist.innerHTML='';
 const badge=$('performanceBadge'),backup=$('exportPerformance'),clear=$('clearPerformance');
 if(!profile){
  badge.textContent='Belum ada profil';backup.disabled=true;clear.disabled=true;
  summary.append(el('div','performance-empty','Belum ada profil performa yang diimpor.'));
  return;
 }
 badge.textContent='Profil aktif';
 backup.disabled=false;clear.disabled=false;
 const s=profile.summary||{},period=profile.period||{};
 const meta=el('div','performance-meta');
 meta.textContent='Periode '+safeText(period.startDate)+' s/d '+safeText(period.endDate)+' · '+safeText(s.activityCount??period.activityCount,0)+' aktivitas · Diperbarui '+new Date(profile.generatedAt||Date.now()).toLocaleDateString('id-ID');
 summary.append(meta);
 addStat(summary,'TOTAL DISTANCE',fmt(s.distanceKm)+' km','Akumulasi aktivitas terpilih');
 addStat(summary,'ELEVATION GAIN','+'+fmt(s.elevationGainM,0)+' m','Total tanjakan');
 addStat(summary,'MOVING TIME',fmt(s.movingHours)+' jam','Total durasi bergerak');
 addStat(summary,'AVERAGE HR',finite(s.avgHeartRateBpm)?Math.round(s.avgHeartRateBpm)+' bpm':'—','Rata-rata profil');
 addStat(summary,'MAX HR OBSERVED',finite(s.maxHeartRateBpm)?Math.round(s.maxHeartRateBpm)+' bpm':'—','Maksimum dari sampel latihan');
 addStat(summary,'LONGEST ACTIVITY',finite(s.longestDistanceKm)?fmt(s.longestDistanceKm)+' km':'—','Jarak aktivitas terpanjang');
 const flat=profile.flat||{};
 const bandsTitle=el('div','performance-subhead','Performa berdasarkan grade');
 bands.append(bandsTitle);
 const bandGrid=el('div','performance-band-grid');
 if(finite(flat.paceSecPerKm)){
  const c=el('div','performance-band');c.append(el('small','','Flat / rolling'),el('b','',fmtPace(flat.paceSecPerKm)),el('span','','Sample '+fmt(flat.sampleDistanceKm||0)+' km'));bandGrid.append(c);
 }
 (profile.climbingBands||[]).forEach(b=>{
  const c=el('div','performance-band');
  const label='Uphill '+fmt(b.minGradePct,0)+'–'+(b.maxGradePct==null?'∞':fmt(b.maxGradePct,0))+'%';
  const val=finite(b.vamMPerHour)?fmt(b.vamMPerHour,0)+' m/jam':fmtPace(b.paceSecPerKm);
  c.append(el('small','',label),el('b','',val),el('span','','Sample '+fmt(b.sampleDistanceKm||0)+' km'));
  bandGrid.append(c);
 });
 (profile.downhillBands||[]).forEach(b=>{
  const c=el('div','performance-band');
  const label='Downhill '+fmt(b.minGradePct,0)+'–'+(b.maxGradePct==null?'∞':fmt(b.maxGradePct,0))+'%';
  c.append(el('small','',label),el('b','',fmtPace(b.paceSecPerKm)),el('span','','Sample '+fmt(b.sampleDistanceKm||0)+' km'));
  bandGrid.append(c);
 });
 if(!bandGrid.children.length)bandGrid.append(el('div','performance-empty','Belum ada data pace/grade yang cukup untuk ditampilkan.'));
 bands.append(bandGrid);
 const notes=[...(profile.confidence?.notes||[]),...(profile.prediction?.notes||[])];
 if(notes.length){const note=el('div','performance-notes');note.textContent='Catatan kualitas data: '+notes.join(' · ');bands.append(note)}
 hist.append(el('div','performance-subhead','Riwayat pembaruan'));
 if(!history.length)hist.append(el('div','performance-empty','Belum ada pembaruan profil sebelumnya.'));
 else history.slice(0,5).forEach((h,i)=>{
  const row=el('div','performance-history-row');
  const date=safeText(h.period?.endDate||h.generatedAt?.slice(0,10)||h.importedAt?.slice(0,10));
  const hs=h.summary||{};
  row.append(el('b','',date),el('span','',fmt(hs.distanceKm)+' km · +'+fmt(hs.elevationGainM,0)+' m · '+safeText(hs.activityCount,0)+' aktivitas'));
  hist.append(row);
 });
}
function matchBand(list,grade){
 if(!Array.isArray(list)||!finite(grade))return null;
 const exact=list.find(b=>grade>=b.minGradePct&&(b.maxGradePct==null||grade<b.maxGradePct));
 if(exact)return exact;
 return null;
}
function fatigueMultiplier(elapsedHours){
 const factors=(profile.fatigueFactors||[]).filter(x=>finite(x.afterHours)&&finite(x.paceMultiplier)).sort((a,b)=>a.afterHours-b.afterHours);
 if(!factors.length)return 1;
 let selected=factors[0].paceMultiplier;
 for(const f of factors){if(elapsedHours>=f.afterHours)selected=f.paceMultiplier}
 return selected;
}
function estimateRun(run,elapsedHours){
 const type=run.type,distance=run.distanceKm,gain=run.gainM,loss=run.lossM,grade=finite(run.avgGradePct)?Math.abs(run.avgGradePct):null;
 if(!finite(distance)||distance<0)return null;
 let seconds=null,method='',band=null;
 if(type==='uphill'){
  band=matchBand(profile.climbingBands,grade);
  if(band&&finite(band.vamMPerHour)&&band.vamMPerHour>0&&finite(gain)&&gain>0){
   seconds=gain/band.vamMPerHour*3600;method='VAM'; 
  }else if(band&&finite(band.paceSecPerKm)&&band.paceSecPerKm>0){
   seconds=distance*band.paceSecPerKm;method='pace uphill';
  }
 }else if(type==='downhill'){
  band=matchBand(profile.downhillBands,grade);
  if(band&&finite(band.paceSecPerKm)&&band.paceSecPerKm>0){seconds=distance*band.paceSecPerKm;method='pace downhill'}
 }else if(type==='flat'){
  const pace=profile.flat?.paceSecPerKm;
  if(finite(pace)&&pace>0){seconds=distance*pace;method='flat pace'}
 }
 if(!finite(seconds)||seconds<0)return null;
 const fatigue=fatigueMultiplier(elapsedHours);
 return {seconds:seconds*fatigue,baseSeconds:seconds,method,band,fatigue,run};
}
function renderPlanner(){
 const status=$('plannerStatus'),forecast=$('plannerForecast'),segments=$('plannerSegments'),badge=$('plannerBadge');
 forecast.innerHTML='';segments.innerHTML='';
 const state=window.GPXExplorerState?window.GPXExplorerState():null;
 if(!profile){
  badge.textContent='Menunggu profil';status.textContent='Impor Basic Performance Profile JSON terlebih dahulu. Setelah itu pilih GPX untuk membuat prediksi personal.';return;
 }
 if(!state?.hasRoute||!state.runs?.length){
  badge.textContent='Menunggu GPX';status.textContent='Profil performa sudah tersedia. Upload dan pilih GPX untuk menghitung prediksi finish.';return;
 }
 const stopInput=$('plannerStopMin'),stopMin=Math.max(0,Math.min(1440,Number(stopInput.value)||0));
 const estimates=[];let elapsed=0,covered=0,unknown=0,totalKm=0;
 for(const run of state.runs){
  totalKm+=finite(run.distanceKm)?run.distanceKm:0;
  const estimate=estimateRun(run,elapsed/3600);
  if(estimate){estimates.push(estimate);covered+=run.distanceKm;elapsed+=estimate.seconds}
  else unknown+=finite(run.distanceKm)?run.distanceKm:0;
 }
 const coverage=totalKm>0?covered/totalKm*100:0;
 const coverageNote='Cakupan rute yang berhasil dimodelkan: '+fmt(coverage,0)+'% ('+fmt(covered,2)+' dari '+fmt(totalKm,2)+' km).';
 const enough=coverage>=85&&estimates.length>0;
 const uncertainty=finite(profile.prediction?.uncertaintyPct)?profile.prediction.uncertaintyPct:(profile.confidence?.level==='high'?12:profile.confidence?.level==='medium'?18:25);
 const stopS=stopMin*60,base=elapsed+stopS;
 const optimistic=elapsed*(1-uncertainty/100)+stopS;
 const conservative=elapsed*(1+uncertainty/100)+stopS;
 const summary=el('div','planner-summary');
 if(enough){
  summary.append(
   el('small','','ESTIMATED FINISH'),
   el('b','planner-main-time',fmtTime(base)),
   el('span','',fmtTime(optimistic)+' – '+fmtTime(conservative)+' · rentang estimasi')
  );
 }else{
  summary.append(el('small','','PREDIKSI BELUM LENGKAP'),el('b','planner-main-time',fmt(coverage,0)+'% rute'),el('span','','Data performa belum mencakup minimal 85% panjang rute. Lengkapi profil atau data latihan untuk estimasi finish.'));
 }
 forecast.append(summary);
 const cards=el('div','performance-summary');
 addStat(cards,'RUTE',state.routeName||'GPX aktif',fmt(totalKm,2)+' km');
 addStat(cards,'MODELED TIME',fmtTime(elapsed),'Waktu bergerak sebelum berhenti');
 addStat(cards,'STOP TIME',fmtTime(stopS),'Tambahan waktu berhenti');
 addStat(cards,'UNCERTAINTY','±'+fmt(uncertainty,0)+'%','Berdasarkan profil performa');
 forecast.append(cards);
 status.textContent=coverageNote+(unknown>0?' Segmen tanpa data performa: '+fmt(unknown,2)+' km.':' Semua segmen memiliki model.')+(profile.confidence?.level?' Confidence profil: '+profile.confidence.level+'.':'');
 badge.textContent=enough?'Prediksi tersedia':'Perlu data tambahan';
 const title=el('div','performance-subhead','Segmen rute dan estimasi');
 segments.append(title);
 const table=document.createElement('table');table.className='planner-table';
 const thead=document.createElement('thead'),trh=document.createElement('tr');
 ['KM','Medan','Grade','Jarak','Gain','Estimasi'].forEach(x=>trh.append(el('th','',x)));
 thead.append(trh);table.append(thead);
 const tbody=document.createElement('tbody');
 state.runs.forEach(run=>{
  const est=estimates.find(x=>x.run===run);
  const tr=document.createElement('tr');
  const type=run.type==='uphill'?'Tanjakan':run.type==='downhill'?'Turunan':run.type==='flat'?'Datar':'N/A';
  const vals=[
   fmt(run.startKm,2)+'–'+fmt(run.endKm,2),
   type,
   finite(run.avgGradePct)?(run.avgGradePct>0?'+':'')+fmt(run.avgGradePct,1)+'%':'—',
   fmt(run.distanceKm,2)+' km',
   run.type==='uphill'?'+'+fmt(run.gainM,0)+' m':run.type==='downhill'?'−'+fmt(run.lossM,0)+' m':'—',
   est?fmtTime(est.seconds):'N/A'
  ];
  vals.forEach((v,i)=>tr.append(el(i===5?'td':'td','',v)));
  if(run.type==='uphill'&&!est)tr.className='planner-unmodeled';
  tbody.append(tr);
 });
 table.append(tbody);segments.append(table);
 const climbs=state.runs.filter(r=>r.type==='uphill'&&finite(r.gainM)&&r.gainM>0).sort((a,b)=>b.gainM-a.gainM).slice(0,3);
 const hard=el('div','planner-hardest');
 hard.append(el('div','performance-subhead','Tiga tanjakan dengan gain terbesar'));
 if(!climbs.length)hard.append(el('div','performance-empty','Tidak ditemukan segmen tanjakan dalam analisis rute.'));
 else climbs.forEach((r,i)=>{
  const row=el('div','planner-hard-row');
  row.append(el('b','',String(i+1)+'. KM '+fmt(r.startKm,2)+'–'+fmt(r.endKm,2)),el('span','', '+'+fmt(r.gainM,0)+' m · '+fmt(r.distanceKm,2)+' km · grade '+(finite(r.avgGradePct)?fmt(r.avgGradePct,1)+'%':'—')));
  hard.append(row);
 });
 segments.append(hard);
 if(!enough&&unknown>0)segments.append(el('div','performance-notes','Bagian rute yang tidak memiliki pasangan data performa tidak dimasukkan ke estimasi waktu finish. Jangan gunakan estimasi parsial sebagai target race.'));
}
function handleImport(event){
 const file=event.target.files?.[0];if(!file)return;
 const input=event.target;
 file.text().then(raw=>{
  const parsed=validateProfile(JSON.parse(raw));
  if(profile)saveSnapshot(profile);
  profile=parsed;
  if(!save(PROFILE_KEY,profile))throw new Error('Profil baru gagal disimpan.');
  renderProfile();renderPlanner();
  setStatus('Basic Performance Profile berhasil diimpor. '+safeText(parsed.summary.activityCount??parsed.period.activityCount,0)+' aktivitas · periode '+safeText(parsed.period.startDate)+' sampai '+safeText(parsed.period.endDate)+'.');
 }).catch(e=>setStatus('Gagal mengimpor profil: '+(e.message||e),true)).finally(()=>{input.value=''});
}
function exportProfile(){
 if(!profile)return;
 const blob=new Blob([JSON.stringify(profile,null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='gpx-basic-performance-profile.json';a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function clearProfile(){
 if(!profile)return;
 if(!confirm('Hapus Basic Performance Profile dan seluruh riwayat pembaruannya dari browser ini?'))return;
 profile=null;history=[];localStorage.removeItem(PROFILE_KEY);localStorage.removeItem(HISTORY_KEY);
 renderProfile();renderPlanner();setStatus('Basic Performance Profile dan riwayatnya sudah dihapus.');
}
function init(){
 if(!$('performanceFile'))return;
 $('performanceFile').addEventListener('change',handleImport);
 $('exportPerformance').addEventListener('click',exportProfile);
 $('clearPerformance').addEventListener('click',clearProfile);
 $('refreshPlanner').addEventListener('click',renderPlanner);
 $('plannerStopMin').addEventListener('input',renderPlanner);
 window.addEventListener('gpx-route-change',renderPlanner);
 renderProfile();renderPlanner();
 if(profile)setStatus('Basic Performance Profile sudah dimuat dari penyimpanan lokal.');
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
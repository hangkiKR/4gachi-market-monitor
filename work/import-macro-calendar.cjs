const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source=JSON.parse(fs.readFileSync(path.join(__dirname,'macro-calendar-seed.json'),'utf8'));
function parts(epoch,zone){return Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(epoch)).map(p=>[p.type,p.value]));}
function toKst(e){
 if(!e.time_local)return {...e,date_kst:null,time_kst:null};
 const target=Date.parse(e.date_local+'T'+e.time_local+':00Z');let epoch=target;
 for(let i=0;i<3;i++){const p=parts(epoch,e.timezone),represented=Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`);epoch+=target-represented;}
 const p=parts(epoch,'Asia/Seoul');return {...e,date_kst:`${p.year}-${p.month}-${p.day}`,time_kst:`${p.hour}:${p.minute}`,timestamp:new Date(epoch).toISOString()};
}
const seen=new Set();
const events=source.events.map(e=>{assert(!seen.has(e.id));seen.add(e.id);assert(['KR','US','JP','ECB'].includes(e.region));assert(/^\d{4}-\d{2}-\d{2}$/.test(e.date_local));assert(e.confirmed&&e.source_url.startsWith('https://'));return toKst(e);});
const result={checked_at:source.checked_at,window:{from:source.window_start,to:source.window_end},events,coverage_notes:['공식 발표기관에서 확인된 주요 일정만 표시합니다. 일정은 변경될 수 있습니다.','시각 미확인 일정은 발표국 현지 날짜로 표시합니다. 한국은행·일본은행 금리 결정 시각은 고정하지 않습니다.','일본 GDP 다음 발표는 11월 16일로 현재 제공 범위 밖입니다.'],whisper_status:'not_connected'};
const target=path.join(__dirname,'runtime-market-bot/report-data/macro-calendar-latest.json');fs.writeFileSync(target+'.tmp',JSON.stringify(result));fs.renameSync(target+'.tmp',target);
console.log(JSON.stringify({events:events.length,window:result.window}));

const fs=require('node:fs'),path=require('node:path');
const data=path.resolve(__dirname,'runtime-market-bot/report-data');
const site=path.resolve(__dirname,'../site');
const read=name=>{try{return JSON.parse(fs.readFileSync(path.join(data,name),'utf8'))}catch{return null}};
const highs=read('highs-latest.json'),market=read('latest-market.json'),report=read('report-latest.json'),earnings=read('earnings-latest.json');
if(!highs||!market||!report)throw Error('Required report snapshot missing; published data preserved');
if(highs.highs.length!==highs.summary.highs||highs.highs.some(r=>r.market_code==='HK'))throw Error('Invalid highs snapshot');
highs.pullbacks=Array.isArray(highs.pullbacks)?highs.pullbacks:[];
highs.summary.pullbacks=Number.isFinite(highs.summary.pullbacks)?highs.summary.pullbacks:highs.pullbacks.length;
highs.meta=highs.meta||{};
highs.meta.pullback_unverified_count=highs.pullbacks.filter(r=>!Number.isInteger(r.correction_sessions)).length;
highs.pullbacks=highs.pullbacks.filter(r=>r.market_code!=='HK'&&(r.market_code!=='KR'||r.market_cap_krw>=2e11)&&Number.isInteger(r.correction_sessions)&&r.correction_sessions>=1&&r.correction_sessions<=5&&Number(r.correction_pct)<0);
highs.summary.pullbacks=highs.pullbacks.length;
for(const [code,m] of Object.entries(highs.markets||{}))m.pullbacks=highs.pullbacks.filter(r=>r.market_code===code).length;
highs.meta.pullback_rule=highs.meta.pullback_rule||'최근 52주 신고가 이후 1~5거래일 이내이며 현재 종가가 해당 고점 아래인 종목';
// A stale section must remain dated and visible, without blocking independently
// verified updates to other sections. Never rewrite its observation timestamp.
const marketAge=Date.now()-Date.parse(market.collected_at);
const marketStale=!Number.isFinite(marketAge)||marketAge>36*3600000;
const reports=fs.readdirSync(data).filter(n=>/^report-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().reverse().slice(0,30).map(read).filter(Boolean);
if(!reports.some(r=>r.created_at===report.created_at))reports.unshift(report);
const snapshot={generated_at:new Date().toISOString(),highs,market,korea:read('korea-latest.json'),report,reports:reports.slice(0,30),earnings};
snapshot.market_views=read('dashboard-markets-latest.json');
snapshot.korea_funding=read('korea-funding-latest.json');
snapshot.calendar=read('macro-calendar-latest.json');
const finviz=read('finviz-maps-latest.json');
if(snapshot.market_views&&finviz?.maps)snapshot.market_views.maps={...snapshot.market_views.maps,...finviz.maps};
const attempt=read('highs-attempt.json');
snapshot.warnings=[];
snapshot.refresh_status=read('automated-refresh-status.json');
const sectionLabels={market:'주요 자산·시황',maps:'한국 지수·수급',finviz:'미국 맵',earnings:'어닝',korea:'한국 종목 수급',funding:'예탁금·신용융자',highs_US:'미국 신고가',highs_CN:'중국 신고가',highs_TW:'대만 신고가',highs_KR:'한국 신고가',highs_JP:'일본 신고가'};
for(const [key,entry] of Object.entries(snapshot.refresh_status?.sections||{})){
 if(entry.state==='failed'||entry.state==='partial')snapshot.warnings.push((sectionLabels[key]||key)+' '+(entry.state==='failed'?'갱신 실패':'일부 조회 미완료')+' — 각 자료의 기준일을 확인하세요.');
}
if(marketStale)snapshot.warnings.push('미국 시황·주요 자산 갱신 지연 — 마지막 검증 자료를 표시합니다. 수집 시각: '+(market.collected_at||'확인 불가'));
for(const [code,m] of Object.entries(highs.markets||{})){
 const age=Date.now()-Date.parse(m.collected_at||highs.collected_at);
 if(!Number.isFinite(age)||age>36*3600000)snapshot.warnings.push((m.name||code)+' 신고가 갱신 지연 — 자료 기준일 '+(m.as_of||'확인 불가'));
}
if(attempt&&Date.parse(attempt.collected_at)>Date.parse(highs.collected_at)){
 const incomplete=Object.values(attempt.markets||{}).filter(m=>m.coverage_pct<88);
 snapshot.warnings.push('신고가 갱신 지연: '+(incomplete.map(m=>`${m.name} 최신 일봉 조회율 ${m.coverage_pct}%`).join(', ')||'최신 수집 검증 미완료')+' — 마지막 검증 자료를 표시합니다. 신고가 수집 시각: '+new Date(highs.collected_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' KST.');
}
const text=JSON.stringify(snapshot);
if(/\d{7,}:[A-Za-z0-9_-]{30,}/.test(text)||text.includes('access_token'))throw Error('Unexpected secret in report data');
fs.writeFileSync(path.join(site,'snapshot.json'),text);
console.log(JSON.stringify({highs:highs.highs.length,market_collected_at:market.collected_at,korea_as_of:snapshot.korea?.as_of}));


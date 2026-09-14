const fs=require('node:fs'),path=require('node:path');
const data='C:/Users/an937/market-bot/report-data';
const site=path.resolve(__dirname,'../site');
const read=name=>{try{return JSON.parse(fs.readFileSync(path.join(data,name),'utf8'))}catch{return null}};
const highs=read('highs-latest.json'),market=read('latest-market.json'),report=read('report-latest.json'),earnings=read('earnings-latest.json');
if(!highs||!market||!report)throw Error('Required report snapshot missing; published data preserved');
if(highs.highs.length!==highs.summary.highs||highs.highs.some(r=>r.market_code==='TW'))throw Error('Invalid highs snapshot');
highs.pullbacks=Array.isArray(highs.pullbacks)?highs.pullbacks:[];
highs.summary.pullbacks=Number.isFinite(highs.summary.pullbacks)?highs.summary.pullbacks:highs.pullbacks.length;
highs.meta=highs.meta||{};
highs.meta.pullback_rule=highs.meta.pullback_rule||'최근 52주 신고가 이후 1~5거래일 이내이며 현재 종가가 해당 고점 아래인 종목';
if(Date.now()-Date.parse(market.collected_at)>36*3600000)throw Error('Market snapshot stale; publication requires review');
const reports=fs.readdirSync(data).filter(n=>/^report-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().reverse().slice(0,30).map(read).filter(Boolean);
if(!reports.some(r=>r.created_at===report.created_at))reports.unshift(report);
const snapshot={generated_at:new Date().toISOString(),highs,market,korea:read('korea-latest.json'),report,reports:reports.slice(0,30),earnings};
snapshot.market_views=read('dashboard-markets-latest.json');
const finviz=read('finviz-maps-latest.json');
if(snapshot.market_views&&finviz?.maps)snapshot.market_views.maps={...snapshot.market_views.maps,...finviz.maps};
const attempt=read('highs-attempt.json');
snapshot.warnings=[];
if(attempt&&Date.parse(attempt.collected_at)>Date.parse(highs.collected_at)){
 const incomplete=Object.values(attempt.markets||{}).filter(m=>m.coverage_pct<88);
 snapshot.warnings.push('신고가 갱신 지연: '+(incomplete.map(m=>`${m.name} 최신 일봉 조회율 ${m.coverage_pct}%`).join(', ')||'최신 수집 검증 미완료')+' — 마지막 검증 자료를 표시합니다. 신고가 수집 시각: '+new Date(highs.collected_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' KST.');
}
const text=JSON.stringify(snapshot);
if(/\d{7,}:[A-Za-z0-9_-]{30,}/.test(text)||text.includes('access_token'))throw Error('Unexpected secret in report data');
fs.writeFileSync(path.join(site,'snapshot.json'),text);
console.log(JSON.stringify({highs:highs.highs.length,market_collected_at:market.collected_at,korea_as_of:snapshot.korea?.as_of}));


import {sendImages} from './images.mjs';
import {scan} from './highs.mjs';
import {kis} from './kis.mjs';
import {day,read,save,num,sign,telegram,config} from './core.mjs';

const iso=s=>s?.replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3');
export function strength(rows,asOf){
  const cutoff=day(new Date(Date.parse(asOf)-365*86400000),'UTC');
  const observations=rows.filter(r=>r.date>=cutoff&&r.date<=asOf&&r.turnover>0&&Number.isFinite(r.private_krw)).sort((a,b)=>a.date.localeCompare(b.date));
  const last=observations.at(-1),past=observations.slice(0,-1);
  if(!last)return {status:'수급 미수집',percentile:null};
  const value=last.private_krw/last.turnover*100;
  const enough=past.length>=200&&Date.parse(last.date)-Date.parse(past[0].date)>=300*86400000;
  const percentile=enough&&last.date===asOf?100*past.reduce((n,r)=>{const v=r.private_krw/r.turnover*100;return n+(v<value?1:v===value?.5:0)},0)/past.length:null;
  const sum=n=>observations.slice(-n).reduce((v,r)=>v+r.private_krw,0);
  return {...last,strength_pct:value,percentile,history_count:past.length,history_start:past[0]?.date,private_5d:sum(5),private_20d:sum(20),status:last.date!==asOf?'기준일 불일치':enough?'장 마감 후 조회 · 잠정/정정 가능':'1년 비교 이력 부족'};
}
export async function flows(symbol,asOf){
  let end=asOf.replaceAll('-',''),all=new Map(),cutoff=Date.parse(asOf)-366*86400000;
  const stored=read('flow-'+symbol+'.json',{});
  if(stored.as_of===asOf&&Date.now()-Date.parse(stored.collected_at)<600000)return stored.rows;
  for(let page=0;page<15;page++){
    const j=await kis('/uapi/domestic-stock/v1/quotations/investor-trade-by-stock-daily','FHPTJ04160001',{FID_COND_MRKT_DIV_CODE:'J',FID_INPUT_ISCD:symbol,FID_INPUT_DATE_1:end,FID_ORG_ADJ_PRC:'',FID_ETC_CLS_CODE:''});
    const raw=j.output2||[];if(!raw.length)break;
    for(const r of raw){const date=iso(r.stck_bsop_date);if(!date)continue;const amount=k=>r[k]===''||r[k]==null?null:Number(r[k])*1e6;all.set(date,{date,turnover:Number(r.acml_tr_pbmn),private_krw:amount('pe_fund_ntby_tr_pbmn'),foreign_krw:amount('frgn_ntby_tr_pbmn'),institution_krw:amount('orgn_ntby_tr_pbmn'),individual_krw:amount('prsn_ntby_tr_pbmn')});}
    const earliest=[...all.keys()].sort()[0];if(Date.parse(earliest)<=cutoff)break;
    const next=day(new Date(Date.parse(earliest)-86400000),'UTC').replaceAll('-','');if(next>=end)break;end=next;
  }
  const rows=[...all.values()].sort((a,b)=>a.date.localeCompare(b.date));save('flow-'+symbol+'.json',{as_of:asOf,collected_at:new Date().toISOString(),rows});return rows;
}
export async function collectKorea({refresh=true}={}){
  const h=await scan({market:'KR',refresh});const rows=[];
  for(const stock of h.highs){let flow;try{flow=strength(await flows(stock.symbol,stock.as_of),stock.as_of)}catch(e){flow={percentile:null,status:'수급 조회 실패',error:e.message}}rows.push({...stock,flow});}
  rows.sort((a,b)=>(b.flow.percentile??-1)-(a.flow.percentile??-1)||(b.flow.strength_pct??-Infinity)-(a.flow.strength_pct??-Infinity)||b.market_cap_krw-a.market_cap_krw);
  const result={collected_at:new Date().toISOString(),as_of:h.markets.KR.as_of,market:h.markets.KR,rows,method:'종가 기준 52주 신고가, 시총 2000억원 이상. 사모 순매수금액/당일 거래대금의 최근 365일 내 과거 관측치 대비 백분위(동점 중간순위), 최소 200개 과거 관측 및 300일 구간 필요. 백분위 내림차순. 사모는 기관 합계의 하위 항목.',sources:['KIS 종목별 투자자매매동향(일별), 금액 백만원→원','Yahoo Finance 종가','KIS 현재 시가총액'],provisional:true};
  save('korea-latest.json',result);save('korea-'+day()+'.json',result);return result;
}
export function koreaReport(d){const lines=[`한국 52주 신고가 · ${d.as_of} | 15:40 모니터`,`시총 2000억원 이상 ${d.rows.length}종목 · 조회율 ${d.market.coverage_pct}%`,'사모 수급 강도순 · 백분위가 높을수록 최근 1년 대비 강함',''];
  for(const [i,r] of d.rows.slice(0,8).entries()){const f=r.flow;lines.push(`${i+1}. ${r.name}(${r.symbol}) · 시총 ${num(r.market_cap_krw/1e8,0)}억`,`사모 ${sign(f.private_krw==null?null:f.private_krw/1e8,1)}억 · 강도 ${num(f.percentile,1)}백분위`,`외국인 ${sign(f.foreign_krw==null?null:f.foreign_krw/1e8,1)}억 / 기관 ${sign(f.institution_krw==null?null:f.institution_krw/1e8,1)}억`,`사모 5일 ${sign(f.private_5d==null?null:f.private_5d/1e8,1)}억 / 20일 ${sign(f.private_20d==null?null:f.private_20d/1e8,1)}억 · ${f.status}`,'');}
  if(!d.rows.length)lines.push('해당 기준에 부합하는 종목이 없습니다.');
  lines.push('강도 = 사모 순매수/당일 거래대금. 과거 365일 중 최소 200개 관측 비교. 기관과 사모는 합산하지 않습니다.','수급은 잠정·정정 가능. 수급 기준일이 다르면 순위 해석에 주의하세요.','전체 종목·출처·자료 기준일은 대시보드에서 확인하세요.','https://global-highs-tracker-copy.hangkicoin.chatgpt.site');return lines.join('\n');}
export async function sendKorea(d,{daily=false}={}){return sendImages('korea',{daily});}
if(process.argv.includes('--korea'))collectKorea().then(async d=>{console.log(JSON.stringify({count:d.rows.length,as_of:d.as_of,ranked:d.rows.filter(r=>r.flow.percentile!==null).length}));if(process.argv.includes('--send'))console.log(await sendKorea(d,{daily:process.argv.includes('--daily')}))}).catch(e=>{console.error(e.message);process.exitCode=1});

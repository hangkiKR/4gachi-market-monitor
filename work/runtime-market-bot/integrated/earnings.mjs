import {day,mapLimit,read,request,save} from './core.mjs';

const DATE_SPAN_BEFORE=3, DATE_SPAN_AFTER=42;
const yahooCalendar='https://finance.yahoo.com/calendar/earnings';
const nasdaqCalendar='https://api.nasdaq.com/api/calendar/earnings';

const norm=s=>String(s??'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const text=s=>String(s??'').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g,' ').trim();
function number(s){
  const v=String(s??'').trim().replace(/[$,%\s,]/g,'');
  if(!v||v==='-'||v==='N/A'||v==='NA')return null;
  const m=v.match(/^\(([-+]?\d*\.?\d+)\)$/);
  const n=Number(m?'-'+m[1]:v);return Number.isFinite(n)?n:null;
}
function money(s){
  const v=String(s??'').trim().replace(/[$,\s]/g,'');
  if(!v||v==='-'||v==='N/A')return null;
  const m=v.match(/^([\d.]+)([TtBbMmKk])?$/);if(!m)return number(s);
  const mult={T:1e12,B:1e9,M:1e6,K:1e3}[String(m[2]||'').toUpperCase()]||1;
  const n=Number(m[1])*mult;return Number.isFinite(n)?n:null;
}
function offsetDate(base,n){const d=new Date(base+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
function session(v){const s=String(v||'').toLowerCase();return s.includes('pre-market')||s.includes('before market')?'BMO':s.includes('after-hours')||s.includes('after market')?'AMC':s.includes('during market')?'TAS':'TNS'}

function universes(){
  const maps=read('finviz-maps-latest.json')?.maps||{};
  const sp=new Map((maps.SP500?.rows||[]).map(r=>[norm(r.symbol),r]));
  const ru=new Map((maps.RUSSELL2000?.rows||[]).map(r=>[norm(r.symbol),r]));
  return {SP500:sp,RUSSELL2000:ru};
}

async function collectNasdaq(dates,uni){
  const results=await mapLimit(dates,4,async date=>{
    const u=nasdaqCalendar+'?date='+date;
    const j=await (await request(u,{headers:{'User-Agent':'Mozilla/5.0','Accept':'application/json, text/plain, */*','Origin':'https://www.nasdaq.com'}})).json();
    return {date,url:u,rows:Array.isArray(j.data?.rows)?j.data.rows:[]};
  });
  const rows=[];
  if(results.every(result=>result?.error))throw Error('Nasdaq_all_dates_failed');
  for(const result of results){
    if(result?.error)continue;
    for(const r of result.rows){
      const symbol=String(r.symbol||'').trim();if(!symbol)continue;
      const key=norm(symbol),index=uni.SP500.has(key)?'SP500':uni.RUSSELL2000.has(key)?'RUSSELL2000':null;if(!index)continue;
      const member=uni[index].get(key);
      rows.push({
        symbol,name:text(r.name)||member?.name||symbol,index,date:result.date,
        event_name:null,event_time:session(r.time),fiscal_period:text(r.fiscalQuarterEnding),
        eps_estimate:number(r.epsForecast),eps_actual:null,surprise_pct:null,
        estimate_count:number(r.noOfEsts),market_cap_usd:money(r.marketCap),
        last_year_eps:number(r.lastYearEPS),last_year_report_date:text(r.lastYearRptDt),
        revenue_estimate:null,revenue_actual:null,
        yahoo_url:`${yahooCalendar}?day=${result.date}`,
        source:'Nasdaq Earnings Calendar API (공개 일정·EPS 컨센서스)'
      });
    }
  }
  const seen=new Set();return rows.filter(r=>{const k=r.index+'|'+r.symbol+'|'+r.date;if(seen.has(k))return false;seen.add(k);return true});
}

async function collectYahooEvents(dates,uni){
  const start=Date.parse(dates[0]+'T00:00:00Z'),end=Date.parse(offsetDate(dates.at(-1),1)+'T00:00:00Z');
  const u='https://query1.finance.yahoo.com/ws/screeners/v1/finance/calendar-events?'+new URLSearchParams({startDate:String(start),endDate:String(end),modules:'earnings',lang:'en-US',region:'US',countPerDay:'100'});
  const j=await(await request(u,{headers:{'User-Agent':'Mozilla/5.0','Accept':'application/json'}})).json();
  const rows=[];
  for(const group of j.finance?.result?.earnings||[])for(const r of group.records||[]){
    const symbol=String(r.ticker||'').trim(),key=norm(symbol),index=uni.SP500.has(key)?'SP500':uni.RUSSELL2000.has(key)?'RUSSELL2000':null;if(!index)continue;
    const date=String(group.timestampString||'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(date))continue;
    const member=uni[index].get(key);
    rows.push({symbol,name:text(r.companyShortName)||member?.name||symbol,index,date,event_name:r.quarter&&r.fiscalYear?`${r.quarter} ${r.fiscalYear} Earnings Announcement`:null,event_time:r.startDateTimeType||'TNS',fiscal_period:r.quarter&&r.fiscalYear?`${r.quarter} ${r.fiscalYear}`:null,eps_estimate:Number.isFinite(r.epsEstimate)?r.epsEstimate:null,eps_actual:Number.isFinite(r.epsActual)?r.epsActual:null,surprise_pct:Number.isFinite(r.surprisePercent)?r.surprisePercent:null,estimate_count:null,market_cap_usd:null,last_year_eps:null,last_year_report_date:null,revenue_estimate:null,revenue_actual:null,yahoo_url:`${yahooCalendar}?day=${date}`,source:'Yahoo Finance calendar-events API'});
  }
  return rows;
}

function parseYahooTable(html,date,uni){
  const out=[];
  const actualDate=text(html.match(/Earnings On\s+[^<]*?([A-Z][a-z]{2}\s+\d{1,2})/)?.[1]||'');
  const bodyDate=actualDate?date:date;
  for(const match of html.matchAll(/<tr[^>]*data-testid="data-table-v2-row"[^>]*>([\s\S]*?)<\/tr>/g)){
    const row=match[1], cell=name=>text(row.match(new RegExp(`<td[^>]*data-testid-cell="${name}"[^>]*>([\\s\\S]*?)<\\/td>`))?.[1]||'');
    const sym=row.match(/data-testid-cell="ticker"[\s\S]*?title="([A-Z0-9.\-]+)"/)?.[1]||cell('ticker');
    const key=norm(sym),index=uni.SP500.has(key)?'SP500':uni.RUSSELL2000.has(key)?'RUSSELL2000':null;if(!index)continue;
    const timeCell=row.match(/data-testid-cell="startdatetimetype"[\s\S]*?<span[^>]*title="([^"]+)"/i)?.[1]||cell('startdatetimetype');
    const surprise=number(cell('epssurprisepct'));
    out.push({symbol:sym,name:cell('companyshortname')||uni[index].get(key)?.name||sym,index,date:bodyDate,event_name:cell('eventname')||null,event_time:timeCell==='AMC'||timeCell==='BMO'||timeCell==='TAS'||timeCell==='TNS'?timeCell:session(timeCell),eps_estimate:number(cell('epsestimate')),eps_actual:number(cell('epsactual')),surprise_pct:surprise,market_cap_usd:money(cell('intradaymarketcap')),yahoo_url:`${yahooCalendar}?day=${date}`,source:'Yahoo Finance earnings calendar'});
  }
  return out;
}

export async function collectEarnings(){
  const today=day(),dates=Array.from({length:DATE_SPAN_BEFORE+DATE_SPAN_AFTER+1},(_,i)=>offsetDate(today,i-DATE_SPAN_BEFORE)),uni=universes();
  if(!uni.SP500.size&&!uni.RUSSELL2000.size)throw Error('Finviz_universes_missing');
  const failures=[];
  let rows=[];
  try{rows=await collectNasdaq(dates,uni)}catch(e){failures.push('Yahoo/Nasdaq 공개 earnings calendar: '+e.message)}
  try{
    const yahooEvents=await collectYahooEvents(dates,uni),by=new Map(rows.map(r=>[r.index+'|'+r.symbol+'|'+r.date,r]));
    for(const e of yahooEvents){const key=e.index+'|'+e.symbol+'|'+e.date,old=by.get(key);if(old){for(const k of ['event_name','event_time','fiscal_period','eps_estimate','eps_actual','surprise_pct'])if(e[k]!==null&&e[k]!==undefined)old[k]=e[k];old.source=e.source;}else{rows.push(e);by.set(key,e);}}
  }catch(e){failures.push('Yahoo calendar-events 보강: '+e.message)}
  try{
    const u=yahooCalendar+'?day='+today,html=await(await request(u,{headers:{'User-Agent':'Mozilla/5.0','Accept-Language':'en-US,en;q=0.9'}})).text();
    const enrich=parseYahooTable(html,today,uni),by=new Map(enrich.map(r=>[r.index+'|'+r.symbol+'|'+r.date,r]));
    rows=rows.map(r=>{const e=by.get(r.index+'|'+r.symbol+'|'+r.date);return e?{...r,...Object.fromEntries(Object.entries(e).filter(([,v])=>v!==null&&v!==''))}:r});
  }catch(e){failures.push('Yahoo 실적값 보강: '+e.message)}
  rows.sort((a,b)=>a.date.localeCompare(b.date)||a.index.localeCompare(b.index)||(b.market_cap_usd||0)-(a.market_cap_usd||0));
  const summary={};for(const index of ['SP500','RUSSELL2000']){const rs=rows.filter(r=>r.index===index);summary[index]={total:rs.length,upcoming:rs.filter(r=>r.date>=today&&!Number.isFinite(r.eps_actual)).length,reported:rs.filter(r=>Number.isFinite(r.eps_actual)).length,with_eps_consensus:rs.filter(r=>Number.isFinite(r.eps_estimate)).length};}
  if(!rows.length&&failures.length)throw Error('Earnings unavailable; previous snapshot preserved');
  const result={collected_at:new Date().toISOString(),as_of:today,source:'Nasdaq 공개 어닝 캘린더 + Yahoo Finance 현재일 보강',source_url:yahooCalendar,source_urls:{yahoo:yahooCalendar,nasdaq:nasdaqCalendar},window:{from:dates[0],to:dates.at(-1)},universes:{SP500:uni.SP500.size,RUSSELL2000:uni.RUSSELL2000.size},summary,rows,failures,notes:['일정·EPS 컨센서스·시총은 Nasdaq 공개 어닝 캘린더, 현재일 실제 EPS·서프라이즈는 Yahoo 공개 캘린더가 제공할 때 보강합니다.','두 원본이 제공하지 않는 매출 컨센서스·실적은 null로 유지해 화면에 미제공으로 표시합니다.','S&P500·러셀2000 구성원은 같은 날 갱신된 Finviz 맵 구성종목과 교집합으로 필터링합니다.']};
  save('earnings-latest.json',result);return result;
}
if(process.argv.includes('--collect')){const d=await collectEarnings();console.log(JSON.stringify({as_of:d.as_of,rows:d.rows.length,summary:d.summary,failures:d.failures}));}

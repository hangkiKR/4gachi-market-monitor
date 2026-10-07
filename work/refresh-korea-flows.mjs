import {read,save,day} from './runtime-market-bot/integrated/core.mjs';
import {flows,strength} from './runtime-market-bot/integrated/korea.mjs';
export async function refreshKoreaFlows(){
 const h=read('highs-latest.json'),old=read('korea-latest.json',{});
 if(!h?.markets?.KR||h.markets.KR.coverage_pct<88||Date.now()-Date.parse(h.collected_at)>36*3600000)throw Error('Fresh verified Korea highs required');
 const rows=[];
 for(const stock of h.highs.filter(r=>r.market_code==='KR')){
  let flow;try{flow=strength(await flows(stock.symbol,stock.as_of),stock.as_of)}catch(e){flow={percentile:null,status:'수급 조회 실패',error:e.message}};
  rows.push({...stock,flow});
 }
 rows.sort((a,b)=>(b.flow.percentile??-1)-(a.flow.percentile??-1)||(b.flow.strength_pct??-Infinity)-(a.flow.strength_pct??-Infinity)||b.market_cap_krw-a.market_cap_krw);
 const result={...old,collected_at:new Date().toISOString(),as_of:h.markets.KR.as_of,market:h.markets.KR,rows,provisional:true};
 save('korea-latest.json',result);save('korea-'+day()+'.json',result);
 console.log(JSON.stringify({korea:rows.length,as_of:result.as_of,failures:rows.filter(r=>r.flow.error).length}));return result;
}
if(process.argv.includes('--run'))await refreshKoreaFlows();

import {kis} from './kis.mjs';
import {day,changes} from './core.mjs';
export function lastCompletedDate(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now).split(':');
 return day(new Date(now.getTime()-((Number(parts[0])*60+Number(parts[1])<930)?86400000:0)),'Asia/Seoul');
}
export async function indexCandles(code,target=lastCompletedDate()){
 let end=target,rows=[];
 for(let page=0;page<4;page++){
  const j=await kis('/uapi/domestic-stock/v1/quotations/inquire-daily-indexchartprice','FHKUP03500100',{FID_COND_MRKT_DIV_CODE:'U',FID_INPUT_ISCD:code,FID_INPUT_DATE_1:day(new Date(Date.parse(target)-400*86400000),'UTC').replaceAll('-',''),FID_INPUT_DATE_2:end.replaceAll('-',''),FID_PERIOD_DIV_CODE:'D'});
  const batch=(j.output2||[]).filter(r=>/^\d{8}$/.test(r.stck_bsop_date)).map(r=>({date:r.stck_bsop_date.replace(/(\d{4})(\d{2})(\d{2})/,'$1-$2-$3'),open:+r.bstp_nmix_oprc,high:+r.bstp_nmix_hgpr,low:+r.bstp_nmix_lwpr,value:+r.bstp_nmix_prpr,volume:+r.acml_vol})).filter(r=>r.date<=target&&r.value>0&&r.open>0&&r.high>=Math.max(r.open,r.value)&&r.low<=Math.min(r.open,r.value)&&r.low>0);
  if(!batch.length)break;rows.push(...batch);let earliest=batch.map(r=>r.date).sort()[0];end=day(new Date(Date.parse(earliest)-86400000),'UTC');
 }
 rows=[...new Map(rows.map(r=>[r.date,r])).values()].sort((a,b)=>a.date.localeCompare(b.date));
 if(rows.length<60)throw Error('Index_OHLC_history_incomplete');
 return {symbol:code,source:'KIS 업종기간별시세 · 실제 OHLC',currency:'KRW',rows,...changes(rows)};
}

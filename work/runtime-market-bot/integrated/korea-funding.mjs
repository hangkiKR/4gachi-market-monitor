import {kis} from './kis.mjs';
import {day,save,read} from './core.mjs';
import {pathToFileURL} from 'node:url';

export function normalize(row){
  const s=String(row.bsop_date||'');
  if(!/^\d{8}$/.test(s))throw Error('Invalid funding date');
  const date=`${s.slice(0,4)}-${s.slice(4,6)}-${s.slice(6,8)}`;
  if(new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)throw Error('Invalid funding date');
  const number=(value)=>{if(value==null||String(value).trim()==='')return null;const n=Number(String(value).replace(/,/g,''));return Number.isFinite(n)&&n>=0?n:null};
  return {date,deposits_eok:number(row.cust_dpmn_amt),credit_total_eok:number(row.crdt_loan_rmnd),kospi_credit_eok:null,kosdaq_credit_eok:null};
}

export async function collectFunding(){
  const end=day(),startDate=new Date(end+'T00:00:00Z');startDate.setUTCFullYear(startDate.getUTCFullYear()-1);
  const start=startDate.toISOString().slice(0,10),rows=new Map();let cursor='',previousOldest='';
  for(let page=0;page<10;page++){
    const result=await kis('/uapi/domestic-stock/v1/quotations/mktfunds','FHKST649100C0',{FID_INPUT_DATE_1:cursor});
    if(!Array.isArray(result.output)||!result.output.length)throw Error('Funding history page missing');
    const batch=result.output.map(normalize).sort((a,b)=>a.date.localeCompare(b.date));
    for(const row of batch)if(row.date>=start&&row.date<=end)rows.set(row.date,row);
    const oldest=batch[0].date;
    if(oldest<=start)break;
    if(oldest===previousOldest||page===9)throw Error('Funding history pagination incomplete');
    previousOldest=oldest;
    cursor=new Date(Date.parse(oldest+'T00:00:00Z')-86400000).toISOString().slice(0,10).replaceAll('-','');
  }
  const values=[...rows.values()].sort((a,b)=>a.date.localeCompare(b.date));
  if(values.length<180||values.some(r=>r.deposits_eok===null||r.credit_total_eok===null))throw Error('Funding history incomplete; previous snapshot preserved');
  const result={collected_at:new Date().toISOString(),as_of:values.at(-1).date,requested_start:start,requested_end:end,unit:'억원',source:'한국투자증권 Open API · 증시자금종합 (원천: 금융투자협회)',source_url:'https://github.com/koreainvestment/open-trading-api/tree/main/examples_llm/domestic_stock/mktfunds',split_status:'unavailable',split_note:'한국투자증권 증시자금 API는 시장 전체 신용융자만 제공합니다. 코스피·코스닥 구분 잔고는 별도 원천 연결이 필요합니다.',rows:values};
  const split=read('kofia-credit-latest.json');
  if(split?.unit==='KRW'&&Array.isArray(split.rows)){
    const byDate=new Map(split.rows.map(r=>[r.date,r]));let matched=0;
    for(const row of values){
      const other=byDate.get(row.date);if(!other)continue;
      if(![other.kospiKrw,other.kosdaqKrw,other.totalKrw].every(n=>Number.isFinite(n)&&n>=0))throw Error('Invalid KOFIA balance');
      if(Math.abs(other.kospiKrw+other.kosdaqKrw-other.totalKrw)>1000000)throw Error('KOFIA components mismatch');
      if(Math.abs(other.totalKrw/1e8-row.credit_total_eok)>1)throw Error('KIS/KOFIA total mismatch');
      row.kospi_credit_eok=other.kospiKrw/1e8;row.kosdaq_credit_eok=other.kosdaqKrw/1e8;matched++;
    }
    if(matched>=180){result.split_status='ok';result.split_source_url=split.sourceUrl;result.split_collected_at=split.retrievedAt;result.split_as_of=values.filter(r=>r.kospi_credit_eok!==null).at(-1).date;result.split_note='금융투자협회 공식 신용공여 잔고 추이 · 결제일 기준';}
  }
  save('korea-funding-latest.json',result);
  console.log(JSON.stringify({as_of:result.as_of,first:values[0].date,rows:values.length,latest:values.at(-1)}));
  return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)collectFunding().catch(e=>{console.error(e.message);process.exitCode=1});

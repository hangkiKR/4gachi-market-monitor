import {request,save,read} from './core.mjs';
function treeObject(text){const start=text.indexOf('e.exports={');if(start<0)throw Error('Finviz_tree_format_changed');let begin=start+10,depth=0,quote=false,escape=false,end;
 for(let i=begin;i<text.length;i++){let c=text[i];if(quote){if(escape)escape=false;else if(c==='\\')escape=true;else if(c==='"')quote=false;}else if(c==='"')quote=true;else if(c==='{')depth++;else if(c==='}'&&--depth===0){end=i+1;break;}}
 if(!end)throw Error('Finviz_tree_missing');return JSON.parse(text.slice(begin,end).replace(/([{,])(name|children|description|value):/g,'$1"$2":'));
}
export async function collectFinviz(){const maps={};
 for(const [key,type,chunk,module,title,min] of [['SP500','sec','8119','10163','S&P500',450],['RUSSELL2000','sec_rut','6007','49935','러셀2000',1700]]){
  const page='https://finviz.com/map?t='+type,html=await(await request(page)).text(),runtime=html.match(/src="([^"\s]*\/runtime\.v1\.[^"\s]+\.js)"/)?.[1];if(!runtime)throw Error('Finviz_runtime_missing');
  const code=await(await request(new URL(runtime,page))).text(),hash=code.match(new RegExp(chunk+':"([a-f0-9]+)"'))?.[1];if(!hash)throw Error('Finviz_chunk_changed');
  const tree=treeObject(await(await request('https://finviz.com/assets/dist-legacy/'+chunk+'.v1.'+hash+'.js')).text()),perf=await(await request('https://finviz.com/api/map_perf?t='+type+'&st=d1')).json();
  const rows=[];for(const sector of tree.children||[])for(const industry of sector.children||[])for(const r of industry.children||[])if(r.value>0)rows.push({symbol:r.name,name:r.description||r.name,sector:sector.name,industry:industry.name,market_cap:r.value,change_pct:Number.isFinite(perf.nodes?.[r.name])?perf.nodes[r.name]:null});
  if(rows.length<min||rows.filter(r=>Number.isFinite(r.change_pct)).length/rows.length<.95)throw Error('Finviz_data_incomplete');const totalWeight=rows.reduce((a,r)=>a+r.market_cap,0);for(let r of rows)r.weight_pct=r.market_cap/totalWeight*100;
  maps[key]={title,provider:'Finviz',source:page,rows,total:rows.length,priced:rows.filter(r=>Number.isFinite(r.change_pct)).length,collected_at:new Date().toISOString(),as_of:null,members_as_of:'Finviz 최근 공개 구성',membership_note:'Finviz 원본 구성종목·업종·시총 비중·일간 등락률. 제공 응답에 거래일이 없어 종가 기준일로 표시하지 않습니다.',area_basis:'Finviz 시가총액 비중'};
 }
 const result={collected_at:new Date().toISOString(),maps};save('finviz-maps-latest.json',result);return result;
}
if(process.argv.includes('--collect')){const d=await collectFinviz();console.log(Object.fromEntries(Object.entries(d.maps).map(([k,m])=>[k,{total:m.total,priced:m.priced}])));}

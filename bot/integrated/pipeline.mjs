import fs from 'node:fs';
import path from 'node:path';
import {DATA,day,read,save} from './core.mjs';
import {scan} from './highs.mjs';
import {prepare,sendReport} from './reports.mjs';
import {collectKorea,sendKorea} from './korea.mjs';
import {collectMaps} from './collect-maps.mjs';
import {collectFinviz} from './finviz-maps.mjs';
import {collectEarnings} from './earnings.mjs';
const job=process.argv.includes('--job=kr')?'kr':'morning';
const file=path.join(DATA,'pipeline-'+job+'.lock');
if(fs.existsSync(file)){let pid;try{pid=Number(fs.readFileSync(file,'utf8'));process.kill(pid,0);throw Error('Job_already_running')}catch(e){if(e.message==='Job_already_running')throw e;if(e.code!=='ESRCH')throw e;fs.unlinkSync(file)}}
fs.writeFileSync(file,String(process.pid),{flag:'wx'});
try{
 if(process.argv.includes('--deliver')){
   const d=read(job==='kr'?'korea-latest.json':'report-latest.json');
   if(!d||day(new Date(d.collected_at||d.created_at))!==day())throw Error('Fresh_prepared_report_required');
   console.log(await(job==='kr'?sendKorea(d,{daily:true}):sendReport(d.sections,{daily:true})));
 }else if(job==='kr'){
   const d=await collectKorea();console.log(JSON.stringify({prepared:true,rows:d.rows.length,as_of:d.as_of}));
 }else{
   const h=read('highs-latest.json');if(!h||day(new Date(h.collected_at))!==day())await scan();
   await prepare();
   try{await collectFinviz();save('finviz-collection-status.json',{ok:true,at:new Date().toISOString()});}
   catch(e){save('finviz-collection-status.json',{ok:false,at:new Date().toISOString(),error:e.message});}
   try{const earnings=await collectEarnings();save('earnings-collection-status.json',{ok:true,at:new Date().toISOString(),rows:earnings.rows.length});}
   catch(e){save('earnings-collection-status.json',{ok:false,at:new Date().toISOString(),error:e.message});}
   const views=read('dashboard-markets-latest.json');
   if(!views||day(new Date(views.collected_at))!==day())await collectMaps();
   console.log(JSON.stringify({prepared:true,date:day()}));
 }
}finally{fs.unlinkSync(file)}

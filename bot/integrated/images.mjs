import fs from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {DATA,day,read,save,config,request} from './core.mjs';
const python='C:/Users/an937/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe';
const script=path.join(path.dirname(fileURLToPath(import.meta.url)),'render_cards.py');
export async function renderImages(kind){const dir=path.join(DATA,'images',day(),kind+'-'+Date.now());const {stdout}=await promisify(execFile)(python,[script,kind,dir],{timeout:60000,windowsHide:true});return JSON.parse(stdout.trim());}
export async function sendImages(kind,{daily=false}={}){
 const key=kind==='korea'?'kr-'+day():day();const state=read('delivery.json',{}),old=state[key];
 if(daily&&(old?.complete||old?.status==='sent'))return {skipped:true};
 if(daily&&(old?.pending!==undefined||old?.status==='sending'))throw Error('Delivery_uncertain_manual_review_required');
 const files=await renderImages(kind);let ids=[];
 // Freeze filenames before sending. Ambiguous requests are never retried automatically.
 const progress={format:'image',files,sent:[],status:'sending',pending:0,at:new Date().toISOString()};
 if(daily){state[key]=progress;save('delivery.json',state)}
 for(let start=0;start<files.length;start+=10){
   const batch=files.slice(start,start+10),form=new FormData();form.set('chat_id',config.TELEGRAM_CHAT_ID);
   const caption=kind==='all'?'이미지 보고서 시험 발송 · 신고가 / 미국 시황 / 유동성 / 한국 수급':kind==='korea'?'한국 신고가 · 사모 수급 | 자료 기준일은 이미지에 표시':'시장 모니터 | 자료 기준일은 각 이미지에 표시';
   let method;
   if(batch.length===1){method='sendPhoto';form.set('photo',new Blob([fs.readFileSync(batch[0])],{type:'image/png'}),path.basename(batch[0]));form.set('caption',caption)}
   else{method='sendMediaGroup';form.set('media',JSON.stringify(batch.map((file,i)=>({type:'photo',media:'attach://image'+i,...(i===0?{caption}:{})}))));batch.forEach((file,i)=>form.set('image'+i,new Blob([fs.readFileSync(file)],{type:'image/png'}),path.basename(file)))}
   const response=await request(`https://api.telegram.org/bot${config.TELEGRAM_BOT_TOKEN}/${method}`,{method:'POST',body:form,timeout:60000},1);const j=await response.json();if(!j.ok)throw Error('Telegram_image_send_failed');
   ids.push(...(Array.isArray(j.result)?j.result:[j.result]).map(r=>r.message_id));progress.sent=[...ids];if(daily)save('delivery.json',state);
 }
 progress.status='sent';progress.complete=true;delete progress.pending;if(daily)save('delivery.json',state);
 save('image-last-receipt.json',{kind,files,message_ids:ids,sent_at:new Date().toISOString()});return {sent:ids.length,format:'image',message_ids:ids};
}

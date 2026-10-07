import {dueJobs} from './schedule.mjs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {sendImages} from './images.mjs';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {prepare,sendReport,highsReport,marketReport,liquidityReport} from './reports.mjs';
import {scan} from './highs.mjs';
import {collectMaps} from './collect-maps.mjs';
import {koreaReport} from './korea.mjs';
import {DATA,config,day,save,read,telegram,sleep,splitMessages} from './core.mjs';
let running=true,busy=false,scanning=false;
function log(event){console.log(new Date().toISOString()+' '+event)}
function kstTime(){return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date())}
async function tell(text){for(const chunk of splitMessages(text))await telegram('sendMessage',{chat_id:config.TELEGRAM_CHAT_ID,text:chunk,link_preview_options:{is_disabled:true}})}
const HELP='모닝 모니터\n매일 07:45 한국 시간: ① 52주 신고가 ② 상세 미국 시황 ③ 글로벌 유동성\n\n/report 또는 /실행 — 전체 보고서\n/highs 또는 /신고가 — 신고가 현황\n/market 또는 /시황 — 미국 시황\n/liquidity 또는 /유동성 — 유동성\n/korea — 한국 신고가·사모 수급\n/text — 상세 텍스트 원문\n/status — 실행·수집·발송 상태\n\n골드만삭스 리서치와 별도 발송 일정은 종료했습니다. 예약은 이 봇이 담당합니다. 컴퓨터가 켜져 있고 봇이 실행 중이어야 합니다.';
async function startScan(){if(scanning)return;scanning=true;save('scan-status.json',{running:true,started:new Date().toISOString()});try{const r=await scan();save('scan-status.json',{running:false,complete:true,finished:new Date().toISOString(),highs:r.highs.length});log('highs_scan_complete');await collectMaps().catch(e=>log('map_collection_failed '+e.message))}catch(e){save('scan-status.json',{running:false,complete:false,error:e.message,finished:new Date().toISOString()});log('highs_scan_failed '+e.message)}finally{scanning=false}}
async function report(daily=false){if(busy)return;busy=true;try{let sections;const pending=read('delivery.json',{})[day()];if(daily&&pending?.sections)sections=pending.sections;else sections=await prepare();const result=await sendReport(sections,{daily});log('report '+JSON.stringify(result));save('bot-status.json',{last_report:new Date().toISOString(),daily,result})}catch(e){log('report_failed '+e.message);save('bot-status.json',{last_error:e.message,at:new Date().toISOString()});if(!daily)await tell('보고서 전송을 완료하지 못했습니다. /status에서 확인해 주세요. 이미 전송된 메시지는 자동으로 반복하지 않습니다.').catch(()=>{})}finally{busy=false}}
export async function handle(message){if(String(message.chat?.id)!==String(config.TELEGRAM_CHAT_ID))return;const command=(message.text||'').trim().split(/\s/)[0].split('@')[0];if(['/start','/help','/명령어'].includes(command))return tell(HELP);if(['/report','/실행'].includes(command)){if(busy)return tell('현재 보고서를 준비 중입니다. 완료되면 한 번만 보내겠습니다.');return report(false)}if(['/highs','/신고가'].includes(command))return sendImages('highs');if(['/market','/시황','/liquidity','/유동성'].includes(command)){let d=read('latest-market.json');if(!d||Date.now()-Date.parse(d.collected_at)>30*60000){if(busy)return tell('전체 보고서 수집 중입니다. 잠시 후 다시 요청해 주세요.');await prepare()}return sendImages(['/market','/시황'].includes(command)?'market':'liquidity')}if(command==='/korea'){const d=read('korea-latest.json');return d?sendImages('korea'):tell('한국 신고가 수급 수집 대기 중입니다.')}if(command==='/text'){const d=read('report-latest.json');return tell(d?.sections?.join('\n\n')||'보고서 수집 대기 중입니다.')}if(command==='/status'){const s=read('scan-status.json',{}),p=read('scan-progress.json',{}),b=read('bot-status.json',{});return tell(`봇 실행 중 · PID ${process.pid}\n이미지 예약: 봇 07:45 / 15:40 Asia/Seoul\n보고서 준비: ${busy?'진행 중':'대기'}\n신고가 수집: ${scanning?'진행 중':s.complete?'완료':'미완료'} (${p.done||0}/${p.total||0})\n최근 보고서: ${b.last_report||'없음'}\n최근 오류: ${b.last_error||s.error||'없음'}\n사이트는 배포된 자료의 수집 시각을 확인하세요.`)}if(command.startsWith('/'))return tell(HELP);if((message.text||'').trim())return tell('메시지를 받았습니다. /report로 통합 보고서, /status로 상태를 확인할 수 있습니다.');}
async function tick(){
 const date=day(),state=read('schedule.json',{});
 for(const job of dueJobs(date,kstTime(),state)){
  if(job==='prefetch'){if(scanning)continue;state.scan_date=date;save('schedule.json',state);void startScan();continue}
  if(busy||scanning)continue;busy=true;
  const key=job==='morning'?'report_date':'korea_date';state[key]=date;save('schedule.json',state);
  try{const script=path.join(path.dirname(fileURLToPath(import.meta.url)),'pipeline.mjs');
   await promisify(execFile)(process.execPath,[script,'--job='+job],{timeout:3600000,windowsHide:true});
   await promisify(execFile)(process.execPath,[script,'--job='+job,'--deliver'],{timeout:180000,windowsHide:true});
   if(job==='kr')await collectMaps({onlyKorea:true});
   save('bot-status.json',{last_report:new Date().toISOString(),job,format:'image'});log('scheduled_image_report_complete '+job);
  }catch{save('bot-status.json',{last_error:'Scheduled_'+job+'_failed',at:new Date().toISOString()});log('scheduled_image_report_failed '+job);await tell('예약 이미지 보고서를 완료하지 못했습니다. /status에서 확인해 주세요. 전송 여부가 불확실한 경우 중복 재발송하지 않습니다.').catch(()=>{})}finally{busy=false}
 }
}
async function main(){if(!config.TELEGRAM_BOT_TOKEN||!config.TELEGRAM_CHAT_ID)throw Error('Telegram_config_missing');const lock=net.createServer();await new Promise((resolve,reject)=>{lock.once('error',reject);lock.listen(18745,'127.0.0.1',resolve)});save('bot-process.json',{pid:process.pid,started:new Date().toISOString()});await telegram('setMyCommands',{commands:[{command:'report',description:'신고가 → 미국 시황 → 유동성 통합 보고서'},{command:'highs',description:'52주 신고가 현황'},{command:'market',description:'상세 미국 시황'},{command:'liquidity',description:'글로벌 유동성 모니터'},{command:'korea',description:'한국 신고가와 사모 수급 순위'},{command:'text',description:'상세 텍스트 원문 (선택)'},{command:'status',description:'봇과 수집·발송 상태'},{command:'help',description:'사용법'}]});log('integrated_bot_started schedule=07:45_KST');const timer=setInterval(()=>void tick().catch(e=>log('prefetch_failed '+e.message)),30000);timer.unref();for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{running=false;clearInterval(timer);lock.close();process.exit(0)});let offset=read('telegram-offset.json',{}).offset;const boot=Date.now()/1000;while(running){try{const updates=await telegram('getUpdates',{timeout:25,limit:20,offset,allowed_updates:['message']});for(const u of updates){offset=u.update_id+1;save('telegram-offset.json',{offset});if(u.message&&u.message.date>=boot-120)void handle(u.message).catch(e=>log('command_failed '+e.message))}}catch(e){log('poll_failed '+e.message);await sleep(5000)}}}
if(process.argv.includes('--preview'))prepare().then(()=>log('preview_saved')).catch(e=>{log(e.message);process.exitCode=1});else if(process.argv.includes('--send'))prepare().then(s=>sendReport(s)).then(r=>log(JSON.stringify(r))).catch(e=>{log(e.message);process.exitCode=1});else if(process.argv[1]?.endsWith('bot.mjs'))main().catch(e=>{log('startup_failed '+(e.code||e.message));process.exitCode=1});

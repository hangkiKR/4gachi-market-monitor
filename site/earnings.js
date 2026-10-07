let earningsTab='calendar',earningsIndex='ALL';
const earningsText=v=>v==null||v===''?'미제공':String(v);
const earningsSession=v=>({BMO:'개장 전',AMC:'장 마감 후',TAS:'장중',TNS:'시간 미정'}[v]||earningsText(v));
function earnings(){
 const e=D.earnings;
 $('#content').innerHTML='<h2>어닝 · 주요 이벤트</h2>'+subnav([['calendar','통합 캘린더'],['schedule','발표 일정'],['consensus','컨센서스'],['reported','발표·서프라이즈']],earningsTab,'data-earnings-tab')+'<div id="earnings-body"></div>';
 document.querySelectorAll('[data-earnings-tab]').forEach(b=>b.onclick=()=>{earningsTab=b.dataset.earningsTab;earnings()});
 renderEarningsBody(e);
}
function renderEarningsBody(e){
 if(earningsTab==='calendar'){renderMarketCalendar($('#earnings-body'),e,D.calendar);return;}
 const body=$('#earnings-body'),rows=(e?.rows||[]).filter(r=>earningsIndex==='ALL'||r.index===earningsIndex),today=e?.as_of||'';
 if(!e){body.innerHTML='<div class="notice">어닝 자료를 수집하고 있습니다.</div>';return;}
 const summary=e.summary||{};
 body.innerHTML=`<div class="metrics earnings-metrics">${card('S&P500',summary.SP500?.total||0,`예정 ${summary.SP500?.upcoming||0} · EPS 컨센서스 ${summary.SP500?.with_eps_consensus||0}`)}${card('러셀2000',summary.RUSSELL2000?.total||0,`예정 ${summary.RUSSELL2000?.upcoming||0} · EPS 컨센서스 ${summary.RUSSELL2000?.with_eps_consensus||0}`)}${card('수집 기준일',today,'Nasdaq 공개 어닝 캘린더')}${card('보강 상태',e.failures?.length?'일부 실패':'정상',e.failures?.join(' ')||'수집 오류 없음',e.failures?.length?'down':'up')}</div><div class="earnings-toolbar"><div>${subnav([['ALL','전체'],['SP500','S&amp;P500'],['RUSSELL2000','러셀2000']],earningsIndex,'data-earnings-index')}</div><span class="muted">${esc(e.window?.from)} ~ ${esc(e.window?.to)} · 총 ${rows.length}건</span></div><div id="earnings-table"></div><div class="provider-links earnings-source"><strong>원본 데이터</strong><a href="${esc(e.source_urls?.yahoo||e.source_url||'https://finance.yahoo.com/calendar/earnings')}" target="_blank" rel="noopener noreferrer">Yahoo Finance 캘린더 ↗</a><a href="${esc(e.source_urls?.nasdaq||'https://www.nasdaq.com/market-activity/earnings')}" target="_blank" rel="noopener noreferrer">Nasdaq 캘린더 ↗</a><p class="muted">일정·EPS 컨센서스·시총은 Nasdaq 공개 캘린더, 현재일 실제 EPS·서프라이즈는 Yahoo가 제공할 때 보강합니다. 매출 컨센서스가 응답에 없으면 미제공으로 둡니다. 구성종목은 갱신된 Finviz S&amp;P500·러셀2000 맵과 교집합입니다.</p></div>`;
 document.querySelectorAll('[data-earnings-index]').forEach(b=>b.onclick=()=>{earningsIndex=b.dataset.earningsIndex;renderEarningsBody(e)});
 renderEarningsTable(rows,today);
}
function renderEarningsTable(rows,today){
 const host=$('#earnings-table');if(!host)return;
 const val=(v,n=2)=>Number.isFinite(v)?fmt(v,n):'미제공',mcap=v=>Number.isFinite(v)?fmt(v/1e9,1)+'B':'미제공';
 let content;
 if(earningsTab==='schedule'){
  const upcoming=rows.filter(r=>r.date>=today).sort((a,b)=>a.date.localeCompare(b.date)||(b.market_cap_usd||0)-(a.market_cap_usd||0));
  content=table(['발표일','시장','티커 · 기업','시간','회계 기간','EPS 컨센서스','추정 수','시총'],upcoming.map(r=>cells([esc(r.date),esc(r.index==='SP500'?'S&P500':'러셀2000'),`<a href="${esc(r.yahoo_url||`https://finance.yahoo.com/quote/${encodeURIComponent(r.symbol)}`)}" target="_blank" rel="noopener">${esc(r.symbol)}</a><br><span class="muted">${esc(r.name)}</span>`,esc(earningsSession(r.event_time)),esc(r.fiscal_period),val(r.eps_estimate),val(r.estimate_count,0),mcap(r.market_cap_usd)])))||'<p class="empty">예정된 발표가 없습니다.</p>';
 }else if(earningsTab==='consensus'){
  const consensus=rows.filter(r=>Number.isFinite(r.eps_estimate)||Number.isFinite(r.eps_actual)).sort((a,b)=>a.date.localeCompare(b.date)||(b.market_cap_usd||0)-(a.market_cap_usd||0));
  content=table(['발표일','시장','티커 · 기업','EPS 컨센서스','실제 EPS','서프라이즈','매출 컨센서스','회계 기간'],consensus.map(r=>cells([esc(r.date),esc(r.index==='SP500'?'S&P500':'러셀2000'),`<a href="${esc(r.yahoo_url||'#')}" target="_blank" rel="noopener">${esc(r.symbol)}</a><br><span class="muted">${esc(r.name)}</span>`,val(r.eps_estimate),val(r.eps_actual),`<span class="${color(r.surprise_pct)}">${Number.isFinite(r.surprise_pct)?signed(r.surprise_pct)+'%':'미제공'}</span>`,val(r.revenue_estimate),esc(r.fiscal_period)])))||'<p class="empty">컨센서스가 있는 종목이 없습니다.</p>';
 }else{
  const reported=rows.filter(r=>Number.isFinite(r.eps_actual)||Number.isFinite(r.surprise_pct)).sort((a,b)=>b.date.localeCompare(a.date)||(b.market_cap_usd||0)-(a.market_cap_usd||0));
  content=table(['발표일','시장','티커 · 기업','예상 EPS','실제 EPS','서프라이즈','발표 시간'],reported.map(r=>cells([esc(r.date),esc(r.index==='SP500'?'S&P500':'러셀2000'),esc(r.symbol)+'<br><span class="muted">'+esc(r.name)+'</span>',val(r.eps_estimate),val(r.eps_actual),`<span class="${color(r.surprise_pct)}">${Number.isFinite(r.surprise_pct)?signed(r.surprise_pct)+'%':'미제공'}</span>`,esc(earningsSession(r.event_time))])))||'<p class="empty">이 기간에 실제 EPS가 수집된 종목이 없습니다.</p>';
 }
 host.innerHTML=content;
}

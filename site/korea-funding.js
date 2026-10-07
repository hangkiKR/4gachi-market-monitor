function renderKoreaFunding(box,data){
 const rows=(data?.rows||[]).filter(r=>r.date>=data.requested_start);
 if(!rows.length){box.innerHTML='<div class="notice">예탁금·신용융자 자료를 아직 확보하지 못했습니다.</div>';return;}
 const definitions=[['deposits_eok','투자자예탁금','#69c5ef'],['kospi_credit_eok','코스피 신용융자','#efb66a'],['kosdaq_credit_eok','코스닥 신용융자','#b89cff']];
 const number=v=>Number.isFinite(v)?(v/10000).toLocaleString('ko-KR',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
 box.innerHTML=`<div class="funding-heading"><div><h3>시장 자금 · 최근 1년</h3><p class="muted">${esc(data.requested_start)} ~ ${esc(data.requested_end)} · 잔고 기준 · 단위 조원</p></div><span class="funding-date">예탁금 기준 ${esc(data.as_of)}</span></div><div class="funding-panels">${definitions.map(([key,label,color])=>{
   const valid=rows.filter(r=>Number.isFinite(r[key])),last=valid.at(-1),prev=valid.at(-2),delta=last&&prev?last[key]-prev[key]:null;
   return `<section class="panel funding-panel"><div class="funding-card-head"><h3>${label}</h3><span class="muted">${esc(last?.date||'자료 미확보')}</span></div><div class="funding-value">${number(last?.[key])}<small>조원</small></div><p class="funding-change">${delta==null?'전일 비교 불가':`직전 관측 대비 <span class="${delta>=0?'up':'down'}">${delta>=0?'+':''}${number(delta)}조원</span>`}</p>${valid.length>1?fundingChart(valid,key,label,color):'<div class="funding-empty">시장별 신용융자 원천 자료 연결 대기</div>'}</section>`;
 }).join('')}</div><div class="funding-source"><p>투자자예탁금: 한국투자증권 API · 신용융자 구분: ${data.split_status==='ok'?'금융투자협회':'미확보'}</p><p class="muted">공표된 최근 잔고를 표시합니다. 가격 데이터와 기준일이 다를 수 있습니다. 투자자예탁금은 시장 전체 고객예탁금입니다.</p>${data.split_status!=='ok'?`<p class="notice">${esc(data.split_note)}</p>`:''}<details><summary>시장 전체 신용융자 · 원천 확인</summary><p>전체 신용융자 ${number(rows.filter(r=>Number.isFinite(r.credit_total_eok)).at(-1)?.credit_total_eok)}조원 · ${esc(data.as_of)} 기준</p><a href="${esc(data.source_url)}" target="_blank" rel="noopener">한국투자증권 API 안내 ↗</a>${data.split_source_url?` · <a href="${esc(data.split_source_url)}" target="_blank" rel="noopener">금융투자협회 원천 ↗</a>`:''}</details></div>`;
 box.querySelectorAll('.funding-svg').forEach(svg=>{
   const points=JSON.parse(svg.dataset.points),line=svg.querySelector('.funding-crosshair'),tip=svg.parentElement.querySelector('.funding-tooltip');
   const update=index=>{const p=points[Math.max(0,Math.min(points.length-1,index))];line.setAttribute('x1',p.x);line.setAttribute('x2',p.x);line.style.display='';tip.textContent=`${p.date} · ${number(p.value)}조원`;};
   svg.onpointermove=e=>{const r=svg.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*800;let best=0;for(let i=1;i<points.length;i++)if(Math.abs(points[i].x-x)<Math.abs(points[best].x-x))best=i;update(best);};
   let focus=points.length-1;svg.onkeydown=e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();focus=Math.max(0,Math.min(points.length-1,focus+(e.key==='ArrowRight'?1:-1)));update(focus);};
 });
}
function fundingChart(rows,key,label,color){
 const W=800,H=250,L=62,R=18,T=15,B=37,values=rows.map(r=>r[key]),min=Math.min(...values),max=Math.max(...values),pad=Math.max((max-min)*.12,max*.01,1),lo=Math.max(0,min-pad),hi=max+pad;
 const begin=Date.parse(rows[0].date),end=Date.parse(rows.at(-1).date),x=r=>L+(Date.parse(r.date)-begin)/Math.max(1,end-begin)*(W-L-R),y=v=>T+(hi-v)/(hi-lo)*(H-T-B);
 const points=rows.map(r=>({x:+x(r).toFixed(2),y:+y(r[key]).toFixed(2),date:r.date,value:r[key]}));
 const line=points.map((p,i)=>`${i?'L':'M'}${p.x},${p.y}`).join(' '),ticks=Array.from({length:5},(_,i)=>lo+(hi-lo)*i/4),dates=[0,Math.floor(rows.length/3),Math.floor(rows.length*2/3),rows.length-1];
 return `<div class="funding-chart"><svg class="funding-svg" viewBox="0 0 ${W} ${H}" role="img" tabindex="0" aria-label="${label} 최근 1년 추이. 좌우 방향키로 값을 확인하세요." data-points='${JSON.stringify(points)}'>${ticks.map(v=>`<line x1="${L}" y1="${y(v)}" x2="${W-R}" y2="${y(v)}" stroke="#293444"/><text x="${L-9}" y="${y(v)+4}" text-anchor="end">${(v/10000).toFixed(1)}</text>`).join('')}<path d="${line}" stroke="${color}" fill="none" stroke-width="2.5" vector-effect="non-scaling-stroke"/><line class="funding-crosshair" x1="0" x2="0" y1="${T}" y2="${H-B}" stroke="#a0aabd" stroke-dasharray="3 3" style="display:none"/>${dates.map((i,j)=>`<text x="${x(rows[i])}" y="${H-10}" text-anchor="${j===0?'start':j===3?'end':'middle'}">${rows[i].date.slice(2)}</text>`).join('')}</svg><div class="funding-tooltip" aria-live="polite">${rows.at(-1).date} · ${(rows.at(-1)[key]/10000).toFixed(2)}조원</div></div>`;
}

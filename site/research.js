(() => {
  const nav=document.querySelector('nav[aria-label="모니터 메뉴"]');
  const button=document.createElement('button'); button.textContent='한투 리서치'; button.dataset.view='research';
  nav.insertBefore(button,nav.querySelector('[data-view="reports"]'));
  let archive=null, request=0;
  const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const labels={KR:'한국',US:'미국',CN:'중국',GLOBAL:'글로벌'};
  const time=s=>s?new Date(s).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'미확인';
  function render(){
    const rows=archive.items||[];
    document.querySelector('#content').innerHTML=`<section class="research-head"><div><span class="research-kicker">KOREA INVESTMENT · RESEARCH</span><h2>한투 리서치</h2><p>07:55 · 15:55 정기 반영 / 한국 시간</p></div><div class="research-count"><strong>${rows.length}</strong><span>보관 리포트</span></div></section><p class="research-meta">메일 확인 ${escape(time(archive.checked_at))} · 새 자료 반영 ${escape(time(archive.updated_at))}</p>${archive.status!=='ok'?'<div class="notice">리서치 확인이 지연되고 있습니다. 마지막 검증 자료를 표시합니다.</div>':''}<div class="research-tools"><input id="research-search" type="search" placeholder="종목·헤드라인 검색" aria-label="리서치 검색"><select id="research-market" aria-label="리서치 시장"><option value="">전체 시장</option>${Object.entries(labels).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select><span id="research-result-count" role="status"></span></div><div id="research-list"></div><p class="research-note">원래 메일 제목과 리서치 본문을 표시합니다. 전달 헤더·개인 이메일 주소·추적 이미지는 제외하며 요약하지 않습니다.</p>`;
    function filter(){
      const q=document.querySelector('#research-search').value.trim().toLocaleLowerCase(),market=document.querySelector('#research-market').value;
      const filtered=rows.filter(r=>(!market||r.market===market)&&(!q||[r.title,r.subject,r.body,...r.tickers].join(' ').toLocaleLowerCase().includes(q)));
      document.querySelector('#research-result-count').textContent=filtered.length+'건';
      let day='';document.querySelector('#research-list').innerHTML=filtered.map(r=>{const heading=day!==r.published_date?`<h3 class="research-date">${escape(r.published_date)}</h3>`:'';day=r.published_date;return `${heading}<article class="research-card"><div class="research-tags"><span>${escape(labels[r.market])}</span><span>${escape(r.category)}</span>${r.tickers.map(t=>`<span>${escape(t)}</span>`).join('')}</div><h3>${escape(r.title)}</h3><div class="research-original">${escape(r.body)}</div><div class="research-card-foot"><span>${escape(r.source)} · 메일 원문</span>${(r.links||[]).map(l=>`<a href="${escape(l.url)}" target="_blank" rel="noopener noreferrer">${escape(l.label)} ↗</a>`).join(" ")||"<span>원문 링크 미확인</span>"}</div></article>`}).join('')||'<p class="empty">조건에 맞는 리서치가 없습니다.</p>';
    }
    document.querySelector('#research-search').oninput=filter;document.querySelector('#research-market').onchange=filter;filter();
  }
  button.onclick=async()=>{
    const ticket=++request;view='research';nav.querySelectorAll('button').forEach(b=>{b.classList.toggle('active',b===button);b.setAttribute('aria-pressed',b===button)});
    document.querySelector('#content').innerHTML='<p class="empty">리서치를 불러오는 중입니다.</p>';
    try{const r=await fetch('./research.json',{cache:'no-store'});if(!r.ok)throw Error('load');archive=await r.json();if(ticket===request&&view==='research')render();}
    catch{if(view==='research')document.querySelector('#content').innerHTML='<div class="notice">리서치 자료를 불러오지 못했습니다. 잠시 후 탭을 다시 열어 주세요.</div>';}
  };
})();

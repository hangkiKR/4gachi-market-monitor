"""Deterministic report images from collected JSON. No remote rendering or keys."""
import json, math, sys
from pathlib import Path
from datetime import datetime
from PIL import Image, ImageDraw, ImageFont

ROOT=Path(__file__).resolve().parent.parent
DATA=ROOT/'report-data'
OUT=Path(sys.argv[2]) if len(sys.argv)>2 else DATA/'images'
OUT.mkdir(parents=True,exist_ok=True)
BG='#F3F5F7'; NAVY='#152C42'; INK='#192F43'; MUTED='#677B8D'; LINE='#E0E6EB'; GREEN='#087E69'; RED='#C84C56'; BLUE='#276BA3'
FONT='C:/Windows/Fonts/malgun.ttf'; BOLD='C:/Windows/Fonts/malgunbd.ttf'
def font(n,b=False):return ImageFont.truetype(BOLD if b else FONT,n)
def load(n):
    p=DATA/n
    return json.loads(p.read_text(encoding='utf-8')) if p.exists() else {}
def finite(v):return isinstance(v,(float,int)) and math.isfinite(v)
def fmt(v,n=1,sign=False):
    if not finite(v):return '—'
    return f'{v:+,.{n}f}' if sign else f'{v:,.{n}f}'
def color(v):return GREEN if finite(v) and v>0 else RED if finite(v) and v<0 else MUTED
def percent(x):
    a=x.get('value');b=(x.get('previous') or {}).get('value')
    return (a/b-1)*100 if finite(a) and finite(b) and b else None
def last(s):return s[-1] if s else {}
def delta(s,days=7):
    if not s:return None
    end=datetime.fromisoformat(s[-1]['date']);prior=[r for r in s if (end-datetime.fromisoformat(r['date'])).days>=days]
    return s[-1]['value']-prior[-1]['value'] if prior else None
class Card:
    def __init__(self,title,sub,tag,stamp,height=1480):
        self.im=Image.new('RGB',(1080,height),BG);self.d=ImageDraw.Draw(self.im);self.h=height
        self.d.rectangle((0,0,1080,214),fill=NAVY)
        self.text(48,27,'4GACHI  /  MARKET MONITOR',19,'#AFC6D8',True)
        self.text(48,73,title,43,'white',True)
        self.text(48,145,sub,22,'#C5D4E0')
        self.text(1032,32,tag,19,'#8FE0CC',True,anchor='ra')
        self.text(48,height-58,stamp,17,MUTED)
        self.text(1032,height-58,'4GACHI',17,MUTED,True,anchor='ra')
    def text(self,x,y,s,size=25,fill=INK,b=False,anchor=None):self.d.text((x,y),str(s),font=font(size,b),fill=fill,anchor=anchor)
    def fit(self,x,y,s,width,size=25,fill=INK,b=False):
        f=font(size,b);s=str(s)
        while self.d.textlength(s,font=f)>width and len(s)>1:s=s[:-2]+'…'
        self.d.text((x,y),s,font=f,fill=fill)
    def wrap(self,x,y,s,width,size=21,fill=MUTED):
        line=''
        for ch in s:
            if ch=='\n' or self.d.textlength(line+ch,font=font(size))>width:
                self.text(x,y,line,size,fill);y+=size+11;line='' if ch=='\n' else ch
            else:line+=ch
        if line:self.text(x,y,line,size,fill);y+=size+11
        return y
    def box(self,x,y,w,h):self.d.rounded_rectangle((x,y,x+w,y+h),radius=18,fill='white')
    def section(self,y,title,caption=None):
        self.text(48,y,title,27,INK,True)
        if caption:self.text(1032,y+6,caption,18,MUTED,anchor='ra')
    def line(self,y):self.d.line((68,y,1012,y),fill=LINE,width=1)
    def metric(self,x,y,w,label,value,detail,fill=INK):
        self.box(x,y,w,148);self.text(x+22,y+18,label,21,MUTED);self.text(x+22,y+53,value,38,fill,True);self.fit(x+22,y+108,detail,w-40,18,MUTED)
    def save(self,name):
        p=OUT/(name+'.png');self.im.save(p,optimize=True);return str(p)

def highs():
    h=load('highs-latest.json');summary=h.get('summary',{});stamp=h.get('collected_at','미수집')
    c=Card('글로벌 52주 신고가','대만 제외 · 종가 기준 · 시장별 거래일 확인','01 / MORNING',f'수집 {stamp[:16].replace("T"," ")} UTC')
    c.metric(48,244,316,'신고가 종목',fmt(summary.get('highs'),0),'한국·미국·일본·중국·홍콩',GREEN)
    c.metric(382,244,316,'신규 진입',fmt(summary.get('new_highs'),0),'직전 거래일에는 신고가 아님')
    c.metric(716,244,316,'가격 조회율',fmt(summary.get('coverage_pct'))+'%',f"대상 {fmt(summary.get('universe'),0)}종목")
    c.section(426,'시장별 신고가','신고가 / 신규 · 가격 기준일')
    c.box(48,479,984,366);markets=list(h.get('markets',{}).values());mx=max([m['highs'] for m in markets]+[1])
    for i,m in enumerate(markets):
        y=497+i*66;c.text(70,y,m['name'],25,INK,True)
        c.d.rounded_rectangle((176,y+12,606,y+28),8,fill='#EAF0F3')
        c.d.rounded_rectangle((176,y+12,176+max(5,430*m['highs']/mx),y+28),8,fill=GREEN)
        c.text(755,y,f"{m['highs']} / +{m['new_highs']}",25,INK,True,anchor='ra');c.text(1008,y+5,m.get('as_of','—'),20,MUTED,anchor='ra')
    c.section(884,'주목할 신고가 종목','시가총액 상위 6개 · 단위: 조원')
    c.box(48,937,984,337)
    for i,r in enumerate(sorted(h.get('highs',[]),key=lambda r:-r['market_cap_krw'])[:6]):
        y=953+i*51;c.fit(70,y,r['name'],535,23,INK,True);c.text(727,y+3,r['market'],20,MUTED,anchor='ra');c.text(1008,y,fmt(r['market_cap_krw']/1e12,2),24,INK,True,anchor='ra')
        if i<5:c.line(y+43)
    c.wrap(48,1300,'한국 시총 5,000억원·해외 3,000억원 이상. 한국 ETF 제외. 상장 1년 미만은 보유 이력으로 계산. 출처: Yahoo Finance 종가 / KIS 종목·시총.',984,20)
    return [c.save('01-global-highs')]

def market():
    d=load('latest-market.json');a=d.get('assets',{});s=d.get('series',{});asof=a.get('S&P 500',{}).get('date','—')
    c=Card('미국 시황','지수 · 시장 확산 · 섹터 순환','02 / MORNING',f'미국 주식 {asof} · Yahoo Finance / FRED',height=1560)
    for i,n in enumerate(['S&P 500','나스닥 종합','러셀 2000']):
        x=a.get(n,{});p=percent(x);c.metric(48+i*334,244,316,n,fmt(p,2,True)+'%',fmt(x.get('value'),2)+' · '+x.get('date','—'),color(p))
    c.section(423,'시장 확산 · 대형주 집중도')
    spy=a.get('S&P 500 ETF',{});rsp=a.get('동일가중 S&P 500',{});spread=percent(rsp)-percent(spy) if percent(rsp) is not None and percent(spy) is not None and rsp.get('date')==spy.get('date') else None
    c.box(48,475,984,116);c.text(70,492,'동일가중 RSP - 시총가중 SPY',23,INK,True);c.text(1008,487,fmt(spread,2,True)+'%p',33,color(spread),True,anchor='ra');c.text(70,543,'양수면 동일가중 우위 · 전체 종목 상승/하락 비율은 아닙니다.',20,MUTED)
    c.section(625,'11개 섹터 ETF','당일 등락률')
    sectors=sorted(d.get('sectors',{}).items(),key=lambda item:-(percent(item[1]) or 0));c.box(48,678,984,485)
    maxabs=max([abs(percent(x) or 0) for _,x in sectors]+[.1])
    for i,(n,x) in enumerate(sectors):
        y=691+i*42;p=percent(x);c.text(70,y,n,22);c.d.line((597,y+4,597,y+28),fill=LINE,width=2)
        if p is not None:
            end=597+p/maxabs*240;c.d.rounded_rectangle((min(597,end),y+7,max(598,end),y+25),5,fill=color(p))
        c.text(1008,y,fmt(p,2,True)+'%',23,color(p),True,anchor='ra')
    c.section(1193,'금리 · 달러 · 변동성','각 자료의 기준일')
    c.box(48,1247,984,155)
    entries=[('미 국채 2년',last(s.get('DGS2',[])),'%'),('미 국채 10년',last(s.get('DGS10',[])),'%'),('달러지수',a.get('달러지수',{}),''),('VIX',a.get('VIX',{}),'')]
    for i,(n,x,unit) in enumerate(entries):
        xx=70+i*245;c.text(xx,1262,n,21,MUTED);c.text(xx,1296,fmt(x.get('value'),2)+unit,31,INK,True);c.text(xx,1352,x.get('date','—'),17,MUTED)
    c.wrap(48,1423,'휴장일은 마지막 거래일 수치입니다. ETF 상대성과는 시장 확산의 참고 지표이며, 가격 동행을 원인으로 단정하지 않습니다.',984,20)
    return [c.save('02-us-market')]

def liquidity():
    d=load('latest-market.json');s=d.get('series',{});t={r['date']:r['value'] for r in s.get('WDTGAL',[])};r={r['date']:r['value'] for r in s.get('RRPONTSYD',[])}
    net=[{'date':x['date'],'value':(x['value']-t[x['date']])/1000-r[x['date']]} for x in s.get('WALCL',[]) if x['date'] in t and x['date'] in r];n=last(net)
    c=Card('글로벌 유동성','미국 달러 유동성 + 유로존·일본 중앙은행 자산','03 / MORNING','출처: Federal Reserve / NY Fed / ECB / BOJ · FRED',height=1560)
    c.metric(48,244,482,'미국 순유동성 참고지표','$'+fmt(n.get('value'),0)+'bn',n.get('date','동일 날짜 자료 없음'),GREEN)
    c.metric(548,244,484,'1주 변화',fmt(delta(net),1,True)+'bn','Fed 자산 - TGA - ON RRP',color(delta(net)))
    c.box(48,414,984,203);values=net[-26:]
    if len(values)>1:
        lo=min(x['value'] for x in values);hi=max(x['value'] for x in values);pts=[(76+i/(len(values)-1)*924,445+(hi-x['value'])/(hi-lo or 1)*115) for i,x in enumerate(values)];c.d.line(pts,fill=GREEN,width=4);c.text(76,577,values[0]['date'],18,MUTED);c.text(1008,577,values[-1]['date'],18,MUTED,anchor='ra')
    c.section(650,'유동성 구성요소','잔액 / 1주 변화 · 십억 달러')
    c.box(48,701,984,346)
    for i,(id,name,scale) in enumerate([('WALCL','Fed 총자산',1000),('WDTGAL','TGA · 재무부 일반계정',1000),('RRPONTSYD','ON RRP',1),('WRESBAL','은행 준비금 · 주간 평균',1000),('TREAST','Fed 국채 보유',1000),('WSHOMCB','Fed MBS 보유',1000)]):
        rows=s.get(id,[]);x=last(rows);v=x.get('value');change=delta(rows);y=716+i*53
        c.text(70,y,name,22);c.text(702,y,fmt(v/scale if finite(v) else None,1),24,INK,True,anchor='ra');c.text(862,y,fmt(change/scale if finite(change) else None,1,True),23,color(change),True,anchor='ra');c.text(1008,y+5,x.get('date','—')[5:],18,MUTED,anchor='ra')
    c.section(1078,'자금시장 · 지역별 자산','금리 / 원통화 기준')
    c.box(48,1130,984,219)
    for i,(label,id,scale,unit) in enumerate([('SOFR','SOFR',1,'%'),('IORB','IORB',1,'%'),('ECB 자산','ECBASSETSW',1e6,'조 유로'),('BOJ 자산','JPNASSETS',1e4,'조 엔')]):
        x=last(s.get(id,[]));v=x.get('value');y=1145+i*49;c.text(70,y,label,22);c.text(749,y,fmt(v/scale if finite(v) else None,2)+' '+unit,24,INK,True,anchor='ra');c.text(1008,y+4,x.get('date','—'),19,MUTED,anchor='ra')
    c.wrap(48,1375,'순유동성은 같은 수요일 관측치로 계산합니다. 전 세계 유동성 총량이나 주가 예측식은 아닙니다. ECB는 주간·BOJ는 월간 자료로, 서로 다른 통화를 더하지 않습니다.',984,20)
    return [c.save('03-liquidity')]

def market_detail():
    d=load('latest-market.json');a=d.get('assets',{});s=d.get('series',{})
    c=Card('미국 시황 · 상세','주요 대형주 · 환율 · 원자재','02B / MORNING','출처: Yahoo Finance 일봉 / FRED · 자산별 거래시간 상이',height=1500)
    c.section(245,'주요 대형주','고정 관찰 8종목 · 등락률순')
    c.box(48,298,984,489)
    names=['Apple','NVIDIA','Microsoft','Amazon','Alphabet','Meta','Tesla','Broadcom']
    for i,n in enumerate(sorted(names,key=lambda n:-(percent(a.get(n,{})) or 0))):
        x=a.get(n,{});p=percent(x);y=317+i*56;c.text(70,y,n,25,INK,True);c.text(646,y,fmt(x.get('value'),2),25,INK,anchor='ra');c.text(835,y,fmt(p,2,True)+'%',26,color(p),True,anchor='ra');c.text(1008,y+6,x.get('date','—'),18,MUTED,anchor='ra')
    c.section(822,'달러 · 원자재 · 가상자산','가격 / 직전 관측 대비')
    c.box(48,875,984,431)
    for i,n in enumerate(['달러/원','달러/엔','유로/달러','WTI 선물','금 선물','구리 선물','비트코인']):
        x=a.get(n,{});p=percent(x);y=895+i*56;c.text(70,y,n,24);c.text(646,y,fmt(x.get('value'),2),25,INK,anchor='ra');c.text(835,y,fmt(p,2,True)+'%',25,color(p),True,anchor='ra');c.text(1008,y+5,x.get('date','—'),18,MUTED,anchor='ra')
    ten={x['date']:x['value'] for x in s.get('DGS10',[])};two={x['date']:x['value'] for x in s.get('DGS2',[])};dates=sorted(set(ten)&set(two));date=dates[-1] if dates else None;curve=(ten[date]-two[date])*100 if date else None
    c.wrap(48,1333,f"미 국채 10년-2년 금리차 {fmt(curve,1)}bp · {date or '동일 날짜 자료 없음'}. 주식·선물·환율·가상자산은 거래시간이 다릅니다. 수치는 투자 지시가 아닌 관찰 자료입니다.",984,21)
    return [c.save('02b-us-detail')]

def liquidity_detail():
    d=load('latest-market.json');s=d.get('series',{})
    c=Card('유동성 · 자금시장 상세','거래금리 분포 · 금리차 · 달러 스와프','03B / MORNING','출처: NY Fed / Federal Reserve / FRED',height=1450)
    c.section(246,'단기 자금시장 금리','최근 관측일 기준')
    c.box(48,297,984,380)
    for i,id in enumerate(['SOFR','EFFR','IORB','OBFR','TGCR','BGCR']):
        x=last(s.get(id,[]));y=314+i*58;c.text(70,y,id,27,INK,True);c.text(759,y,fmt(x.get('value'),3)+'%',28,INK,True,anchor='ra');c.text(1008,y+7,x.get('date','—'),20,MUTED,anchor='ra')
    c.section(715,'SOFR 거래금리 분포','금리별 거래 분포 · 거래량은 십억 달러')
    c.box(48,769,984,192)
    sofr=next(iter(sorted([r for r in d.get('nyfed',[]) if r.get('type')=='SOFR'],key=lambda r:r['effectiveDate'],reverse=True)),{})
    for i,(label,key) in enumerate([('25백분위','percentPercentile25'),('75백분위','percentPercentile75'),('99백분위','percentPercentile99'),('거래량','volumeInBillions')]):
        x=70+i*245;c.text(x,791,label,21,MUTED);c.text(x,830,fmt(sofr.get(key),0 if i==3 else 2)+('bn' if i==3 else '%'),31,INK,True)
    c.text(70,919,'기준일 '+sofr.get('effectiveDate','미수집'),18,MUTED)
    c.section(1000,'추가 관찰 지표','같은 날짜가 있는 값만 비교')
    c.box(48,1053,984,208)
    for i,(aa,bb) in enumerate([('SOFR','IORB'),('SOFR','EFFR')]):
        a={r['date']:r['value'] for r in s.get(aa,[])};b={r['date']:r['value'] for r in s.get(bb,[])};dates=sorted(set(a)&set(b));date=dates[-1] if dates else None;v=(a[date]-b[date])*100 if date else None;y=1074+i*55;c.text(70,y,aa+' - '+bb,24);c.text(758,y,fmt(v,1,True)+'bp',27,INK,True,anchor='ra');c.text(1008,y+5,date or '—',19,MUTED,anchor='ra')
    x=last(s.get('SWPT',[]));v=x.get('value');c.text(70,1184,'중앙은행 달러 스와프 잔액',23);c.text(758,1184,'$'+fmt(v/1000 if finite(v) else None,2)+'bn',26,INK,True,anchor='ra');c.text(1008,1190,x.get('date','—'),19,MUTED,anchor='ra')
    c.wrap(48,1290,'높은 금리 구간과 거래량, 준비금 변화를 함께 봅니다. 하루 수치나 고정 임계치만으로 자금시장 경색을 단정하지 않습니다. 미수집 값은 0으로 대체하지 않습니다.',984,20)
    return [c.save('03b-liquidity-detail')]

def korea():
    d=load('korea-latest.json');rows=d.get('rows',[]);chunks=[rows[i:i+3] for i in range(0,len(rows),3)] or [[]];files=[]
    for page,chunk in enumerate(chunks):
        note_y=425+max(1,len(chunk))*285+35
        c=Card('한국 신고가 · 사모 수급',f"{d.get('as_of','—')} 종가 · 시총 5,000억원 이상 · ETF 제외",f'15:40 / {page+1:02}',f"수집 {d.get('collected_at','—')[:16].replace('T',' ')} UTC · KIS / Yahoo Finance",height=note_y+220)
        c.metric(48,244,316,'조건 충족',f'{len(rows)}종목','전체 신고가 중 시총 조건 통과')
        c.metric(382,244,316,'정렬 기준','사모 강도','최근 1년 대비 백분위',GREEN)
        c.metric(716,244,316,'가격 조회율',fmt(d.get('market',{}).get('coverage_pct'))+'%','수급은 잠정·정정 가능')
        for i,r in enumerate(chunk):
            f=r.get('flow',{});y=425+i*285;c.box(48,y,984,270)
            c.text(70,y+17,f'{page*3+i+1:02}',27,GREEN,True);c.fit(126,y+14,r['name'],570,31,INK,True)
            c.text(126,y+58,r['symbol']+' · 시총 '+fmt(r['market_cap_krw']/1e8,0)+'억원',19,MUTED)
            c.text(1008,y+14,fmt(f.get('percentile'),1),40,GREEN,True,anchor='ra');c.text(1008,y+66,'1년 백분위',18,MUTED,anchor='ra')
            c.d.rounded_rectangle((70,y+101,1008,y+111),5,fill='#EDF1F4')
            if finite(f.get('percentile')):c.d.rounded_rectangle((70,y+101,70+max(5,938*f['percentile']/100),y+111),5,fill=GREEN)
            for j,(label,key) in enumerate([('사모 순매수','private_krw'),('외국인','foreign_krw'),('기관 전체','institution_krw')]):
                x=70+j*316;v=f.get(key);c.text(x,y+126,label,19,MUTED);c.text(x,y+156,fmt(v/1e8 if finite(v) else None,1,True)+'억',29,color(v),True)
            c.text(70,y+207,'사모 누적  5일 '+fmt(f.get('private_5d',0)/1e8 if finite(f.get('private_5d')) else None,1,True)+'억   /   20일 '+fmt(f.get('private_20d',0)/1e8 if finite(f.get('private_20d')) else None,1,True)+'억',20,MUTED)
            c.fit(70,y+239,f"수급 {f.get('date','미수집')} · {f.get('status','조회 불가')}",938,16,MUTED)
        if not chunk:c.text(70,470,'조건에 맞는 종목이 없습니다.',28,MUTED)
        c.section(note_y,'강도는 이렇게 읽습니다')
        c.wrap(48,note_y+50,'사모 순매수 ÷ 당일 거래대금을 과거 365일과 비교합니다. 높을수록 해당 종목의 과거 대비 강한 수급입니다. 최소 200개 과거 관측 필요. 사모는 기관에 포함되므로 합산하지 않습니다.',984,20)
        files.append(c.save(f'04-korea-{page+1:02}'))
    return files

kind=sys.argv[1] if len(sys.argv)>1 else 'all'
renderers={'highs':highs,'market':lambda:market()+market_detail(),'liquidity':lambda:liquidity()+liquidity_detail(),'korea':korea}
selected=['highs','market','liquidity'] if kind=='morning' else list(renderers) if kind=='all' else [kind]
files=[]
for key in selected:files.extend(renderers[key]())
print(json.dumps(files))

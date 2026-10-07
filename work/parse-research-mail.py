"""Decode locally staged Gmail raw MIME without publishing email headers or bodies."""
import base64, email, email.policy, json, re, sys
from pathlib import Path
from html.parser import HTMLParser

class Content(HTMLParser):
    def __init__(self):
        super().__init__(); self.text=[]; self.links=[]; self.current=None; self.skip=0
    def handle_starttag(self, tag, attrs):
        a=dict(attrs)
        if tag in ('script','style'): self.skip+=1
        if tag in ('p','br','tr','div'): self.text.append('\n')
        if tag=='a': self.current={'url':a.get('href',''),'label':'','offset':len(''.join(self.text))}
        if tag=='img' and self.current: self.current['label']+=a.get('alt','')
    def handle_endtag(self, tag):
        if tag in ('script','style'): self.skip=max(0,self.skip-1)
        if tag=='a' and self.current: self.links.append(self.current); self.current=None
        if tag in ('p','tr','div'): self.text.append('\n')
    def handle_data(self, data):
        if self.skip: return
        self.text.append(data)
        if self.current: self.current['label']+=data

def parse(p):
    raw=p.read_text().strip(); msg=email.message_from_bytes(base64.urlsafe_b64decode(raw+'='*(-len(raw)%4)),policy=email.policy.default)
    part=next((x for x in msg.walk() if x.get_content_type()=='text/html'),None)
    if part is None: part=next(x for x in msg.walk() if x.get_content_type()=='text/plain')
    b=part.get_payload(decode=True); decoded=None
    # These forwarded messages declare EUC-KR but contain UTF-8 bytes.
    for charset in ('utf-8',part.get_content_charset() or 'cp949','cp949'):
        try: decoded=b.decode(charset); break
        except (UnicodeError,LookupError): pass
    if decoded is None: raise ValueError('Unreadable MIME: '+p.name)
    parser=Content(); parser.feed(decoded)
    text=re.sub(r'\n\s*\n+','\n',''.join(parser.text))
    links=[x for x in parser.links if re.match(r'https://(?:securities\.koreainvestment\.com/download_pdf\.jsp|kis-air\.com/|m\.truefriend\.com/mobile/(?:daily|stock)\.jsp)',x['url'])]
    return {'message_id':p.stem,'subject':str(msg['Subject']),'date':str(msg['Date']),'text':text,'links':links}

if __name__=='__main__':
    result=[parse(p) for p in sorted(Path(sys.argv[1]).glob('*.b64'))]
    print(json.dumps(result,ensure_ascii=False))

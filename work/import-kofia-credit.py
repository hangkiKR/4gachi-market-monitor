"""Import the official KOFIA credit-balance XLSX export (amounts in million KRW)."""
import datetime
import json
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

source = Path(sys.argv[1])
root = Path(__file__).resolve().parent
ns = {'s': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
with zipfile.ZipFile(source) as archive:
    shared = []
    if 'xl/sharedStrings.xml' in archive.namelist():
        shared = [''.join(n.itertext()) for n in ET.fromstring(archive.read('xl/sharedStrings.xml')).findall('s:si', ns)]
    sheet = ET.fromstring(archive.read('xl/worksheets/sheet1.xml'))
    rows = []
    units = []
    for row in sheet.findall('.//s:sheetData/s:row', ns):
        cells = {}
        for cell in row.findall('s:c', ns):
            column = re.sub(r'\d+', '', cell.get('r', ''))
            if cell.get('t') == 'inlineStr':
                value = ''.join(cell.find('s:is', ns).itertext())
            else:
                value = cell.findtext('s:v', '', ns)
                if cell.get('t') == 's':
                    value = shared[int(value)]
            cells[column] = value.strip()
        if int(row.get('r')) < 5:
            units.extend(cells.values())
            continue
        if not re.fullmatch(r'\d{4}/\d{2}/\d{2}', cells.get('A', '')):
            continue
        date = datetime.date.fromisoformat(cells['A'].replace('/', '-')).isoformat()
        total, kospi, kosdaq = [int(cells[c].replace(',', '')) * 1000000 for c in ('B', 'C', 'D')]
        if min(total, kospi, kosdaq) < 0 or abs(total-kospi-kosdaq) > 1000000:
            raise ValueError('Credit balance validation failed: '+date)
        rows.append({'date': date, 'totalKrw': total, 'kospiKrw': kospi, 'kosdaqKrw': kosdaq})
if not any('백만원' in value for value in units) or len(rows) < 180:
    raise ValueError('Expected one-year KOFIA export in million KRW')
rows.sort(key=lambda r: r['date'])
if len({r['date'] for r in rows}) != len(rows):
    raise ValueError('Duplicate dates')
target = root/'runtime-market-bot/report-data/kofia-credit-latest.json'
if target.exists():
    previous = json.loads(target.read_text(encoding='utf-8'))
    if previous.get('rows') and previous['rows'][-1]['date'] > rows[-1]['date']:
        raise ValueError('Refusing older export')
result = {'source':'금융투자협회 신용공여 잔고 추이','sourceUrl':'https://freesis.kofia.or.kr/stat/FreeSIS.do?parentDivId=MSIS10000000000000&serviceId=STATSCU0100000070','retrievedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'originalUnit':'백만원','unit':'KRW','rows':rows}
temporary = target.with_suffix('.json.tmp')
temporary.write_text(json.dumps(result,ensure_ascii=False),encoding='utf-8')
temporary.replace(target)
print(json.dumps({'rows':len(rows),'start':rows[0]['date'],'end':rows[-1]['date']}))

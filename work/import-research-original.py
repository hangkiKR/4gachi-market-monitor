"""Import staged original research; malformed mail never blocks valid messages."""
import argparse, datetime, hashlib, importlib.util, json, re
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
ROOT = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('mime_parser', ROOT / 'parse-research-mail.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def identity_for(title, published, body):
    return hashlib.sha256((title + '|' + published + '|' + body).encode()).hexdigest()[:24]


def record_from_mail(message):
    title = message['subject']
    if '한투증권' not in title:
        return None
    parts = re.split(r'\n제목:[^\n]*\n', message['text'], maxsplit=1)
    if len(parts) != 2:
        raise ValueError('Missing original report boundary')
    body = re.sub(r'[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}', '[이메일 주소 제외]', parts[1].strip())
    if not body or '\ufffd' in body or '\ufffd' in title:
        raise ValueError('Empty body or broken encoding')
    # Only use a date actually present in the original report.
    date = re.search(r'(20\d{2})[.년\s-]+(\d{1,2})[.월\s-]+(\d{1,2})', body)
    if not date:
        raise ValueError('Missing report date')
    published = datetime.date(*(int(date[i]) for i in (1, 2, 3))).isoformat()
    links, seen = [], set()
    for link in message.get('links', []):
        u = urlsplit(link['url'])
        if u.scheme != 'https' or u.username or u.password:
            continue
        if u.hostname not in ('securities.koreainvestment.com', 'kis-air.com', 'm.truefriend.com'):
            continue
        params = parse_qsl(u.query)
        if any(key not in ('file', 'option', 'market', 'date', 'code') for key, _ in params):
            continue
        url = urlunsplit((u.scheme, u.netloc, u.path, urlencode(sorted(params)), ''))
        if url in seen:
            continue
        seen.add(url)
        label = link.get('label', '').strip()
        links.append({'url': url, 'label': label if label and label not in ('button', 'PDF DOWNLOAD') else '보고서 원문 ' + str(len(links) + 1)})
    market = 'US' if any(x in title for x in ('AIR US', 'PCE', '미국', 'SpaceX')) else 'GLOBAL' if any(x in title for x in ('글로벌', 'ESG')) else 'KR'
    return {'id': identity_for(title, published, body), 'published_date': published, 'market': market,
            'category': '메일 원문', 'title': title, 'body': body, 'tickers': [], 'source': '한국투자증권',
            'links': links, 'content_basis': 'original_email'}


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + '.tmp')
    temporary.write_text(json.dumps(value, ensure_ascii=False), encoding='utf-8')
    temporary.replace(path)


def import_originals(source, target, report_path=None, parser=module.parse):
    previous = json.loads(target.read_text(encoding='utf-8')) if target.exists() else {'items': []}
    if not isinstance(previous.get('items'), list):
        raise ValueError('Invalid existing archive; archive preserved')
    items = list(previous['items'])  # Preserve records and IDs used by saved links.
    identities = {identity_for(r['title'], r['published_date'], r['body']) for r in items
                  if r.get('content_basis') == 'original_email'}
    rejected, accepted, skipped, added = [], 0, 0, 0
    if not source.is_dir():
        raise ValueError('Staged mail directory missing; archive preserved')
    for file in sorted(source.glob('*.b64')):
        try:
            record = record_from_mail(parser(file))
            if record is None:
                skipped += 1
                continue
            accepted += 1
            if record['id'] not in identities:
                identities.add(record['id'])
                items.append(record)
                added += 1
        except Exception as error:
            rejected.append({'file': file.name, 'reason': type(error).__name__ + ': ' +
                             (str(error) if isinstance(error, ValueError) else 'Message parsing failed')})
    if added:
        items.sort(key=lambda r: (r.get('published_date', ''), r.get('title', '')), reverse=True)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    status = 'partial' if rejected and accepted else 'failed' if rejected else 'ok'
    result = {**previous, 'schema_version': 2, 'checked_at': now,
              'updated_at': now if added else previous.get('updated_at'),
              'status': status, 'items': items,
              'import_status': {'accepted': accepted, 'added': added, 'skipped': skipped,
                                'rejected_count': len(rejected)}}
    write_json(target, result)
    report = {'checked_at': now, 'status': status, 'original_emails': len(items),
              'accepted': accepted, 'added': added, 'skipped': skipped,
              'rejected_count': len(rejected), 'rejected': rejected, 'mode': 'original_email'}
    if report_path:
        write_json(report_path, report)
    return report


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--source', type=Path, default=ROOT / 'research-private')
    cli.add_argument('--target', type=Path, default=ROOT.parent / 'site/research.json')
    cli.add_argument('--report', type=Path, default=ROOT / 'research-import-status.json')
    args = cli.parse_args()
    print(json.dumps(import_originals(args.source, args.target, args.report), ensure_ascii=False))

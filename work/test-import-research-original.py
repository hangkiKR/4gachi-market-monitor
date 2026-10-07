import base64, importlib.util, json, tempfile, unittest
from email.message import EmailMessage
from pathlib import Path

spec = importlib.util.spec_from_file_location('importer', Path(__file__).with_name('import-research-original.py'))
importer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(importer)


class ImportTests(unittest.TestCase):
    def mail(self, root, name, body):
        message = EmailMessage()
        message['Subject'] = '[한투증권] 원문 보고서'
        message.set_content('전달 메일\n제목: 보고서\n' + body)
        (root / name).write_text(base64.urlsafe_b64encode(message.as_bytes()).decode(), encoding='utf-8')

    def test_valid_survives_bad_mime_and_invalid_dates(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            target = root / 'archive.json'
            old = {'id':'stable-link', 'published_date':'2026-09-01', 'title':'기존 원문', 'body':'기존 본문', 'content_basis':'original_email'}
            target.write_text(json.dumps({'items':[old], 'updated_at':'unchanged'}), encoding='utf-8')
            (root / 'a-bad.b64').write_text('not valid mime')
            self.mail(root, 'b-invalid-date.b64', '2026.02.30\n존재하지 않는 날짜')
            self.mail(root, 'c-valid.b64', '2026.09.28\n원문 전체 문장입니다.\nuser@example.com')
            self.mail(root, 'd-no-date.b64', '날짜가 없는 보고서')
            receipt = importer.import_originals(root, target)
            archive = json.loads(target.read_text(encoding='utf-8'))
            self.assertEqual(receipt['added'], 1)
            self.assertEqual(receipt['rejected_count'], 3)
            self.assertEqual(receipt['status'], 'partial')
            self.assertIn(old, archive['items'])
            new = next(row for row in archive['items'] if row['id'] != 'stable-link')
            self.assertEqual(new['body'], '2026.09.28\n원문 전체 문장입니다.\n[이메일 주소 제외]')
            self.assertEqual(new['published_date'], '2026-09-28')
            self.assertNotIn('summary', new)
            timestamp = archive['updated_at']
            repeated = importer.import_originals(root, target)
            self.assertEqual(repeated['added'], 0)
            self.assertEqual(json.loads(target.read_text(encoding='utf-8'))['updated_at'], timestamp)

    def test_all_rejected_preserves_items_and_updated_at(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            target = root / 'archive.json'
            target.write_text(json.dumps({'items':[], 'updated_at':'2026-09-01T00:00:00Z'}))
            self.mail(root, 'bad.b64', '원문에 날짜 없음')
            receipt = importer.import_originals(root, target)
            self.assertEqual(receipt['status'], 'failed')
            result = json.loads(target.read_text(encoding='utf-8'))
            self.assertEqual(result['items'], [])
            self.assertEqual(result['updated_at'], '2026-09-01T00:00:00Z')

    def test_corrupt_archive_is_never_overwritten(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            target = root / 'archive.json'
            target.write_text('{broken')
            with self.assertRaises(ValueError):
                importer.import_originals(root, target)
            self.assertEqual(target.read_text(), '{broken')


if __name__ == '__main__':
    unittest.main()

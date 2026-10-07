# 4GACHI Market Monitor

2026-10-07 기준 대시보드와 수집·리서치·텔레그램 보고서 코드의 최신 작업본입니다.

## 구성
- `site/`: 글로벌 신고가·이탈 종목, 한국/미국 시황, 시장 맵, 유동성, 예탁금·신용융자, 어닝/경제일정, 리서치 화면. `snapshot.json`과 개인정보를 제거한 `research.json`은 이번 갱신 자료입니다.
- `work/runtime-market-bot/integrated/`: 현재 사용하는 수집기와 텔레그램 이미지 보고서 코드. 현재 작업 경로는 이 경로입니다. 기존 `bot/integrated/`는 이전 버전 보존용이며 새 실행에 사용하지 않습니다.
- `work/automated-refresh.mjs`: 국가별 독립 갱신, 실패 시 이전 자료 복원, 실제 기준일·실패 기록.
- `work/import-research-original.py`: 메일 원문 임포트. 오류 메일만 제외하고 정상 원문은 요약 없이 반영합니다.
- `work/AUTOMATION-RECOVERY.md`: 자동화 복구 내역과 미해결 배포 권한 문제.
- `automation/schedules.json`: 기존 Codex 예약의 시간·모델·실행 절차 인수인계용 명세. 이 파일을 복제하는 것만으로 예약이 등록되지는 않습니다.

## 실행
Node.js와 Python이 필요합니다. 저장소 루트에서:

```sh
node work/automated-refresh.mjs --mode=morning --plan
node work/automated-refresh.mjs --mode=morning
node work/automated-refresh.mjs --mode=afternoon
node work/automated-refresh.mjs --mode=full
node --test work/test-automated-refresh.mjs
python work/test-import-research-original.py
cd site
npm run build
```

수집 전 `work/runtime-market-bot/.env.example`의 키 이름을 참고해 로컬 비밀정보 파일을 별도로 만들고 `MARKET_BOT_ENV`에 해당 경로를 지정합니다. 키와 토큰은 저장소에 넣지 않습니다. 이미지 렌더러 등 일부 기존 코드에는 원래 Windows PC의 Python·폰트 경로가 남아 있으므로 다른 PC로 옮길 때 확인해야 합니다. Python 이미지 렌더러에는 Pillow가 필요합니다.

시세 모집단·88% 검증 기준을 유지합니다. 한국은 시총 2천억원 미만과 거래정지 종목을 제외합니다. 미국·중국·대만은 오전, 한국·일본은 오후에 갱신합니다. 수동 실행은 별도 예약이나 텔레그램 발송을 실행하지 않습니다. 기존 `bot.mjs`/`schedule.mjs`는 이전 독립 봇 코드이며 Codex 예약과 중복 실행하지 마세요. Gmail 원문은 연결된 Gmail 도구로 별도 수집한 뒤 임포트합니다.

## 검증·배포 상태
이번 작업에서 Node 테스트 4개, Python 테스트 3개 및 사이트 빌드가 통과했습니다. 자료는 신고가 65종목, 한국 수급 19종목, 리서치 원문 173건이며 각 자료의 실제 기준일은 JSON에 보존됩니다. 예탁금·신용융자 기준일은 2026-10-02입니다.

GitHub 업로드와 Sites 게시 권한은 별개입니다. 현재 공개 주소는 https://global-highs-tracker-copy.hangkicoin.chatgpt.site 입니다. 이번 최신 작업본은 로컬 빌드까지 완료했지만 Sites 인증정보 전달 호출이 승인 정책에 막혀 공개 배포는 미완료입니다. 예약 등록만으로 무인 배포 성공이 검증되는 것은 아닙니다.

API 키, 토큰, 원본 MIME 메일, 수집 캐시, 로그, 의존성 폴더와 이전 배포 압축파일은 포함하지 않습니다. 이 저장소의 데이터는 고정 스냅샷이며 자동으로 최신값이 되는 것은 아닙니다.

### 데이터 파일 보관
최신 표시 데이터는 검토 가능한 크기의 `site/data-parts/*.part`에 나누어 보관했습니다. `site` 폴더에서 빌드하면 `snapshot.json`과 `research.json`을 자동 복원합니다. 직접 API 갱신한 로컬 JSON이 있으면 그 자료를 우선 사용합니다. API 키는 이 데이터나 소스에 포함되지 않습니다.

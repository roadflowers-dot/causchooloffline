# 오프라인 게임 허브

인터넷 없이 **혼자 즐기는 오프라인 게임** 허브입니다.
한 번 접속하면 비행기·지하철 등 인터넷이 없는 곳에서도 플레이할 수 있고,
내가 가진 HTML 게임 파일을 추가해 오프라인으로 즐길 수도 있습니다.

배포 주소: https://causchooloffline.web.app

## 기능

- **기본 게임 16종** (모두 직접 만든 오리지널 게임, `public/games/<id>/index.html`)
  | 게임 | 설명 |
  |---|---|
  | 🟨 큐브 러너 | 자동으로 달리며 가시·블록을 점프로 피하는 러너 (꾹 누르면 연속 점프) |
  | 🐍 스네이크 | 먹이를 먹고 길어지는 뱀 (키보드·스와이프·화면 버튼) |
  | 🧱 벽돌깨기 | 패들로 공을 튕겨 벽돌을 깨는 레벨제 게임, 파워업(넓게·+1 공·느리게·관통·목숨+1) |
  | 💣 지뢰찾기 | 초급·중급·고급, 깃발 모드·길게 누르기 지원 |
  | 🚀 별똥별 슈터 | 운석·외계 우주선을 쏘는 세로 슈팅, 파워업(최대 10발)·방어막 |
  | 🧩 스도쿠 | 유일해 문제 자동 생성(쉬움·보통·어려움), 메모·힌트·되돌리기, 진행 자동 저장 |
  | ⚫ 오목 | 컴퓨터와 대결(쉬움·보통·어려움), 무르기, 전적 기록 |
  | 🔢 슬라이드 퍼즐 | 3×3·4×4·5×5, 줄 단위 밀기, 최소 이동 기록 |
  | 🃏 짝 맞추기 | 카드 뒤집기 기억력 게임, 12·16·24장 |
  | 🏎️ 도로 질주 | 4차선 회피 레이싱, 코인·니트로 |
  | 🂡 솔리테어 | 클론다이크(한 장/세 장 뽑기), 탭 자동 이동·드래그, 되돌리기, 자동 완성 |
  | 🔨 두더지 잡기 | 30초 타임어택, 황금 두더지·폭탄·콤보 |
  | ⚾ 숫자 야구 | 3·4자리 스트라이크/볼 추리, 아닌 숫자 메모 |
  | 🪱 지렁이 아레나 | .io 스타일, 봇 12마리, 부스트, 미니맵·순위표 |
  | 🎵 리듬 탭 | 즉석 합성 음악 3곡, 4줄 판정·콤보·랭크, 싱크 보정 |
  | 🌀 미로 탈출 | 스테이지마다 커지는 미로, 자동 달리기, 어둠 모드 |
- **파일로 게임 추가**: `.html` 파일 하나, 게임이 든 `.zip`, 게임 폴더(선택 또는 드래그)를 올리면
  브라우저 IndexedDB에 저장되고, 서비스 워커가 `/local-games/<id>/...` 경로로 제공해 **오프라인으로 실행**됩니다.
  - zip 안의 `index.html`을 자동으로 시작 파일로 인식 (여러 HTML이면 선택 가능)
  - 이미지·소리·JS·CSS·wasm 등 여러 파일로 된 게임 지원, 윈도우 한글 파일명 zip 지원
  - 게임별 이름/아이콘 수정, **ZIP으로 내보내기**(다른 기기로 옮기기), 삭제
- **기기 간 동기화 (구글 로그인)**: 로그인하면 추가한 게임이 Firestore에 올라가고, 다른 기기에서 같은 계정으로
  로그인하면 자동으로 내려받아 그 기기에서도 오프라인 플레이 가능. 이름 변경·삭제도 모든 기기에 반영.
  - 게임 파일 전체를 gzip 압축해 900KB 조각으로 나눠 `users/{uid}/games/{id}/chunks/{n}`에 저장 (무료 요금제용, Cloud Storage 미사용)
  - 게임 하나당 압축 후 약 22MB까지. 더 큰 게임은 "📱 이 기기만"으로 표시되고 그 기기에만 저장
  - 보안 규칙(`firestore.rules`): 각 사용자는 자기 게임만 읽고 쓸 수 있음
  - 무료(Spark) Firestore 한도: 전체 저장 1GiB(모든 사용자 합계), 하루 읽기 5만·쓰기 2만 회
- **PWA**: 홈 화면에 추가, 전체화면 플레이, 최고 기록은 기기에 저장
- 서버·DB 없이 동작 → Firebase **무료(Spark) 요금제의 Hosting만** 사용

> 추가한 게임은 그 브라우저에만 저장됩니다. 게임 안의 경로는 `img/a.png`처럼 상대 경로여야 하며,
> 추가한 게임은 허브와 같은 출처에서 실행되므로 믿을 수 있는 게임 파일만 추가하세요.

## 구조

```
public/
  index.html             # 허브 앱 셸
  css/style.css
  js/app.js              # 화면(홈·플레이·추가·관리)과 파일 처리
  js/db.js               # IndexedDB 저장소 (페이지와 서비스 워커가 공유)
  js/zip.js              # ZIP 읽기/쓰기 (외부 라이브러리 없음)
  js/sync.js             # 구글 로그인 + Firestore 동기화
  vendor/firebase/       # Firebase JS SDK (오프라인 캐시를 위해 사이트에 포함)
  sw.js                  # 오프라인 캐시 + 내 게임 파일 제공 (배포 시 VERSION 올리기)
  games/<id>/index.html  # 기본 게임 (새 게임을 넣으면 app.js의 BUILTIN, sw.js의 ASSETS에도 추가)
  manifest.webmanifest, icon.svg
firebase.json, .firebaserc
firestore.rules          # Firestore 보안 규칙 (배포 시 함께 올라감)
```

빌드 과정이 없는 순수 HTML/CSS/JS 입니다.

## 로컬 실행

```bash
cd public && python3 -m http.server 8000
```

## Firebase 배포 (무료 Spark 요금제)

1. Firebase 콘솔에서 프로젝트 ID `causchooloffline` 으로 프로젝트 생성 (요금제는 Spark 그대로)
2. 로그인 (설치 없이 `npx`로 실행, 맥에서 권한 오류가 나지 않음)

```bash
npx firebase-tools login
```

3. Firebase 콘솔에서 **Authentication → Google 로그인 사용 설정**, **Firestore Database 생성**(위치 asia-northeast3)

4. 배포 (사이트 + Firestore 보안 규칙)

```bash
npx firebase-tools deploy --only hosting,firestore
```

### 로컬에서 동기화 테스트 (에뮬레이터)

`http://localhost:<포트>/?emulator` 로 열면 Auth(9099)·Firestore(8080) 에뮬레이터에 연결됩니다.

`.firebaserc`에 기본 프로젝트가 `causchooloffline`으로 지정되어 있어 위 명령만으로 https://causchooloffline.web.app 에 배포됩니다.

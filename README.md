# 오프라인 게임 허브

모여서 함께하는 **오프라인 게임**을 휴대폰 하나로 진행할 수 있는 웹 허브입니다.
기본 게임을 바로 플레이하거나, 나만의 게임을 만들고 파일·링크로 불러오고 공유할 수 있습니다.

배포 주소: https://causchooloffline.web.app

## 기능

- **기본 게임 9종**: 라이어 게임, 마피아, 스피드 퀴즈, 몸으로 말해요, 초성 퀴즈, 밸런스 게임, 질문 카드, 벌칙 뽑기, 팀 나누기
- **게임 만들기**: 4가지 엔진 중 하나를 골라 내용만 채우면 새 게임 완성
  | 엔진 | 용도 |
  |---|---|
  | `role` 역할 배정 | 휴대폰을 돌려가며 각자 비밀 역할·제시어 확인 (+토론 타이머, 결과 공개) |
  | `cards` 단어 카드 | 제한 시간 동안 정답/패스, 라운드별 점수판, 초성 모드 |
  | `draw` 랜덤 뽑기 | 질문·벌칙 등 목록에서 무작위 뽑기 (중복 허용/불허) |
  | `teams` 팀 나누기 | 참가자를 무작위로 N개 팀에 배정 |
- **불러오기 / 공유**: JSON 파일 내보내기·불러오기, 전체 백업, 공유 링크(링크에 게임 데이터 포함)
- **오프라인 동작**: 서비스 워커(PWA)로 한 번 접속하면 인터넷 없이도 실행, 홈 화면에 추가 가능
- 서버·DB 없이 동작 → Firebase **무료(Spark) 요금제의 Hosting만** 사용

> 만든 게임은 브라우저의 localStorage에 저장됩니다. 다른 기기로 옮길 때는 "전체 내보내기" 또는 공유 링크를 사용하세요.

## 구조

```
public/
  index.html            # 앱 셸
  css/style.css
  js/games.js           # 기본 게임 데이터 (여기에 게임을 추가하면 기본 목록에 포함)
  js/app.js             # 라우팅, 엔진, 에디터, 불러오기
  sw.js                 # 오프라인 캐시 (배포 시 파일이 바뀌면 VERSION 올리기)
  manifest.webmanifest, icon.svg
firebase.json, .firebaserc
```

빌드 과정이 없는 순수 HTML/CSS/JS 입니다.

## 로컬 실행

```bash
cd public && python3 -m http.server 8000
```

## Firebase 배포 (무료 Spark 요금제)

1. Firebase 콘솔에서 프로젝트 ID `causchooloffline` 으로 프로젝트 생성 (요금제는 Spark 그대로)
2. CLI 설치 및 로그인

```bash
npm install -g firebase-tools
```

```bash
firebase login
```

3. 배포

```bash
firebase deploy --only hosting
```

`.firebaserc`에 기본 프로젝트가 `causchooloffline`으로 지정되어 있어 위 명령만으로 https://causchooloffline.web.app 에 배포됩니다.

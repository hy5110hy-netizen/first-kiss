# 첫 키스 — Live2D 프로토타입 (v0.3)

첫 데이트가 끝난 밤, 상대의 신호를 읽으며 천천히 다가가는 감성 시뮬레이션.
Pixi.js + Live2D(Cubism 4) 웹 앱을 Capacitor로 감싸 iOS 앱으로 배포합니다.

## 로컬 실행
```bash
npm install
npm run dev        # 브라우저에서 http://localhost:5173
npm run build      # dist/ 생성
```

## 구조
| 파일 | 내용 |
|---|---|
| `src/main.ts` | 게임 로직: 접근 단계(신호 읽기), 선택지, 키스 단계(리듬·손·깊이), 결말 |
| `src/audio.ts` | WebAudio 합성: 음악, 심장박동, 숨소리, 키스음 |
| `src/bg.ts` | 한강 야경 배경, 부케, 손 그림 등 절차 생성 그래픽 |
| `public/models/Haru` | Live2D 샘플 모델 (`.moc3`는 `src/assets`에 번들 내장) |
| `ios/` | Capacitor iOS 프로젝트 (Swift Package Manager) |
| `.github/workflows/testflight.yml` | GitHub Actions → TestFlight 자동 업로드 |

## TestFlight 배포 (최초 1회 설정)
1. **Apple Developer Program** 가입 (연 99달러).
2. **App Store Connect → 앱 → +** 로 새 앱 생성
   - 번들 ID: `com.firstkiss.prototype` (Certificates, Identifiers & Profiles에서 먼저 등록)
   - 다른 번들 ID를 쓰려면 GitHub 저장소 **Settings → Variables**에 `BUNDLE_ID` 추가
3. **App Store Connect → 사용자 및 액세스 → 통합 → App Store Connect API → 팀 키 생성**
   - 역할: **Admin** (클라우드 서명으로 인증서를 자동 생성하려면 필요)
   - `.p8` 파일 다운로드 (한 번만 받을 수 있음), Key ID, Issuer ID 기록
4. **GitHub 저장소 → Settings → Secrets and variables → Actions** 에 추가

   | 이름 | 값 |
   |---|---|
   | `ASC_KEY_ID` | API 키 ID |
   | `ASC_ISSUER_ID` | Issuer ID |
   | `ASC_KEY_P8` | `.p8` 파일 내용 전체 (`-----BEGIN PRIVATE KEY-----` 포함) |
   | `APPLE_TEAM_ID` | 개발자 계정 팀 ID (developer.apple.com → Membership) |

5. **Actions → iOS TestFlight → Run workflow** 실행 (또는 `v0.3.0` 같은 태그 푸시)
6. 업로드 후 10~30분 처리되면 App Store Connect → TestFlight에서 **내부 테스터**로 본인 추가 → iPhone의 TestFlight 앱에서 설치

> 내부 테스트(최대 100명, 팀 구성원)는 심사가 없습니다. 외부 테스터에게 배포하려면 베타 심사를 거칩니다.

## Mac에서 직접 빌드하기
```bash
npm run ios:sync
npm run ios:open   # Xcode에서 팀 선택 후 ▶ 실행
```

## 라이선스 주의
`public/models/Haru`와 `src/assets/Haru.moc3`는 Live2D Inc.의 샘플 데이터입니다(© Live2D Inc.).
**검증·테스트용으로만 사용**하고, 정식 출시 전에 오리지널 캐릭터로 교체해야 합니다.
Live2D Cubism Core는 Live2D Proprietary Software License를 따릅니다.

## 카메라 입술 인식 (v0.4, iOS)

- 타이틀 화면의 **📷 카메라로 입술 조작** 버튼으로 켜고 끕니다. 설정은 기기에 저장됩니다.
- iPhone 전면 TrueDepth 카메라(ARKit 얼굴 추적)로 `jawOpen`·`mouthFunnel`·`mouthPucker` 값을 읽어 입술 위치(-1..1)로 바꿉니다. 사람마다 입 크기가 달라서 범위는 자동으로 보정합니다.
- 인식과 반응 지연(약 0.2초)을 보정해 그녀의 리듬과 비교합니다. 얼굴이 안 보이면 드래그 조작으로 돌아갑니다.
- 영상은 저장하거나 전송하지 않습니다. 앱스토어에 출시할 때는 앱 개인정보 항목과 심사 메모에 얼굴 데이터 사용 목적을 적어야 합니다.
- 파일: `ios/App/App/LipTrackerPlugin.swift`, `MainViewController.swift`, `src/lipcam.ts`
- Face ID가 없는 기기(iPhone SE 등)에서는 버튼이 표시되지 않습니다.

## v0.4.1 키스 조작 개선

- 오른쪽 리듬 바를 없앴습니다. 이제 **하루의 입술을 따라 열고 닫으면** 됩니다.
- 내 입술이 반투명하게 겹쳐 보이고, 리듬이 잘 맞으면 분홍빛으로 빛납니다.
- 내 입술 움직임에 하루가 반응합니다. 입술이 같이 열리고, 고개가 따라오고, 내밀면 같이 오므리고, 잘 맞으면 미소 짓습니다.

## v0.5.0 재미 요소

- **하트 HUD**: 위쪽 두 바 대신 하트 하나를 씁니다. 차오르면 여운이 쌓이는 것이고, 파랗게 식거나 떨리거나 금이 가면 하루가 불편하다는 뜻입니다. 심장 박동에 맞춰 뜁니다.
- **카메라 동작** (iPhone TrueDepth)
  - 다가가기: 얼굴을 화면에 가까이 가져가면 다가갑니다. 확 들이대면 하루가 놀랍니다.
  - 눈 감기: 하루가 실눈을 뜰 때 눈을 감고 있으면 보너스, 뜨고 있으면 "눈 감아요!"
  - 고개 기울이기: 하루가 기울인 반대쪽으로 고개를 기울입니다. 같은 쪽이면 코가 콩 부딪힙니다.
  - 미소 엔딩: 키스 후 하루가 웃을 때 같이 웃어 주면 특별 엔딩이 나옵니다.
  - 카메라가 없으면 버튼, 옆으로 밀기, 방향키로 대신합니다.
- **하루의 장난**: 하루가 입술을 살짝 떼면 기다리세요. 쫓아가면 "급하긴…", 기다리면 하루가 먼저 다시 입을 맞춥니다.
- **돌발 상황**: 챕터마다 다릅니다. 휴대폰, 행인, 불꽃놀이, 우산, 천둥, 첫눈, 종소리가 있고, 5초 안에 하나를 고릅니다.
- **챕터 3개**: 한강의 밤 → 비 오는 날(우산, 비) → 빛의 거리(크리스마스, 눈). 키스에 성공하면 다음 챕터가 열립니다.
- **추억 앨범**: 순간을 카드 19장으로 모읍니다. 장면을 캡처해서 기기에 저장합니다.

## v0.5.1

- **고개 따라가기(숨바꼭질)**: 키스 도중 하루가 고개를 이리저리 피합니다. 폰은 그대로 두고 화살표 쪽으로 **고개를 돌려** 따라가면 됩니다. 4박자이고, 맞출 때마다 콤보와 하트 조각을 얻습니다. 전부 맞추면 하루가 먼저 입을 맞추고 카드 「숨바꼭질 키스」가 나옵니다. 카메라가 없으면 옆으로 밀거나 방향키를 씁니다.
- **하트 조각**: 이벤트에 성공할 때마다 모이는 보상으로, 기기에 누적됩니다. 타이틀과 결과 화면에 표시됩니다.
- **메롱**: 다가가는 단계에서 하루가 나를 볼 때 혀를 내밀면 하루가 웃습니다. 분위기가 풀리고 긴장이 줄어듭니다. 너무 자주 하면 삐집니다. 키스 중에는 혀 인식을 쓰지 않습니다.
- ARKit 추가 값: `yaw`(고개 좌우 돌림), `tongueOut`

## v0.5.2 카메라 권한 흐름

- 카메라를 처음 켤 때 안내 팝업이 먼저 뜹니다. **계속**을 누르면 iOS 권한 창이 나옵니다.
- 권한이 꺼져 있으면 팝업의 **설정 열기**로 iOS 설정의 첫 키스 화면으로 바로 이동합니다. 설정에서 켜고 돌아오면 자동으로 카메라가 켜집니다.
- 수정: 설정에서 권한을 켜고 돌아와도 "권한 꺼짐" 상태가 남아 있던 문제

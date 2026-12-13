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

# 서린의 파츠와 캐릭터 교체 방법

## 현재 게임

기본 캐릭터는 `src/seorin/rig.ts`의 `createSeorin()`에서 생성한다. `atlas.webp`(2048 × 2048)는 게임용으로 압축한 파츠 모음이다. `regions.json`의 각 배열은 앞 네 값이 텍스처상의 x, y, 폭, 높이이고 뒤 네 값이 원화에서의 x, y, 폭, 높이다. 원점은 왼쪽 위다.

`src/character.ts`의 `Character`가 두 렌더러의 공통 인터페이스다. `view`는 게임 월드에 배치할 객체다. `face`는 확대와 터치 판정에 쓰는 눈 중심과 기준 높이이고, `mouth()`는 입술 가이드의 전역 좌표를 돌려준다. `apply(pose, dt)`에는 프레임마다 표정과 경과 시간(초)을 전달한다.

한국어 대사는 iOS의 AVSpeechSynthesizer 또는 브라우저의 speechSynthesis가 읽는다. 기기와 설치 음성에 따라 결과가 달라진다. 재생 시작과 단어 경계를 기준으로 한글 음절의 입 벌림을 추정한다. 음성이 중단되거나 다음 대사로 바뀌면 이전 발화의 콜백을 무시한다. 음성 녹음 파일은 들어 있지 않다.

## 원화

별도 제작 원본 `Seorin-Parts.psd`는 1700 × 2840 px, sRGB, 24개 래스터 레이어다. L과 R은 화면에서 보는 방향이다. 편집용 PSD는 앱 배포 파일에 포함시키지 않는다.

| 레이어 | 개수 | 작업할 때 참고할 점 |
| --- | ---: | --- |
| BackHair, Neck, CoatAndKnit, Face | 4 | 목과 턱이 만나는 부분, 머리 뒤쪽이 회전할 때 비는 부분을 확인한다. 코는 얼굴에, 니트는 코트에 포함되어 있다. |
| EyeL/R, BrowL/R, ClosedL/R | 6 | 뜬 눈, 눈썹, 감은 눈이다. 감은 눈은 기본 숨김이다. 눈을 감을 때 홍채와 동공도 함께 가린다. |
| IrisL/R, IrisFullL/R, PupilL/R | 6 | Iris는 정면 합성용이다. 시선 이동에는 Iris를 끄고 숨겨 둔 IrisFull을 켠 뒤 흰자 내부에 홍채와 동공을 클리핑한다. |
| Lips, Speak | 2 | 다문 입과 말하는 입이다. 정면에서는 Speak가 숨겨져 있다. 상용 리깅에서 큰 개구와 측면 표정이 필요하면 윗입술, 아랫입술, 치아와 입 안을 추가 분리하고 가려진 영역을 그려 넣는다. |
| FringeL/R, CurlL/R | 4 | 앞머리와 옆머리다. 뿌리는 고정하고 끝단으로 갈수록 지연을 늘린다. |
| Moon, Pearl | 2 | 귀 장식과 진주다. 진주는 위쪽 연결점을 회전축으로 쓴다. |

## 향후 Cubism 모델 사용

1. 위 원화를 Cubism Editor에서 불러오고 필요한 세부 레이어와 가려진 영역을 보완한다. 각 파츠의 메시, 디포머, 키폼, 눈 마스크와 물리 연산을 설정한다. PSD에는 이 리깅 데이터가 들어 있지 않다.
2. 얼굴에 이름이 `Head`인 히트 영역을 설정한다. 기본 로더는 영역 높이의 52% 지점을 눈 중심, 거기서 32.8% 아래를 입 중심으로 추정한다. 실제 모델의 중립 자세와 고개 회전에서 입술 위치를 확인하고 필요하면 `src/live2d.ts`의 좌표 함수를 조정한다.
3. 현재 패키지의 Cubism 4 로더와 Core에 맞는 버전으로 내보낸다. `public/models/Seorin/Seorin.model3.json`과 이 JSON이 참조하는 .moc3, 텍스처, 물리 파일 등을 상대 경로와 대소문자까지 일치하게 배치한다. 배포 전에는 사용하는 모델과 SDK의 이용 조건을 확인한다.
4. 프로젝트 루트에 `.env.local`을 만들고 `VITE_SEORIN_LIVE2D=1`을 지정한다. 개발 서버를 다시 시작하거나 `npm run ios:sync`로 다시 빌드한다. 원래 PixiJS 버전으로 돌아가려면 설정을 지우고 다시 빌드한다. 모델이 없으면 옵션을 켜지 않는다.
5. 실제 기기에서 표정, 눈 깜빡임, 미소 엔딩, 음소거와 발화 취소, 입술 가이드, 터치 위치와 세 챕터의 앨범 캡처를 확인한다.

| 동작 | 게임에서 전달하는 파라미터 |
| --- | --- |
| 고개와 몸 | ParamAngleX, ParamAngleY, ParamAngleZ, ParamBodyAngleX, ParamBodyAngleZ, ParamBreath |
| 눈과 시선 | ParamEyeLOpen, ParamEyeROpen, ParamEyeLSmile, ParamEyeRSmile, ParamEyeBallX, ParamEyeBallY |
| 눈썹 | ParamBrowLY, ParamBrowRY, ParamBrowLAngle, ParamBrowRAngle, ParamBrowLForm, ParamBrowRForm |
| 표정과 발화 | ParamMouthForm, ParamMouthOpenY, ParamTere, ParamTear |

입 벌림, 눈 뜨기, 호흡은 0에서 1까지, 입꼬리와 눈동자 방향은 -1에서 1까지 사용한다. 눈 깜빡임과 호흡은 게임이 제어한다. Cubism 모델을 연결한 뒤 모션이 같은 파라미터를 중복 제어하지 않는지 확인한다.

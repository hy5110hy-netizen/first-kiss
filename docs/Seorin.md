# 서린의 파츠와 캐릭터 교체 방법

## 현재 게임

기본 캐릭터는 `src/seorin/rig.ts`의 `createSeorin()`에서 생성한다. `atlas.webp`(2048 × 2048)는 게임용으로 압축한 파츠 모음이다. `regions.json`의 각 배열은 앞 네 값이 텍스처상의 x, y, 폭, 높이이고 뒤 네 값이 원화에서의 x, y, 폭, 높이다. 원점은 왼쪽 위다.

`src/character.ts`의 `Character`가 두 렌더러의 공통 인터페이스다. `view`는 게임 월드에 배치할 객체다. `face`는 확대와 터치 판정에 쓰는 눈 중심과 기준 높이를 담는다. `faceFrame`이 있으면 볼과 머리카락의 터치 위치가 고개 회전을 따라간다. 목과 허리는 몸을 기준으로 한다. `mouth()`는 입술 가이드와 드래그 판정, 확대 중심에 쓰는 현재 입의 전역 좌표를 돌려준다. `apply(pose, dt)`에는 프레임마다 표정과 경과 시간(초)을 전달한다.

한국어 대사는 iOS의 AVSpeechSynthesizer 또는 브라우저의 speechSynthesis가 읽는다. 기기와 설치 음성에 따라 결과가 달라진다. 재생 시작과 단어 경계를 기준으로 한글 음절의 입 벌림을 추정한다. 음성이 중단되거나 다음 대사로 바뀌면 이전 발화의 콜백을 무시한다. 음성 녹음 파일은 들어 있지 않다.

## 자세와 표정

`src/seorin/geometry.ts`는 양쪽 홍채 중심을 잇는 선이 수평이 되도록 목 관절 (548, 531)을 기준으로 원화의 기울기를 보정한다. 이 자세에서 고개 각도는 0도다. 원화를 교체할 때는 `neck`과 `lip`도 확인한다.

화면 오른쪽이 양수다. 사용자가 고개를 오른쪽으로 기울이면 서린은 왼쪽으로 최대 17도 기울인다. 3도 이내의 흔들림은 무시한다. 네 박자 이벤트에서는 서린이 먼저 기울이고, 화살표와 점선은 사용자가 움직일 방향을 가리킨다. 입력 후 0.38초 동안 자세를 유지한다.

`src/motion.ts`에서 시선, 눈꺼풀, 입꼬리, 고개, 어깨의 반응 속도를 조절한다. 눈을 감는 속도와 뜨는 속도는 `blinkOpen`에서 따로 정한다. 머리카락과 귀걸이의 지연과 반동은 `rig.ts`에서 처리한다.

## 원화

편집용 원본 `Seorin-Portrait.psd`는 1024 × 1536 px, sRGB, 26개 래스터 레이어다. L과 R은 화면에서 보는 방향이다. 게임용 아틀라스에는 24개 파츠가 들어가며 앱에는 PSD가 포함되지 않는다.

`landmarks.json`에는 원화에 맞춘 눈과 입술의 곡선이 있다. L과 R의 각 점은 [x, 위 눈꺼풀 y, 아래 눈꺼풀 y], lip의 각 점은 [x, 두 입술이 만나는 y] 순서다. 왼쪽 홍채 중심은 (423, 368), 오른쪽은 (575, 329), 입은 (548, 490)이다. 눈 모양이나 위치를 바꿀 때는 이 좌표와 `regions.json`, `rig.ts`의 기준점도 함께 갱신한다.

| 레이어 | 개수 | 작업할 때 참고할 점 |
| --- | ---: | --- |
| BackHair, Neck, CoatAndKnit, Face | 4 | 목과 턱이 만나는 부분, 머리 뒤쪽이 회전할 때 비는 부분을 확인한다. 코는 얼굴에, 니트는 코트에 포함되어 있다. |
| EyeL/R, BrowL/R, ClosedL/R | 6 | 뜬 눈, 눈썹, 감은 눈이다. 감은 눈은 기본 숨김이다. 눈을 감을 때 홍채와 동공도 함께 가린다. |
| WhiteL/R, IrisL/R, IrisFullL/R | 6 | 흰자와 홍채다. 동공과 빛 반사는 홍채에 포함된다. PSD의 Iris는 기본 표정용이다. 게임에서는 전체 홍채(IrisFull)를 Iris로 저장하고 흰자와 함께 눈꺼풀 곡선으로 가린다. |
| UpperLip, LowerLip, MouthInside, Smile | 4 | 윗입술과 아랫입술이 같은 곡선을 따라 벌어진다. 깨물 때는 아랫입술을 당긴다. 입 안과 미소는 기본 숨김이다. 게임에서는 입 안을 펼친 텍스처를 메시로 변형한다. |
| FringeL/R, WispL/R | 4 | 앞머리와 옆머리다. 뿌리는 고정하고 끝단으로 갈수록 지연을 늘린다. |
| Moon, Pearl | 2 | 귀 장식과 진주다. 진주는 위쪽 연결점을 회전축으로 쓴다. |

## 향후 Cubism 모델 사용

1. 위 원화를 Cubism Editor에서 불러오고 필요한 세부 레이어와 가려진 영역을 보완한다. 각 파츠의 메시, 디포머, 키폼, 눈 마스크와 물리 연산을 설정한다. PSD에는 이 리깅 데이터가 들어 있지 않다.
2. 얼굴에 이름이 `Head`인 히트 영역을 설정한다. 기본 로더는 영역 높이의 52% 지점을 눈 중심, 거기서 32.8% 아래를 입 중심으로 추정한다. 실제 모델의 중립 자세와 고개 회전에서 입술 위치를 확인하고 필요하면 `src/live2d.ts`의 좌표 함수를 조정한다.
3. 현재 패키지의 Cubism 4 로더와 Core에 맞는 버전으로 내보낸다. `public/models/Seorin/Seorin.model3.json`과 이 JSON이 참조하는 .moc3, 텍스처, 물리 파일 등을 상대 경로와 대소문자까지 일치하게 배치한다. 배포 전에는 사용하는 모델과 SDK의 이용 조건을 확인한다.
4. Live2D 모델이 기본이다. 개발 서버를 다시 시작하거나 `npm run ios:sync`로 다시 빌드한다. 원래 PixiJS 버전은 `npm run build:coderig`/`npm run dev:coderig`(`VITE_SEORIN_LIVE2D=0`)로 빌드한다. 모델 파일이 없으면 이 방법으로 코드 리그를 쓴다.
5. 실제 기기에서 표정, 눈 깜빡임, 미소 엔딩, 음소거와 발화 취소, 입술 가이드, 터치 위치와 세 챕터의 앨범 캡처를 확인한다.

| 동작 | 게임에서 전달하는 파라미터 |
| --- | --- |
| 고개와 몸 | ParamAngleX, ParamAngleY, ParamAngleZ, ParamBodyAngleX, ParamBodyAngleZ, ParamBreath |
| 눈과 시선 | ParamEyeLOpen, ParamEyeROpen, ParamEyeLSmile, ParamEyeRSmile, ParamEyeBallX, ParamEyeBallY |
| 눈썹 | ParamBrowLY, ParamBrowRY, ParamBrowLAngle, ParamBrowRAngle, ParamBrowLForm, ParamBrowRForm |
| 표정과 발화 | ParamMouthForm, ParamMouthOpenY, ParamTere, ParamTear |

입 벌림, 눈 뜨기, 호흡은 0에서 1까지, 입꼬리와 눈동자 방향은 -1에서 1까지 사용한다. 눈 깜빡임과 호흡은 게임이 제어한다. Cubism 모델을 연결한 뒤 모션이 같은 파라미터를 중복 제어하지 않는지 확인한다.

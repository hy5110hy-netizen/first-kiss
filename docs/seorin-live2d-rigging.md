# 서린 Live2D 리깅 명세서

게임(`src/live2d.ts`)이 그대로 불러 쓸 수 있도록 만든 리깅 기준입니다.
직접 리깅하거나 외주를 맡길 때 이 문서와 `live2d/Seorin_rig.psd`를 함께 쓰세요.

## 1. 원본 PSD — `live2d/Seorin_rig.psd`
- 1024×1536, 25개 레이어. 눈높이를 수평으로 맞췄고(원화는 약 14.4° 기울어져 있었음) 입·턱 비대칭 보정도 반영했습니다.
- 다시 만들려면 `python3 tools/make_live2d_psd.py`를 실행합니다(아틀라스에서 자동 생성).
- 숨김 레이어(대체 그림): `Eye_L_Closed`, `Eye_R_Closed`(감은 눈), `Mouth_Smile`(활짝 웃는 입), `Mouth_Inside`(입 안), `Cheek_Blush`(홍조)

| 레이어 (아래 → 위) | 용도 |
|---|---|
| Body_Neck, Body_Coat | 목, 몸 (Coat가 목 아래를 덮음) |
| Hair_Back | 뒷머리 |
| Face | 얼굴 피부 (윤곽, 코, 귀 포함) |
| Cheek_Blush | 홍조 (숨김, ParamTere로 불투명도) |
| Eye_*_White → Iris → Lid → Closed, Brow_* | 흰자, 홍채, 속눈썹 윤곽, 감은 눈, 눈썹 |
| Mouth_Inside, Mouth_LipLower, Mouth_LipUpper, Mouth_Smile | 입 안, 아랫입술, 윗입술, 미소 입 |
| Hair_Fringe_L/R, Hair_Wisp_L/R | 앞머리, 옆머리 잔머리 |
| Acc_EarCuff, Acc_Earring | 귀 장식, 진주 귀걸이 |

- `Eye_*_White`는 눈 윤곽 모양으로 잘라 두었습니다. **Iris를 White에 클리핑**하세요.
- 회전 기준점: 목 (548, 531). 얼굴 중심선은 x ≈ 546입니다.

## 2. 필수 파라미터 (ID를 정확히 이 이름으로)
| ID | 범위 | 기본값 | 게임에서 쓰는 곳 |
|---|---|---|---|
| ParamAngleX | -30 ~ 30 | 0 | 고개 좌우 (수줍음 18, 외면 30) |
| ParamAngleY | -30 ~ 30 | 0 | 고개 위아래 (숙임 -12 ~ -16) |
| ParamAngleZ | -30 ~ 30 | 0 | 고개 기울이기 (기울이기 이벤트 ±17) |
| ParamEyeLOpen / ParamEyeROpen | 0 ~ 1 | 1 | 깜빡임, 눈 감기, 실눈(0.4) |
| ParamEyeLSmile / ParamEyeRSmile | 0 ~ 1 | 0 | 눈웃음 (아래 눈꺼풀이 올라옴) |
| ParamEyeBallX / ParamEyeBallY | -1 ~ 1 | 0 | 시선, 입술 힐끗 보기(Y -0.75) |
| ParamBrowLY / ParamBrowRY | -1 ~ 1 | 0 | 눈썹 높이 |
| ParamBrowLAngle / ParamBrowRAngle | -1 ~ 1 | 0 | 눈썹 각도 |
| ParamBrowLForm / ParamBrowRForm | -1 ~ 1 | 0 | 찡그림(-) ~ 풀림(+) |
| ParamMouthForm | -1 ~ 1 | 0 | 삐죽(-1) ~ 미소(+1). 0.76 이상에서 Mouth_Smile로 전환 |
| ParamMouthOpenY | 0 ~ 1 | 0 | 말하기, 키스 리듬. 0.3 넘으면 Mouth_Inside가 보임 |
| ParamTere (모델 ID: ParamCheek) | 0 ~ 1 | 0 | 홍조. 지금 모델은 표준 ID `ParamCheek`(수줍음)를 쓰고, `src/live2d.ts`가 `ParamTere`를 이 ID로 바꿔 넣습니다 |
| ParamTear | 0 ~ 1 | 0 | 눈물 (선택) |
| ParamBodyAngleX / ParamBodyAngleZ | -10 ~ 10 | 0 | 몸 흔들림, 무게중심 |
| ParamBreath | 0 ~ 1 | 0 | 숨쉬기 (어깨 오르내림) |

키폼 기준
- **AngleX ±30**: 앞머리 > 얼굴 > 뒷머리 순으로 많이 움직이게(깊이감). 돌아가는 쪽 얼굴 윤곽은 좁히고 반대쪽 귀는 가리기
- **AngleZ**: 목 기준 회전. 뒷머리 끝이 반대로 살짝 처지게
- **EyeOpen 0**: Lid가 내려오며 Closed로 교차 전환 (0.05~0.17 구간)
- **MouthOpenY**: 윗입술은 거의 고정, 아랫입술과 턱이 내려감

## 3. 물리 (Physics)
| 그룹 | 입력 | 출력 | 느낌 |
|---|---|---|---|
| 앞머리 | AngleX, AngleZ | ParamHairFront | 빠르게 출렁 |
| 옆 잔머리 | AngleX, AngleZ, BodyAngleX | ParamHairSide | 가볍고 오래 흔들림 |
| 뒷머리 | AngleX, AngleZ, BodyAngleX | ParamHairBack | 무겁고 느리게 |
| 귀걸이 | AngleX, AngleZ | ParamEarring | 진자처럼 |

## 4. 히트 영역 (필수)
- 이름이 **`Head`**인 히트 영역 하나: 머리카락 꼭대기부터 턱끝까지를 덮는 아트메시
- 게임은 이 영역으로 얼굴 위치(높이의 52%)와 입술 위치(얼굴 높이의 0.328 아래)를 계산합니다. 영역이 없으면 오류가 납니다.

## 5. 내보내기와 게임 연결
1. Cubism Editor에서 **moc3**와 **model3.json**으로 내보내기. 텍스처는 2048 한 장을 권장합니다.
   - 이 프로젝트의 런타임은 Cubism 4 SDK 계열이에요. moc3 버전은 **SDK 4 호환**으로 내보내 주세요.
2. `public/models/Seorin/` 폴더에 `Seorin.model3.json`, `Seorin.moc3`, 텍스처, `Seorin.physics3.json`을 넣습니다.
3. 기본 빌드(`npm run build`, `npm run ios:sync`)가 이 Live2D 모델을 씁니다(`src/character.ts`). 예전 코드 리그는 `npm run build:coderig`(`VITE_SEORIN_LIVE2D=0`)로 빌드합니다. 게임의 Cubism Core는 4.2.2라서 moc3는 **SDK 4.2 / Cubism 4.2 대응**으로 내보내야 합니다(Cubism 5 형식은 "Unknown error"로 실패).
   - 얼굴 기준점은 흰자 메시 `WhiteL`/`WhiteR`의 가운데, 얼굴 크기는 두 흰자 간격 × 400/158, 입술 위치는 `UpperLip`/`LowerLip`의 가운데로 잡습니다. 이 메시가 없으면 Head 히트 영역 비율을 씁니다.
4. 파라미터 ID가 위 표와 같으면 게임 코드를 고칠 필요가 없습니다.

## 6. 외주를 맡길 때
- 이 문서와 PSD를 보내고 **리깅만** 의뢰합니다(일러스트는 이미 있음).
- 계약서에 **게임 앱에 넣어 판매하는 사용권**을 꼭 넣고, 원본 `.cmo3`와 내보낸 파일 일체를 받으세요.

# 새 캐릭터 추가하기

고개 돌림은 게임 코드가 아니라 **리그(moc3) 안에** 들어 있어요. 움직임 기준은 Live2D 공식 샘플 하루(Haru)를 측정한 값(`tools/rig/profiles/haru.json`)이에요. 캐릭터마다 바꿀 것은 일러스트와 얼굴 기준점 파일 하나뿐이에요.

## 1. 일러스트 → Cubism

1. 서린 PSD와 같은 레이어 이름으로 새 캐릭터 PSD를 준비해요(WhiteL/R, EyeL/R, BrowL/R, UpperLip, LowerLip, Face, FringeL/R, WispL/R, BackHair 등).
2. Cubism에서 `Seorin-Studio.cmo3`를 열고 **PSD 재가져오기**로 텍스처만 바꿔요. 디포머 구조(회전 → Head XY → Face Turn …)는 그대로 둬요.
3. 메시가 크게 어긋난 곳만 손보고 저장해요.

## 2. 얼굴 기준점

`tools/rig/characters/<이름>/landmarks.json`을 만들어요(서린 파일을 복사해서 시작). 좌표는 기본 포즈의 캔버스 px예요.

- `eyes`: 눈 중심 L/R, 눈 양 끝 x(`Lx`, `Rx`)
- `brows`, `nose`(top/tip/base), `mouth`(C/L/R), `chin`
- `outline` L/R: 위에서 아래로 6점
- `ears`, `hairline`, `crown`, `hairEdge`(머리 실루엣)

좌우 대칭을 기준으로 찍어요. 그림이 기울어져 있으면 기울어진 그대로 찍어요.

## 3. 키폼 생성

```powershell
cd tools/rig
python caff.py ..\..\..\rig\Seorin-Studio.cmo3 work\x
python unz.py work\x\main.xml work\main.xml
node sweep.cjs <내보낸 moc3> work\sweep.json
python fitmap.py work\main.xml work\sweep.json characters\<이름>\map.json
python headturn.py characters\<이름>\landmarks.json profiles\haru.json work\main.xml work\turn.xml work\sweep.json work\preview.json
python pack.py <원본.cmo3> work\turn.xml <새.cmo3>
```

`headturn.py`가 Head XY(넓은 움직임: 머리카락·얼굴·장신구)와 Face Turn(이목구비 시차)의 AngleX/AngleY 키폼 9개씩을 다시 써요. 다른 데이터는 건드리지 않아요.

## 4. 내보내기와 게임 등록

1. Cubism에서 새 cmo3를 열고 **moc3 내보내기 → SDK 4.2**로 내보내요. 게임의 Cubism Core가 4.2.2라서 5.x moc은 열리지 않아요.
2. `public/models/<이름>/`에 moc3, model3.json, 텍스처, physics를 넣어요.
3. `src/characters/<이름>.json`을 추가해요(`seorin.json` 참고): `id`, `name`, `model`, `anchors`, `gain`.
4. `?character=<id>` 또는 `VITE_CHARACTER=<id>`로 실행해요.
5. `npm test`를 돌려요. 실제 moc3로 시차 순서(코·입 > 눈 > 윤곽, 뒷머리 고정)와 삼각형 뒤집힘을 검사해요.

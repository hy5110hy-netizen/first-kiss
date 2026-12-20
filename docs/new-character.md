# 새 캐릭터 추가하기

고개 돌림은 게임 코드가 아니라 **리그(moc3) 안에** 들어 있어요. 움직임 기준은 Live2D 공식 샘플 하루(Haru)를 측정한 값(`tools/rig/profiles/haru.json`)이에요. 서린은 `profiles/seorin_narrow.json`을 써요. 반실사 그림에서는 큰 변형이 눈에 띄어요. 하루 값은 얼굴이 통째로 옆으로 밀려 늘어나 보였고, 가까운 쪽 볼을 넓히는 3D식 값은 볼이 부어 보였어요. narrow는 이렇게 움직여요.
- 머리 전체가 덜 밀려요(눈 0.24 눈 간격).
- 가까운 쪽 얼굴 모양은 그대로예요.
- 먼 쪽 볼과 눈만 머리카락 뒤로 살짝 접혀요. 너무 많이 접으면 광대 아래 윤곽이 안으로 눌려 보여요. 먼 쪽 윤곽은 0.13 이상, 먼 쪽 눈 폭은 0.88 정도로 두세요.
- 그림이 좌우 대칭이 아니면 한쪽 방향만 어색할 수 있어요. 이때 프로필에 `xLeft`(화면 왼쪽으로 돌릴 때)나 `xRight`를 넣으면 그 방향만 `x` 값을 덮어써요. 서린은 왼쪽으로 돌릴 때 앞머리 밑 왼쪽 뺨이 눌려 보여서, `xLeft`로 그쪽(먼 쪽) 윤곽을 덜 접었어요(0.17~0.21, 먼 쪽 눈 폭 0.93).

`node track.cjs <moc3> landmarks.json '{"ParamAngleX":30}'`로 각 기준점이 실제로 얼마나 움직이는지 잴 수 있어요. 캐릭터마다 바꿀 것은 일러스트와 얼굴 기준점 파일 하나뿐이에요.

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

## 5. 정면 대칭 맞추기 (일러스트 보정)

원본 그림이 살짝 돌아간 얼굴이면 정면에서 비대칭으로 보여요. 메시를 옮기면 성긴 메시에서 턱선이 꺾이므로, PSD 레이어 픽셀을 부드럽게 변형해요.

1. `lab/shot.mjs`로 기본 포즈의 레이어별 렌더를 만들어요(Face, Whites, Eyes, Brows, Mouth, Cheek, Hair / Neck).
2. `python psdsym.py in.psd layers.png neck.png sweep.json out.psd preview.png`
   - 축: 흰자 두 개의 중점. 눈·코·입은 그대로 두고, 턱선·턱끝을 축에 맞추고, 목 윗부분이 턱을 따라가요.
   - 눈썹은 세로 단면마다 좌우 평균 윤곽으로 맞춰요.
   - 머리카락이 잘린 레이어 가장자리는 고정해서 틈이 생기지 않게 해요.
   - 턱선이 안쪽으로 들어가는 쪽은 같은 레이어의 턱 옆 머리카락을 새 턱선까지 늘려 틈을 메워요. 뒤 레이어(목)가 비치면 살이 덧붙어 보여요.
   - 원본 그림의 튀는 자홍색 점(CoatAndKnit 깃 위)도 주변 색으로 메워요.
3. `node uvdump.cjs <moc3> uv.json Face Neck BrowL BrowR CoatAndKnit`
   `python atlaspatch.py out.psd uv.json texture_00.png preview_atlas.png Face Neck BrowL BrowR CoatAndKnit`
   이렇게 하면 Cubism 없이 실제 모델로 미리 볼 수 있어요.
4. Cubism에서 **파일 열기 → PSD 선택 → 대상 모델 → 기존 PSD 교체**를 하고, 저장한 뒤 moc3를 내보내요.

## 6. 눈동자·입 움직임 폭

- `python gaze.py in.xml out.xml [kx ky]`: 눈동자 키폼(IrisFullL/R)의 이동 폭을 키워요. 게임에서는 `gain.gazeFollow`가 고개 각도의 일부를 시선에 더해요.
- `python mouthamp.py in.xml out.xml [open pucker smile]`: 입 벌림(LowerLip·Face 메시)과 오므림·미소(Mouth Form 워프)의 폭을 키워요. 서린은 1.8 / 2.0 / 1.3이에요.
- IrisFull, LowerLip, Face 메시는 키폼 배열 뒤에 아트 위치 배열이 하나 더 있어요. `cmo3xml.positions()`는 마지막 배열들을 집으므로 이 메시에는 쓰지 마세요.
- XML을 고친 뒤 `pack.py`로 cmo3를 다시 만들고, Cubism에서 닫았다가 다시 열어 내보내요.

`psdsym.py`와 `atlaspatch.py`의 아트↔Face Turn 상수(FX0, FW, FY0, FH)와 눈썹 재배치 상수는 서린 리그 값이에요. 새 캐릭터는 리그에서 다시 재야 해요.

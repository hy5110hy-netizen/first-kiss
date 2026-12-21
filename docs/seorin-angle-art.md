# 서린 3/4 각도 원화 준비 (B 단계)

지금 서린의 고개 돌림은 정면 원화 한 장을 원통처럼 돌려서 만든 것입니다(`src/seorin/rig.ts`의 `turnShift`).
약 15°까지는 자연스럽고, 30°처럼 크게 돌리면 원화가 늘어나는 티가 납니다.
이 문서는 실제 3/4 각도 그림을 만들어 크게 돌릴 때 섞어 쓰기 위한 준비입니다.

## 만들 그림 2장
- **오른쪽 3/4**: 서린이 화면 오른쪽(자기 왼쪽)으로 약 30° 고개를 돌린 그림
- **왼쪽 3/4**: 반대 방향으로 약 30°

## 조건 (정면 원화와 섞이려면 꼭 지켜야 함)
1. 정면 원화(`src/seorin/atlas.webp`를 합친 그림)를 **참조 이미지**로 넣고 같은 캐릭터, 같은 화풍, 같은 조명으로 만듭니다.
2. 크기, 위치, 구도는 정면과 같게 합니다. 1024×1536이고 목 위치는 (548, 531) 근처입니다. 머리만 돌리고 어깨와 몸은 정면 그대로 둡니다.
3. 무표정에 가까운 은은한 미소, 눈 뜬 상태, 입은 다문 상태로 만듭니다.
4. 배경은 투명하거나 단색이어야 분리하기 쉽습니다.
5. 분명히 성인으로 보이는 외형과 의상을 유지합니다.

## 프롬프트 예시 (이미지 AI에 참조 이미지와 함께)
> Same woman as the reference image, same art style, same lighting and colors, same short wavy burgundy bob hair, same pearl drop earring and crescent ear cuff, same navy coat. Head turned about 30 degrees to her left (viewer's right), three-quarter view, shoulders facing forward, calm gentle smile, eyes open, mouth closed, upper body portrait, plain background, 1024x1536.

## 그림이 준비되면
같은 파츠 이름(Face, BackHair, FringeL, FringeR, EyeL/R, UpperLip/LowerLip 등)으로 분리한 PSD나 PNG 묶음을 주세요.
`turnShift`의 회전량이 커지는 구간(|yaw| > 0.4)에서 3/4 그림으로 자연스럽게 넘어가도록 연결합니다.

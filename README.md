# egoinobject — frame · stamp · text editor

이미지 편집 앱의 일부 프로토타입. 와이어프레임의 세 섹션(layout / stamp / text)을 각각 위에서 아래로 진행하는 흐름으로 구현했습니다.

| 섹션 | 흐름 |
|---|---|
| **layout** | 레이아웃 썸네일 선택 → `style` 패널에서 패턴(색)·사이즈 지정 → 사진/배경을 한 번 누르면 원래 창으로. size 슬라이더는 레이아웃 1에서만 |
| **stamp** | 스탬프 탭 진입 시 `click!` 안내 → 사진 클릭마다 스탬프 추가 → 첫 스탬프 후 `color` 옵션 노출 |
| **text** | 안내 문구 → 사진 위를 문지르면(드래그) 경로를 따라 `eg●in●bject` 글자가 하나씩 놓임. 다음 드래그에서 이어짐 |

- 헤더 → 버튼: 결과 PNG 저장 후 저장 완료 화면 (try again → 편집 초기화 후 layout 탭)
- 사진 아래 ← → : 되돌리기 / 다시하기
- 화면 좌표는 와이어프레임 원본 1화면(421 × 749px) 기준, 탭의 픽셀 계단은 SVG 한 장으로 그림

## 파일 구조

```
index.html      화면 구조 (header / stage / dock)
style.css       스타일, 픽셀 계단 장식
app.js          캔버스 렌더링 + 인터랙션
assets/         이미지 요소
```

## 이미지 요소

| 파일 | 용도 | 규격 / 비고 |
|---|---|---|
| `logo.png` | 헤더 로고 `eg●in●bject` | 흰색·투명 배경, 화면 높이 22.7px 기준 (원본은 3배 이상 해상도 권장) |
| `icon-arrow-circle.svg` | 헤더 다음/저장 버튼 | 30×30, 흰 원 + 검은 화살표 |
| `icon-arrow-left.svg` / `icon-arrow-right.svg` | 되돌리기 / 다시하기 | 22×22, 회색 1.2px 라인 |
| `layout-bands.svg` | 레이아웃 1: 위·아래 띠 | 54×54 썸네일 |
| `layout-bottom.svg` | 레이아웃 2: 위 사진 / 아래 물방울 무늬 | 54×54 썸네일 (그래픽은 캔버스로 그림) |
| `layout-side.svg` | 레이아웃 3: 왼쪽 물방울+눈 / 오른쪽 사진 | 54×54 썸네일 (그래픽은 캔버스로 그림) |
| `stamp-orange.svg` | 스탬프 A | 11×11 픽셀 그리드, #ff5a00 |
| `stamp-blue.svg` | 스탬프 B | 11×11 픽셀 그리드, #4b55ff |
| `stamp-maroon.svg` | 스탬프 C | 11×11 픽셀 그리드, #7a2a3c |
| `sample.jpg` | 편집 대상 사진 (고정) | 3:4 비율. 이 파일을 바꾸면 다른 사진으로 교체 |

스탬프는 `app.js`의 `PATTERNS`에 같은 그리드 데이터로 들어 있어서 캔버스에서 크기·색을 바꿔 그립니다. 스탬프를 추가하려면 SVG 한 장과 `PATTERNS` 항목 하나를 함께 추가하면 됩니다.

레이아웃 2·3의 스타일: 주황 = 연두+주황 물방울 / 파랑 = 노랑+파랑 체크 / 자주 = 라벤더+자주 삼각형 (레이아웃 3의 눈 블록도 같은 조합)

폰트: 로고·텍스트 = Adobe Fonts kit `blb3bbb` (app.js의 LOGO_FONT_FAMILY로 고정 가능), UI = Inter (Google Fonts)

## 로컬 실행

```
python3 -m http.server
```
→ http://localhost:8000

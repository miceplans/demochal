# 세모챌 디자인 토큰

출처: [Figma UX/UI 페이지](https://www.figma.com/design/jQRZ2OlZZMxwyQZWxxtkXy?node-id=195-956), 2026-09-08 추출.

## 범위

파일에 등록된 컬러 변수 13개, 페인트 스타일 12개(그라디언트 2개 포함), 텍스트 스타일 51개, 효과 스타일 1개를 가져왔다. 원본은 `figma-tokens.source.json`, 프로젝트용 정규화 데이터는 `design-tokens.json`, CSS는 `../front/src/styles/tokens.css`에 있다. 화면별 개별 값 및 간격/모서리 반경은 등록 토큰으로 확인되지 않아 임의 추가하지 않았다.

## 글꼴 규칙

모든 UI 텍스트는 Pretendard만 사용한다. 다른 서체는 로고 아트워크에만 허용한다. 원본의 Inter/Noto Sans KR 스타일도 프로젝트용 데이터와 CSS에서는 Pretendard로 변환했으며 크기, 굵기, 행간은 유지했다. AUTO 행간은 CSS normal로 옮겼다. 원본 JSON의 타 서체명은 추적용 기록이다.

CSS는 토큰 추출 산출물이며 아직 앱에 import하지 않았다. 실제 화면 적용 시 Pretendard 폰트 파일을 로드하고 기본 템플릿 서체를 제거해야 한다.

## 컬러

| Figma 변수 | CSS 변수              | HEX       |
| ---------- | --------------------- | --------- |
| SEMO       | `--color-semo`        | `#006fff` |
| LightBlue  | `--color-light-blue`  | `#cfe4ff` |
| LightGreen | `--color-light-green` | `#f0fdf4` |
| Green      | `--color-green`       | `#22c55e` |
| LightRed   | `--color-light-red`   | `#fff0eb` |
| Red        | `--color-red`         | `#ff4d00` |
| gray/100   | `--color-gray-100`    | `#f4f4f4` |
| gray/500   | `--color-gray-500`    | `#858a99` |
| gray/700   | `--color-gray-700`    | `#636c7f` |
| gray/900   | `--color-gray-900`    | `#101010` |
| gray/50    | `--color-gray-50`     | `#fdfdfd` |
| gray/200   | `--color-gray-200`    | `#dfe2e7` |
| gray/300   | `--color-gray-300`    | `#c9ccd2` |

## 원본 이름 불일치

색상 기준은 연결된 변수 값이다. 페인트 스타일 이름을 변수 이름으로 오인하지 않는다.

| 페인트 스타일 | 연결 변수 |
| ------------- | --------- |
| gray/300      | gray/500  |
| gray/500      | gray/700  |
| gray/700      | gray/900  |

## 텍스트 스타일

CSS의 `type-*` 클래스로 사용한다. 모든 자간은 0이다. 값은 Emotion `textStyle`(`front/src/styles/typography.ts`)과 같게 유지하며, 모바일(≤480px)에서는 `textStyle`에 1px이 더해진다.

| 원본 이름          | 클래스                  | px  | 굵기 | 행간   |
| ------------------ | ----------------------- | --- | ---- | ------ |
| Display            | type-display            | 26  | 600  | normal |
| H1                 | type-h1                 | 17  | 600  | normal |
| Body Large         | type-body-large         | 17  | 400  | 1.5    |
| H2                 | type-h2                 | 16  | 600  | normal |
| Body               | type-body               | 16  | 400  | normal |
| H3                 | type-h3                 | 15  | 600  | normal |
| Body Small         | type-body-small         | 15  | 400  | normal |
| Subtitle           | type-subtitle           | 14  | 600  | 1.4    |
| Caption            | type-caption            | 14  | 400  | normal |
| Overline           | type-overline           | 13  | 600  | normal |
| Label              | type-label              | 12  | 600  | normal |
| Button Label       | type-button-label       | 15  | 600  | normal |
| Secondary Text     | type-secondary-text     | 14  | 400  | normal |
| Meta Text          | type-meta-text          | 13  | 400  | normal |
| Meta Detail        | type-meta-detail        | 13  | 400  | normal |
| Fine Print         | type-fine-print         | 12  | 400  | normal |
| H1 2               | type-h1-2               | 22  | 600  | 1.3    |
| H2 2               | type-h2-2               | 19  | 700  | normal |
| Subtitle 2         | type-subtitle-2         | 19  | 700  | normal |
| H3 2               | type-h3-2               | 17  | 600  | normal |
| Title              | type-title              | 17  | 700  | normal |
| Body Strong        | type-body-strong        | 16  | 600  | normal |
| Label Large        | type-label-large        | 16  | 700  | 1.4    |
| Body Small 2       | type-body-small-2       | 15  | 600  | normal |
| Caption 2          | type-caption-2          | 14  | 600  | 1.4    |
| Fine Print 2       | type-fine-print-2       | 14  | 400  | normal |
| Label 2            | type-label-2            | 13  | 400  | normal |
| Label Small        | type-label-small        | 12  | 600  | normal |
| m/Hero Heading     | type-m-hero-heading     | 26  | 600  | normal |
| m/Header Title     | type-m-header-title     | 22  | 600  | 1.3    |
| m/Section Heading  | type-m-section-heading  | 20  | 700  | normal |
| m/Body Text        | type-m-body-text        | 17  | 400  | 1.5    |
| m/Panel Title      | type-m-panel-title      | 17  | 600  | normal |
| m/List Text        | type-m-list-text        | 16  | 400  | normal |
| m/Name Label       | type-m-name-label       | 16  | 600  | normal |
| m/Timestamp        | type-m-timestamp        | 16  | 500  | normal |
| m/Card Title       | type-m-card-title       | 15  | 600  | normal |
| m/Block Title      | type-m-block-title      | 15  | 700  | normal |
| m/Tab Label        | type-m-tab-label        | 15  | 500  | normal |
| m/Feature Title    | type-m-feature-title    | 14  | 600  | 1.4    |
| m/Body Detail      | type-m-body-detail      | 14  | 400  | normal |
| m/Description Text | type-m-description-text | 14  | 400  | normal |
| m/Mini Card Title  | type-m-mini-card-title  | 14  | 500  | 1.35   |
| m/Info Text        | type-m-info-text        | 13  | 400  | normal |
| m/Counter Text     | type-m-counter-text     | 13  | 600  | normal |
| m/Sub Text         | type-m-sub-text         | 13  | 400  | normal |
| m/Badge Text       | type-m-badge-text       | 12  | 600  | normal |
| m/Tag Text         | type-m-tag-text         | 12  | 400  | normal |
| m/Index Number     | type-m-index-number     | 12  | 700  | normal |
| m/Role Text        | type-m-role-text        | 12  | 500  | normal |
| m/Micro Tag        | type-m-micro-tag        | 11  | 500  | normal |

## 효과 및 그라디언트

- toastDropShadow: `4px 4px 10px 0 rgb(0 0 0 / 20%)`.
- SEMO-Gradient: 방사형. 원본의 gradientStops와 gradientTransform을 원본 JSON에 보존했다.
- Gradient: 선형. 원본의 gradientStops와 gradientTransform을 원본 JSON에 보존했다.
- 그라디언트는 대상 프레임의 비율에 따라 변환이 달라지므로 임의의 CSS 각도로 치환하지 않았다.

## 컴포넌트 추가 토큰

Figma 추출 이후 컴포넌트 구현 과정에서 필요해진 값으로, 위 표의 원본 추출 토큰과 달리 `design-tokens.json`(Figma 소스)에는 없다. 하드코딩 대신 `tokens.css`/`theme.ts`에 등록해 재사용한다.

| 용도                                           | CSS 변수                     | `theme.ts` 경로                 | 값                                |
| ---------------------------------------------- | ---------------------------- | ------------------------------- | --------------------------------- |
| 반투명 흰색 표면(캐러셀 내비 버튼 등)          | `--color-overlay-white`      | `theme.colors.overlayWhite`     | `rgb(255 255 255 / 85%)`          |
| 반투명 검정 스크림(마감 공고 오버레이 등)      | `--color-overlay-black`      | `theme.colors.overlayBlack`     | `rgb(0 0 0 / 50%)`                |
| 캐러셀 내비 버튼 그림자                        | `--shadow-carousel-nav`      | `theme.shadow.carouselNav`      | `0 4px 12px rgb(27 33 44 / 16%)`  |
| 관리자 활성 탭 그라디언트(흰색 끝)             | `--color-overlay-white-soft` | `theme.colors.overlayWhiteSoft` | `rgb(255 255 255 / 10%)`          |
| 공모전 상세 상단 흐린 포스터 배경 위 흰색 막   | `--color-overlay-white-hero` | `theme.colors.overlayWhiteHero` | `rgb(255 255 255 / 62%)`          |
| 관리자 활성 탭 그라디언트(브랜드 끝, semo 10%) | `--color-overlay-semo`       | `theme.colors.overlaySemo`      | `rgb(0 111 255 / 10%)`            |
| 관리자 모달 배경 딤                            | `--color-overlay-dim`        | `theme.colors.overlayDim`       | `rgb(17 24 39 / 46%)`             |
| 관리자 확인 오버레이(얕은 검정)                | `--color-overlay-black-soft` | `theme.colors.overlayBlackSoft` | `rgb(0 0 0 / 20%)`                |
| 관리자 이미지 위 라벨 배경                     | `--color-overlay-dark`       | `theme.colors.overlayDark`      | `rgb(16 16 16 / 60%)`             |
| 관리자 다이얼로그 스크림                       | `--color-overlay-scrim`      | `theme.colors.overlayScrim`     | `rgb(17 17 17 / 20%)`             |
| 관리자 모달 그림자                             | `--shadow-modal`             | `theme.shadow.modal`            | `0 20px 48px rgb(17 24 39 / 22%)` |
| 차트 툴팁 그림자                               | `--shadow-card`              | `theme.shadow.card`             | `0 4px 12px rgb(0 0 0 / 15%)`     |
| 관리자 카드 호버 그림자                        | `--shadow-card-hover`        | `theme.shadow.cardHover`        | `0 12px 28px rgb(27 33 44 / 18%)` |
| 브랜드 블루 눌림/어두운 변형                   | `--color-semo-dark`          | `theme.colors.semoDark`         | `#0056c2`                         |
| 브랜드 블루 버튼 호버                          | `--color-semo-hover`         | `theme.colors.semoHover`        | `#005ee0`                         |
| 온보딩 일러스트 카드 그라디언트 끝색           | `--color-semo-deep`          | `theme.colors.semoDeep`         | `#004399`                         |
| 아주 옅은 파랑 배경(아바타 등)                 | `--color-pale-blue`          | `theme.colors.paleBlue`         | `#eaf3ff`                         |
| 옅은 회색 면(업로더·입력 배경)                 | `--color-surface`            | `theme.colors.surface`          | `#f8f8f8`                         |

## 레이아웃 원칙

- 요청이나 시안에 없는 카드(테두리·둥근 박스·회색 배경으로 콘텐츠를 감싸는 형태)를 넣지 않는다. 흰 배경에 바로 배치하고 여백으로 구분한다.

## 로그인 화면

기준 구현은 `front/src/features/biz/components/BizLoginPage.tsx`(biz 로그인)다. 일반 사용자 로그인(`AuthPages.tsx`)에는 아직 적용하지 않았다.

| 항목        | 규칙                                                                              |
| ----------- | --------------------------------------------------------------------------------- |
| 배치        | 흰 배경, 화면 가로·세로 가운데, 최대 폭 400px, 카드 없음                          |
| 순서        | 로고 → 제목 → 소셜 버튼 → 회원가입 안내                                           |
| 간격        | 로고와 제목 24px, 제목·버튼 묶음·회원가입 안내 사이 56px                          |
| 제목        | `textStyle.h2_2`, gray/900                                                        |
| 소셜 버튼   | 높이 48px, 모서리 12px, 버튼 사이 16px, 폭은 영역에 꽉 차게                       |
| 버튼 글자   | 16px 볼드(700), 문구는 `{제공자}계정으로 계속하기`                                |
| 버튼 아이콘 | 글자 바로 왼쪽, 간격 8px, 글자와 함께 가운데 정렬                                 |
| 버튼 색     | Kakao `#fee500`, Naver `#06be34`(흰 글자), Google 흰 배경 + gray/200 0.5px 테두리 |
| 회원가입    | `textStyle.mInfoText`, gray/700, 링크는 SEMO 색 + 밑줄                            |

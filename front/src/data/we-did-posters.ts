// host는 포스터에 적힌 대표 주최 기관이며, 포스터에 없으면 비운다.
// BIZ 랜딩 진행한 공모전 섹션의 운영 행사 포스터 — AI 창작대회와 전국민 AI 경진대회 포스터를 맨 앞에 두고,
// 나머지는 최신 연도(2026)부터 2022년까지.
export const weDidPosters: { image: string; title: string; host?: string }[] = [
  { image: '/assets/we-did/ai-creation.webp', title: 'AI 창작대회', host: '과학기술정보통신부' },
  { image: '/assets/we-did/ai-quiz.webp', title: '전국민 AI 퀴즈대회', host: '과학기술정보통신부' },
  {
    image: '/assets/we-did/ai-use-case-season1.webp',
    title: '전국민 AI 활용사례 공모전 시즌 1',
    host: '과학기술정보통신부',
  },
  {
    image: '/assets/we-did/ai-use-case-season2.webp',
    title: '전국민 AI 활용사례 공모전 시즌 2',
    host: '과학기술정보통신부',
  },
  {
    image: '/assets/we-did/ai-use-case-season3.webp',
    title: '전국민 AI 활용사례 공모전 시즌 3',
    host: '과학기술정보통신부',
  },
  {
    image: '/assets/we-did/ai-poster.webp',
    title: '내가 만든 AI 포스터 공모전',
    host: '과학기술정보통신부',
  },
  {
    image: '/assets/we-did/robotics-contest.webp',
    title: '2026 로보틱스 작품공모전',
    host: '과학기술정보통신부',
  },
  {
    image: '/assets/we-did/youth-robotics.webp',
    title: '로보틱스 챌린지',
    host: '과학기술정보통신부',
  },
  {
    image: '/assets/we-did/b-startup-challenge.webp',
    title: '제8회 B-스타트업 챌린지',
    host: '부산광역시',
  },
  {
    image: '/assets/we-did/busan-ai-startup.webp',
    title: '2026 부산 AI 창업 경진대회',
    host: '부산광역시',
  },
  { image: '/assets/we-did/busan-startup-idea.webp', title: '2026 부산 창업아이디어 경진대회' },
  {
    image: '/assets/we-did/foreigner-kpop.webp',
    title: '2026 외국인 K-POP 경연대회',
    host: '부산광역시',
  },
  {
    image: '/assets/we-did/k-digital-training-hackathon.webp',
    title: '제8회 K-디지털 트레이닝 해커톤',
    host: '고용노동부',
  },
  {
    image: '/assets/we-did/urban-regeneration-operation.webp',
    title: '2026 도시재생 운영성과 우수사례 경진대회',
    host: '국토교통부',
  },
  {
    image: '/assets/we-did/urban-regeneration-local.webp',
    title: '2026 도시재생 지역활성화 우수사례 경진대회',
    host: '국토교통부',
  },
  {
    image: '/assets/we-did/ocean-idea-evaluators.webp',
    title: '2026 국민 아이디어 제안대회 오프라인 국민 평가단 모집',
    host: '한국해양수산개발원',
  },
  {
    image: '/assets/we-did/ocean-idea.webp',
    title: '2026 국민 아이디어 제안대회',
    host: '한국해양수산개발원',
  },
  {
    image: '/assets/we-did/ict-startup-idea.webp',
    title: '제7회 부울경 ICT 창업 아이디어 경진대회',
    host: '과학기술정보통신부',
  },
  {
    image: '/assets/we-did/multidomain-mobility-pre.webp',
    title: '2026 동남권 멀티도메인 모빌리티 비즈니스 해커톤 사전홍보',
    host: '산업통상부',
  },
  {
    image: '/assets/we-did/multidomain-mobility-main.webp',
    title: '2026 동남권 멀티도메인 모빌리티 비즈니스 해커톤',
    host: '산업통상부',
  },
  {
    image: '/assets/we-did/naeillo-hackathon.webp',
    title: '내일로 해커톤 2026',
    host: '한국철도공사·인천국제공항공사',
  },
  {
    image: '/assets/we-did/2025-01.webp',
    title: 'HACKSIUM BUSAN 2025',
    host: '과학기술정보통신부',
  },
  {
    image: '/assets/we-did/2025-02.webp',
    title: '2025 의료 AI·SW 융합 해커톤 CODE MEDI',
    host: '부산광역시',
  },
  {
    image: '/assets/we-did/2025-03.webp',
    title: '2025 국민 아이디어 제안대회',
    host: '한국해양수산개발원',
  },
  {
    image: '/assets/we-did/2025-04.webp',
    title: '2025 국민 아이디어 제안대회 온·오프라인 국민평가단 모집',
    host: '한국해양수산개발원',
  },
  {
    image: '/assets/we-did/2025-05.webp',
    title: '2025 유해약물 오남용 예방 공모전',
    host: '부산광역시교육청',
  },
  {
    image: '/assets/we-did/2025-06.webp',
    title: '내일로 해커톤 2025',
    host: '한국철도공사·대전광역시',
  },
  {
    image: '/assets/we-did/2025-07.webp',
    title: '2025 BNK 디지털 혁신 챌린지 해커톤 트랙 1',
    host: 'BNK금융그룹',
  },
  {
    image: '/assets/we-did/2025-08.webp',
    title: '2025 BNK 디지털 혁신 챌린지 해커톤 트랙 2',
    host: 'BNK금융그룹',
  },
  {
    image: '/assets/we-did/2025-09.webp',
    title: '2025 소프트웨어혁신센터 캐릭터 공모전',
    host: '동아대학교 소프트웨어혁신센터',
  },
  { image: '/assets/we-did/2025-10.webp', title: '제10회 AI·SW 융합 해커톤', host: '부산광역시' },
  {
    image: '/assets/we-did/2025-11.webp',
    title: 'DIVE 2025 글로벌 데이터 해커톤',
    host: '부산광역시',
  },
  {
    image: '/assets/we-did/2025-12.webp',
    title: '제12회 대한민국 SW 융합 해커톤 대회',
    host: '과학기술정보통신부',
  },
  {
    image: '/assets/we-did/2025-13.webp',
    title: '2025 제7회 K-디지털 트레이닝 해커톤',
    host: '고용노동부',
  },
  {
    image: '/assets/we-did/2024-01.webp',
    title: '디지털 성폭력 예방 아이디어 공모전',
    host: '부산광역시교육청',
  },
  {
    image: '/assets/we-did/2024-02.webp',
    title: '사이버 시큐리티 해커톤',
    host: '과학기술정보통신부',
  },
  {
    image: '/assets/we-did/2024-03.webp',
    title: '2024 SW·AI 융합 해카톤 대회',
    host: '부산광역시교육청교육연구정보원',
  },
  {
    image: '/assets/we-did/2024-04.webp',
    title: '2024 유해약물 오남용 예방 공모전',
    host: '부산광역시교육청',
  },
  {
    image: '/assets/we-did/2024-05.webp',
    title: '2024 DU 기업문제 해결형 아이디어 해커톤',
    host: '대구대학교',
  },
  {
    image: '/assets/we-did/2024-06.webp',
    title: '제6회 K-디지털 트레이닝 해커톤',
    host: '고용노동부',
  },
  {
    image: '/assets/we-did/2024-07.webp',
    title: '2024 흡연예방 금연이데이',
    host: '부산광역시교육청',
  },
  {
    image: '/assets/we-did/2024-08.webp',
    title: '2024 제1차 UCC 경진대회',
    host: '동아대학교 소프트웨어중심대학',
  },
  {
    image: '/assets/we-did/2024-09.webp',
    title: 'DIVE 2024 글로벌 데이터 해커톤',
    host: '부산광역시',
  },
  {
    image: '/assets/we-did/2024-10.webp',
    title: '2024 스마트항만물류분야 융합전공 PBL 경진대회',
    host: '교육부',
  },
  {
    image: '/assets/we-did/2024-11.webp',
    title: '제10회 부산 창업아이디어 경진대회',
    host: '부산광역시',
  },
  {
    image: '/assets/we-did/2024-12.webp',
    title: '부산항 3D 발전전략 해커톤 캠프 참가자 모집 1',
    host: '교육부',
  },
  {
    image: '/assets/we-did/2024-13.webp',
    title: '부산항 3D 발전전략 해커톤 캠프 참가자 모집 2',
    host: '교육부',
  },
  {
    image: '/assets/we-did/2023-01.webp',
    title: '제5회 K-디지털 트레이닝 해커톤',
    host: '고용노동부',
  },
  {
    image: '/assets/we-did/2023-02.webp',
    title: '2023 흡연예방 아이디어 공모전',
    host: '부산광역시교육청',
  },
  {
    image: '/assets/we-did/2023-03.webp',
    title: '2023 불법촬영 예방 아이디어 공모전',
    host: '부산광역시교육청',
  },
  {
    image: '/assets/we-did/2023-04.webp',
    title: '2023 DU 기업문제 해결형 아이디어 해커톤',
    host: '대구대학교',
  },
  {
    image: '/assets/we-did/2023-05.webp',
    title: '2023 부산 SW·AI 교육 중등학생 해커톤대회',
    host: '부산광역시교육청',
  },
  {
    image: '/assets/we-did/2023-06.webp',
    title: '제8회 부산 ICT 융합 해카톤대회',
    host: '부산광역시',
  },
  {
    image: '/assets/we-did/2023-07.webp',
    title: '2023 직업계고 K-TECH 아이디어 챌린지',
    host: '고용노동부',
  },
  {
    image: '/assets/we-did/2023-08.webp',
    title: '제10회 대한민국 SW융합 해커톤 대회',
    host: '과학기술정보통신부',
  },
  {
    image: '/assets/we-did/2023-09.webp',
    title: '제5회 SW융합 작품 경진대회 및 전시회',
    host: '동명대학교',
  },
  {
    image: '/assets/we-did/2023-10.webp',
    title: '2023 국민 아이디어 제안대회',
    host: '한국해양수산개발원',
  },
  {
    image: '/assets/we-did/2023-11.webp',
    title: '2023 해양수산 창업 콘테스트',
    host: '해양수산부',
  },
  {
    image: '/assets/we-did/2023-12.webp',
    title: '2023 제13회 부산 로봇 경진대회',
    host: '부산광역시',
  },
  {
    image: '/assets/we-did/2023-13.webp',
    title: '제9회 부산 창업아이디어 경진대회',
    host: '부산광역시',
  },
  {
    image: '/assets/we-did/2022-01.webp',
    title: '2022 부산 SW·AI 교육 중등학생 해카톤 대회',
    host: '부산광역시교육청',
  },
  {
    image: '/assets/we-did/2022-02.webp',
    title: '2022 부산 코딩테스트 경진대회',
    host: '부산광역시',
  },
  {
    image: '/assets/we-did/2022-03.webp',
    title: '제9회 대한민국 SW융합 해커톤 대회',
    host: '과학기술정보통신부',
  },
  {
    image: '/assets/we-did/2022-04.webp',
    title: '2022 국민 아이디어 제안대회',
    host: '한국해양수산개발원',
  },
  {
    image: '/assets/we-did/2022-05.webp',
    title: '2022 흡연예방 아이디어 공모전',
    host: '부산광역시교육청',
  },
  {
    image: '/assets/we-did/2022-06.webp',
    title: '제7회 부산 ICT 융합 해카톤 대회',
    host: '부산광역시',
  },
  { image: '/assets/we-did/2022-07.webp', title: '제12회 부산 로봇 경진대회', host: '부산광역시' },
  {
    image: '/assets/we-did/2022-08.webp',
    title: '디지털 헬스케어 메디컬 핵 2022',
    host: '부산광역시',
  },
  { image: '/assets/we-did/2022-09.webp', title: '제4회 B-스타트업 챌린지', host: '부산광역시' },
  { image: '/assets/we-did/2022-10.webp', title: '2022 SW테스트 경진대회' },
  {
    image: '/assets/we-did/2022-11.webp',
    title: '제8회 부산 창업아이디어 경진대회',
    host: '부산광역시',
  },
];

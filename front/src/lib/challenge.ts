// 챌린지 '자격 / 대상' 표시 문구. 서버의 참가 대상(targets) 값을 그대로 쓰고, '기타'는 직접 입력한 내용으로 바꾼다.
export function challengeEligibility(
  challenge: {
    targets?: readonly string[] | null;
    targetOther?: string | null;
  },
  fallback = '—',
) {
  const targets = challenge.targets?.map((target) =>
    target === '기타' && challenge.targetOther ? challenge.targetOther : target,
  );
  return targets?.join(', ') || fallback;
}

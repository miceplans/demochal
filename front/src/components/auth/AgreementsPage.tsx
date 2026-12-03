'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import styled from '@emotion/styled';
import { useQueryClient } from '@tanstack/react-query';
import { generated } from '@semochal/api-client';
import { UserShell, Logo } from '@/components/common/UserShell';
import { Button, Icon } from '@/components/common/Primitives';
import { useLoginRedirect } from '@/components/auth/RequireAuth';
import { ConsentDocumentDialog } from '@/components/legal/ConsentDocumentDialog';
import { useConsentChecklist } from '@/components/legal/useConsentChecklist';
import type { LegalKind } from '@/components/my/pages/LegalPage';
import {
  invalidateAuth,
  needsOnboarding,
  needsTermsAgreement,
  useAuth,
} from '@/features/auth/AuthProvider';
import { colors as c, mobile } from '@/styles/design';
import { textStyle } from '@/styles/typography';

type AgreementKey = 'age14' | 'terms' | 'privacy' | 'marketing';
// doc이 없는 항목(만 14세 확인)은 읽을 전문이 없으므로 체크박스로 바로 켜고 끈다.
const AGREEMENTS: { key: AgreementKey; label: string; doc?: LegalKind; required: boolean }[] = [
  { key: 'age14', label: '만 14세 이상입니다', required: true },
  { key: 'terms', label: '이용약관 동의', doc: 'terms', required: true },
  { key: 'privacy', label: '개인정보 수집·이용 동의', doc: 'privacy-consent', required: true },
  { key: 'marketing', label: '마케팅 정보 수신 동의', doc: 'marketing-consent', required: false },
];

/**
 * 일반회원(소셜 가입) 약관 동의 단계. 소셜 로그인 직후 필수 약관 동의 기록이 없으면
 * 서버(postLoginUrl)와 OnboardingGate가 이 화면으로 보낸다. 각 약관은 전문을 끝까지 읽고
 * 동의해야 체크된다(useConsentChecklist).
 */
export function AgreementsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const auth = useAuth();
  const redirectToLogin = useLoginRedirect({ withNext: false });
  const [agreed, setAgreed] = useState<AgreementKey[]>([]);
  const checklist = useConsentChecklist(agreed, setAgreed);
  const openDoc = AGREEMENTS.find((a) => a.key === checklist.openKey)?.doc;

  const save = generated.useSaveTermsAgreements({
    mutation: { onSuccess: () => invalidateAuth(queryClient) },
  });

  const ready = auth.status !== 'loading' && !auth.isFetching;
  const done = ready && auth.user !== undefined && !needsTermsAgreement(auth.user);
  useEffect(() => {
    if (!ready) return;
    if (auth.status === 'unauthenticated') redirectToLogin('guard');
    else if (done) router.replace(needsOnboarding(auth.user) ? '/onboarding/activity' : '/');
  }, [ready, done, auth.status, auth.user, redirectToLogin, router]);

  if (!ready || auth.status !== 'authenticated' || done) return null;

  const requiredAgreed = AGREEMENTS.every(({ key, required }) => !required || agreed.includes(key));
  return (
    <UserShell compact navigation={false} footer={false} hideMobileHeader>
      <Wrap>
        <Logo dot />
        <Title>서비스 이용을 위해 약관에 동의해주세요</Title>
        <Desc>
          각 항목의 전문을 끝까지 읽고 동의해야 체크할 수 있어요. 만 14세 미만은 가입할 수 없어요.
        </Desc>
        <List aria-label="약관 동의">
          {AGREEMENTS.map(({ key, label, doc, required }) => {
            const checked = agreed.includes(key);
            const toggle = () =>
              doc
                ? checklist.toggle(key)
                : setAgreed((prev) =>
                    prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
                  );
            return (
              <Row key={key}>
                <CheckButton
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  aria-label={`${required ? '(필수)' : '(선택)'} ${label}`}
                  onClick={toggle}
                >
                  <CheckBox selected={checked} aria-hidden>
                    {checked && <Icon src="/assets/icons/check.svg" width={9} height={9} alt="" />}
                  </CheckBox>
                  <span>
                    <Tag required={required}>{required ? '(필수)' : '(선택)'}</Tag> {label}
                  </span>
                </CheckButton>
                {doc && (
                  <ViewButton type="button" onClick={() => checklist.view(key)}>
                    보기
                  </ViewButton>
                )}
              </Row>
            );
          })}
        </List>
        <Next>
          <Button
            type="button"
            disabled={!requiredAgreed || save.isPending}
            onClick={() => save.mutate({ data: { agreements: agreed } })}
          >
            동의하고 시작하기
          </Button>
        </Next>
      </Wrap>
      {openDoc && (
        <ConsentDocumentDialog
          kind={openDoc}
          onAgree={checklist.agreeOpen}
          onClose={checklist.close}
        />
      )}
    </UserShell>
  );
}

const Wrap = styled.div({
  width: 480,
  maxWidth: 'calc(100% - 32px)',
  margin: '0 auto',
  padding: '56px 0',
  minHeight: 560,
  [mobile]: { padding: '32px 0 96px', minHeight: 'calc(100dvh - 64px)' },
});
const Title = styled.h1({ ...textStyle.h2, color: c.gray900, margin: '40px 0 8px' });
const Desc = styled.p({ ...textStyle.body, color: c.gray700, margin: '0 0 24px' });
const List = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  borderTop: `0.5px solid ${c.gray100}`,
  paddingTop: 12,
});
const Row = styled.div({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  padding: '8px 0',
});
const CheckButton = styled.button({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  border: 0,
  background: 'transparent',
  padding: 0,
  cursor: 'pointer',
  textAlign: 'left',
  ...textStyle.body,
  color: c.gray900,
  [mobile]: { ...textStyle.mBodyText },
});
const CheckBox = styled.span<{ selected: boolean }>(({ selected }) => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 16,
  height: 16,
  flexShrink: 0,
  borderRadius: 3,
  border: selected ? 0 : `0.5px solid ${c.gray300}`,
  background: selected ? c.primary : c.white,
  [mobile]: { width: 20, height: 20, borderRadius: 4 },
}));
const Tag = styled.span<{ required: boolean }>(({ required }) => ({
  color: required ? c.primary : c.gray500,
}));
const ViewButton = styled.button({
  border: 0,
  background: 'transparent',
  padding: '4px 0',
  cursor: 'pointer',
  ...textStyle.body,
  color: c.gray500,
  textDecoration: 'underline',
  flexShrink: 0,
});
const Next = styled.div({
  marginTop: 32,
  display: 'flex',
  justifyContent: 'flex-end',
  [mobile]: {
    position: 'fixed',
    left: 16,
    right: 16,
    bottom: 16,
    zIndex: 25,
    '& button': { width: '100%', height: 52, borderRadius: 14 },
  },
});

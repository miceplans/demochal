'use client';

import { useState } from 'react';
import { colors as c, mobileFontSize } from '@/styles/design';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { MyShell } from '@/components/common/UserShell';
import { Button, Input, Stack, Title, Muted, Toggle } from '@/components/common/Primitives';
import { generated } from '@semochal/api-client';
import { resetClientSession, useLogout } from '@/features/auth/session';
import { invalidateAuth, useAuth } from '@/features/auth/AuthProvider';

export function AccountSettings() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [password, setPassword] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');
  const logoutSession = useLogout();
  const logout = () => logoutSession(() => router.replace('/login'));
  const { user: me } = useAuth();
  const profilePrivate = me?.profilePrivate ?? false;
  const saveProfile = generated.useUpdateMyProfile({
    mutation: { onSuccess: () => invalidateAuth(queryClient) },
  });
  const toggleProfilePrivate = () => {
    // 서버 값을 받기 전이나 저장 중에는 이전 값 기준으로 덮어쓰지 않게 막는다.
    if (!me || saveProfile.isPending) return;
    saveProfile.mutate({ data: { profilePrivate: !profilePrivate } });
  };
  const withdraw = async () => {
    setError('');
    try {
      await generated.withdrawAccount({ password, confirmation: '회원 탈퇴' });
      router.replace('/login');
      await resetClientSession(queryClient);
    } catch {
      setError('현재 비밀번호를 확인하거나, 팀장·기관 소유권을 먼저 이전해 주세요.');
    }
  };
  return (
    <MyShell title="계정 설정">
      <Stack gap={20} style={{ maxWidth: 520 }}>
        <Title>계정 설정</Title>
        <Button type="button" tone="plain" onClick={() => void logout()}>
          로그아웃
        </Button>
        <hr style={{ width: '100%', border: 0, borderTop: '0.5px solid #eee' }} />
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <Stack gap={4}>
            <Title as="h2" style={{ fontSize: mobileFontSize(20) }}>
              프로필 비공개
            </Title>
            <Muted>켜면 팀원 찾기 목록과 추천에 내 프로필이 보이지 않아요.</Muted>
          </Stack>
          <Toggle label="프로필 비공개" checked={profilePrivate} onChange={toggleProfilePrivate} />
        </div>
        <hr style={{ width: '100%', border: 0, borderTop: '0.5px solid #eee' }} />
        <Stack gap={10}>
          <Title style={{ fontSize: mobileFontSize(20) }}>회원 탈퇴</Title>
          <Muted>
            탈퇴하면 개인정보는 삭제되고, 법적 보관이 필요한 거래·분쟁 기록만 보관됩니다. 팀장 또는
            기관 소유자는 권한을 이전한 뒤 탈퇴할 수 있습니다.
          </Muted>
          <Input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="현재 비밀번호"
            aria-label="현재 비밀번호"
          />
          <label>
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />{' '}
            안내를 확인했고 회원 탈퇴에 동의합니다.
          </label>
          {error && <Muted style={{ color: c.red }}>{error}</Muted>}
          <Button
            type="button"
            tone="outline"
            disabled={!confirmed || password.length < 8}
            onClick={() => void withdraw()}
          >
            회원 탈퇴
          </Button>
        </Stack>
      </Stack>
    </MyShell>
  );
}

import { renderEmailLayout, type EmailBrand, type RenderedEmail } from './email-layout.js';

const SERVICE_NAME = '세모챌';

// 알림 메일 공통 문구. 디자인(로고·카드 틀)은 email-layout.ts에 있다.
function compose(
  subject: string,
  lines: string[],
  origin: string,
  brand: EmailBrand = 'semo',
): RenderedEmail {
  return renderEmailLayout({
    subject: `[${SERVICE_NAME}] ${subject}`,
    title: subject,
    lines,
    notice: '알림의 자세한 내용은 사이트에 로그인해서 확인해 주세요.',
    button: { label: '알림 확인하기', textLabel: '확인하기', url: `${origin}/notifications` },
    footer: `본 메일은 ${SERVICE_NAME} 서비스 이용에 따른 안내 메일이며 발신 전용입니다.`,
    origin,
    brand,
  });
}

/**
 * Renders a service email from an existing notification row. Uses only the
 * notification's own display data — never registration numbers, OCR results
 * or free-text reasons — and returns null for types that are not emailed.
 * 예외: `content.rejected`는 관리자가 작성한 반려 사유와 콘텐츠 제목을 본문에 싣고,
 * `team_matching` 수락 알림은 팀장이 첨부한 채팅방 링크를 본문에 싣는다
 * (사용자 입력 개인정보가 아니며 HTML은 escape된다).
 */
export function renderNotificationEmail(
  type: string,
  payload: Record<string, unknown>,
  frontendOrigin: string,
): RenderedEmail | null {
  const origin = frontendOrigin.replace(/\/+$/, '');

  if (type === 'verification.result') {
    const approved = payload.status === 'verified' || payload.status === 'approved';
    return approved
      ? compose(
          '사업자 인증이 승인되었습니다',
          ['사업자 인증이 완료되어 승인되었습니다.', '이제 비즈니스 기능을 이용하실 수 있습니다.'],
          origin,
          'biz',
        )
      : compose(
          '사업자 인증 결과를 확인해 주세요',
          ['사업자 인증이 승인되지 않았습니다.', '알림에서 상세 상태를 확인해 주세요.'],
          origin,
          'biz',
        );
  }

  if (type === 'team_matching') {
    if (typeof payload.applicantUserId === 'string') {
      return compose(
        '새 팀 참여 신청이 도착했습니다',
        ['운영 중인 팀에 새 참여 신청이 도착했습니다.'],
        origin,
      );
    }
    if (payload.status === 'accepted') {
      const chatLink = typeof payload.chatLink === 'string' ? payload.chatLink.trim() : '';
      return compose(
        '팀 참여 신청이 수락되었습니다',
        [
          '신청하신 팀 참여가 수락되었습니다.',
          // 팀장이 합격과 함께 첨부한 채팅방 링크가 있으면 바로 확인할 수 있게 본문에 함께 싣는다.
          ...(chatLink ? [`채팅방 링크: ${chatLink}`] : []),
        ],
        origin,
      );
    }
    if (payload.status === 'rejected') {
      return compose(
        '팀 참여 신청 결과를 확인해 주세요',
        ['신청하신 팀 참여가 수락되지 않았습니다.'],
        origin,
      );
    }
  }

  if (type === 'content.rejected') {
    const isTeam = payload.targetType === 'team';
    const title = typeof payload.title === 'string' ? payload.title.trim() : '';
    const reason = typeof payload.reason === 'string' ? payload.reason.trim() : '';
    return compose(
      isTeam ? '팀 모집글이 반려되었습니다' : '챌린지 공고가 반려되었습니다',
      [
        isTeam ? '등록하신 팀 모집글이 반려되었습니다.' : '등록하신 챌린지 공고가 반려되었습니다.',
        ...(title ? [`대상: ${title}`] : []),
        ...(reason ? [`반려 사유: ${reason}`] : []),
      ],
      origin,
      isTeam ? 'semo' : 'biz',
    );
  }

  return null;
}

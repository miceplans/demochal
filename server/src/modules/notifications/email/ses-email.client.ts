import { Injectable } from '@nestjs/common';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { env } from '../../../config/env.js';

const PROMOTION_UNSUBSCRIBE = `<mailto:mice@miceplans.com?subject=${encodeURIComponent('수신거부')}>`;

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
  fromEmail?: string;
  inReplyTo?: string;
  references?: string;
  /** List-Unsubscribe 헤더 값. 대량 발송 메일에만 넣는다. */
  listUnsubscribe?: string;
}

// Thin SESv2 adapter used only by the worker's email processor. The sender
// identity (SES_FROM_EMAIL) must be a verified SES identity. As of 2026-12-01 the
// production account (ap-northeast-2) has production access granted and the
// semochall.com domain identity verified — both are managed outside this code:
// https://docs.aws.amazon.com/ses/latest/dg/creating-identities.html
// https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html
@Injectable()
export class SesEmailClient {
  private readonly client = new SESv2Client({ region: env.awsRegion });

  isConfigured(from: 'noreply' | 'support' | 'promotion' = 'noreply'): boolean {
    if (from === 'promotion') return Boolean(env.sesPromotionFromEmail);
    return Boolean(from === 'support' ? env.sesSupportFromEmail : env.sesFromEmail);
  }

  async send(email: OutgoingEmail): Promise<{ sesMessageId?: string }> {
    const headers = [
      email.inReplyTo ? { Name: 'In-Reply-To', Value: email.inReplyTo } : null,
      email.references ? { Name: 'References', Value: email.references } : null,
      email.listUnsubscribe ? { Name: 'List-Unsubscribe', Value: email.listUnsubscribe } : null,
    ].filter((header): header is { Name: string; Value: string } => header !== null);
    const response = await this.client.send(
      new SendEmailCommand({
        FromEmailAddress: email.fromEmail ?? env.sesFromEmail,
        Destination: { ToAddresses: [email.to] },
        Content: {
          Simple: {
            Subject: { Data: email.subject, Charset: 'UTF-8' },
            Body: {
              Text: { Data: email.text, Charset: 'UTF-8' },
              Html: { Data: email.html, Charset: 'UTF-8' },
            },
            ...(headers.length > 0 ? { Headers: headers } : {}),
          },
        },
      }),
    );
    return { sesMessageId: response.MessageId };
  }

  async sendSupportEmail(
    email: Omit<OutgoingEmail, 'fromEmail'>,
  ): Promise<{ sesMessageId?: string }> {
    if (!this.isConfigured('support')) throw new Error('Support email sender is not configured');
    return this.send({ ...email, fromEmail: env.sesSupportFromEmail });
  }

  async sendPromotionEmail(
    email: Omit<OutgoingEmail, 'fromEmail'>,
  ): Promise<{ sesMessageId?: string }> {
    if (!this.isConfigured('promotion'))
      throw new Error('Promotion email sender is not configured');
    // 한글 발신자 이름은 RFC 2047 encoded-word로 넣어야 SES가 받는다.
    const name = `=?UTF-8?B?${Buffer.from('세모챌').toString('base64')}?=`;
    return this.send({
      ...email,
      fromEmail: `${name} <${env.sesPromotionFromEmail}>`,
      // 홍보 메일에는 메일 앱의 수신거부 버튼을 띄운다(본문 수신거부와 같은 주소). 회신에 대한 답장은 제외한다.
      // https://support.google.com/a/answer/81126
      // TODO: 1-Click 해지(List-Unsubscribe-Post)는 HTTPS 엔드포인트가 생기면 추가한다.
      ...(email.inReplyTo ? {} : { listUnsubscribe: PROMOTION_UNSUBSCRIBE }),
    });
  }
}

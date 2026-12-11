import { createHmac, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { fetchJson } from '../../../common/http/fetch-json.js';
import { env } from '../../../config/env.js';

const SOLAPI_SEND_URL = 'https://api.solapi.com/messages/v4/send-many/detail';

export interface AlimtalkMessage {
  to: string;
  templateId: string;
  /** 키는 템플릿 치환자 이름(`#{}` 제외). */
  variables: Record<string, string>;
}

/**
 * 솔라피 알림톡 발송. https://solapi.com/developers/api/messages-ata
 * 서명 규격은 공식 SDK(solapi-nodejs src/lib/authenticator.ts)를 따른다.
 * 응답·요청에는 전화번호가 들어 있으므로 에러에는 상태 코드만 담는다.
 */
@Injectable()
export class SolapiClient {
  async sendAlimtalk(message: AlimtalkMessage): Promise<void> {
    const response = await fetchJson(SOLAPI_SEND_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: this.authorization() },
      body: JSON.stringify({
        messages: [
          {
            to: message.to,
            type: 'ATA',
            kakaoOptions: {
              pfId: env.kakaoChannelPfId,
              templateId: message.templateId,
              // 발신번호 등록 없이 쓰도록 실패 시 문자 대체 발송은 끈다.
              disableSms: true,
              variables: Object.fromEntries(
                Object.entries(message.variables).map(([key, value]) => [`#{${key}}`, value]),
              ),
            },
          },
        ],
      }),
    });
    if (!response.ok) throw new Error(`Solapi request failed (${response.status})`);
    const body = (await response.json()) as { failedMessageList?: { statusCode?: string }[] };
    const failed = body.failedMessageList?.[0];
    if (failed) throw new Error(`Solapi rejected the message (${failed.statusCode ?? 'unknown'})`);
  }

  private authorization(): string {
    const date = new Date().toISOString();
    const salt = randomBytes(16).toString('hex');
    const signature = createHmac('sha256', env.solapiApiSecret)
      .update(date + salt)
      .digest('hex');
    return `HMAC-SHA256 apiKey=${env.solapiApiKey}, date=${date}, salt=${salt}, signature=${signature}`;
  }
}

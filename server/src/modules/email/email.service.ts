import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, exists, inArray, sql } from 'drizzle-orm';
import { env } from '../../config/env.js';
import { randomUUID } from 'node:crypto';
import { DRIZZLE, type Database } from '../../db/drizzle.provider.js';
import {
  emailAttachments,
  emailMessages,
  emailSendStates,
  emailThreads,
  notifications,
  outboxEvents,
  promotionEmails,
  users,
} from '../../db/schema.js';
import { OutboxService } from '../../outbox/outbox.service.js';
import { maskEmail } from '../admin/admin.service.js';
import { NOTIFICATION_EMAIL_EVENT } from '../notifications/email/notification-email.js';
import { renderNotificationEmail } from '../notifications/email/notification-email.templates.js';
import { SUPPORT_EMAIL_EVENT } from '../notifications/email/support-email.js';
import {
  decodeMimeWords,
  extractAddress,
  mailboxes,
  normalizeMessageId,
  PROMOTION_EMAIL,
  resolveMailbox,
  resolveThreadId,
  safeHeader,
  SUPPORT_EMAIL,
  type InboundEmail,
  type Mailbox,
} from './email.types.js';

const AUTOMATED_LIST_LIMIT = 200;
const statuses = ['open', 'pending', 'resolved'] as const;
type EmailMessageRow = typeof emailMessages.$inferSelect;

function resolveCustomerEmail(
  inbound: Pick<EmailMessageRow, 'fromAddress'> | undefined,
  latest: Pick<EmailMessageRow, 'toAddresses'> | undefined,
) {
  return decodeMimeWords(inbound?.fromAddress ?? latest?.toAddresses?.[0] ?? '');
}

@Injectable()
export class EmailService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly outboxService: OutboxService,
  ) {}

  async listThreads(query?: { q?: string; status?: string; mailbox?: string }) {
    if (query?.status && !statuses.includes(query.status as (typeof statuses)[number])) {
      throw new BadRequestException('유효하지 않은 메일 상태입니다.');
    }
    const mailbox = query?.mailbox || 'support';
    if (!mailboxes.includes(mailbox as Mailbox)) {
      throw new BadRequestException('유효하지 않은 메일함입니다.');
    }
    const threads = await this.db
      .select()
      .from(emailThreads)
      .where(
        and(
          eq(emailThreads.mailbox, mailbox),
          query?.status ? eq(emailThreads.status, query.status) : undefined,
          // 홍보 메일함은 회신이 온 대화만 보여준다. 보내기만 한 홍보 메일은 제외한다.
          mailbox === 'promotion'
            ? exists(
                this.db
                  .select({ id: emailMessages.id })
                  .from(emailMessages)
                  .where(
                    and(
                      eq(emailMessages.threadId, emailThreads.id),
                      eq(emailMessages.direction, 'INBOUND'),
                    ),
                  ),
              )
            : undefined,
        ),
      )
      .orderBy(desc(emailThreads.updatedAt));
    const latestMessages = await this.db
      .selectDistinctOn([emailMessages.threadId])
      .from(emailMessages)
      .orderBy(emailMessages.threadId, desc(emailMessages.createdAt));
    const inboundMessages = await this.db
      .selectDistinctOn([emailMessages.threadId])
      .from(emailMessages)
      .where(eq(emailMessages.direction, 'INBOUND'))
      .orderBy(emailMessages.threadId, desc(emailMessages.createdAt));
    const latestByThread = new Map(latestMessages.map((message) => [message.threadId, message]));
    const inboundByThread = new Map(inboundMessages.map((message) => [message.threadId, message]));
    const q = query?.q?.trim().toLocaleLowerCase('ko-KR');
    return threads
      .map((thread) => {
        const latest = latestByThread.get(thread.id);
        const inbound = inboundByThread.get(thread.id);
        return {
          ...thread,
          subject: thread.subject == null ? thread.subject : decodeMimeWords(thread.subject),
          customerEmail: resolveCustomerEmail(inbound, latest),
          lastMessage: latest?.textBody ?? latest?.htmlBody ?? '',
          lastMessageAt: latest?.sentAt ?? latest?.receivedAt ?? thread.updatedAt,
        };
      })
      .filter(
        (thread) =>
          !q ||
          thread.subject?.toLocaleLowerCase('ko-KR').includes(q) ||
          thread.customerEmail.toLocaleLowerCase('ko-KR').includes(q),
      );
  }

  /**
   * no-reply@ 자동 발송(서비스 알림 메일) 내역. 별도 저장소 없이 outbox + email_send_states에서
   * 파생하며, 수신자 주소는 마스킹해서 내려준다. 읽기 전용이다.
   */
  async listAutomated(query?: { q?: string }) {
    const sent = await this.db
      .select({
        id: emailSendStates.id,
        sentAt: emailSendStates.sentAt,
        payload: outboxEvents.payload,
      })
      .from(emailSendStates)
      .innerJoin(outboxEvents, eq(outboxEvents.id, emailSendStates.outboxEventId))
      .where(
        and(
          eq(emailSendStates.status, 'sent'),
          eq(outboxEvents.eventType, NOTIFICATION_EMAIL_EVENT),
        ),
      )
      .orderBy(desc(emailSendStates.sentAt))
      .limit(AUTOMATED_LIST_LIMIT);
    const notificationIds = sent
      .map((row) => (row.payload as { notificationId?: unknown } | null)?.notificationId)
      .filter((value): value is string => typeof value === 'string');
    const rows = notificationIds.length
      ? await this.db
          .select({
            id: notifications.id,
            type: notifications.type,
            payload: notifications.payload,
            email: users.email,
          })
          .from(notifications)
          .leftJoin(users, eq(users.id, notifications.userId))
          .where(inArray(notifications.id, notificationIds))
      : [];
    const byId = new Map(rows.map((row) => [row.id, row]));
    const origin = env.frontendOrigins[0] ?? 'http://localhost:3000';
    const q = query?.q?.trim().toLocaleLowerCase('ko-KR');
    return sent
      .map((row) => {
        const id = (row.payload as { notificationId?: string } | null)?.notificationId;
        const notification = id ? byId.get(id) : undefined;
        const rendered = notification
          ? renderNotificationEmail(
              notification.type,
              (notification.payload ?? {}) as Record<string, unknown>,
              origin,
            )
          : null;
        return {
          id: row.id,
          subject: rendered?.subject ?? '(삭제된 알림)',
          type: notification?.type ?? '',
          recipient: notification?.email ? maskEmail(notification.email) : '',
          textBody: rendered?.text ?? '',
          htmlBody: rendered?.html ?? '',
          status: 'sent' as const,
          sentAt: row.sentAt,
        };
      })
      .filter(
        (row) =>
          !q ||
          row.subject.toLocaleLowerCase('ko-KR').includes(q) ||
          row.recipient.toLocaleLowerCase('ko-KR').includes(q),
      );
  }

  /** news@로 보낸 홍보 메일 내역. 회신 여부와 무관하게 최신순으로 모두 보여준다. */
  async listPromotions(query?: { q?: string }) {
    const sent = await this.db
      .select({
        id: promotionEmails.id,
        threadId: emailMessages.threadId,
        recipient: promotionEmails.recipientEmail,
        theme: promotionEmails.theme,
        subject: emailMessages.subject,
        deliveryStatus: emailMessages.deliveryStatus,
        sentAt: emailMessages.sentAt,
      })
      .from(promotionEmails)
      .innerJoin(emailMessages, eq(emailMessages.id, promotionEmails.messageId))
      .orderBy(desc(promotionEmails.createdAt));
    const replies = sent.length
      ? await this.db
          .selectDistinct({ threadId: emailMessages.threadId })
          .from(emailMessages)
          .innerJoin(emailThreads, eq(emailThreads.id, emailMessages.threadId))
          .where(and(eq(emailThreads.mailbox, 'promotion'), eq(emailMessages.direction, 'INBOUND')))
      : [];
    const replied = new Set(replies.map((row) => row.threadId));
    const q = query?.q?.trim().toLocaleLowerCase('ko-KR');
    return sent
      .map((row) => ({ ...row, replied: replied.has(row.threadId) }))
      .filter(
        (row) =>
          !q ||
          row.subject?.toLocaleLowerCase('ko-KR').includes(q) ||
          row.recipient.toLocaleLowerCase('ko-KR').includes(q),
      );
  }

  async getThread(id: string) {
    const [thread] = await this.db
      .select()
      .from(emailThreads)
      .where(eq(emailThreads.id, id))
      .limit(1);
    if (!thread) throw new NotFoundException('메일 thread를 찾을 수 없습니다.');
    const messages = await this.db
      .select()
      .from(emailMessages)
      .where(eq(emailMessages.threadId, id))
      .orderBy(emailMessages.createdAt);
    const latestMessage = messages.at(-1);
    const lastInbound = [...messages].reverse().find((message) => message.direction === 'INBOUND');
    const allAttachments = messages.length
      ? await this.db
          .select()
          .from(emailAttachments)
          .where(
            inArray(
              emailAttachments.messageId,
              messages.map((message) => message.id),
            ),
          )
      : [];
    return {
      ...thread,
      subject: thread.subject == null ? thread.subject : decodeMimeWords(thread.subject),
      customerEmail: resolveCustomerEmail(lastInbound, latestMessage),
      messages: messages.map((message) => ({
        ...message,
        fromAddress: decodeMimeWords(message.fromAddress),
        subject: message.subject == null ? message.subject : decodeMimeWords(message.subject),
        direction: message.direction.toLowerCase(),
        references: message.references ? message.references.split(/\s+/).filter(Boolean) : [],
        attachments: allAttachments.filter((attachment) => attachment.messageId === message.id),
      })),
    };
  }

  async updateThreadStatus(id: string, status: (typeof statuses)[number]) {
    const [thread] = await this.db
      .update(emailThreads)
      .set({ status, updatedAt: new Date() })
      .where(eq(emailThreads.id, id))
      .returning();
    if (!thread) throw new NotFoundException('메일 thread를 찾을 수 없습니다.');
    return thread;
  }

  async ingestInbound(email: InboundEmail) {
    const messageId = normalizeMessageId(email.messageId);
    if (!messageId || !email.from || !email.to)
      throw new BadRequestException('inbound 메일 계약이 올바르지 않습니다.');
    const [duplicate] = await this.db
      .select({ id: emailMessages.id })
      .from(emailMessages)
      .where(eq(emailMessages.messageId, messageId))
      .limit(1);
    if (duplicate) return { duplicate: true, messageId };
    const linkIds = [email.inReplyTo, ...email.references]
      .filter(Boolean)
      .map((value) => normalizeMessageId(value!));
    // 스레드 후보는 링크 헤더(in-reply-to/references)로만 좁힌다 — 전체 emailMessages
    // 스캔은 인바운드 한 통마다 테이블 전체를 읽는 지연이었다. 저장된 message_id는
    // 발신 답장이 앵글 브래킷을 붙여 저장하므로(resolveThreadId가 양쪽을 정규화해
    // 매칭했던 것과 동일하게) 두 형태 모두, 대소문자 무시로 매칭한다.
    const candidates = linkIds.flatMap((id) => [id, `<${id}>`]);
    const linkedMessages = candidates.length
      ? await this.db
          .select({ messageId: emailMessages.messageId, threadId: emailMessages.threadId })
          .from(emailMessages)
          .where(
            inArray(
              sql<string>`lower(${emailMessages.messageId})`,
              candidates.map((id) => id.toLowerCase()),
            ),
          )
      : [];
    const threadId = resolveThreadId(email, linkedMessages);
    const sentAt = new Date(email.sentAt);
    if (Number.isNaN(sentAt.getTime()))
      throw new BadRequestException('sentAt이 올바른 날짜가 아닙니다.');
    return this.db.transaction(async (tx) => {
      const [thread] = threadId
        ? await tx
            .update(emailThreads)
            .set({ updatedAt: sentAt })
            .where(eq(emailThreads.id, threadId))
            .returning()
        : await tx
            .insert(emailThreads)
            .values({ subject: safeHeader(email.subject), mailbox: resolveMailbox(email) })
            .returning();
      if (!thread) throw new NotFoundException('메일 thread를 생성할 수 없습니다.');
      const [message] = await tx
        .insert(emailMessages)
        .values({
          threadId: thread.id,
          direction: 'INBOUND',
          messageId,
          inReplyTo: email.inReplyTo ? normalizeMessageId(email.inReplyTo) : null,
          references: linkIds.join(' '),
          fromAddress: safeHeader(email.from),
          toAddresses: [safeHeader(email.to)],
          subject: safeHeader(email.subject),
          textBody: email.text || null,
          htmlBody: email.html || null,
          deliveryStatus: 'RECEIVED',
          receivedAt: sentAt,
          sentAt,
        })
        .returning();
      if (!message) throw new NotFoundException('메일 메시지를 저장할 수 없습니다.');
      if (email.attachments?.length)
        await tx.insert(emailAttachments).values(
          email.attachments.map((attachment) => ({
            messageId: message.id,
            filename: attachment.filename,
            contentType: attachment.contentType,
            sizeBytes: attachment.size,
          })),
        );
      return { duplicate: false, threadId: thread.id, messageId };
    });
  }

  async sendReply(threadId: string, text: string, html: string) {
    const thread = await this.getThread(threadId);
    // 받는 사람은 관리자 화면의 "받는 사람"과 같은 값(customerEmail)을 쓴다.
    const recipient = extractAddress(thread.customerEmail);
    if (!recipient) throw new BadRequestException('받는 사람 주소가 없어 답장할 수 없습니다.');
    // 스레드 연결 헤더는 최신 inbound(없으면 최신 outbound) 메일 기준이며, Message-ID가 없으면 헤더 없이 보낸다.
    const latest = [...thread.messages].reverse();
    const replyTarget =
      latest.find((message) => message.direction === 'inbound' && message.messageId) ??
      latest.find((message) => message.direction === 'outbound' && message.messageId);
    const messageId = `<${randomUUID()}@semochall.com>`;
    const references = replyTarget?.messageId
      ? [...new Set([...replyTarget.references, replyTarget.messageId])]
      : [];
    const subject = thread.subject?.startsWith('Re:')
      ? thread.subject
      : `Re: ${thread.subject ?? '(제목 없음)'}`;
    const sentAt = new Date();
    return this.db.transaction(async (tx) => {
      const [message] = await tx
        .insert(emailMessages)
        .values({
          threadId,
          direction: 'OUTBOUND',
          messageId,
          inReplyTo: replyTarget?.messageId ?? null,
          references: references.length ? references.join(' ') : null,
          fromAddress: thread.mailbox === 'promotion' ? PROMOTION_EMAIL : SUPPORT_EMAIL,
          toAddresses: [recipient],
          subject,
          textBody: text,
          htmlBody: html || null,
          deliveryStatus: 'QUEUED',
          sentAt,
        })
        .returning();
      if (!message) throw new NotFoundException('메일 메시지를 저장할 수 없습니다.');
      // 관리자가 답장하면 처리중으로 전환한다.
      await tx
        .update(emailThreads)
        .set({ updatedAt: sentAt, status: 'pending' })
        .where(eq(emailThreads.id, threadId));
      await this.outboxService.enqueue(tx, SUPPORT_EMAIL_EVENT, { messageId: message.id });
      return this.serializeMessage(message);
    });
  }

  async sendNewEmail(to: string, subject: string, text: string, html: string) {
    const cleanTo = safeHeader(to);
    const cleanSubject = safeHeader(subject);
    const messageId = `<${randomUUID()}@semochall.com>`;
    const sentAt = new Date();
    return this.db.transaction(async (tx) => {
      const [thread] = await tx
        .insert(emailThreads)
        .values({ subject: cleanSubject, status: 'pending', createdAt: sentAt, updatedAt: sentAt })
        .returning();
      if (!thread) throw new NotFoundException('메일 thread를 생성할 수 없습니다.');
      const [message] = await tx
        .insert(emailMessages)
        .values({
          threadId: thread.id,
          direction: 'OUTBOUND',
          messageId: normalizeMessageId(messageId),
          fromAddress: SUPPORT_EMAIL,
          toAddresses: [cleanTo],
          subject: cleanSubject,
          textBody: text,
          htmlBody: html || null,
          deliveryStatus: 'QUEUED',
          sentAt,
        })
        .returning();
      if (!message) throw new NotFoundException('메일 메시지를 저장할 수 없습니다.');
      await this.outboxService.enqueue(tx, SUPPORT_EMAIL_EVENT, { messageId: message.id });
      return this.serializeMessage(message);
    });
  }

  private serializeMessage(message: typeof emailMessages.$inferSelect) {
    return {
      id: message.id,
      direction: message.direction.toLowerCase(),
      messageId: message.messageId,
      fromAddress: message.fromAddress,
      toAddresses: message.toAddresses,
      subject: message.subject,
      textBody: message.textBody,
      htmlBody: message.htmlBody,
      sentAt: message.sentAt,
      receivedAt: message.receivedAt,
      references: message.references?.split(/\s+/).filter(Boolean) ?? [],
      attachments: [],
    };
  }
}

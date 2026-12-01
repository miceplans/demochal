import { describe, expect, it } from 'vitest';
import { isAllowedPushEndpoint, parseNotificationPushPayload } from './web-push-config.js';

describe('isAllowedPushEndpoint', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://wns2-par02p.notify.windows.com/w/?token=abc',
    'https://web.push.apple.com/abc',
  ])('allows the browser push service %s', (endpoint) => {
    expect(isAllowedPushEndpoint(endpoint)).toBe(true);
  });

  it.each([
    'http://fcm.googleapis.com/fcm/send/abc',
    'https://fcm.googleapis.com:8443/fcm/send/abc',
    'https://169.254.169.254/latest/meta-data',
    'https://internal.semochall.com/admin',
    'https://fcm.googleapis.com.evil.example/x',
    'https://evilfcm.googleapis.com.example/x',
    'not a url',
  ])('rejects %s (SSRF guard)', (endpoint) => {
    expect(isAllowedPushEndpoint(endpoint)).toBe(false);
  });
});

describe('parseNotificationPushPayload', () => {
  it('accepts only an object with a string notificationId', () => {
    expect(parseNotificationPushPayload({ notificationId: 'n1' })).toEqual({
      notificationId: 'n1',
    });
    expect(parseNotificationPushPayload({ notificationId: 1 })).toBeNull();
    expect(parseNotificationPushPayload(null)).toBeNull();
  });
});

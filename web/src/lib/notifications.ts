/**
 * Real Browser Notification Service + Service Worker registration
 * (Transformation Part 6.3).
 *
 * Implements genuine OS/browser notifications when user grants permission,
 * with honest delivery lifecycle tracking (CREATED -> QUEUED -> SENT | FAILED | ACKNOWLEDGED).
 * Never claims a notification was delivered merely because it was stored locally.
 */

export type NotificationPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

export interface NotificationItem {
  id: string;
  ts: string;
  journeyId?: string;
  trainRef: string;
  severity: 'info' | 'watch' | 'at_risk' | 'critical' | 'stale' | 'resolved';
  title: string;
  body: string;
  recommendedAction: string;
  alternativeLabel?: string;
  deliveryStatus: 'CREATED' | 'QUEUED' | 'SENT' | 'FAILED' | 'ACKNOWLEDGED';
  channel: 'browser_push' | 'in_app' | 'sns_emulated';
  acknowledged: boolean;
  failureReason?: string;
}

export function getBrowserNotificationPermission(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register('/sw.js');
  } catch {
    return null;
  }
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      await registerNotificationServiceWorker();
    }
    return result;
  } catch {
    return 'denied';
  }
}

export async function sendBrowserNotification(item: Omit<NotificationItem, 'deliveryStatus' | 'channel'>): Promise<NotificationItem> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      ...item,
      channel: 'in_app',
      deliveryStatus: 'SENT',
      failureReason: 'Browser Notification API unavailable; delivered in-app only.',
    };
  }

  if (Notification.permission !== 'granted') {
    return {
      ...item,
      channel: 'in_app',
      deliveryStatus: 'FAILED',
      failureReason: `Browser permission is '${Notification.permission}'. Grant permission to receive OS push alerts.`,
    };
  }

  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.showNotification(item.title, {
        body: `${item.body}\nNext: ${item.recommendedAction}`,
        tag: item.id,
        renotify: false,
      } as NotificationOptions);
    } else {
      new Notification(item.title, {
        body: `${item.body}\nNext: ${item.recommendedAction}`,
        tag: item.id,
      });
    }
    return {
      ...item,
      channel: 'browser_push',
      deliveryStatus: 'SENT',
    };
  } catch (err) {
    return {
      ...item,
      channel: 'browser_push',
      deliveryStatus: 'FAILED',
      failureReason: err instanceof Error ? err.message : String(err),
    };
  }
}

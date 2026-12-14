import type { EarthquakeEvent, NotificationHistoryRecord } from '../../types/seismic';
import {
  appendNotificationHistory,
  clearNotificationHistory,
  readNotificationHistory,
} from '../clientStorage';
import { isBackendGatewayActive } from '../providers/providerManager';
import type { AlertPreferences } from './types';

const ALERT_PREFS_STORAGE_KEY = 'seismo_iran_alert_prefs_v1';

export function readAlertPreferences(): AlertPreferences {
  const perm: NotificationPermission | 'unsupported' =
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
  try {
    const raw = localStorage.getItem(ALERT_PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AlertPreferences>;
      return {
        enabled: Boolean(parsed.enabled ?? perm === 'granted'),
        provinceFa: parsed.provinceFa || 'قزوین',
        minMagnitude: Number.isFinite(Number(parsed.minMagnitude)) ? Number(parsed.minMagnitude) : 4.0,
        soundEnabled: parsed.soundEnabled ?? true,
        browserPermission: perm,
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    }
  } catch {
    // fallback below
  }
  return {
    enabled: false,
    provinceFa: 'قزوین',
    minMagnitude: 4.0,
    soundEnabled: true,
    browserPermission: perm,
    updatedAt: new Date().toISOString(),
  };
}

export function saveAlertPreferences(prefs: AlertPreferences): void {
  try {
    localStorage.setItem(ALERT_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
  if (isBackendGatewayActive()) {
    fetch('/api/notifications/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(prefs),
    }).catch(() => {});
  }
}

export function playAlertAudioTone(kind: 'event' | 'simulation'): boolean {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === 'simulation' ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(kind === 'simulation' ? 660 : 520, ctx.currentTime);
    osc.frequency.setValueAtTime(kind === 'simulation' ? 880 : 680, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.07, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.55);
    return true;
  } catch {
    return false;
  }
}

export function recordSimulationNotification(params: {
  provinceFa: string;
  magnitude: number;
  netLeadSec: number;
  sendBrowserNotification?: boolean;
}): NotificationHistoryRecord[] {
  const titleFa = `[شبیه‌سازی EEW] آزمایش هشدار موج S برای ${params.provinceFa}`;
  const messageFa = `این یک آزمایش شبیه‌سازی است (هشدار واقعی نیست): بزرگای آزمایشی M${params.magnitude.toFixed(1)} · زمان پیش‌هشدار برآوردی ${params.netLeadSec.toFixed(1)} ثانیه.`;

  let delivered = false;
  if (params.sendBrowserNotification && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      new Notification(titleFa, { body: messageFa, icon: './pwa-192x192.png' });
      delivered = true;
    } catch {
      delivered = false;
    }
  }

  return appendNotificationHistory({
    id: `sim_${Date.now()}`,
    kind: 'eew_simulation',
    isSimulation: true,
    titleFa,
    messageFa,
    provinceFa: params.provinceFa,
    magnitude: params.magnitude,
    createdAt: new Date().toISOString(),
    deliveredViaBrowser: delivered,
  });
}

export function checkAndNotifyNewCatalogueEvents(events: EarthquakeEvent[]): NotificationHistoryRecord[] {
  const prefs = readAlertPreferences();
  if (!prefs.enabled || events.length === 0) return readNotificationHistory();

  const existing = readNotificationHistory();
  const seenIds = new Set(existing.map((r) => r.id));
  const recentCutoffMs = Date.now() - 24 * 3600_000;

  let history = existing;
  for (const ev of events) {
    const evTimeMs = Date.parse(ev.originTime);
    if (evTimeMs < recentCutoffMs) continue;
    if (ev.magnitude < prefs.minMagnitude) continue;
    if (prefs.provinceFa !== 'همه استان‌ها' && ev.provinceFa !== prefs.provinceFa) continue;

    const recordId = `cat_${ev.id}`;
    if (seenIds.has(recordId)) continue;

    const titleFa = `اعلان کاتالوگ زلزله (M ${ev.magnitude.toFixed(1)}) — ${ev.provinceFa || 'ایران'}`;
    const messageFa = `${ev.place} · عمق ${ev.depthKm} km · منبع: ${ev.sourceName} (اطلاع‌رسانی کاتالوگ، نه هشدار پیش از موج S)`;

    let delivered = false;
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification(titleFa, { body: messageFa, icon: './pwa-192x192.png' });
        delivered = true;
      } catch {
        delivered = false;
      }
    }
    if (prefs.soundEnabled) {
      playAlertAudioTone('event');
    }

    history = appendNotificationHistory({
      id: recordId,
      kind: 'catalogue_event',
      isSimulation: false,
      titleFa,
      messageFa,
      provinceFa: ev.provinceFa || 'ایران',
      magnitude: ev.magnitude,
      createdAt: new Date().toISOString(),
      deliveredViaBrowser: delivered,
    });
    break; // Notify at most one new top event per poll cycle
  }

  return history;
}

export function recordRealTimeM5Alarm(params: {
  event: EarthquakeEvent;
  isSimulation: boolean;
  sendBrowserNotification: boolean;
}): NotificationHistoryRecord[] {
  const { event, isSimulation, sendBrowserNotification } = params;
  const province = event.provinceFa || 'ایران';
  const titleFa = isSimulation
    ? `[آزمون آلارم بلادرنگ] زلزله آزمایشی M ${event.magnitude.toFixed(1)} — ${province}`
    : `آلارم فوری زلزله بزرگ (M ${event.magnitude.toFixed(1)}) — ${province}`;
  const messageFa = `${event.place} · ژرفا ${event.depthKm} km · منبع: ${event.sourceName}`;

  let delivered = false;
  if (
    sendBrowserNotification &&
    typeof Notification !== 'undefined' &&
    Notification.permission === 'granted'
  ) {
    try {
      new Notification(titleFa, {
        body: messageFa,
        icon: './pwa-192x192.png',
        requireInteraction: true,
      });
      delivered = true;
    } catch {
      delivered = false;
    }
  }

  return appendNotificationHistory({
    id: isSimulation ? `m5test_${Date.now()}` : `m5live_${event.id}`,
    kind: 'eew_live',
    isSimulation,
    titleFa,
    messageFa,
    provinceFa: province,
    magnitude: event.magnitude,
    createdAt: new Date().toISOString(),
    deliveredViaBrowser: delivered,
  });
}

export { clearNotificationHistory, readNotificationHistory };


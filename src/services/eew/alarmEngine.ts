import type {
  ActiveSeismicAlarm,
  AlarmSoundProfile,
  AudioEngineState,
  EarthquakeEvent,
  RealTimeAlarmConfig,
} from '../../types/seismic';

const ALARM_CONFIG_KEY = 'seismo_iran_m5_alarm_v1';
const ALARM_ACK_KEY = 'seismo_iran_m5_ack_v1';
const MAX_ACK_HISTORY = 120;
const RECENT_INITIAL_TRIGGER_WINDOW_MS = 90 * 60_000; // 90 minutes

export const DEFAULT_REALTIME_ALARM_CONFIG: RealTimeAlarmConfig = {
  enabled: true,
  thresholdMag: 5.0,
  pollIntervalSec: 30,
  soundProfile: 'eew_siren',
  volume: 0.85,
  loopUntilAcknowledged: true,
  browserNotification: true,
  provinceFilter: 'همه استان‌ها',
};

export function readRealTimeAlarmConfig(): RealTimeAlarmConfig {
  try {
    const raw = localStorage.getItem(ALARM_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_REALTIME_ALARM_CONFIG };
    const parsed = JSON.parse(raw) as Partial<RealTimeAlarmConfig>;
    const poll = parsed.pollIntervalSec;
    return {
      enabled: parsed.enabled ?? DEFAULT_REALTIME_ALARM_CONFIG.enabled,
      thresholdMag:
        typeof parsed.thresholdMag === 'number' && Number.isFinite(parsed.thresholdMag)
          ? Math.min(7.5, Math.max(4.0, parsed.thresholdMag))
          : DEFAULT_REALTIME_ALARM_CONFIG.thresholdMag,
      pollIntervalSec: poll === 15 || poll === 30 || poll === 60 ? poll : 30,
      soundProfile:
        parsed.soundProfile === 'eew_siren' ||
        parsed.soundProfile === 'pulse_beacon' ||
        parsed.soundProfile === 'voice_plus_siren'
          ? parsed.soundProfile
          : DEFAULT_REALTIME_ALARM_CONFIG.soundProfile,
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.min(1, Math.max(0.05, parsed.volume))
          : DEFAULT_REALTIME_ALARM_CONFIG.volume,
      loopUntilAcknowledged:
        parsed.loopUntilAcknowledged ?? DEFAULT_REALTIME_ALARM_CONFIG.loopUntilAcknowledged,
      browserNotification:
        parsed.browserNotification ?? DEFAULT_REALTIME_ALARM_CONFIG.browserNotification,
      provinceFilter: parsed.provinceFilter || DEFAULT_REALTIME_ALARM_CONFIG.provinceFilter,
    };
  } catch {
    return { ...DEFAULT_REALTIME_ALARM_CONFIG };
  }
}

export function saveRealTimeAlarmConfig(config: RealTimeAlarmConfig): void {
  try {
    localStorage.setItem(ALARM_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function readAcknowledgedAlarmIds(): Set<string> {
  try {
    const raw = localStorage.getItem(ALARM_ACK_KEY);
    if (!raw) return new Set();
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) ? new Set(list.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function acknowledgeAlarmEventId(eventId: string): void {
  try {
    const current = Array.from(readAcknowledgedAlarmIds());
    if (!current.includes(eventId)) {
      current.unshift(eventId);
    }
    localStorage.setItem(ALARM_ACK_KEY, JSON.stringify(current.slice(0, MAX_ACK_HISTORY)));
  } catch {
    // ignore storage errors
  }
}

export function clearAcknowledgedAlarmIds(): void {
  try {
    localStorage.removeItem(ALARM_ACK_KEY);
  } catch {
    // ignore
  }
}

// ============================================================================
// Web Audio API Emergency Siren Synthesizer & Autoplay Unlock Manager
// ============================================================================

let sharedAudioCtx: AudioContext | null = null;
let alarmLoopTimer: number | null = null;
let alarmSafetyStopTimer: number | null = null;
let activeNodes: Array<{ stop: () => void; disconnect: () => void }> = [];
const audioStateListeners = new Set<(state: AudioEngineState) => void>();
let autoUnlockAttached = false;

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return ctor || null;
}

export function getAudioEngineState(): AudioEngineState {
  const ctor = getAudioContextConstructor();
  if (!ctor) return 'unsupported';
  if (sharedAudioCtx && sharedAudioCtx.state === 'running') {
    return 'ready';
  }
  return 'needs_unlock';
}

function notifyAudioState(): void {
  const next = getAudioEngineState();
  for (const listener of audioStateListeners) {
    listener(next);
  }
}

export function subscribeAudioState(listener: (state: AudioEngineState) => void): () => void {
  audioStateListeners.add(listener);
  attachGlobalGestureUnlock();
  return () => {
    audioStateListeners.delete(listener);
  };
}

export async function unlockAlarmAudio(): Promise<AudioEngineState> {
  const Ctor = getAudioContextConstructor();
  if (!Ctor) return 'unsupported';
  try {
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new Ctor();
    }
    if (sharedAudioCtx.state === 'suspended') {
      await sharedAudioCtx.resume();
    }
    // Silent 1-sample unlock pulse for stricter mobile WebKit/Chromium policies
    const buf = sharedAudioCtx.createBuffer(1, 1, 22050);
    const src = sharedAudioCtx.createBufferSource();
    src.buffer = buf;
    const g = sharedAudioCtx.createGain();
    g.gain.value = 0;
    src.connect(g);
    g.connect(sharedAudioCtx.destination);
    src.start(0);
  } catch {
    // ignore and report current state
  }
  notifyAudioState();
  return getAudioEngineState();
}

export function attachGlobalGestureUnlock(): void {
  if (autoUnlockAttached || typeof window === 'undefined') return;
  autoUnlockAttached = true;

  const onFirstGesture = () => {
    void unlockAlarmAudio().then((state) => {
      if (state === 'ready') {
        window.removeEventListener('pointerdown', onFirstGesture, true);
        window.removeEventListener('keydown', onFirstGesture, true);
      }
    });
  };

  window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
  window.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });
}

function registerActiveNode(node: AudioScheduledSourceNode | AudioNode): void {
  activeNodes.push({
    stop: () => {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
      } catch {
        // already stopped
      }
    },
    disconnect: () => {
      try {
        node.disconnect();
      } catch {
        // already disconnected
      }
    },
  });
}

function clearActiveAudioNodes(): void {
  for (const n of activeNodes) {
    n.stop();
    n.disconnect();
  }
  activeNodes = [];
}

function scheduleToneBurst(
  ctx: AudioContext,
  startTime: number,
  durationSec: number,
  freqStart: number,
  freqEnd: number,
  waveType: OscillatorType,
  peakGain: number
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = waveType;
  osc.frequency.setValueAtTime(freqStart, startTime);
  if (freqEnd !== freqStart) {
    osc.frequency.linearRampToValueAtTime(freqEnd, startTime + durationSec * 0.85);
  }

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.005, peakGain), startTime + 0.025);
  gain.gain.setValueAtTime(Math.max(0.005, peakGain), startTime + Math.max(0.04, durationSec - 0.04));
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + durationSec + 0.01);

  registerActiveNode(osc);
  registerActiveNode(gain);
}

function speakPersianAlert(text: string, volume: number): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const faVoice = voices.find((v) => v.lang.toLowerCase().startsWith('fa'));
    if (faVoice) {
      utter.voice = faVoice;
    }
    utter.lang = faVoice?.lang || 'fa-IR';
    utter.rate = 1.02;
    utter.pitch = 1.0;
    utter.volume = Math.min(1, Math.max(0.1, volume));
    window.speechSynthesis.speak(utter);
  } catch {
    // speech synthesis optional fallback
  }
}

export function playAlarmCycle(
  profile: AlarmSoundProfile,
  volume: number,
  speechText?: string
): boolean {
  const Ctor = getAudioContextConstructor();
  if (!Ctor) return false;
  try {
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new Ctor();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().then(notifyAudioState).catch(() => {});
    }
    const ctx = sharedAudioCtx;
    const now = ctx.currentTime + 0.02;
    const masterGain = Math.min(0.32, Math.max(0.02, volume * 0.3));

    if (profile === 'eew_siren') {
      // Classic alternating dual-tone seismic warning siren (4 sweeps over ~1.7s)
      scheduleToneBurst(ctx, now + 0.0, 0.36, 760, 1020, 'sawtooth', masterGain * 0.85);
      scheduleToneBurst(ctx, now + 0.38, 0.36, 1020, 720, 'triangle', masterGain);
      scheduleToneBurst(ctx, now + 0.78, 0.36, 760, 1020, 'sawtooth', masterGain * 0.85);
      scheduleToneBurst(ctx, now + 1.16, 0.38, 1020, 720, 'triangle', masterGain);
    } else if (profile === 'pulse_beacon') {
      // 4 crisp high-urgency control room pulses
      for (let i = 0; i < 4; i++) {
        scheduleToneBurst(ctx, now + i * 0.24, 0.14, 960, 960, 'square', masterGain * 0.72);
      }
      scheduleToneBurst(ctx, now + 1.04, 0.34, 880, 640, 'triangle', masterGain * 0.9);
    } else {
      // Two-tone chime + Persian voice announcement
      scheduleToneBurst(ctx, now + 0.0, 0.22, 880, 1120, 'triangle', masterGain * 0.9);
      scheduleToneBurst(ctx, now + 0.24, 0.26, 660, 880, 'triangle', masterGain * 0.9);
      if (speechText) {
        speakPersianAlert(speechText, volume);
      }
    }

    notifyAudioState();
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

export function stopAlarmSiren(): void {
  if (alarmLoopTimer !== null) {
    window.clearInterval(alarmLoopTimer);
    alarmLoopTimer = null;
  }
  if (alarmSafetyStopTimer !== null) {
    window.clearTimeout(alarmSafetyStopTimer);
    alarmSafetyStopTimer = null;
  }
  clearActiveAudioNodes();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function startContinuousAlarmSiren(params: {
  profile: AlarmSoundProfile;
  volume: number;
  loopUntilAcknowledged: boolean;
  speechText?: string;
  maxAutoStopMs?: number;
  onAutoStop?: () => void;
}): boolean {
  stopAlarmSiren();

  const started = playAlarmCycle(params.profile, params.volume, params.speechText);
  const intervalMs = params.profile === 'voice_plus_siren' ? 4600 : 2300;

  if (params.loopUntilAcknowledged) {
    alarmLoopTimer = window.setInterval(() => {
      playAlarmCycle(params.profile, params.volume, params.speechText);
    }, intervalMs);
  }

  const safetyMs = params.maxAutoStopMs ?? 60_000;
  alarmSafetyStopTimer = window.setTimeout(() => {
    stopAlarmSiren();
    params.onAutoStop?.();
  }, safetyMs);

  return started;
}

export function buildAlarmSpeechSummary(ev: EarthquakeEvent): string {
  const region = ev.provinceFa && ev.provinceFa !== 'سایر مناطق ایران' ? `استان ${ev.provinceFa}` : ev.place;
  return `هشدار لرزه‌ای! زمین‌لرزه‌ای با بزرگای ${ev.magnitude.toFixed(1)} ریشتر در ${region} ثبت شد.`;
}

/**
 * Evaluates freshly received events against the real-time M > 5.0 alarm rule.
 * - Avoids firing on stale historical events (>90 min old) during initial startup.
 * - Fires immediately for any newly discovered event during live polling, or unacknowledged
 *   events within the last 90 minutes whose magnitude exceeds config.thresholdMag (default > 5.0).
 */
export function evaluateEventsForM5Alarm(params: {
  events: EarthquakeEvent[];
  config: RealTimeAlarmConfig;
  knownEventIds: Set<string>;
  isInitialSnapshot: boolean;
}): {
  triggeringEvent: EarthquakeEvent | null;
  matchingHighMagEvents: EarthquakeEvent[];
} {
  const { events, config, knownEventIds, isInitialSnapshot } = params;
  const acknowledged = readAcknowledgedAlarmIds();
  const nowMs = Date.now();

  const matchingHighMagEvents = events
    .filter((ev) => {
      if (ev.magnitude <= config.thresholdMag) return false;
      if (config.provinceFilter !== 'همه استان‌ها' && ev.provinceFa !== config.provinceFilter) {
        return false;
      }
      return true;
    })
    .sort((a, b) => Date.parse(b.originTime) - Date.parse(a.originTime));

  if (!config.enabled) {
    for (const ev of events) knownEventIds.add(ev.id);
    return { triggeringEvent: null, matchingHighMagEvents };
  }

  let triggeringEvent: EarthquakeEvent | null = null;

  for (const ev of matchingHighMagEvents) {
    if (acknowledged.has(ev.id)) continue;
    const ageMs = nowMs - Date.parse(ev.originTime);
    const isFreshRecent = Number.isFinite(ageMs) && ageMs <= RECENT_INITIAL_TRIGGER_WINDOW_MS;
    const isNewlyArrivedInSession = !isInitialSnapshot && !knownEventIds.has(ev.id) && ageMs <= 24 * 3600_000;

    if (isNewlyArrivedInSession || isFreshRecent) {
      triggeringEvent = ev;
      break;
    }
  }

  for (const ev of events) {
    knownEventIds.add(ev.id);
  }

  return { triggeringEvent, matchingHighMagEvents };
}

export function createTestM5AlarmEvent(): ActiveSeismicAlarm {
  const nowIso = new Date().toISOString();
  return {
    id: `alarm_test_${Date.now()}`,
    event: {
      id: `test_m56_${Date.now()}`,
      magnitude: 5.6,
      magnitudeType: 'Mw',
      latitude: 35.74,
      longitude: 51.96,
      depthKm: 11,
      originTime: nowIso,
      updatedTime: nowIso,
      place: 'آزمون شبیه‌سازی هشدار بلادرنگ — محور تهران / دماوند',
      provinceFa: 'تهران',
      network: 'TEST_EEW',
      sourceId: 'EEW_ALARM_TEST',
      sourceName: 'آزمون محلی آلارم بلادرنگ EEW',
      status: 'simulation',
      url: null,
      felt: null,
      cdi: null,
      mmi: null,
      tsunami: 0,
      uncertainty: {
        horizontalErrorKm: 2.1,
        depthErrorKm: 3.0,
        magError: 0.1,
        rmsSec: 0.22,
        azimuthalGapDeg: 48,
        stationCount: 6,
      },
    },
    triggeredAt: nowIso,
    isTestSimulation: true,
    soundPlaying: true,
    thresholdMag: 5.0,
    sourceChannel: 'manual_test',
  };
}

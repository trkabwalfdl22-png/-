/** Procedural Web Audio synthesizer for immersive alpine geology field audio */
export class GeoAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private riverGain: GainNode | null = null;
  private volume = 0.6;
  private muted = false;
  private started = false;

  // Continuous vehicle audio nodes (lazily created on unlock)
  private vehicleNoiseBuf: AudioBuffer | null = null;
  private vehicleNodesReady = false;
  private engineOscA: OscillatorNode | null = null;
  private engineOscB: OscillatorNode | null = null;
  private engineLfo: OscillatorNode | null = null;
  private engineLfoGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private turbineOsc: OscillatorNode | null = null;
  private turbineGain: GainNode | null = null;
  private rotorChopGain: GainNode | null = null;
  private rotorChopModGain: GainNode | null = null;
  private rotorChopFilter: BiquadFilterNode | null = null;
  private rotorSweepGain: GainNode | null = null;
  private heliSubOsc: OscillatorNode | null = null;
  private heliSubModGain: GainNode | null = null;
  private heliSubGain: GainNode | null = null;
  private wakeGain: GainNode | null = null;
  private wakeFilter: BiquadFilterNode | null = null;

  unlock(): void {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      // Ambient wind loop (band-passed noise)
      const noiseBuf = this.createNoiseBuffer(3.0);
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 320;
      windFilter.Q.value = 0.85;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.08;
      windSrc.connect(windFilter);
      windFilter.connect(this.windGain);
      this.windGain.connect(this.masterGain);
      windSrc.start();

      // Ambient river noise loop
      const riverSrc = this.ctx.createBufferSource();
      riverSrc.buffer = noiseBuf;
      riverSrc.loop = true;
      const riverFilter = this.ctx.createBiquadFilter();
      riverFilter.type = 'lowpass';
      riverFilter.frequency.value = 900;
      this.riverGain = this.ctx.createGain();
      this.riverGain.gain.value = 0.0;
      riverSrc.connect(riverFilter);
      riverFilter.connect(this.riverGain);
      this.riverGain.connect(this.masterGain);
      riverSrc.start();

      this.started = true;
    } catch {
      // Ignore if audio is blocked
    }
  }

  private createNoiseBuffer(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const size = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < size; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 3.1;
    }
    return buf;
  }

  setVolume(vol: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.08);
    }
  }

  private ensureVehicleNodes(): void {
    if (this.vehicleNodesReady || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    this.vehicleNoiseBuf = this.createNoiseBuffer(2.5);

    // 1. Primary harmonic engine (propeller hum / diesel rumble / outboard motor)
    this.engineOscA = ctx.createOscillator();
    this.engineOscA.type = 'sawtooth';
    this.engineOscA.frequency.value = 55;
    this.engineOscB = ctx.createOscillator();
    this.engineOscB.type = 'triangle';
    this.engineOscB.frequency.value = 110;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 260;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOscA.connect(this.engineFilter);
    this.engineOscB.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOscA.start();
    this.engineOscB.start();

    // 2. Rhythmic LFO-chopped noise (helicopter rotor "whop-whop" & boat puttering)
    const chopSrc = ctx.createBufferSource();
    chopSrc.buffer = this.vehicleNoiseBuf;
    chopSrc.loop = true;
    this.rotorChopFilter = ctx.createBiquadFilter();
    this.rotorChopFilter.type = 'lowpass';
    this.rotorChopFilter.frequency.value = 320;
    this.rotorChopFilter.Q.value = 1.1;
    this.rotorChopModGain = ctx.createGain();
    this.rotorChopModGain.gain.value = 0.55;
    this.rotorChopGain = ctx.createGain();
    this.rotorChopGain.gain.value = 0;

    this.engineLfo = ctx.createOscillator();
    this.engineLfo.type = 'triangle';
    this.engineLfo.frequency.value = 10;
    this.engineLfoGain = ctx.createGain();
    this.engineLfoGain.gain.value = 0.45;
    this.engineLfo.connect(this.engineLfoGain);
    this.engineLfoGain.connect(this.rotorChopModGain.gain);

    // Subtle LFO sweep on rotor filter cutoff for authentic "whump-whump" blade pass
    this.rotorSweepGain = ctx.createGain();
    this.rotorSweepGain.gain.value = 0;
    this.engineLfo.connect(this.rotorSweepGain);
    this.rotorSweepGain.connect(this.rotorChopFilter.frequency);

    chopSrc.connect(this.rotorChopFilter);
    this.rotorChopFilter.connect(this.rotorChopModGain);
    this.rotorChopModGain.connect(this.rotorChopGain);
    this.rotorChopGain.connect(this.masterGain);
    chopSrc.start();
    this.engineLfo.start();

    // Soft deep sub-bass blade thump (replaces piercing turbine whistle for helicopters)
    this.heliSubOsc = ctx.createOscillator();
    this.heliSubOsc.type = 'sine';
    this.heliSubOsc.frequency.value = 46;
    this.heliSubModGain = ctx.createGain();
    this.heliSubModGain.gain.value = 0.5;
    this.engineLfo.connect(this.heliSubModGain.gain);
    this.heliSubGain = ctx.createGain();
    this.heliSubGain.gain.value = 0;
    this.heliSubOsc.connect(this.heliSubModGain);
    this.heliSubModGain.connect(this.heliSubGain);
    this.heliSubGain.connect(this.masterGain);
    this.heliSubOsc.start();

    // 3. Soft turbine air tone (kept muted/very subtle — never piercing!)
    this.turbineOsc = ctx.createOscillator();
    this.turbineOsc.type = 'sine';
    this.turbineOsc.frequency.value = 260;
    this.turbineGain = ctx.createGain();
    this.turbineGain.gain.value = 0;
    this.turbineOsc.connect(this.turbineGain);
    this.turbineGain.connect(this.masterGain);
    this.turbineOsc.start();

    // 4. Airflow / water wake broadband noise
    const wakeSrc = ctx.createBufferSource();
    wakeSrc.buffer = this.vehicleNoiseBuf;
    wakeSrc.loop = true;
    this.wakeFilter = ctx.createBiquadFilter();
    this.wakeFilter.type = 'bandpass';
    this.wakeFilter.frequency.value = 680;
    this.wakeFilter.Q.value = 0.6;
    this.wakeGain = ctx.createGain();
    this.wakeGain.gain.value = 0;
    wakeSrc.connect(this.wakeFilter);
    this.wakeFilter.connect(this.wakeGain);
    this.wakeGain.connect(this.masterGain);
    wakeSrc.start();

    this.vehicleNodesReady = true;
  }

  /** Updates continuous realistic sound for airplane, helicopter, truck, or boat */
  updateVehicleAudio(
    mode: 'foot' | 'truck' | 'boat' | 'drone' | 'airplane' | 'helicopter',
    engineOn: boolean,
    speedAbs: number,
    throttleOrRpm: number
  ): void {
    if (!this.ctx || !this.masterGain) return;
    if (mode === 'foot' || mode === 'drone') {
      if (!this.vehicleNodesReady) return;
      const now = this.ctx.currentTime;
      this.engineGain?.gain.setTargetAtTime(0, now, 0.14);
      this.rotorChopGain?.gain.setTargetAtTime(0, now, 0.14);
      this.rotorSweepGain?.gain.setTargetAtTime(0, now, 0.14);
      this.heliSubGain?.gain.setTargetAtTime(0, now, 0.14);
      this.turbineGain?.gain.setTargetAtTime(0, now, 0.14);
      this.wakeGain?.gain.setTargetAtTime(0, now, 0.14);
      return;
    }

    this.ensureVehicleNodes();
    if (
      !this.vehicleNodesReady ||
      !this.engineOscA ||
      !this.engineOscB ||
      !this.engineFilter ||
      !this.engineGain ||
      !this.engineLfo ||
      !this.engineLfoGain ||
      !this.rotorChopFilter ||
      !this.rotorChopGain ||
      !this.turbineOsc ||
      !this.turbineGain ||
      !this.wakeFilter ||
      !this.wakeGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    const active = engineOn && !this.muted;

    if (mode === 'airplane') {
      const power = active ? Math.max(0.14, Math.min(1, throttleOrRpm)) : 0;
      const speedNorm = Math.max(0, Math.min(1, speedAbs / 65));
      this.engineOscA.frequency.setTargetAtTime(54 + power * 96 + speedNorm * 38, now, 0.12);
      this.engineOscB.frequency.setTargetAtTime(108 + power * 192 + speedNorm * 72, now, 0.12);
      this.engineFilter.frequency.setTargetAtTime(220 + power * 520, now, 0.12);
      this.engineGain.gain.setTargetAtTime(active ? 0.095 + power * 0.11 : 0, now, 0.15);

      // Subtle propeller chop
      this.engineLfo.frequency.setTargetAtTime(16 + power * 18, now, 0.15);
      this.engineLfoGain.gain.setTargetAtTime(0.32, now, 0.15);
      this.rotorSweepGain?.gain.setTargetAtTime(0, now, 0.15);
      this.rotorChopFilter.Q.setTargetAtTime(0.7, now, 0.15);
      this.rotorChopFilter.frequency.setTargetAtTime(340 + power * 360, now, 0.15);
      this.rotorChopGain.gain.setTargetAtTime(active ? 0.06 + power * 0.08 : 0, now, 0.15);

      this.heliSubGain?.gain.setTargetAtTime(0, now, 0.15);
      this.turbineGain.gain.setTargetAtTime(0, now, 0.15);

      // Slipstream air rush
      this.wakeFilter.frequency.setTargetAtTime(420 + speedNorm * 950, now, 0.18);
      this.wakeGain.gain.setTargetAtTime(!this.muted ? speedNorm * 0.16 : 0, now, 0.18);
    } else if (mode === 'helicopter') {
      const rpm = Math.max(0, Math.min(1, throttleOrRpm));
      const speedNorm = Math.max(0, Math.min(1, speedAbs / 30));
      const audible = !this.muted && (engineOn || rpm > 0.04);

      // Warm, deep, realistic 4-blade main-rotor "whump-whump-whump" (no piercing sine whistle!)
      this.engineLfo.frequency.setTargetAtTime(3.2 + rpm * 6.4 + speedNorm * 0.8, now, 0.18);
      this.engineLfoGain.gain.setTargetAtTime(0.48, now, 0.16);
      this.rotorSweepGain?.gain.setTargetAtTime(audible ? 72 * rpm : 0, now, 0.16);
      this.rotorChopFilter.Q.setTargetAtTime(1.6, now, 0.16);
      this.rotorChopFilter.frequency.setTargetAtTime(110 + rpm * 85 + speedNorm * 40, now, 0.16);
      this.rotorChopGain.gain.setTargetAtTime(audible ? Math.min(0.18, 0.02 + rpm * 0.16) : 0, now, 0.16);

      // Deep physical sub-bass chest thump matching blade pass
      this.heliSubOsc?.frequency.setTargetAtTime(36 + rpm * 14, now, 0.18);
      this.heliSubGain?.gain.setTargetAtTime(audible ? rpm * 0.085 : 0, now, 0.18);

      // Disable harsh pure-sine high-frequency turbine whine completely
      this.turbineGain.gain.setTargetAtTime(0, now, 0.12);

      // Very soft muffled fuselage rumble
      this.engineOscA.frequency.setTargetAtTime(36 + rpm * 18, now, 0.18);
      this.engineOscB.frequency.setTargetAtTime(72 + rpm * 34, now, 0.18);
      this.engineFilter.frequency.setTargetAtTime(88 + rpm * 48, now, 0.18);
      this.engineGain.gain.setTargetAtTime(audible ? rpm * 0.018 : 0, now, 0.18);

      // Soft airy downwash breeze around rotor blades
      this.wakeFilter.frequency.setTargetAtTime(280 + rpm * 160 + speedNorm * 140, now, 0.2);
      this.wakeGain.gain.setTargetAtTime(audible ? 0.025 + rpm * 0.045 + speedNorm * 0.025 : 0, now, 0.2);
    } else if (mode === 'truck') {
      const speedNorm = Math.max(0, Math.min(1, speedAbs / 32));
      this.engineOscA.frequency.setTargetAtTime(34 + speedNorm * 68, now, 0.1);
      this.engineOscB.frequency.setTargetAtTime(68 + speedNorm * 124, now, 0.1);
      this.engineFilter.frequency.setTargetAtTime(150 + speedNorm * 290, now, 0.12);
      this.engineGain.gain.setTargetAtTime(active ? 0.07 + speedNorm * 0.085 : 0, now, 0.12);

      // Slight diesel chug
      this.engineLfo.frequency.setTargetAtTime(9 + speedNorm * 16, now, 0.12);
      this.engineLfoGain.gain.setTargetAtTime(0.28, now, 0.12);
      this.rotorSweepGain?.gain.setTargetAtTime(0, now, 0.12);
      this.rotorChopFilter.Q.setTargetAtTime(0.7, now, 0.12);
      this.rotorChopFilter.frequency.setTargetAtTime(220 + speedNorm * 160, now, 0.12);
      this.rotorChopGain.gain.setTargetAtTime(active ? 0.03 + speedNorm * 0.045 : 0, now, 0.12);

      this.heliSubGain?.gain.setTargetAtTime(0, now, 0.12);
      this.turbineGain.gain.setTargetAtTime(0, now, 0.12);
      this.wakeFilter.frequency.setTargetAtTime(320 + speedNorm * 580, now, 0.15);
      this.wakeGain.gain.setTargetAtTime(!this.muted ? speedNorm * 0.07 : 0, now, 0.15);
    } else if (mode === 'boat') {
      const speedNorm = Math.max(0, Math.min(1, speedAbs / 24));
      this.engineOscA.frequency.setTargetAtTime(42 + speedNorm * 72, now, 0.12);
      this.engineOscB.frequency.setTargetAtTime(84 + speedNorm * 135, now, 0.12);
      this.engineFilter.frequency.setTargetAtTime(200 + speedNorm * 320, now, 0.12);
      this.engineGain.gain.setTargetAtTime(active ? 0.055 + speedNorm * 0.08 : 0, now, 0.14);

      this.engineLfo.frequency.setTargetAtTime(7 + speedNorm * 14, now, 0.14);
      this.engineLfoGain.gain.setTargetAtTime(0.35, now, 0.14);
      this.rotorSweepGain?.gain.setTargetAtTime(0, now, 0.14);
      this.rotorChopFilter.Q.setTargetAtTime(0.7, now, 0.14);
      this.rotorChopFilter.frequency.setTargetAtTime(260 + speedNorm * 180, now, 0.14);
      this.rotorChopGain.gain.setTargetAtTime(active ? 0.03 + speedNorm * 0.05 : 0, now, 0.14);

      this.heliSubGain?.gain.setTargetAtTime(0, now, 0.14);
      this.turbineGain.gain.setTargetAtTime(0, now, 0.12);
      // Water wake hiss
      this.wakeFilter.frequency.setTargetAtTime(640 + speedNorm * 1050, now, 0.16);
      this.wakeGain.gain.setTargetAtTime(!this.muted ? 0.02 + speedNorm * 0.17 : 0, now, 0.16);
    }
  }

  updateAmbience(elevation: number, riverDist: number): void {
    if (!this.ctx || !this.windGain || !this.riverGain) return;
    const elevFactor = Math.max(0, Math.min(1, (elevation - 1) / 28));
    const targetWind = 0.05 + elevFactor * 0.14;
    const targetRiver = riverDist < 28 ? Math.max(0, (1 - riverDist / 28) * 0.22) : 0;
    this.windGain.gain.setTargetAtTime(targetWind, this.ctx.currentTime, 0.25);
    this.riverGain.gain.setTargetAtTime(targetRiver, this.ctx.currentTime, 0.2);
  }

  playFootstep(sprinting = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const buf = this.createNoiseBuffer(0.08);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = (sprinting ? 480 : 340) + Math.random() * 140;
    filter.Q.value = 1.6;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(sprinting ? 0.18 : 0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }

  playHammerStrike(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Metallic ping of forged steel hammer head
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(2150 + Math.random() * 180, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.22);
    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.28, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g1);
    g1.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);

    // Rock fracture crack
    const buf = this.createNoiseBuffer(0.14);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 600;
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.32, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    src.connect(f);
    f.connect(g2);
    g2.connect(this.masterGain);
    src.start(now);
  }

  playXRFScan(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [880, 1175, 1568].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.16, now + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.08);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.09);
    });
  }

  playCompassClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.045);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playSuccess(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.14, now + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.25);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.26);
    });
  }

  playWeaponShot(kind: 'pistol' | 'carbine' | 'scattergun' | 'pulse' | 'rpg'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    if (kind === 'rpg') {
      // Heavy rocket ignition whoosh + hollow tube launch thump
      const buf = this.createNoiseBuffer(0.65);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(620, now);
      filter.frequency.exponentialRampToValueAtTime(1600, now + 0.18);
      filter.frequency.exponentialRampToValueAtTime(280, now + 0.6);
      filter.Q.value = 0.7;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.05, now);
      g.gain.linearRampToValueAtTime(0.45, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      src.start(now);

      const thump = this.ctx.createOscillator();
      thump.type = 'triangle';
      thump.frequency.setValueAtTime(140, now);
      thump.frequency.exponentialRampToValueAtTime(34, now + 0.22);
      const tg = this.ctx.createGain();
      tg.gain.setValueAtTime(0.48, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      thump.connect(tg);
      tg.connect(this.masterGain);
      thump.start(now);
      thump.stop(now + 0.25);
      return;
    }

    if (kind === 'pulse') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.24);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.26);
      return;
    }

    const dur = kind === 'scattergun' ? 0.34 : kind === 'carbine' ? 0.16 : 0.18;
    const buf = this.createNoiseBuffer(dur);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(kind === 'scattergun' ? 1450 : kind === 'carbine' ? 2800 : 2400, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(kind === 'scattergun' ? 0.48 : kind === 'carbine' ? 0.34 : 0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);

    // Punchy low ballistic thump
    const thump = this.ctx.createOscillator();
    thump.type = kind === 'carbine' ? 'sawtooth' : 'triangle';
    thump.frequency.setValueAtTime(kind === 'scattergun' ? 150 : kind === 'carbine' ? 245 : 220, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.085);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(kind === 'scattergun' ? 0.34 : 0.28, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    thump.connect(tg);
    tg.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.095);

    // Metallic bolt clack tail on rifle shots
    if (kind === 'carbine') {
      const bolt = this.ctx.createOscillator();
      bolt.type = 'square';
      bolt.frequency.setValueAtTime(1450, now + 0.025);
      bolt.frequency.exponentialRampToValueAtTime(620, now + 0.055);
      const bg = this.ctx.createGain();
      bg.gain.setValueAtTime(0.055, now + 0.025);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.058);
      bolt.connect(bg);
      bg.connect(this.masterGain);
      bolt.start(now + 0.025);
      bolt.stop(now + 0.06);
    }
  }

  /** Realistic heavy turret MG & aircraft autocannon audio (distinct from foot rifle) */
  playVehicleWeaponShot(kind: 'truck_mg' | 'boat_mg' | 'heli_cannon' | 'plane_cannon'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const isHeavyCannon = kind === 'plane_cannon' || kind === 'heli_cannon';
    const dur = isHeavyCannon ? 0.14 : 0.125;

    // Punchy filtered propellant crack
    const buf = this.createNoiseBuffer(dur);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const baseFreq =
      kind === 'plane_cannon' ? 680 : kind === 'heli_cannon' ? 560 : kind === 'boat_mg' ? 880 : 920;
    filter.frequency.setValueAtTime(baseFreq * (0.95 + Math.random() * 0.1), now);
    filter.frequency.exponentialRampToValueAtTime(190, now + dur);
    filter.Q.value = isHeavyCannon ? 0.65 : 0.85;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(isHeavyCannon ? 0.36 : 0.29, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);

    // Deep low-end breech thump
    const thump = this.ctx.createOscillator();
    thump.type = isHeavyCannon ? 'sawtooth' : 'triangle';
    thump.frequency.setValueAtTime(isHeavyCannon ? 145 : 185, now);
    thump.frequency.exponentialRampToValueAtTime(34, now + 0.085);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(isHeavyCannon ? 0.3 : 0.24, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    const tFilt = this.ctx.createBiquadFilter();
    tFilt.type = 'lowpass';
    tFilt.frequency.value = isHeavyCannon ? 320 : 420;
    thump.connect(tFilt);
    tFilt.connect(tg);
    tg.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.095);

    // Crisp mechanical bolt cycling click
    const clack = this.ctx.createOscillator();
    clack.type = 'square';
    clack.frequency.setValueAtTime(isHeavyCannon ? 980 : 1260, now + 0.022);
    clack.frequency.exponentialRampToValueAtTime(410, now + 0.048);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.04, now + 0.022);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.052);
    clack.connect(cg);
    cg.connect(this.masterGain);
    clack.start(now + 0.022);
    clack.stop(now + 0.055);
  }

  playExplosion(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const buf = this.createNoiseBuffer(0.95);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.frequency.exponentialRampToValueAtTime(95, now + 0.85);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.65, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.92);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.48);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.6, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    sub.connect(sg);
    sg.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.52);
  }

  playDinosaurRoar(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.65);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.02, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.7);
  }

  playWeaponReload(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [420, 680].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + i * 0.18);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.11, now + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.18 + 0.055);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + i * 0.18);
      osc.stop(now + i * 0.18 + 0.06);
    });
  }

  playEmptyClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.03);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  playHitMarker(killed = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(killed ? 1560 : 1080, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (killed ? 0.12 : 0.06));
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (killed ? 0.13 : 0.07));
  }

  playHorn(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1150;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.02);
    g.gain.setValueAtTime(0.32, now + 0.34);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    filter.connect(g);
    g.connect(this.masterGain);

    for (const freq of [340, 428]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + 0.48);
    }
  }

  dispose(): void {
    try {
      this.engineOscA?.stop();
      this.engineOscB?.stop();
      this.engineLfo?.stop();
      this.heliSubOsc?.stop();
      this.turbineOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.vehicleNodesReady = false;
    this.ctx = null;
  }
}

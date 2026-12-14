export interface BrowserParsedMiniSeed {
  network: string;
  station: string;
  location: string;
  channel: string;
  startTimeIso: string;
  sampleRateHz: number;
  encodingName: string;
  samples: number[];
}

function asciiAt(view: DataView, start: number, len: number): string {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += String.fromCharCode(view.getUint8(start + i));
  }
  return out;
}

function parseBtime(view: DataView, offset: number, littleEndian: boolean): Date {
  const year = view.getUint16(offset, littleEndian);
  const doy = view.getUint16(offset + 2, littleEndian);
  const hours = view.getUint8(offset + 4);
  const minutes = view.getUint8(offset + 5);
  const seconds = view.getUint8(offset + 6);
  const tenthsMs = view.getUint16(offset + 8, littleEndian);

  const date = new Date(Date.UTC(year, 0, 1, hours, minutes, seconds, Math.floor(tenthsMs / 10)));
  date.setUTCDate(date.getUTCDate() + (doy - 1));
  return date;
}

function signExtend(val: number, bits: number): number {
  const shift = 32 - bits;
  return (val << shift) >> shift;
}

function decodeSteim1(
  view: DataView,
  recStart: number,
  dataOffset: number,
  recordLen: number,
  numSamples: number,
  littleEndian: boolean
): number[] {
  const samples: number[] = [];
  let x0 = 0;
  let firstFrame = true;

  for (let frameOff = dataOffset; frameOff + 64 <= recordLen && samples.length < numSamples; frameOff += 64) {
    const nibbles = view.getUint32(recStart + frameOff, littleEndian);
    for (let w = 1; w < 16 && samples.length < numSamples; w++) {
      const code = (nibbles >>> ((15 - w) * 2)) & 0x03;
      const wordOff = recStart + frameOff + w * 4;

      if (firstFrame && w === 1) {
        x0 = view.getInt32(wordOff, littleEndian);
        continue;
      }
      if (firstFrame && w === 2) continue;
      if (code === 0) continue;

      if (code === 1) {
        for (let b = 0; b < 4 && samples.length < numSamples; b++) {
          const diff = view.getInt8(wordOff + b);
          samples.push(samples.length === 0 ? x0 : samples[samples.length - 1] + diff);
        }
      } else if (code === 2) {
        for (let h = 0; h < 2 && samples.length < numSamples; h++) {
          const diff = view.getInt16(wordOff + h * 2, littleEndian);
          samples.push(samples.length === 0 ? x0 : samples[samples.length - 1] + diff);
        }
      } else if (code === 3) {
        const diff = view.getInt32(wordOff, littleEndian);
        samples.push(samples.length === 0 ? x0 : samples[samples.length - 1] + diff);
      }
    }
    firstFrame = false;
  }
  return samples;
}

function decodeSteim2(
  view: DataView,
  recStart: number,
  dataOffset: number,
  recordLen: number,
  numSamples: number,
  littleEndian: boolean
): number[] {
  const samples: number[] = [];
  let x0 = 0;
  let firstFrame = true;

  const pushDiff = (diff: number) => {
    if (samples.length >= numSamples) return;
    samples.push(samples.length === 0 ? x0 : samples[samples.length - 1] + diff);
  };

  for (let frameOff = dataOffset; frameOff + 64 <= recordLen && samples.length < numSamples; frameOff += 64) {
    const nibbles = view.getUint32(recStart + frameOff, littleEndian);
    for (let w = 1; w < 16 && samples.length < numSamples; w++) {
      const code = (nibbles >>> ((15 - w) * 2)) & 0x03;
      const wordOff = recStart + frameOff + w * 4;

      if (firstFrame && w === 1) {
        x0 = view.getInt32(wordOff, littleEndian);
        continue;
      }
      if (firstFrame && w === 2) continue;
      if (code === 0) continue;

      if (code === 1) {
        for (let b = 0; b < 4 && samples.length < numSamples; b++) {
          pushDiff(view.getInt8(wordOff + b));
        }
      } else {
        const word = view.getUint32(wordOff, littleEndian);
        const dnib = (word >>> 30) & 0x03;
        if (code === 2) {
          if (dnib === 1) pushDiff(signExtend(word & 0x3fffffff, 30));
          else if (dnib === 2) {
            for (let i = 1; i >= 0; i--) pushDiff(signExtend((word >>> (i * 15)) & 0x7fff, 15));
          } else if (dnib === 3) {
            for (let i = 2; i >= 0; i--) pushDiff(signExtend((word >>> (i * 10)) & 0x3ff, 10));
          }
        } else if (code === 3) {
          if (dnib === 0) {
            for (let i = 4; i >= 0; i--) pushDiff(signExtend((word >>> (i * 6)) & 0x3f, 6));
          } else if (dnib === 1) {
            for (let i = 5; i >= 0; i--) pushDiff(signExtend((word >>> (i * 5)) & 0x1f, 5));
          } else if (dnib === 2) {
            for (let i = 6; i >= 0; i--) pushDiff(signExtend((word >>> (i * 4)) & 0x0f, 4));
          }
        }
      }
    }
    firstFrame = false;
  }
  return samples;
}

const ENCODING_NAMES: Record<number, string> = {
  1: 'INT16',
  3: 'INT32',
  4: 'FLOAT32',
  5: 'FLOAT64',
  10: 'STEIM-1',
  11: 'STEIM-2',
};

export function parseMiniSeedArrayBuffer(buffer: ArrayBuffer): BrowserParsedMiniSeed | null {
  if (!buffer || buffer.byteLength < 64) return null;
  const view = new DataView(buffer);

  let offset = 0;
  let allSamples: number[] = [];
  let meta: Omit<BrowserParsedMiniSeed, 'samples'> | null = null;

  while (offset + 64 <= buffer.byteLength) {
    const seqStr = asciiAt(view, offset, 6);
    if (!/^\d{6}$/.test(seqStr)) break;

    const station = asciiAt(view, offset + 8, 5).trim();
    const location = asciiAt(view, offset + 13, 2).trim();
    const channel = asciiAt(view, offset + 15, 3).trim();
    const network = asciiAt(view, offset + 18, 2).trim();

    const yearBE = view.getUint16(offset + 20, false);
    const yearLE = view.getUint16(offset + 20, true);
    const littleEndian = !(yearBE >= 1950 && yearBE <= 2100) && yearLE >= 1950 && yearLE <= 2100;

    const startTime = parseBtime(view, offset + 20, littleEndian);
    const numSamples = view.getUint16(offset + 30, littleEndian);
    const srFactor = view.getInt16(offset + 32, littleEndian);
    const srMult = view.getInt16(offset + 34, littleEndian);

    let sampleRateHz = 1;
    if (srFactor > 0 && srMult > 0) sampleRateHz = srFactor * srMult;
    else if (srFactor > 0 && srMult < 0) sampleRateHz = -srFactor / srMult;
    else if (srFactor < 0 && srMult > 0) sampleRateHz = -srMult / srFactor;
    else if (srFactor < 0 && srMult < 0) sampleRateHz = 1 / (srFactor * srMult);

    const numBlockettes = view.getUint8(offset + 39);
    const dataOffset = view.getUint16(offset + 44, littleEndian);
    let blocketteOffset = view.getUint16(offset + 46, littleEndian);

    let encodingCode = 11;
    let recordLen = 512;

    for (let i = 0; i < numBlockettes && blocketteOffset > 0 && offset + blocketteOffset + 8 <= buffer.byteLength; i++) {
      const bType = view.getUint16(offset + blocketteOffset, littleEndian);
      const nextB = view.getUint16(offset + blocketteOffset + 2, littleEndian);
      if (bType === 1000) {
        encodingCode = view.getUint8(offset + blocketteOffset + 4);
        const recExp = view.getUint8(offset + blocketteOffset + 6);
        if (recExp >= 8 && recExp <= 16) recordLen = 1 << recExp;
      }
      blocketteOffset = nextB;
    }

    if (offset + recordLen > buffer.byteLength) {
      recordLen = buffer.byteLength - offset;
    }

    let decoded: number[] = [];
    if (encodingCode === 10) {
      decoded = decodeSteim1(view, offset, dataOffset, recordLen, numSamples, littleEndian);
    } else if (encodingCode === 11) {
      decoded = decodeSteim2(view, offset, dataOffset, recordLen, numSamples, littleEndian);
    } else if (encodingCode === 3) {
      for (let p = dataOffset; p + 4 <= recordLen && decoded.length < numSamples; p += 4) {
        decoded.push(view.getInt32(offset + p, littleEndian));
      }
    } else if (encodingCode === 1) {
      for (let p = dataOffset; p + 2 <= recordLen && decoded.length < numSamples; p += 2) {
        decoded.push(view.getInt16(offset + p, littleEndian));
      }
    } else if (encodingCode === 4) {
      for (let p = dataOffset; p + 4 <= recordLen && decoded.length < numSamples; p += 4) {
        decoded.push(view.getFloat32(offset + p, littleEndian));
      }
    } else if (encodingCode === 5) {
      for (let p = dataOffset; p + 8 <= recordLen && decoded.length < numSamples; p += 8) {
        decoded.push(view.getFloat64(offset + p, littleEndian));
      }
    }

    if (!meta) {
      meta = {
        network,
        station,
        location: location || '--',
        channel,
        startTimeIso: startTime.toISOString(),
        sampleRateHz,
        encodingName: ENCODING_NAMES[encodingCode] || `CODE_${encodingCode}`,
      };
    }

    if (decoded.length > 0) allSamples = allSamples.concat(decoded);
    offset += recordLen;
  }

  if (!meta || allSamples.length === 0) return null;
  return { ...meta, samples: allSamples };
}

export function analyzeBrowserTrace(
  rawSamples: number[],
  sampleRateHz: number,
  staWindowSec = 1.0,
  ltaWindowSec = 10.0,
  triggerThreshold = 3.2
) {
  const n = rawSamples.length;
  if (n === 0 || sampleRateHz <= 0) {
    return {
      detrendedSamples: [] as number[],
      staLta: [] as number[],
      pWavePickIndex: null as number | null,
      maxStaLta: 0,
      peakAmplitude: 0,
      rmsAmplitude: 0,
      dominantFrequencyHz: null as number | null,
      spectrumFrequencies: [] as number[],
      spectrumMagnitudes: [] as number[],
    };
  }

  let sum = 0;
  for (let i = 0; i < n; i++) sum += rawSamples[i];
  const mean = sum / n;

  const detrended = new Array<number>(n);
  let peak = 0;
  let sqSum = 0;
  for (let i = 0; i < n; i++) {
    const v = rawSamples[i] - mean;
    detrended[i] = v;
    const absV = Math.abs(v);
    if (absV > peak) peak = absV;
    sqSum += v * v;
  }
  const rms = Math.sqrt(sqSum / n);

  const nSta = Math.max(2, Math.round(staWindowSec * sampleRateHz));
  const nLta = Math.max(nSta * 3, Math.round(ltaWindowSec * sampleRateHz));
  const staLta = new Array<number>(n).fill(0);
  const prefixSq = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) prefixSq[i + 1] = prefixSq[i] + detrended[i] * detrended[i];

  let maxStaLta = 0;
  let pWavePickIndex: number | null = null;
  for (let i = nLta; i < n; i++) {
    const sta = (prefixSq[i + 1] - prefixSq[i + 1 - nSta]) / nSta;
    const lta = (prefixSq[i + 1] - prefixSq[i + 1 - nLta]) / nLta;
    const ratio = sta / (lta + 1e-12);
    staLta[i] = Number(ratio.toFixed(3));
    if (ratio > maxStaLta) maxStaLta = ratio;
    if (pWavePickIndex === null && ratio >= triggerThreshold) pWavePickIndex = i;
  }

  const fftLen = Math.min(512, Math.pow(2, Math.floor(Math.log2(n))));
  const spectrumFrequencies: number[] = [];
  const spectrumMagnitudes: number[] = [];
  let dominantFrequencyHz: number | null = null;

  if (fftLen >= 32) {
    const startIdx = Math.max(0, Math.floor((n - fftLen) / 2));
    const windowed = new Float64Array(fftLen);
    for (let i = 0; i < fftLen; i++) {
      const w = 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (fftLen - 1));
      windowed[i] = detrended[startIdx + i] * w;
    }
    const half = Math.floor(fftLen / 2);
    let maxMag = -1;
    let maxK = 1;
    for (let k = 1; k <= half; k++) {
      let re = 0;
      let im = 0;
      const angleStep = (-2 * Math.PI * k) / fftLen;
      for (let t = 0; t < fftLen; t++) {
        const angle = angleStep * t;
        re += windowed[t] * Math.cos(angle);
        im += windowed[t] * Math.sin(angle);
      }
      const mag = Math.sqrt(re * re + im * im) / fftLen;
      spectrumFrequencies.push(Number(((k * sampleRateHz) / fftLen).toFixed(3)));
      spectrumMagnitudes.push(Number(mag.toFixed(4)));
      if (mag > maxMag) {
        maxMag = mag;
        maxK = k;
      }
    }
    dominantFrequencyHz = Number(((maxK * sampleRateHz) / fftLen).toFixed(3));
  }

  return {
    detrendedSamples: detrended,
    staLta,
    pWavePickIndex,
    maxStaLta: Number(maxStaLta.toFixed(3)),
    peakAmplitude: Number(peak.toFixed(3)),
    rmsAmplitude: Number(rms.toFixed(3)),
    dominantFrequencyHz,
    spectrumFrequencies,
    spectrumMagnitudes,
  };
}

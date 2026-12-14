export interface SignalMetrics {
  detrendedSamples: number[];
  staLta: number[];
  pWavePickIndex: number | null;
  maxStaLta: number;
  peakAmplitude: number;
  rmsAmplitude: number;
  dominantFrequencyHz: number | null;
  spectrumFrequencies: number[];
  spectrumMagnitudes: number[];
}

export function analyzeSeismicTrace(
  rawSamples: number[],
  sampleRateHz: number,
  staWindowSec = 1.0,
  ltaWindowSec = 10.0,
  triggerThreshold = 3.2
): SignalMetrics {
  const n = rawSamples.length;
  if (n === 0 || sampleRateHz <= 0) {
    return {
      detrendedSamples: [],
      staLta: [],
      pWavePickIndex: null,
      maxStaLta: 0,
      peakAmplitude: 0,
      rmsAmplitude: 0,
      dominantFrequencyHz: null,
      spectrumFrequencies: [],
      spectrumMagnitudes: [],
    };
  }

  // 1. Remove DC offset (mean subtraction)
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

  // 2. Classic STA/LTA Characteristic Function (squared energy)
  const nSta = Math.max(2, Math.round(staWindowSec * sampleRateHz));
  const nLta = Math.max(nSta * 3, Math.round(ltaWindowSec * sampleRateHz));

  const staLta = new Array<number>(n).fill(0);
  const prefixSq = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    prefixSq[i + 1] = prefixSq[i] + detrended[i] * detrended[i];
  }

  let maxStaLta = 0;
  let pWavePickIndex: number | null = null;
  const eps = 1e-12;

  for (let i = nLta; i < n; i++) {
    const sta = (prefixSq[i + 1] - prefixSq[i + 1 - nSta]) / nSta;
    const lta = (prefixSq[i + 1] - prefixSq[i + 1 - nLta]) / nLta;
    const ratio = sta / (lta + eps);
    staLta[i] = Number(ratio.toFixed(3));
    if (ratio > maxStaLta) maxStaLta = ratio;
    if (pWavePickIndex === null && ratio >= triggerThreshold) {
      pWavePickIndex = i;
    }
  }

  // 3. Spectral Analysis via DFT on up to 512-point Hamming-windowed segment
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
      const freq = (k * sampleRateHz) / fftLen;
      spectrumFrequencies.push(Number(freq.toFixed(3)));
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

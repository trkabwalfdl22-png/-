from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Optional

import numpy as np
from obspy import Stream
from obspy.signal.trigger import classic_sta_lta, trigger_onset
from scipy.signal import butter, sosfiltfilt


@dataclass
class PWavePick:
    station_id: str
    channel: str
    trigger_time_iso: str
    sta_lta_peak: float
    peak_amplitude: float
    dominant_freq_hz: float
    ml_noise_probability: float


@dataclass
class PreliminaryHypocenter:
    latitude: float
    longitude: float
    depth_km: float
    preliminary_magnitude: float
    location_uncertainty_km: float
    confidence: float
    participating_stations: list[str]


class MLPhaseClassifier:
    """
    Integration hook for Scikit-learn / deep-learning seismic phase vs. cultural noise
    classification (e.g., RandomForest / GradientBoosting trained on spectral & envelope features).
    """

    def __init__(self, model_path: Optional[str] = None) -> None:
        self.model_path = model_path
        self.is_loaded = False

    def predict_noise_probability(self, features: np.ndarray) -> float:
        # Returns conservative neutral probability until a domain-trained scikit-learn model is loaded.
        if not self.is_loaded:
            return 0.5
        return 0.5


class MultiStationPWaveEngine:
    """
    Multi-Station Earthquake Early Warning (EEW) Signal Processing Engine.

    Disclaimer: Does NOT predict earthquakes prior to rupture initiation.
    Operates strictly post-rupture on continuous authorized seismic streams,
    detecting P-wave arrivals prior to destructive S-wave arrival.
    """

    VP_KM_S = 6.0
    VS_KM_S = 3.5

    def __init__(self, ml_classifier: Optional[MLPhaseClassifier] = None) -> None:
        self.ml_classifier = ml_classifier or MLPhaseClassifier()
        self.continuous_stream_connected = False

    def preprocess_and_detect(
        self,
        stream: Stream,
        sta_sec: float = 1.0,
        lta_sec: float = 10.0,
        thr_on: float = 3.2,
        thr_off: float = 1.5,
    ) -> list[PWavePick]:
        picks: list[PWavePick] = []

        for trace in stream:
            sr = float(trace.stats.sampling_rate)
            if sr <= 2.0 or len(trace.data) < int(lta_sec * sr):
                continue

            data = trace.data.astype(np.float64)
            data = data - np.mean(data)

            # Bandpass filter (1 - min(15, 0.45*sr) Hz) to suppress microseisms & DC drift
            highcut = min(15.0, 0.45 * sr)
            if highcut > 1.2:
                sos = butter(4, [1.0, highcut], btype="bandpass", fs=sr, output="sos")
                filtered = sosfiltfilt(sos, data)
            else:
                filtered = data

            cft = classic_sta_lta(filtered, int(sta_sec * sr), int(lta_sec * sr))
            on_off = trigger_onset(cft, thr_on, thr_off)

            if len(on_off) > 0:
                idx = int(on_off[0][0])
                pick_time = trace.stats.starttime + (idx / sr)
                freqs = np.fft.rfftfreq(len(filtered), d=1.0 / sr)
                mags = np.abs(np.fft.rfft(filtered))
                dom_freq = float(freqs[int(np.argmax(mags))]) if len(freqs) > 0 else 0.0

                features = np.array([[float(np.max(cft)), float(np.max(np.abs(filtered))), dom_freq]])
                noise_prob = self.ml_classifier.predict_noise_probability(features)

                picks.append(
                    PWavePick(
                        station_id=f"{trace.stats.network}.{trace.stats.station}",
                        channel=trace.stats.channel,
                        trigger_time_iso=pick_time.isoformat(),
                        sta_lta_peak=float(np.max(cft)),
                        peak_amplitude=float(np.max(np.abs(filtered))),
                        dominant_freq_hz=dom_freq,
                        ml_noise_probability=noise_prob,
                    )
                )

        return picks

    @staticmethod
    def estimate_swave_arrival(distance_km: float, depth_km: float = 10.0) -> dict[str, float]:
        hypo = math.hypot(distance_km, depth_km)
        tp = hypo / MultiStationPWaveEngine.VP_KM_S
        ts = hypo / MultiStationPWaveEngine.VS_KM_S
        return {
            "hypocentral_distance_km": round(hypo, 2),
            "p_arrival_sec": round(tp, 2),
            "s_arrival_sec": round(ts, 2),
            "lead_time_sec": round(max(0.0, ts - tp), 2),
        }

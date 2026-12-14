import { IRAN_CITIES_DATABASE, type IranCityRecord } from '../data/iranCities';
import { IRAN_MAJOR_FAULTS } from '../data/iranFaults';
import type {
  CityFaultProximity,
  FaultCityImpact,
  FaultMechanism,
  FaultRuptureScenarioResult,
  IranMajorFault,
} from '../types/seismic';
import { haversineKm } from '../utils/formatters';
import { genericReasenbergJonesK, omoriIntegratedCount, REASENBERG_JONES_GENERIC } from './omoriEngine';
import { calculateTravelTimesLocal } from './providers/providerManager';

const DEG_TO_RAD = Math.PI / 180;

/**
 * Shortest great-circle approximation distance (in km) from a query point
 * to a piecewise-linear fault trace polyline, plus the closest point on the fault.
 */
export function pointToFaultDistanceKm(
  lat: number,
  lon: number,
  fault: IranMajorFault
): { distanceKm: number; closestLat: number; closestLon: number } {
  const coords = fault.coordinates;
  if (coords.length === 0) {
    return { distanceKm: Infinity, closestLat: lat, closestLon: lon };
  }
  if (coords.length === 1) {
    const [fLon, fLat] = coords[0];
    return {
      distanceKm: haversineKm(lat, lon, fLat, fLon),
      closestLat: fLat,
      closestLon: fLon,
    };
  }

  const cosLat = Math.max(0.25, Math.cos(lat * DEG_TO_RAD));
  const kx = 111.32 * cosLat;
  const ky = 110.57;

  let bestDistKm = Infinity;
  let bestLat = coords[0][1];
  let bestLon = coords[0][0];

  for (let i = 0; i < coords.length - 1; i++) {
    const [lonA, latA] = coords[i];
    const [lonB, latB] = coords[i + 1];

    const ax = (lonA - lon) * kx;
    const ay = (latA - lat) * ky;
    const bx = (lonB - lon) * kx;
    const by = (latB - lat) * ky;

    const abx = bx - ax;
    const aby = by - ay;
    const abLenSq = abx * abx + aby * aby;

    let t = 0;
    if (abLenSq > 1e-9) {
      t = Math.max(0, Math.min(1, -(ax * abx + ay * aby) / abLenSq));
    }

    const px = ax + t * abx;
    const py = ay + t * aby;
    const dist = Math.hypot(px, py);

    if (dist < bestDistKm) {
      bestDistKm = dist;
      bestLon = lonA + t * (lonB - lonA);
      bestLat = latA + t * (latB - latA);
    }
  }

  return {
    distanceKm: Number(bestDistKm.toFixed(1)),
    closestLat: Number(bestLat.toFixed(4)),
    closestLon: Number(bestLon.toFixed(4)),
  };
}

export function computeFaultCentroid(fault: IranMajorFault): { lat: number; lon: number } {
  if (fault.coordinates.length === 0) return { lat: 32.5, lon: 53.5 };
  const midIdx = Math.floor(fault.coordinates.length / 2);
  const [lon, lat] = fault.coordinates[midIdx];
  return { lat, lon };
}

export function computeNearbyFaultsForCity(
  city: IranCityRecord,
  maxDistanceKm = 280
): CityFaultProximity[] {
  const results: CityFaultProximity[] = [];
  for (const fault of IRAN_MAJOR_FAULTS) {
    const { distanceKm, closestLat, closestLon } = pointToFaultDistanceKm(
      city.lat,
      city.lon,
      fault
    );
    if (distanceKm <= maxDistanceKm) {
      const hyp = Math.hypot(distanceKm, fault.seismogenicDepthKm * 0.55);
      results.push({
        fault,
        surfaceDistanceKm: distanceKm,
        hypocentralDistanceKm: Number(hyp.toFixed(1)),
        closestPoint: { lat: closestLat, lon: closestLon },
      });
    }
  }
  return results.sort((a, b) => a.surfaceDistanceKm - b.surfaceDistanceKm);
}

/**
 * Wells & Coppersmith (1994) empirical scaling relations for crustal faults:
 *   log10(SRL_km) = -3.22 + 0.69 * Mw  (all slip types)
 *   log10(RA_km2) = -3.49 + 0.91 * Mw
 *   log10(AD_m)   = -4.80 + 0.69 * Mw
 */
export function estimateWellsCoppersmithRupture(
  magnitude: number,
  maxFaultLengthKm: number
): { srlKm: number; areaKm2: number; meanSlipM: number } {
  const rawSrl = Math.pow(10, -3.22 + 0.69 * magnitude);
  const srlKm = Number(Math.min(maxFaultLengthKm, Math.max(4, rawSrl)).toFixed(1));
  const areaKm2 = Number(Math.pow(10, -3.49 + 0.91 * magnitude).toFixed(0));
  const meanSlipM = Number(Math.pow(10, -4.8 + 0.69 * magnitude).toFixed(2));
  return { srlKm, areaKm2, meanSlipM };
}

/**
 * Ground-motion approximation (Boore-Atkinson 2008 / Akkar-Bommer 2010 crustal style
 * adjusted for Vs30 ~ 450 m/s stiff soil-rock sites) for scenario PGA (g) and PGV (cm/s).
 */
export function estimateGroundMotionAtDistance(params: {
  magnitude: number;
  surfaceDistKm: number;
  focalDepthKm: number;
  mechanism: FaultMechanism;
}): { pgaG: number; pgvCmPerSec: number; mmiNumeric: number; mmiRoman: string; shakingLabelFa: string } {
  const { magnitude, surfaceDistKm, focalDepthKm, mechanism } = params;
  const rHyp = Math.hypot(Math.max(1.5, surfaceDistKm), Math.max(4, focalDepthKm));
  const styleFactor =
    mechanism === 'reverse'
      ? 1.18
      : mechanism === 'oblique'
      ? 1.08
      : mechanism === 'subduction'
      ? 0.92
      : 1.0;

  // Empirical crustal PGA(g) with near-source saturation term
  const rSat = Math.sqrt(rHyp * rHyp + Math.pow(Math.exp(0.32 * (magnitude - 4.0)), 2));
  const lnPga =
    -2.95 +
    0.88 * (magnitude - 5.0) -
    0.045 * Math.pow(Math.max(0, magnitude - 6.5), 2) -
    1.18 * Math.log(rSat / 8.0 + 1.0) -
    0.0028 * rHyp;

  const pgaG = Math.min(1.45, Math.max(0.001, Math.exp(lnPga) * styleFactor));

  // Empirical PGV (cm/s) correlated with Mw and PGA
  const pgvCmPerSec = Math.max(
    0.05,
    pgaG * (48 + Math.max(0, magnitude - 5.0) * 14) * Math.pow(Math.max(1, surfaceDistKm / 20), 0.08)
  );

  // Worden et al. (2012) simplified MMI from PGA(g)
  const pgaCmS2 = pgaG * 980.665;
  const logPga = Math.log10(Math.max(0.5, pgaCmS2));
  const rawMmi = logPga <= 1.57 ? 2.2 + 1.78 * logPga : 1.05 + 2.52 * logPga;
  const mmiNumeric = Number(Math.min(10.5, Math.max(1.0, rawMmi)).toFixed(1));

  const { roman, labelFa } = mapMmiToDescriptor(mmiNumeric);

  return {
    pgaG: Number(pgaG.toFixed(3)),
    pgvCmPerSec: Number(pgvCmPerSec.toFixed(1)),
    mmiNumeric,
    mmiRoman: roman,
    shakingLabelFa: labelFa,
  };
}

function mapMmiToDescriptor(mmi: number): { roman: string; labelFa: string } {
  if (mmi >= 9.0) return { roman: 'IX+', labelFa: 'شدت ویرانگر (بسیار شدید)' };
  if (mmi >= 8.0) return { roman: 'VIII', labelFa: 'تکان شدید و آسیب‌رسان سازه‌ای' };
  if (mmi >= 7.0) return { roman: 'VII', labelFa: 'تکان بسیار قوی (آسیب خفیف تا متوسط)' };
  if (mmi >= 6.0) return { roman: 'VI', labelFa: 'تکان قوی (احساس همگانی)' };
  if (mmi >= 5.0) return { roman: 'V', labelFa: 'تکان متوسط' };
  if (mmi >= 4.0) return { roman: 'IV', labelFa: 'لرزش خفیف' };
  if (mmi >= 2.5) return { roman: 'II–III', labelFa: 'محسوس در طبقات بالا / آرام' };
  return { roman: 'I', labelFa: 'نامحسوس / ثبت دستگاهی' };
}

export function simulateFaultRuptureScenario(params: {
  fault: IranMajorFault;
  scenarioMagnitude: number;
  focalDepthKm: number;
  targetCity?: IranCityRecord | null;
  processingLatencySec?: number;
}): FaultRuptureScenarioResult {
  const {
    fault,
    scenarioMagnitude,
    focalDepthKm,
    targetCity,
    processingLatencySec = 3.5,
  } = params;

  const { srlKm, areaKm2, meanSlipM } = estimateWellsCoppersmithRupture(
    scenarioMagnitude,
    fault.lengthKm
  );

  // Determine rupture epicenter on the fault (closest segment to targetCity, or fault midpoint)
  const ruptureEpicenter = targetCity
    ? (() => {
        const d = pointToFaultDistanceKm(targetCity.lat, targetCity.lon, fault);
        return { lat: d.closestLat, lon: d.closestLon };
      })()
    : computeFaultCentroid(fault);

  const buildImpact = (city: IranCityRecord): FaultCityImpact => {
    const prox = pointToFaultDistanceKm(city.lat, city.lon, fault);
    const travel = calculateTravelTimesLocal(
      prox.distanceKm,
      focalDepthKm,
      processingLatencySec
    );
    const gm = estimateGroundMotionAtDistance({
      magnitude: scenarioMagnitude,
      surfaceDistKm: prox.distanceKm,
      focalDepthKm,
      mechanism: fault.mechanism,
    });

    return {
      cityId: city.id,
      cityNameFa: city.nameFa,
      provinceFa: city.provinceFa,
      lat: city.lat,
      lon: city.lon,
      surfaceDistanceKm: prox.distanceKm,
      hypocentralDistanceKm: travel.hypocentralDistanceKm,
      pWaveArrivalSec: travel.pWaveArrivalSec,
      sWaveArrivalSec: travel.sWaveArrivalSec,
      warningLeadSec: travel.netWarningLeadTimeSec,
      pgaG: gm.pgaG,
      pgvCmPerSec: gm.pgvCmPerSec,
      mmiNumeric: gm.mmiNumeric,
      mmiRoman: gm.mmiRoman,
      shakingLabelFa: gm.shakingLabelFa,
    };
  };

  const primaryCityImpact = targetCity ? buildImpact(targetCity) : null;

  const affectedCities = IRAN_CITIES_DATABASE.map((city) => buildImpact(city))
    .filter((imp) => imp.surfaceDistanceKm <= 240)
    .sort((a, b) => a.surfaceDistanceKm - b.surfaceDistanceKm)
    .slice(0, 12);

  // Reasenberg-Jones / Modified Omori M >= 4.0 aftershocks in 24h & 7d
  const kM4 = genericReasenbergJonesK(
    scenarioMagnitude,
    4.0,
    REASENBERG_JONES_GENERIC.aRJ,
    REASENBERG_JONES_GENERIC.bValue
  );
  const expectedAftershocksM4_24h = Number(
    omoriIntegratedCount(
      0,
      1,
      kM4,
      REASENBERG_JONES_GENERIC.cDays,
      REASENBERG_JONES_GENERIC.pExponent
    ).toFixed(1)
  );
  const expectedAftershocksM4_7d = Number(
    omoriIntegratedCount(
      0,
      7,
      kM4,
      REASENBERG_JONES_GENERIC.cDays,
      REASENBERG_JONES_GENERIC.pExponent
    ).toFixed(1)
  );

  return {
    fault,
    scenarioMagnitude,
    focalDepthKm,
    ruptureEpicenter,
    surfaceRuptureLengthKm: srlKm,
    ruptureAreaKm2: areaKm2,
    meanSlipMeters: meanSlipM,
    expectedAftershocksM4_24h,
    expectedAftershocksM4_7d,
    primaryCityImpact,
    affectedCities,
    methodologyNoteFa:
      'این سناریو یک مدل‌سازی مهندسی–لرزه‌شناسی قطعی (Deterministic Scenario) با روابط مقیاس‌پذیری ولز و کاپراسمیت (1994)، کاهندگی تجربی PGA/PGV، زمان سیر امواج پوسته‌ای (Vp=6.0 / Vs=3.5 km/s) و قانون اموری است و جایگزین مطالعات ریزپهنه‌بندی ساختگاه نیست.',
  };
}

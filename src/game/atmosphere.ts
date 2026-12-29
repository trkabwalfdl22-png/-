import * as THREE from 'three';
import type { WorldWeatherState } from '../types/game';
import { WATER_LEVEL } from './terrain';

export const DEFAULT_WEATHER: WorldWeatherState = {
  condition: 'clear',
  windSpeedMs: 3.5,
  windDirDeg: 45,
  visibilityM: 1400,
  rainIntensity: 0,
  waterLevelOffsetM: 0,
  temperatureOffsetC: 0,
};

const _sunColorDay = new THREE.Color('#fff2d4');
const _sunColorDusk = new THREE.Color('#ff9d5c');
const _sunColorNight = new THREE.Color('#4a668a');
const _skyTopDay = new THREE.Color('#285e96');
const _skyTopDusk = new THREE.Color('#3b426b');
const _skyTopNight = new THREE.Color('#0c1420');
const _skyHorizonDay = new THREE.Color('#bed3e2');
const _skyHorizonDusk = new THREE.Color('#d88f64');
const _skyHorizonNight = new THREE.Color('#182334');
const _stormTop = new THREE.Color('#37434f');
const _stormHorizon = new THREE.Color('#667482');
const _dustTop = new THREE.Color('#9c8669');
const _dustHorizon = new THREE.Color('#c7ae89');
const _skyCurrent = new THREE.Color();

export interface SkyUniforms {
  uTopColor: { value: THREE.Color };
  uHorizonColor: { value: THREE.Color };
  uGroundColor: { value: THREE.Color };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uTime: { value: number };
  uCloudCover: { value: number };
}

const RAIN_COUNT = 260;

export class AtmosphereController {
  private weather: WorldWeatherState = { ...DEFAULT_WEATHER };
  private rainLines: THREE.LineSegments;
  private rainPosAttr: THREE.BufferAttribute;
  private rainOffsets: Float32Array;
  private currentRainFactor = 0;

  constructor(scene: THREE.Scene) {
    const positions = new Float32Array(RAIN_COUNT * 6);
    this.rainOffsets = new Float32Array(RAIN_COUNT * 3);
    for (let i = 0; i < RAIN_COUNT; i++) {
      this.rainOffsets[i * 3] = (Math.random() - 0.5) * 38;
      this.rainOffsets[i * 3 + 1] = Math.random() * 20;
      this.rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 38;
    }

    const geo = new THREE.BufferGeometry();
    this.rainPosAttr = new THREE.BufferAttribute(positions, 3);
    geo.setAttribute('position', this.rainPosAttr);

    const mat = new THREE.LineBasicMaterial({
      color: 0xcfe0ed,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });

    this.rainLines = new THREE.LineSegments(geo, mat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    scene.add(this.rainLines);
  }

  setWeather(next: WorldWeatherState): void {
    this.weather = { ...next };
  }

  getWeather(): WorldWeatherState {
    return this.weather;
  }

  getWaterLevel(): number {
    return WATER_LEVEL + this.weather.waterLevelOffsetM;
  }

  getWindStrength(elapsed: number): number {
    const base = THREE.MathUtils.clamp(this.weather.windSpeedMs / 4.2, 0.55, 2.8);
    return base + Math.sin(elapsed * 0.45) * 0.22;
  }

  update(
    dt: number,
    elapsed: number,
    timeHours: number,
    scene: THREE.Scene,
    cameraPos: THREE.Vector3,
    skyUniforms: SkyUniforms,
    sunLight: THREE.DirectionalLight,
    hemiLight: THREE.HemisphereLight,
    fog: THREE.FogExp2,
    waterGroup?: THREE.Group
  ): number {
    const sunAngle = ((timeHours - 6) / 24) * Math.PI * 2;
    const elev = Math.sin(sunAngle);
    const radius = 148;
    const sunOffX = Math.cos(sunAngle) * radius * 0.85;
    const sunOffY = Math.max(22, elev * radius);
    const sunOffZ = 52;

    // Texel-snapped shadow frustum tracking around player/camera across the entire 2.4 km open world
    const shadowHalfExtent = 100;
    const texelSize = (shadowHalfExtent * 2) / Math.max(512, sunLight.shadow.mapSize.width || 2048);
    const snapX = Math.round(cameraPos.x / texelSize) * texelSize;
    const snapZ = Math.round(cameraPos.z / texelSize) * texelSize;
    sunLight.target.position.set(snapX, 0, snapZ);
    sunLight.target.updateMatrixWorld();
    sunLight.position.set(snapX + sunOffX, sunOffY, snapZ + sunOffZ);

    const dayFactor = THREE.MathUtils.clamp((elev + 0.15) / 0.55, 0, 1);
    const duskFactor = THREE.MathUtils.clamp(1 - Math.abs(elev) / 0.35, 0, 1);

    const cond = this.weather.condition;
    const overcastWeight =
      cond === 'storm' ? 0.82 : cond === 'rain' ? 0.62 : cond === 'overcast' ? 0.44 : 0;
    const dustWeight = cond === 'dust' ? 0.72 : 0;

    skyUniforms.uTopColor.value
      .copy(_skyTopNight)
      .lerp(_skyTopDay, dayFactor)
      .lerp(_skyTopDusk, duskFactor * 0.45);
    skyUniforms.uHorizonColor.value
      .copy(_skyHorizonNight)
      .lerp(_skyHorizonDay, dayFactor)
      .lerp(_skyHorizonDusk, duskFactor * 0.55);

    if (overcastWeight > 0) {
      skyUniforms.uTopColor.value.lerp(_stormTop, overcastWeight * (0.4 + dayFactor * 0.6));
      skyUniforms.uHorizonColor.value.lerp(_stormHorizon, overcastWeight * (0.45 + dayFactor * 0.55));
    }
    if (dustWeight > 0) {
      skyUniforms.uTopColor.value.lerp(_dustTop, dustWeight * (0.35 + dayFactor * 0.65));
      skyUniforms.uHorizonColor.value.lerp(_dustHorizon, dustWeight * (0.4 + dayFactor * 0.6));
    }

    skyUniforms.uSunDir.value.set(sunOffX, sunOffY, sunOffZ).normalize();
    skyUniforms.uSunColor.value
      .copy(_sunColorNight)
      .lerp(_sunColorDay, dayFactor)
      .lerp(_sunColorDusk, duskFactor * 0.5);
    skyUniforms.uTime.value = elapsed;
    const targetClouds = cond === 'storm' ? 0.9 : cond === 'rain' ? 0.78 : cond === 'overcast' ? 0.64 : cond === 'dust' ? 0.25 : 0.34;
    skyUniforms.uCloudCover.value = THREE.MathUtils.damp(skyUniforms.uCloudCover.value, targetClouds, 1.5, dt);

    _skyCurrent.copy(skyUniforms.uHorizonColor.value);
    scene.background = _skyCurrent;
    fog.color.copy(_skyCurrent);

    // Map visibility meters to exponential fog density cleanly
    const targetDensity = THREE.MathUtils.clamp(2.38 / Math.max(180, this.weather.visibilityM), 0.00125, 0.011);
    fog.density = THREE.MathUtils.damp(fog.density, targetDensity, 2.2, dt);

    const lightAtten = 1 - overcastWeight * 0.55 - dustWeight * 0.35;
    sunLight.color.copy(skyUniforms.uSunColor.value);
    sunLight.intensity = (0.52 + dayFactor * 2.15) * lightAtten;
    hemiLight.intensity = (0.44 + dayFactor * 0.58) * (1 - overcastWeight * 0.28);

    // Smoothly adjust water surface height during flash flood events
    if (waterGroup) {
      waterGroup.position.y = THREE.MathUtils.damp(
        waterGroup.position.y,
        this.weather.waterLevelOffsetM,
        1.5,
        dt
      );
    }

    // Rain particle streaks when outdoors in rain/storm
    const targetRain = cameraPos.y > -20 ? THREE.MathUtils.clamp(this.weather.rainIntensity, 0, 1) : 0;
    this.currentRainFactor = THREE.MathUtils.damp(this.currentRainFactor, targetRain, 3, dt);

    if (this.currentRainFactor > 0.04) {
      this.rainLines.visible = true;
      const mat = this.rainLines.material as THREE.LineBasicMaterial;
      mat.opacity = 0.12 + this.currentRainFactor * 0.34;

      const arr = this.rainPosAttr.array as Float32Array;
      const fallSpeed = 18 + this.currentRainFactor * 12;
      const windX = Math.cos((this.weather.windDirDeg * Math.PI) / 180) * this.weather.windSpeedMs * 0.18;
      const windZ = Math.sin((this.weather.windDirDeg * Math.PI) / 180) * this.weather.windSpeedMs * 0.18;

      for (let i = 0; i < RAIN_COUNT; i++) {
        let ox = this.rainOffsets[i * 3] + windX * dt;
        let oy = this.rainOffsets[i * 3 + 1] - fallSpeed * dt;
        let oz = this.rainOffsets[i * 3 + 2] + windZ * dt;

        if (oy < -2) {
          oy = 18 + Math.random() * 4;
          ox = (Math.random() - 0.5) * 38;
          oz = (Math.random() - 0.5) * 38;
        }
        if (ox > 19) ox -= 38;
        if (ox < -19) ox += 38;
        if (oz > 19) oz -= 38;
        if (oz < -19) oz += 38;

        this.rainOffsets[i * 3] = ox;
        this.rainOffsets[i * 3 + 1] = oy;
        this.rainOffsets[i * 3 + 2] = oz;

        const base = i * 6;
        const wx = cameraPos.x + ox;
        const wy = cameraPos.y + oy;
        const wz = cameraPos.z + oz;
        arr[base] = wx;
        arr[base + 1] = wy;
        arr[base + 2] = wz;
        arr[base + 3] = wx - windX * 0.04;
        arr[base + 4] = wy - 0.55;
        arr[base + 5] = wz - windZ * 0.04;
      }
      this.rainPosAttr.needsUpdate = true;
    } else {
      this.rainLines.visible = false;
    }

    return dayFactor;
  }

  dispose(): void {
    this.rainLines.geometry.dispose();
    (this.rainLines.material as THREE.Material).dispose();
  }
}

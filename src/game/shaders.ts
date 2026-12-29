import * as THREE from 'three';

export interface WorldShaderUniforms {
  uTime: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uSkyTopColor: { value: THREE.Color };
  uSkyHorizonColor: { value: THREE.Color };
  uWaterLevel: { value: number };
}

export function createWorldShaderUniforms(): WorldShaderUniforms {
  return {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.45, 0.65, 0.45).normalize() },
    uSunColor: { value: new THREE.Color('#fff2d4') },
    uSkyTopColor: { value: new THREE.Color('#285e96') },
    uSkyHorizonColor: { value: new THREE.Color('#bed3e2') },
    uWaterLevel: { value: -1.65 },
  };
}

/**
 * Generates an outdoor sunlit Alborz mountain + sky equirectangular IBL environment map
 * via PMREMGenerator so metals, vehicles, rocks, crystals, and water reflect realistic sky & earth.
 */
export function createOutdoorEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Sky zenith -> horizon -> distant Alborz ridge silhouette -> warm mineral ground bounce
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#1e4e85');
  grad.addColorStop(0.32, '#4b82b5');
  grad.addColorStop(0.48, '#c8d9e6');
  grad.addColorStop(0.51, '#dfd2be');
  grad.addColorStop(0.62, '#8b765c');
  grad.addColorStop(1.0, '#463b2f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle mountain ridge silhouette along the horizon band for authentic outdoor reflections
  ctx.fillStyle = '#6c665d';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.53);
  for (let x = 0; x <= w; x += 8) {
    const ridge =
      Math.sin(x * 0.032) * 7 +
      Math.cos(x * 0.075 + 1.2) * 4 +
      Math.sin(x * 0.14) * 2;
    ctx.lineTo(x, h * 0.505 - Math.abs(ridge));
  }
  ctx.lineTo(w, h * 0.56);
  ctx.lineTo(0, h * 0.56);
  ctx.closePath();
  ctx.fill();

  // Warm solar highlight lobe
  const sunX = w * 0.68;
  const sunY = h * 0.27;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, 72);
  sunGlow.addColorStop(0, 'rgba(255,252,235,1.0)');
  sunGlow.addColorStop(0.18, 'rgba(255,235,190,0.85)');
  sunGlow.addColorStop(0.55, 'rgba(255,212,155,0.28)');
  sunGlow.addColorStop(1, 'rgba(255,212,155,0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, w, h);

  const equirect = new THREE.CanvasTexture(canvas);
  equirect.colorSpace = THREE.SRGBColorSpace;
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.needsUpdate = true;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envTex = pmrem.fromEquirectangular(equirect).texture;

  equirect.dispose();
  pmrem.dispose();
  return envTex;
}

/**
 * Injects world-space macro breakup, horizontal geological strata banding on cliffs,
 * and wet shoreline roughness sheen into MeshStandardMaterial terrain chunks.
 */
export function enhanceTerrainMaterial(
  mat: THREE.MeshStandardMaterial,
  shared: WorldShaderUniforms
): void {
  mat.customProgramCacheKey = () => 'geo-frontier-terrain-pbr-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterLevel = shared.uWaterLevel;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vGeoWorldPos;
        varying vec3 vGeoWorldNormal;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vGeoWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vGeoWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWaterLevel;
        varying vec3 vGeoWorldPos;
        varying vec3 vGeoWorldNormal;

        float geoHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float geoNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(geoHash(i), geoHash(i + vec2(1.0, 0.0)), f.x),
            mix(geoHash(i + vec2(0.0, 1.0)), geoHash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Break up 14m UV tiling with single fast world-space macro color variation
        float macro1 = geoNoise(vGeoWorldPos.xz * 0.032);
        diffuseColor.rgb *= mix(0.86, 1.14, macro1);

        // Steep cliff geological sedimentary strata & fracture crevices
        float cliffSlope = clamp(1.0 - abs(vGeoWorldNormal.y), 0.0, 1.0);
        float cliffMask = smoothstep(0.14, 0.42, cliffSlope);
        float strataPhase = vGeoWorldPos.y * 2.4 + macro1 * 3.1;
        float strataBand = 0.86 + 0.18 * sin(strataPhase);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * strataBand, cliffMask * 0.85);

        // Damp darkened riverbank / shoreline sediment near water level
        float shoreDist = vGeoWorldPos.y - uWaterLevel;
        float wetShore = (1.0 - smoothstep(-0.15, 0.85, shoreDist)) * step(-1.8, shoreDist);
        diffuseColor.rgb *= mix(1.0, 0.58, wetShore * 0.85);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float wetDist = vGeoWorldPos.y - uWaterLevel;
        float wetMask = (1.0 - smoothstep(-0.15, 0.68, wetDist)) * step(-1.8, wetDist);
        roughnessFactor = mix(roughnessFactor, 0.16, wetMask * 0.88);`
      );
  };
  mat.needsUpdate = true;
}

/**
 * Upgrades water MeshPhysicalMaterial with subtle swell waves, dual-scrolling ripple normals,
 * Schlick Fresnel sky reflection, directional sun specular glitter, and shore foam tinting.
 */
export function enhanceWaterMaterial(
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  waterNormalTex: THREE.Texture,
  shared: WorldShaderUniforms
): void {
  mat.normalMap = waterNormalTex;
  mat.normalScale.set(0.8, 0.8);
  mat.customProgramCacheKey = () => 'geo-frontier-water-pbr-v2';

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.uTime;
    shader.uniforms.uSunDir = shared.uSunDir;
    shader.uniforms.uSunColor = shared.uSunColor;
    shader.uniforms.uSkyTopColor = shared.uSkyTopColor;
    shader.uniforms.uSkyHorizonColor = shared.uSkyHorizonColor;
    shader.uniforms.uWaterNormal2 = { value: waterNormalTex };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying vec3 vWaterWorldPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 wpPre = modelMatrix * vec4(transformed, 1.0);
        float swell = sin(wpPre.x * 0.22 + uTime * 1.45) * 0.045
                    + cos(wpPre.z * 0.18 - uTime * 1.15) * 0.045;
        transformed.y += swell;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uSkyTopColor;
        uniform vec3 uSkyHorizonColor;
        uniform sampler2D uWaterNormal2;
        varying vec3 vWaterWorldPos;`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec2 wUv1 = vWaterWorldPos.xz * 0.085 + vec2(uTime * 0.022, -uTime * 0.048);
        vec2 wUv2 = vWaterWorldPos.xz * 0.145 + vec2(-uTime * 0.031, -uTime * 0.026);
        vec2 wSum = (texture2D(uWaterNormal2, wUv1).xy + texture2D(uWaterNormal2, wUv2).xy) * 2.0 - 2.0;
        vec3 wNormalCached = normalize(vec3(wSum.x * 0.24, 1.0, wSum.y * 0.24));
        vec3 viewRipple = normalize((viewMatrix * vec4(wNormalCached, 0.0)).xyz);
        normal = normalize(mix(normal, viewRipple, 0.68));`
      )
      .replace(
        '#include <tonemapping_fragment>',
        `
        // Reuse cached ripple normal (zero duplicate texture2D lookups!) for Fresnel sky & sun glitter
        vec3 viewDirWorld = normalize(cameraPosition - vWaterWorldPos);
        float ndotv = clamp(dot(wNormalCached, viewDirWorld), 0.0, 1.0);
        float fresnel = 0.04 + 0.88 * pow(1.0 - ndotv, 4.0);

        vec3 reflDir = reflect(-viewDirWorld, wNormalCached);
        float skyPitch = clamp(reflDir.y, 0.0, 1.0);
        vec3 skyRefl = mix(uSkyHorizonColor, uSkyTopColor, sqrt(skyPitch));

        vec3 sDir = normalize(uSunDir);
        float specPow = pow(max(dot(reflDir, sDir), 0.0), 190.0);
        float specBroad = pow(max(dot(reflDir, sDir), 0.0), 22.0);
        vec3 sunGlint = uSunColor * (specPow * 2.6 + specBroad * 0.16);

        gl_FragColor.rgb = mix(gl_FragColor.rgb, skyRefl, fresnel * 0.72) + sunGlint;
        gl_FragColor.a = clamp(mix(0.8, 0.97, fresnel), 0.78, 0.98);

        #include <tonemapping_fragment>`
      );
  };
  mat.needsUpdate = true;
}

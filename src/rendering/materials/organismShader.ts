import * as THREE from 'three'

export type OrganMaterialRole = 'core' | 'root' | 'branch' | 'leaf' | 'bloom'

const surfaceDetail = new THREE.TextureLoader().load('/assets/polyhaven/forest_leaves_02_rough_1k.jpg')
surfaceDetail.wrapS = surfaceDetail.wrapT = THREE.RepeatWrapping
surfaceDetail.repeat.set(3, 3)

export function createOrganismMaterial(hue: number, role: OrganMaterialRole = 'branch'): THREE.ShaderMaterial {
  const roleIndex = { core: 0, root: 1, branch: 2, leaf: 3, bloom: 4 }[role]
  const color = new THREE.Color().setHSL(hue / 360, role === 'root' ? 0.2 : role === 'bloom' ? 0.58 : 0.4, role === 'root' ? 0.22 : role === 'bloom' ? 0.62 : 0.4)
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 }, uEnergy: { value: 0 }, uPulse: { value: 0 },
      uHydration: { value: 0 }, uNovelty: { value: 0 }, uBaseColor: { value: color },
      uHarmonyColor: { value: new THREE.Color('#b7d77c') }, uRole: { value: roleIndex },
      uDetailMap: { value: surfaceDetail },
    },
    vertexShader: `
      uniform float uTime; uniform float uEnergy; uniform float uPulse; uniform float uNovelty;
      varying vec3 vNormal; varying float vVein; varying vec3 vLocal; varying vec2 vUv;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vLocal = position; vUv = uv;
        float micro = sin(position.y * 34.0 + uTime * (2.2 + uEnergy * 2.0)) * (0.006 + uEnergy * 0.024);
        float noiseWave = sin(position.y * 9.0 + position.x * 17.0 + uTime) * uNovelty * 0.007;
        vec3 displaced = position + normal * (micro + noiseWave + uPulse * 0.022);
        vVein = sin(position.y * 42.0 + position.x * 12.0) * 0.5 + 0.5;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uBaseColor; uniform vec3 uHarmonyColor; uniform float uEnergy; uniform float uHydration; uniform float uPulse; uniform float uRole; uniform sampler2D uDetailMap;
      varying vec3 vNormal; varying float vVein; varying vec3 vLocal; varying vec2 vUv;
      void main() {
        float fresnel = pow(1.0 - abs(vNormal.z), 2.25);
        float cells = sin(vLocal.y * 62.0 + sin(vLocal.x * 51.0)) * sin(vLocal.z * 47.0 + vLocal.y * 19.0) * 0.5 + 0.5;
        float vascular = smoothstep(0.68, 0.94, vVein) * (0.45 + 0.55 * sin(vUv.x * 28.0 + vLocal.y * 12.0));
        float scanDetail = texture2D(uDetailMap, vUv * vec2(1.4, 3.2)).r;
        float bark = mix(cells * 0.72 + scanDetail * 0.28, vascular * 0.74 + scanDetail * 0.26, step(2.5, uRole));
        float harmonyMix = (0.1 + uEnergy * 0.24) * smoothstep(1.5, 4.0, uRole);
        vec3 tissue = mix(uBaseColor, uHarmonyColor, harmonyMix) * (0.48 + bark * 0.33 + uHydration * 0.16);
        float fakeLight = 0.52 + max(0.0, dot(normalize(vNormal), normalize(vec3(0.35,0.8,0.5)))) * 0.55;
        vec3 subSurface = uHarmonyColor * fresnel * (0.08 + uEnergy * 0.34);
        vec3 coreGlow = mix(vec3(0.68,0.95,0.38), uHarmonyColor, 0.35) * (uPulse * 0.17 + vascular * uEnergy * 0.08);
        gl_FragColor = vec4(tissue * fakeLight + subSurface + coreGlow, 0.91 + fresnel * 0.08);
      }
    `,
  })
}

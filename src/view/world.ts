import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DataTexture, DoubleSide, EquirectangularReflectionMapping, Group, LinearFilter,
  LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial, NoColorSpace, PlaneGeometry, RepeatWrapping,
  RGBAFormat, SRGBColorSpace, ShaderMaterial, TextureLoader, UniformsLib, UniformsUtils, Vector3,
  type IUniform, type Object3D, type Texture,
} from 'three';
import boardColorUrl from '../assets/board-color.webp?url';
import boardNormalUrl from '../assets/board-normal.webp?url';
import boardOrmUrl from '../assets/board-orm.webp?url';
import envUrl from '../assets/env.webp?url';
import hillUrl from '../assets/bake-hill.webp?url';
import karstUrl from '../assets/bake-karst.webp?url';
import leavesUrl from '../assets/leaves.webp?url';
import groundLightUrl from '../assets/light-ground.webp?url';
import seaLightUrl from '../assets/light-sea.webp?url';
import pavingUrl from '../assets/paving.webp?url';
import propsUrl from '../assets/bake-props.webp?url';
import skyUrl from '../assets/sky.webp?url';
import worldUrl from '../assets/world.json?url';
import { BOARD_FRAME, BOARD_HALF_X, BOARD_HALF_Z } from './layout';

/** Hướng về mặt trời, khớp SUN trong tools/blender/kit.py. */
export const SUN = new Vector3(-0.62, 0.66, 0.3).normalize();
/** Các ảnh nướng sẵn lưu độ sáng chia cho số này (RANGE trong tools/blender/bake.py). */
const BAKE_RANGE = 2;
const LIGHT_RANGE = 4;
const GROUND = -1;
const WATER = -14;
const TERRACE_X = 8.7;
const TERRACE_Z = 9.2;

interface PackedMesh {
  span: number;
  position: string;
  uv: string;
  index: string;
  wide: boolean;
  color?: string;
}

const textures = {
  boardColor: [boardColorUrl, true], boardNormal: [boardNormalUrl, false], boardOrm: [boardOrmUrl, false],
  env: [envUrl, true], hill: [hillUrl, true], karst: [karstUrl, true], leaves: [leavesUrl, true], paving: [pavingUrl, true],
  groundLight: [groundLightUrl, true], seaLight: [seaLightUrl, true], props: [propsUrl, true], sky: [skyUrl, true],
} as const;

export interface WorldAssets {
  textures: Record<keyof typeof textures, Texture>;
  meshes: Record<'props' | 'hill' | 'karst' | 'wood' | 'leaves', BufferGeometry>;
}

/** Tải cảnh nền do tools/blender dựng và nướng ánh sáng sẵn. */
export async function loadWorld(): Promise<WorldAssets> {
  const loader = new TextureLoader();
  const images = Promise.all(Object.entries(textures).map(async ([name, [url, color]]) => {
    const texture = await loader.loadAsync(url);
    texture.colorSpace = color ? SRGBColorSpace : NoColorSpace;
    texture.anisotropy = 8;
    return [name, texture] as const;
  }));
  const response = await fetch(worldUrl);
  if (!response.ok) throw new Error(`Không tải được cảnh nền (${response.status})`);
  const packed = (await response.json()) as Record<string, PackedMesh>;
  return {
    textures: Object.fromEntries(await images) as WorldAssets['textures'],
    meshes: Object.fromEntries(Object.entries(packed).map(([name, mesh]) => [name, unpack(mesh)])) as WorldAssets['meshes'],
  };
}

const bytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;

function unpack({ span, position, uv, index, wide, color }: PackedMesh): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(new Int16Array(bytes(position)), (v) => (v / 32767) * span), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Uint16Array(bytes(uv)), 2, true));
  if (color) geometry.setAttribute('color', new BufferAttribute(new Uint8Array(bytes(color)), 3, true));
  geometry.setIndex(new BufferAttribute(wide ? new Uint32Array(bytes(index)) : new Uint16Array(bytes(index)), 1));
  return geometry;
}

/** Sân đá trên núi nhìn ra vịnh. Ánh sáng đã có sẵn trong ảnh nên không tốn đèn. */
export function createWorld({ textures: t, meshes }: WorldAssets, time: IUniform<number>): Object3D {
  const group = new Group();
  t.sky.mapping = EquirectangularReflectionMapping;

  const baked = (map: Texture) => new MeshBasicMaterial({ map, color: new Color(BAKE_RANGE, BAKE_RANGE, BAKE_RANGE) });
  const leaves = new MeshBasicMaterial({
    map: t.leaves, vertexColors: true, color: new Color(2, 2, 2), alphaTest: 0.4, alphaToCoverage: true, side: DoubleSide,
  });
  leaves.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      float gust = sin(uTime * 0.9 + position.x * 0.5 + position.z * 0.35) + 0.5 * sin(uTime * 2.3 + position.x * 1.7 - position.y);
      transformed.x += gust * 0.022 * smoothstep(-1.5, 3.0, position.y);
      transformed.y += sin(uTime * 1.6 + position.z * 2.1 + position.x * 1.3) * 0.012;`);
  };

  // Chỗ bụi cây che kín thì ảnh nướng đen hẳn, nâng lên thành màu rêu
  const hill = baked(t.hill);
  hill.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb += vec3(0.055, 0.075, 0.022) * exp(-diffuseColor.g * 14.0)\n  * (0.75 + 0.35 * sin(vMapUv.x * 900.0 + 3.0 * sin(vMapUv.y * 210.0)) * sin(vMapUv.y * 260.0 + 2.0 * sin(vMapUv.x * 700.0)));');
  };

  group.add(
    new Mesh(meshes.props, baked(t.props)),
    new Mesh(meshes.hill, hill),
    new Mesh(meshes.karst, baked(t.karst)),
    new Mesh(meshes.wood, new MeshBasicMaterial({ vertexColors: true })),
    new Mesh(meshes.leaves, leaves),
    createPaving(t.paving, t.groundLight),
    createBoard(t, time),
    createSea(t.sky, t.seaLight, createShore(meshes.karst), time),
    createPetals(time),
  );
  return group;
}

function createPaving(map: Texture, lightMap: Texture): Mesh {
  map.wrapS = map.wrapT = RepeatWrapping;
  lightMap.channel = 1;
  const geometry = new PlaneGeometry(TERRACE_X * 2, TERRACE_Z * 2).rotateX(-Math.PI / 2).translate(0, GROUND, 0);
  geometry.setAttribute('uv1', geometry.attributes.uv!.clone());
  const uv = geometry.attributes.uv!;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * TERRACE_X * 2) / 4, (uv.getY(i) * TERRACE_Z * 2) / 4);
  return new Mesh(geometry, new MeshBasicMaterial({ map, lightMap, lightMapIntensity: LIGHT_RANGE * Math.PI }));
}

/** Mặt bàn nhận nắng và bóng quân cờ thật, thân bàn nằm trong nhóm `props`. */
/** 1 khi Đen ngồi phía người xem: tráo màu hai cung, còn chữ trên sông vẫn xuôi chiều. */
export const boardTurn = { value: 0 };
/** 1 lúc ăn mừng thắng ván: cánh đào rơi dày hơn. */
export const festivity = { value: 0 };

function createBoard(t: WorldAssets['textures'], time: IUniform<number>): Mesh {
  const geometry = new PlaneGeometry((BOARD_HALF_X + BOARD_FRAME) * 2, (BOARD_HALF_Z + BOARD_FRAME) * 2).rotateX(-Math.PI / 2);
  const material = new MeshStandardMaterial({
    map: t.boardColor, normalMap: t.boardNormal, aoMap: t.boardOrm, roughnessMap: t.boardOrm, metalnessMap: t.boardOrm, metalness: 0.7, roughness: 1,
  });
  // Nắng lọc qua tán đào và tùng, lay động trên góc bàn phía mặt trời
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: time, uTurn: boardTurn });
    shader.vertexShader = `varying vec2 vSpot;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position.xz;');
    shader.fragmentShader = `varying vec2 vSpot; uniform float uTime, uTurn;
      float leafNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        #define H(q) fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453)
        return mix(mix(H(i), H(i + vec2(1, 0)), f.x), mix(H(i + vec2(0, 1)), H(i + vec2(1, 1)), f.x), f.y);
      }
      ${shader.fragmentShader}`.replace('#include <map_fragment>', `
        bool palace = uTurn > 0.5 && abs(vSpot.x) < 1.0 && abs(abs(vSpot.y) - 3.5) < 1.0;
        diffuseColor *= textureGrad(map, palace ? 1.0 - vMapUv : vMapUv, dFdx(vMapUv), dFdy(vMapUv));`)
      .replace('#include <opaque_fragment>', `
        vec2 sway = 0.12 * vec2(sin(uTime * 0.7 + vSpot.y * 0.6), cos(uTime * 0.55 + vSpot.x * 0.5));
        float crown = leafNoise(vSpot * 0.62 + sway * 0.4 + 4.0) * 0.6 + leafNoise(vSpot * 2.3 + sway * 1.6) * 0.28 + leafNoise(vSpot * 5.6 + sway * 3.0) * 0.12;
        float reach = smoothstep(-1.5, 9.0, -vSpot.x - vSpot.y * 0.75);
        outgoingLight *= 1.0 - 0.5 * smoothstep(0.62, 0.42, crown + 0.35 - reach * 0.72) * vec3(0.92, 0.88, 0.76);
        #include <opaque_fragment>`);
  };
  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

/** Độ dốc của sóng, ô lặp được: tổng nhiều sóng sin chạy đủ mọi hướng. */
function createRipples(): DataTexture {
  const size = 128;
  const waves = Array.from({ length: 22 }, (_, i) => {
    const angle = i * 2.4;
    const f = 2 + (i % 11);
    return { x: Math.round(Math.cos(angle) * f), y: Math.round(Math.sin(angle) * f), phase: i * 1.7, power: 1 / (1 + f * 0.35) };
  });
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let dx = 0, dy = 0;
    for (const w of waves) {
      const slope = Math.cos(((w.x * x + w.y * y) / size) * 2 * Math.PI + w.phase) * w.power;
      dx += slope * w.x * 0.2;
      dy += slope * w.y * 0.2;
    }
    data.set([128 + dx * 26, 128 + dy * 26, 0, 255], (y * size + x) * 4);
  }
  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** Độ gần bờ của mặt vịnh quanh sân (200 x 200 m), vẽ từ chính các đỉnh lưới ở mép nước. */
function createShore(...islands: BufferGeometry[]): CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  const scale = size / 200;
  // Chồng từ rộng mờ tới hẹp đậm, ra một dốc sáng dần vào bờ
  for (let step = 1; step <= 10; step++) {
    const radius = (3.4 * (1 - step / 11)) * scale;
    ctx.fillStyle = `rgb(${step * 25} 0 0)`;
    ctx.beginPath();
    for (const { attributes: { position } } of islands) {
      for (let i = 0; i < position!.count; i++) {
        if (Math.abs(position!.getY(i) - WATER) > 0.75) continue;
        const x = (position!.getX(i) + 100) * scale, y = (position!.getZ(i) + 150) * scale;
        ctx.moveTo(x + radius, y);
        ctx.arc(x, y, radius, 0, 7);
      }
    }
    ctx.fill();
  }
  return new CanvasTexture(canvas);
}

function createSea(sky: Texture, light: Texture, shore: Texture, time: IUniform<number>): Mesh {
  const material = new ShaderMaterial({
    uniforms: UniformsUtils.merge([UniformsLib.fog, { uSun: { value: SUN } }]),
    fog: true,
    vertexShader: `varying vec3 vWorld;
      #include <fog_pars_vertex>
      void main() {
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        vec4 mvPosition = viewMatrix * vec4(vWorld, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime; uniform vec3 uSun; uniform sampler2D uSky, uLight, uRipples, uShore; varying vec3 vWorld;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        vec2 p = vWorld.xz;
        vec2 slope = texture2D(uRipples, p * 0.045 + uTime * vec2(0.006, 0.004)).rg
                   + texture2D(uRipples, p.yx * 0.11 - uTime * vec2(0.009, 0.005)).rg
                   + texture2D(uRipples, p * 0.013 + uTime * vec2(-0.002, 0.003)).rg - 1.506;
        vec2 fine = texture2D(uRipples, p * 0.31 + uTime * vec2(0.013, -0.017)).rg + texture2D(uRipples, p.yx * 0.47 - uTime * vec2(0.021, 0.011)).rg - 1.004;
        vec3 view = normalize(vWorld - cameraPosition);
        float calm = 0.34 / (1.0 + length(vWorld - cameraPosition) * 0.012);
        vec3 n = normalize(vec3((slope.x + fine.x * 0.8) * calm, 1.0, (slope.y + fine.y * 0.8) * calm));
        vec3 r = reflect(view, n);
        r.y = abs(r.y);
        vec3 sky = textureLod(uSky, vec2(atan(r.z, r.x) * RECIPROCAL_PI2 + 0.5, asin(clamp(r.y, -1.0, 1.0)) * RECIPROCAL_PI + 0.5), 2.0).rgb * ${BAKE_RANGE.toFixed(1)};
        // Bóng núi in trên mặt nước, nướng sẵn cho vùng quanh sân
        vec2 at = vec2((p.x + 100.0) / 200.0, (50.0 - p.y) / 200.0);
        vec2 inside = smoothstep(0.0, 0.08, at) * smoothstep(1.0, 0.92, at);
        vec3 lit = mix(vec3(1.5, 1.4, 1.25), texture2D(uLight, at + slope * 0.004).rgb * ${LIGHT_RANGE.toFixed(1)}, inside.x * inside.y);
        vec3 deep = mix(vec3(0.010, 0.085, 0.098), vec3(0.030, 0.170, 0.160), clamp(0.45 + slope.x * 0.35 + fine.x * 0.55, 0.0, 1.0)) * lit;
        // Nông sâu loang lổ, nhạt dần khi vào sát chân đảo
        float shore = texture2D(uShore, at).r * inside.x * inside.y;
        float shoal = texture2D(uRipples, p * 0.004).r;
        deep = mix(deep * (0.8 + 0.4 * shoal), vec3(0.05, 0.27, 0.23) * lit, shore * 0.55);
        float fresnel = 0.07 + 0.93 * pow(1.0 - max(dot(-view, n), 0.0), 5.0);
        vec3 color = mix(deep, sky, fresnel * clamp(0.35 + lit.g * 0.5, 0.0, 1.0));
        color += vec3(1.0, 0.82, 0.58) * pow(max(dot(r, uSun), 0.0), 260.0) * 3.0 * step(0.9, lit.r);
        color += vec3(1.0, 0.9, 0.7) * smoothstep(0.52, 0.85, fine.x - slope.y * 0.5) * 0.5 * clamp(lit.r - 0.6, 0.0, 1.0);
        // Bọt trắng viền chân đá, thở ra thở vào theo sóng
        float lap = shore + 0.05 * sin(uTime * 0.8 + p.x * 0.7 + p.y * 0.5) + (fine.x + slope.y) * 0.16;
        float foam = smoothstep(0.84, 0.92, lap) + 0.4 * smoothstep(0.035, 0.0, abs(lap - 0.62));
        color = mix(color, vec3(0.92, 0.93, 0.88) * min(lit, vec3(1.3)), min(1.0, foam) * 0.62);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  // Gán sau khi merge để giữ nguyên texture và đồng hồ dùng chung
  Object.assign(material.uniforms, { uTime: time, uSky: { value: sky }, uLight: { value: light }, uRipples: { value: createRipples() }, uShore: { value: shore } });
  return new Mesh(new PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2).translate(0, WATER, 0), material);
}

/** Cánh đào rơi lả tả, một lệnh vẽ, vị trí tính theo đồng hồ. */
function createPetals(time: IUniform<number>): Mesh {
  const count = 200;
  const position: number[] = [];
  const seed: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < count; i++) {
    for (const [x, y] of [[-1, 0], [0, -0.6], [1, 0], [0, 0.6]] as const) {
      position.push(x * 0.055, 0, y * 0.055);
      seed.push((i * 0.618) % 1, (i * 0.382 + 0.1) % 1, (i * 0.271 + 0.3) % 1);
    }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('seed', new BufferAttribute(new Float32Array(seed), 3));
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, new ShaderMaterial({
    side: DoubleSide,
    uniforms: { uTime: time, uParty: festivity },
    vertexShader: `uniform float uTime, uParty; attribute vec3 seed; varying float vTone;
      void main() {
        float t = fract(uTime * (0.045 + 0.03 * seed.x) + seed.y);
        float a = uTime * (1.2 + seed.z * 2.0) + seed.x * 40.0;
        vec3 q = position;
        q.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.yz;
        q.xy = mat2(cos(a * 0.7), sin(a * 0.7), -sin(a * 0.7), cos(a * 0.7)) * q.xy;
        vec3 start = vec3(-9.5 + seed.x * 5.0, 3.6 + seed.z * 1.6, -9.0 + seed.y * 4.0);
        vec3 p = start + vec3(t * (6.0 + 8.0 * seed.z) + 0.35 * sin(a * 0.5), -t * 6.2, t * (5.0 + 9.0 * seed.x));
        vTone = 0.6 + 0.4 * sin(a);
        q *= smoothstep(0.0, 0.05, t) * step(${(GROUND + 0.02).toFixed(2)}, p.y) * step(seed.z, 0.23 + uParty);
        gl_Position = projectionMatrix * viewMatrix * vec4(p + q, 1.0);
      }`,
    fragmentShader: `varying float vTone;
      void main() {
        gl_FragColor = vec4(mix(vec3(0.62, 0.20, 0.28), vec3(1.25, 0.72, 0.74), vTone), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

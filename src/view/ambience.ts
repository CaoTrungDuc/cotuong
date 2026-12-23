import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh,
  PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils, type IUniform,
} from 'three';

const WATER = -14;
const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float cloud(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 3.7) * 0.3 + noise(p * 4.3 + 9.1) * 0.15; }`;
const OUTPUT = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';

/** Những thứ khiến cảnh sống động: sương, thuyền buồm, chim, khói lư hương, quầng đèn. Mỗi thứ một lệnh vẽ. */
export function createAmbience(time: IUniform<number>): Group {
  const group = new Group();
  group.add(createHaze(), createMist(time), createBoats(time), createBirds(time), createSmoke(time), createGlow(time));
  return group;
}

/** Tấm phẳng luôn quay mặt về máy. Mỗi tấm: tâm, rồi rộng, cao, hạt ngẫu nhiên. */
function billboards(items: readonly (readonly [number, number, number, number, number])[]): InstancedBufferGeometry {
  const quad = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(quad.index);
  geometry.setAttribute('position', quad.attributes.position!);
  geometry.setAttribute('uv', quad.attributes.uv!);
  geometry.setAttribute('centre', new InstancedBufferAttribute(new Float32Array(items.flatMap(([x, y, z]) => [x, y, z])), 3));
  geometry.setAttribute('size', new InstancedBufferAttribute(new Float32Array(items.flatMap(([, , , w, h], i) => [w, h, i * 7.3])), 3));
  geometry.instanceCount = items.length;
  return geometry;
}

const facing = (upright: boolean) => /* glsl */ `
  attribute vec3 centre, size; varying vec2 vUv; varying float vSeed;
  void main() {
    vUv = uv; vSeed = size.z;
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = ${upright ? 'vec3(0.0, 1.0, 0.0)' : 'vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1])'};
    gl_Position = projectionMatrix * viewMatrix * vec4(centre + right * position.x * size.x + up * position.y * size.y, 1.0);
  }`;

function sprites(geometry: BufferGeometry, material: ShaderMaterial, order: number): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  return mesh;
}

/** Lớp hơi nước đọng ở chân trời: nuốt chân núi xa và xoá đường cắt giữa trời với vịnh. */
function createHaze(): Mesh {
  const mesh = new Mesh(new CylinderGeometry(300, 300, 240, 32, 1, true), new ShaderMaterial({
    side: BackSide, transparent: true, depthWrite: false, fog: true, uniforms: UniformsUtils.clone(UniformsLib.fog),
    vertexShader: 'varying vec3 vWorld; void main() { vWorld = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0); }',
    fragmentShader: `varying vec3 vWorld; uniform vec3 fogColor;
      void main() {
        float rise = normalize(vWorld - cameraPosition).y;
        // Mép mặt nước nằm thấp hơn chân trời một chút nên sương phải phủ xuống quá đó rồi mới tan
        gl_FragColor = vec4(fogColor, rise > 0.0 ? 0.97 * exp(-rise / 0.055) : 0.97 * smoothstep(-0.12, -0.035, rise));
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

function createMist(time: IUniform<number>): Mesh {
  const banks = [
    [-46, -8, -46, 80, 15], [30, -9, -40, 70, 12], [70, -6, -70, 100, 20], [-10, -8, -78, 110, 15],
    [-90, -5, -80, 110, 22], [10, -3, -130, 190, 26], [-60, -9, 10, 60, 12], [62, -9, 0, 60, 12],
  ] as const;
  return sprites(billboards(banks), new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: time }, vertexShader: facing(true),
    fragmentShader: `uniform float uTime; varying vec2 vUv; varying float vSeed; ${NOISE}
      void main() {
        vec2 p = vUv - 0.5;
        float body = smoothstep(0.5, 0.05, abs(p.x)) * smoothstep(-0.5, -0.12, p.y) * smoothstep(0.5, -0.1, p.y);
        float wisps = cloud(vec2(vUv.x * 7.0 + vSeed + uTime * 0.03, vUv.y * 2.6 + vSeed - uTime * 0.008));
        gl_FragColor = vec4(vec3(1.5, 1.24, 1.0), body * smoothstep(0.15, 0.75, wisps) * 0.85);
        ${OUTPUT}
      }`,
  }), 1);
}

/** Thuyền buồm nan quạt trôi chậm trên vịnh. */
function createBoats(time: IUniform<number>): Mesh {
  const position: number[] = [];
  const colour: number[] = [];
  const wood = new Color('#4a2a1a'), dark = new Color('#24140d'), sail = new Color('#c4562c'), pale = new Color('#e8a868');
  const quad = (points: readonly (readonly [number, number, number])[], a: Color, b = a) => {
    for (const [i, c] of [[0, a], [1, a], [2, b], [0, a], [2, b], [3, b]] as const) {
      position.push(...points[i]!);
      colour.push(c.r, c.g, c.b);
    }
  };
  for (const side of [-1, 1]) {
    quad([[-2.6, 0, 0.1 * side], [2.2, 0, 0.1 * side], [3.1, 1.0, 0.45 * side], [-3.3, 1.25, 0.55 * side]], dark, wood);
  }
  quad([[-3.3, 1.2, -0.55], [-3.3, 1.2, 0.55], [3.1, 1.0, 0.45], [3.1, 1.0, -0.45]], wood);
  quad([[-2.7, 1.2, 0.3], [-1.3, 1.2, 0.3], [-1.4, 2.1, 0.3], [-2.8, 2.1, 0.3]], dark, wood);
  // Buồm: từng nan sáng tối xen kẽ, mép sau cong như cánh dơi
  const leaf = (x: number, base: number, w: number, h: number) => {
    const ribs = 6;
    const edge = (k: number) => {
      const t = k / ribs;
      return { y: base + h * t, front: x - w * 0.3 * (1 - t * 0.35), back: x + w * (0.75 - 0.5 * t * t) };
    };
    for (let k = 0; k < ribs; k++) {
      const a = edge(k), b = edge(k + 1);
      quad([[a.front, a.y, 0], [a.back, a.y, 0.35], [b.back, b.y - 0.06, 0.35], [b.front, b.y - 0.06, 0]], sail, pale);
    }
    quad([[x - 0.05, 1, 0.02], [x + 0.05, 1, 0.02], [x + 0.03, base + h + 0.4, 0.02], [x - 0.03, base + h + 0.4, 0.02]], dark);
  };
  leaf(0.2, 1.7, 3.0, 5.6);
  leaf(-2.1, 1.9, 1.7, 3.6);
  leaf(2.5, 1.6, 1.4, 3.2);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colour), 3));
  // Chỗ đậu x, z, độ lớn, hướng
  const fleet = [[-15, -56, 1.25, 0.25], [27, -78, 1.35, 2.9], [-52, -92, 1.4, 0.5], [5, -118, 1.5, 3.0], [-34, -30, 0.9, 0.1]];
  geometry.setAttribute('berth', new InstancedBufferAttribute(new Float32Array(fleet.flat()), 4));
  geometry.instanceCount = fleet.length;
  return sprites(geometry, new ShaderMaterial({
    side: DoubleSide, uniforms: { uTime: time },
    vertexShader: `uniform float uTime; attribute vec3 color; attribute vec4 berth; varying vec3 vColor; varying float vFar;
      void main() {
        vColor = color * (0.75 + 0.12 * position.y);
        float a = berth.w + 0.05 * sin(uTime * 0.2 + berth.x), roll = 0.025 * sin(uTime * 0.8 + berth.y);
        vec3 q = position * berth.z;
        q.xy = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * q.xy;
        q.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xz;
        vec3 way = vec3(cos(berth.w), 0.0, sin(berth.w)) * 5.0 * sin(uTime * 0.02 + berth.x);
        vec4 view = viewMatrix * vec4(q + way + vec3(berth.x, ${WATER.toFixed(1)} + 0.08 * sin(uTime + berth.y), berth.y), 1.0);
        vFar = smoothstep(45.0, 330.0, -view.z);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `varying vec3 vColor; varying float vFar;
      void main() {
        gl_FragColor = vec4(mix(vColor * 1.25, vec3(0.87, 0.6, 0.38), vFar), 1.0);
        ${OUTPUT}
      }`,
  }), 0);
}

function createBirds(time: IUniform<number>): Mesh {
  const position: number[] = [];
  const bird: number[] = [];
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? 1 : -1;
    const rank = Math.ceil(i / 2);
    for (const wing of [-1, 1]) {
      for (const [x, z] of [[0, -0.22], [0, 0.22], [0.75, -0.12], [0, 0.22], [0.9, 0.14], [0.75, -0.12], [0.75, -0.12], [0.9, 0.14], [1.7, 0.34]] as const) {
        position.push(x * wing, 0, z);
        bird.push(rank * 2.6 + (i % 3) * 0.5, side * rank * 2.1 + (i % 4) * 0.3, i * 1.3);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('bird', new BufferAttribute(new Float32Array(bird), 3));
  return sprites(geometry, new ShaderMaterial({
    side: DoubleSide, uniforms: { uTime: time },
    vertexShader: `uniform float uTime; attribute vec3 bird;
      void main() {
        float flap = sin(uTime * 5.0 + bird.z) * (0.55 + 0.45 * sin(uTime * 0.7 + bird.z));
        vec3 q = position;
        float x = abs(q.x);
        q.y = x * 0.5 * flap + max(0.0, x - 0.8) * -0.5 * (flap + 0.4);
        // Bay từ phải sang trái, đầu chúc theo hướng bay
        float t = fract(uTime * 0.011 + 0.32);
        vec3 lead = vec3(mix(95.0, -105.0, t), 9.0 + 5.0 * sin(t * 5.0), -70.0 - 22.0 * sin(t * 3.14));
        vec3 p = lead + vec3(bird.x + q.z, q.y + bird.y * 0.35, bird.y + q.x) * 0.95;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `void main() { gl_FragColor = vec4(0.10, 0.085, 0.09, 1.0);\n${OUTPUT}\n }`,
  }), 0);
}

/** Khói mảnh bốc lên từ lư đồng cuối sân. */
function createSmoke(time: IUniform<number>): Mesh {
  return sprites(billboards([[0, 1.75, -7.5, 1.7, 3.3]]), new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: time }, vertexShader: facing(true),
    fragmentShader: `uniform float uTime; varying vec2 vUv; ${NOISE}
      void main() {
        float h = vUv.y;
        float bend = (noise(vec2(h * 2.6 - uTime * 0.42, 1.0)) - 0.5) * 0.75 * h + (noise(vec2(h * 6.0 - uTime * 0.8, 7.0)) - 0.5) * 0.22 * h;
        float d = abs(vUv.x - 0.5 - bend * 0.6);
        float width = 0.018 + 0.15 * h * h;
        float curl = cloud(vec2(vUv.x * 5.0 - bend * 3.0, h * 4.0 - uTime * 0.6));
        float a = smoothstep(width, 0.0, d) * mix(1.0, curl, h) * smoothstep(0.0, 0.06, h) * pow(1.0 - h, 1.3);
        gl_FragColor = vec4(vec3(1.05, 1.0, 0.95), a * 0.62);
        ${OUTPUT}
      }`,
  }), 3);
}

/** Quầng ấm quanh bốn ngọn đèn đá, lung linh theo lửa. */
function createGlow(time: IUniform<number>): Mesh {
  const lamps = [[-4.75, 0.05, -7.45, 1.7, 1.5], [4.75, 0.05, -7.45, 1.7, 1.5], [-6.9, 0.15, 2.4, 1.8, 1.6], [6.9, 0.15, 3.7, 1.8, 1.6]] as const;
  return sprites(billboards(lamps), new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTime: time }, vertexShader: facing(false),
    fragmentShader: `uniform float uTime; varying vec2 vUv; varying float vSeed;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float flicker = 0.86 + 0.09 * sin(uTime * 7.0 + vSeed) + 0.05 * sin(uTime * 17.0 + vSeed * 3.0);
        gl_FragColor = vec4(vec3(1.0, 0.52, 0.18) * pow(max(0.0, 1.0 - d), 2.4) * 0.42 * flicker, 1.0);
        ${OUTPUT}
      }`,
  }), 4);
}

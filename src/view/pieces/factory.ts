import {
  Color, Mesh, MeshDepthMaterial, MeshStandardMaterial, PlaneGeometry, RGBADepthPacking, ShaderMaterial, Sprite, SpriteMaterial,
  type CanvasTexture, type IUniform, type Material, type WebGLProgramParametersWithUniforms,
} from 'three';
import { pieceSide, pieceType, type Piece, type Side } from '../../engine/types';
import type { Face, PieceActor } from './actor';
import { createEmote, createGlyphSheet, createReliefTexture } from './atlas';
import { statueDetail, statueOf } from './statue';

/** Giá trị dùng chung cho mọi quân, đổi một chỗ là cả bàn đổi theo. */
export const pieceUniforms = {
  uTime: { value: 0 },
  /** 1: tượng đứng bình thường. 0: thu vào trong đế khi nhìn từ trên. */
  uStand: { value: 1 },
} satisfies Record<string, IUniform>;

/** Màu, độ kim loại, độ nhám theo ROLE: thân, vải, viền, da, tối, đế. */
type Finish = [color: string, metal: number, rough: number];
const FINISHES: Record<Side, Finish[]> = {
  // Ngà, sơn son, vàng, ngà sẫm, gỗ mun, gỗ trắc
  0: [['#e2cda4', 0, 0.42], ['#a31c12', 0, 0.52], ['#e0a23a', 1, 0.3], ['#d9b48a', 0, 0.48], ['#2a120d', 0, 0.35], ['#6d140f', 0, 0.2]],
  // Ngọc, men chàm, bạc, ngọc ngà, mun, sơn đen
  1: [['#6fa08e', 0, 0.26], ['#16356a', 0, 0.5], ['#c9d2d2', 1, 0.28], ['#cdbf9f', 0, 0.4], ['#10151d', 0, 0.35], ['#0d1826', 0, 0.16]],
};

const STAND = `
if (shade.z > 1.5) transformed.y -= 0.06 * uStand;
else if (shade.z > 0.5) transformed = mix(vec3(0.0, 0.08, 0.0), vec3(0.0, 0.18, 0.0) + (transformed - vec3(0.0, 0.18, 0.0)) * 1.12, uStand);
`;
function standing<T extends Material>(material: T, key: string, extra?: (shader: WebGLProgramParametersWithUniforms) => void): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, pieceUniforms);
    shader.vertexShader = `attribute vec4 shade;\nuniform float uStand;\n${shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${STAND}`)}`;
    extra?.(shader);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

/** Chạm trổ: màu theo vai trò, hoa văn nổi làm lệch pháp tuyến, hốc sâu thì tối. */
function carved(side: Side, shared: Record<string, IUniform>): MeshStandardMaterial {
  const finishes = FINISHES[side];
  const uniforms = {
    ...shared,
    uSide: { value: side },
    uColors: { value: finishes.map(([color]) => new Color(color)) },
    uFinish: { value: finishes.flatMap(([, metal, rough]) => [metal, rough]) },
  };
  return standing(new MeshStandardMaterial(), 'carved', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec2 detail; flat out ivec2 vCode; out vec2 vCarve; out vec2 vDetail; out vec3 vGrain; out float vAir;\nvoid main() {\nvAir = modelMatrix[3].y;vCode = ivec2(shade.xy); vCarve = uv; vDetail = detail; vGrain = position;');
    shader.fragmentShader = `
      precision mediump sampler2DArray;
      flat in ivec2 vCode; in vec2 vCarve; in vec2 vDetail; in vec3 vGrain; in float vAir;
      uniform mat3 normalMatrix; uniform sampler2D uDetailNormal, uDetailShade;
      uniform sampler2DArray uRelief; uniform sampler2D uGlyphs; uniform float uSide;
      uniform vec3 uColors[6]; uniform float uFinish[12];
      float carving(vec2 at) { return texture(uRelief, vec3(at, float(vCode.x - 1))).r; }
      float mote(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float cloud(vec3 p) {
        vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(mote(i), mote(i + vec3(1, 0, 0)), f.x), mix(mote(i + vec3(0, 1, 0)), mote(i + vec3(1, 1, 0)), f.x), f.y),
                   mix(mix(mote(i + vec3(0, 0, 1)), mote(i + vec3(1, 0, 1)), f.x), mix(mote(i + vec3(0, 1, 1)), mote(i + vec3(1, 1, 1)), f.x), f.y), f.z);
      }
      ${shader.fragmentShader}`
      .replace('#include <color_fragment>', `
        int role = vCode.y;
        vec2 worn = vCode.x == 7 ? vec2(1.0, 0.5) : texture(uDetailShade, vDetail).rg;
        // Quân nhấc khỏi bàn thì đáy đế cũng có ánh sáng
        float vOpen = max(worn.x, 0.4 * smoothstep(0.05, 0.6, vAir));
        float ridge = smoothstep(0.56, 0.8, worn.y), groove = smoothstep(0.46, 0.25, worn.y);
        float relief = 1.0;
        diffuseColor.rgb = uColors[role];
        if (vCode.x == 7) {
          diffuseColor.rgb = texture(uGlyphs, vec2(vCarve.x, (1.0 - uSide + vCarve.y) * 0.5)).rgb * 0.66;
        } else if (vCode.x > 0) {
          relief = carving(vCarve);
          bool inlaid = vCode.x == 2 || vCode.x == 3 || vCode.x == 6;
          diffuseColor.rgb = inlaid && role != 2
            ? mix(diffuseColor.rgb * 0.85, uColors[2], relief * (role == 0 ? 0.55 : 0.85))
            : diffuseColor.rgb * mix(0.5, 1.12, relief);
        }
        // Vân chất liệu: thớ dọc của ngà, mây trong ngọc, và bụi đọng ở hốc chạm
        float grain = cloud(vGrain * vec3(70.0, 9.0, 70.0)) * 0.5 + cloud(vGrain * 13.0) * 0.5;
        if (vCode.x != 7 && role != 2) diffuseColor.rgb *= 0.8 + 0.4 * grain;
        if (role == 0 && uSide > 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.74, 0.62), 0.45 * smoothstep(0.5, 0.8, cloud(vGrain * vec3(9.0, 15.0, 9.0))));
        // Vải dệt: sợi ngang sợi dọc, nhìn xa thì tan
        if (role == 1) {
          float near = smoothstep(0.02, 0.006, fwidth(vGrain.y) + fwidth(vGrain.x));
          diffuseColor.rgb *= 1.0 + near * 0.16 * (sin(vGrain.y * 420.0) * sin((vGrain.x + vGrain.z) * 420.0));
        }
        // Gờ bị tay cầm mài sáng, rãnh đọng bụi sẫm
        diffuseColor.rgb *= (1.0 + 0.3 * ridge) * mix(vec3(1.0), vec3(0.42, 0.30, 0.22), max(groove * 0.85, 1.0 - smoothstep(0.05, 0.75, vOpen)));`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vCode.x == 7 ? 0.0 : uFinish[role * 2];')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vCode.x == 7 ? 0.38 : clamp(uFinish[role * 2 + 1] + (grain - 0.5) * 0.22 + (1.0 - vOpen) * 0.3 - ridge * 0.08, 0.08, 1.0);')
      .replace('#include <normal_fragment_maps>', `
        if (vCode.x != 7) normal = normalize(normalMatrix * (texture(uDetailNormal, vDetail).xyz * 2.0 - 1.0));
        if (vCode.x > 0 && vCode.x < 7) {
          vec2 slope = (vec2(carving(vCarve + dFdx(vCarve)), carving(vCarve + dFdy(vCarve))) - relief) * 0.011;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (slope.x * r1 + slope.y * r2));
        }`)
      .replace('#include <aomap_fragment>', `
        float open2 = smoothstep(0.0, 1.0, vOpen);
        reflectedLight.indirectDiffuse *= open2;
        reflectedLight.indirectSpecular *= open2 * open2;`)
      .replace('#include <opaque_fragment>', `
        // Ngà và ngọc hơi trong: mép mỏng ánh sáng lọt qua
        if (role == 0 || role == 3) {
          float edge = pow(1.0 - max(0.0, dot(normalize(vViewPosition), normal)), 2.5);
          outgoingLight += diffuseColor.rgb * edge * 0.35 * vOpen;
        }
        // Lụa: mép vải bắt sáng
        if (role == 1) {
          float sheen = pow(1.0 - max(0.0, dot(normalize(vViewPosition), normal)), 3.0);
          outgoingLight += (diffuseColor.rgb * 1.6 + 0.05) * sheen * 0.4 * vOpen;
        }
        #include <opaque_fragment>`);
  });
}

let glyphs: CanvasTexture | null = null;
/** Bảng chữ Hán, dùng chung cho quân cờ và khung truyện. */
export const pieceGlyphs = (): CanvasTexture => (glyphs ??= createGlyphSheet());

/** Bóng tiếp xúc dưới đế. Luôn nằm trên mặt bàn, quân nhấc lên thì mờ dần. */
function createContact(): Mesh {
  return new Mesh(new PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 vAt; varying float vLift;
      void main() {
        vAt = uv * 2.0 - 1.0;
        vec4 world = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vLift = max(0.0, world.y);
        world.xz += position.xz * (1.0 + vLift * 0.6);
        world.y = 0.006;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `varying vec2 vAt; varying float vLift;
      void main() { gl_FragColor = vec4(0.03, 0.015, 0.01, 0.6 * smoothstep(0.86, 0.5, length(vAt)) / (1.0 + vLift * 7.0)); }`,
  }));
}

/** Geometry, material và texture đều dùng chung giữa các quân. Cần `loadStatues` xong trước. */
export function createPieceFactory(): (piece: Piece) => PieceActor {
  const shared = { uRelief: { value: createReliefTexture() }, uGlyphs: { value: pieceGlyphs() }, uDetailNormal: { value: statueDetail.normal }, uDetailShade: { value: statueDetail.shade } };
  const materials = [carved(0, shared), carved(1, shared)] as const;
  const depthMaterial = standing(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }), 'carved-depth');
  const contact = createContact();
  const emote = (face: Exclude<Face, 'normal'>) => new SpriteMaterial({ map: createEmote(face), depthTest: false });
  const emotes = { fierce: emote('fierce'), panic: emote('panic'), dizzy: emote('dizzy'), smug: emote('smug') };

  return (piece) => {
    const root = new Mesh(statueOf(pieceType(piece)), materials[pieceSide(piece)]);
    root.castShadow = true;
    root.receiveShadow = true;
    root.customDepthMaterial = depthMaterial;
    const mood = new Sprite(emotes.panic);
    mood.scale.setScalar(0.5);
    mood.position.set(0.24, 1.32, 0);
    mood.renderOrder = 2;
    mood.visible = false;
    root.add(mood, contact.clone());
    return {
      root,
      setFace(face) {
        mood.visible = face !== 'normal';
        if (face !== 'normal') mood.material = emotes[face];
      },
    };
  };
}

import {
  Color, Mesh, MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking, Sprite, SpriteMaterial,
  type CanvasTexture, type IUniform, type Material, type WebGLProgramParametersWithUniforms,
} from 'three';
import { pieceSide, pieceType, type Piece, type Side } from '../../engine/types';
import type { Face, PieceActor } from './actor';
import { createEmote, createGlyphSheet, createReliefTexture } from './atlas';
import { statueOf } from './statue';

/** Giá trị dùng chung cho mọi quân, đổi một chỗ là cả bàn đổi theo. */
export const pieceUniforms = {
  uTime: { value: 0 },
  /** 1: tượng đứng bình thường. 0: thu vào trong đế khi nhìn từ trên. */
  uStand: { value: 1 },
} satisfies Record<string, IUniform>;

/** Màu, độ kim loại, độ nhám theo ROLE: thân, vải, viền, da, tối, đế. */
type Finish = [color: string, metal: number, rough: number];
const FINISHES: Record<Side, Finish[]> = {
  0: [['#f0d9ae', 0, 0.42], ['#b81f1c', 0, 0.4], ['#f2b12f', 0.75, 0.32], ['#f0c096', 0, 0.55], ['#5a1d1a', 0, 0.45], ['#8f1d1b', 0, 0.35]],
  1: [['#8ea9d6', 0.15, 0.4], ['#2b4192', 0, 0.42], ['#3fd3c1', 0.45, 0.3], ['#e2b78f', 0, 0.55], ['#1d2447', 0, 0.4], ['#1a2146', 0, 0.35]],
};

const STAND = `
if (shade.z > 1.5) transformed.y -= 0.06 * uStand;
else if (shade.z > 0.5) transformed = mix(vec3(0.0, 0.08, 0.0), transformed, uStand);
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
      .replace('void main() {', 'flat out ivec2 vCode; out vec2 vCarve; out float vOpen;\nvoid main() {\nvCode = ivec2(shade.xy); vCarve = uv; vOpen = shade.w / 255.0;');
    shader.fragmentShader = `
      precision mediump sampler2DArray;
      flat in ivec2 vCode; in vec2 vCarve; in float vOpen;
      uniform sampler2DArray uRelief; uniform sampler2D uGlyphs; uniform float uSide;
      uniform vec3 uColors[6]; uniform float uFinish[12];
      float carving(vec2 at) { return texture(uRelief, vec3(at, float(vCode.x - 1))).r; }
      ${shader.fragmentShader}`
      .replace('#include <color_fragment>', `
        int role = vCode.y;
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
        diffuseColor.rgb *= mix(vec3(0.34, 0.27, 0.4), vec3(1.06), smoothstep(0.1, 0.95, vOpen));`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vCode.x == 7 ? 0.0 : uFinish[role * 2];')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vCode.x == 7 ? 0.7 : uFinish[role * 2 + 1];')
      .replace('#include <normal_fragment_maps>', `
        if (vCode.x > 0 && vCode.x < 7) {
          vec2 slope = (vec2(carving(vCarve + dFdx(vCarve)), carving(vCarve + dFdy(vCarve))) - relief) * 0.011;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (slope.x * r1 + slope.y * r2));
        }`)
      .replace('#include <opaque_fragment>', `
        outgoingLight *= mix(0.72, 1.0, vOpen);
        float rim = pow(1.0 - max(0.0, dot(normalize(vViewPosition), normal)), 3.0);
        outgoingLight += (diffuseColor.rgb * 0.5 + 0.12) * vec3(1.0, 0.8, 0.95) * rim * 0.55 * vOpen;
        #include <opaque_fragment>`);
  });
}

let glyphs: CanvasTexture | null = null;
/** Bảng chữ Hán, dùng chung cho quân cờ và khung truyện. */
export const pieceGlyphs = (): CanvasTexture => (glyphs ??= createGlyphSheet());

/** Geometry, material và texture đều dùng chung giữa các quân. Cần `loadStatues` xong trước. */
export function createPieceFactory(): (piece: Piece) => PieceActor {
  const shared = { uRelief: { value: createReliefTexture() }, uGlyphs: { value: pieceGlyphs() } };
  const materials = [carved(0, shared), carved(1, shared)] as const;
  const depthMaterial = standing(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }), 'carved-depth');
  const emote = (face: Exclude<Face, 'normal'>) => new SpriteMaterial({ map: createEmote(face), depthTest: false });
  const emotes = { fierce: emote('fierce'), panic: emote('panic'), dizzy: emote('dizzy'), smug: emote('smug') };

  return (piece) => {
    const root = new Mesh(statueOf(pieceType(piece)), materials[pieceSide(piece)]);
    root.castShadow = true;
    root.receiveShadow = true;
    root.customDepthMaterial = depthMaterial;
    const mood = new Sprite(emotes.panic);
    mood.scale.setScalar(0.5);
    mood.position.set(0.24, 1.2, 0);
    mood.renderOrder = 2;
    mood.visible = false;
    root.add(mood);
    return {
      root,
      setFace(face) {
        mood.visible = face !== 'normal';
        if (face !== 'normal') mood.material = emotes[face];
      },
    };
  };
}

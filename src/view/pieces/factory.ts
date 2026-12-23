import {
  BackSide, Color, Mesh, MeshBasicMaterial, MeshDepthMaterial, RGBADepthPacking, Vector2,
  type BufferGeometry, type IUniform, type Material, type WebGLProgramParametersWithUniforms,
} from 'three';
import { pieceSide, pieceType, type Piece } from '../../engine/types';
import { toon } from '../materials';
import { FACES, type Face, type PieceActor } from './actor';
import { createAtlas, faceCell } from './atlas';
import { DISC_HEIGHT, sculptPiece } from './shapes';

/** Giá trị dùng chung cho mọi quân, đổi một chỗ là cả bàn đổi theo. */
export const pieceUniforms = {
  uTime: { value: 0 },
  /** 1: nhân vật đứng bình thường. 0: thu vào trong đĩa khi nhìn từ trên. */
  uStand: { value: 1 },
  uPixel: { value: new Vector2() },
} satisfies Record<string, IUniform>;

const MOTION_HEAD = `
attribute vec2 motion;
uniform float uTime, uStand;
uniform vec2 uPixel;
`;
/** Nhún nhảy khi đứng nghỉ tính ngay trên GPU, lệch pha theo vị trí nên không quân nào giống quân nào. */
const MOTION_BODY = `
if (motion.x > 0.0) {
  float beat = modelMatrix[3].x * 2.1 + modelMatrix[3].z * 1.3;
  float lift = max(0.0, transformed.y - ${DISC_HEIGHT.toFixed(2)});
  float breath = sin(uTime * 3.0 + beat);
  transformed.y += lift * 0.035 * breath;
  transformed.x += lift * 0.05 * sin(uTime * 1.5 + beat);
  transformed.x += motion.y * 0.03 * sin(uTime * 4.2 + beat + transformed.y * 7.0);
  transformed.z += motion.y * 0.03 * cos(uTime * 3.4 + beat + transformed.x * 7.0);
  transformed = mix(vec3(0.0, 0.08, 0.0), transformed, uStand);
} else if (motion.x < 0.0) {
  transformed.y -= 0.06 * uStand;
}
`;

function animated<T extends Material>(material: T, extra?: (shader: WebGLProgramParametersWithUniforms) => void): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, pieceUniforms);
    shader.vertexShader = MOTION_HEAD + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${MOTION_BODY}`);
    extra?.(shader);
  };
  material.customProgramCacheKey = () => `piece-${material.type}`;
  return material;
}

/** Geometry, material và texture đều dùng chung giữa các quân. */
export function createPieceFactory(): (piece: Piece) => PieceActor {
  const bodyMaterial = toon('#ffffff', createAtlas());
  bodyMaterial.vertexColors = true;
  bodyMaterial.alphaTest = 0.5;
  animated(bodyMaterial, (shader) => {
    // Viền sáng mảnh ở mép, cho quân tách khỏi nền
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float rim = 1.0 - max(0.0, dot(normalize(vViewPosition), normal));
       outgoingLight += diffuseColor.rgb * vec3(0.75, 0.62, 0.95) * smoothstep(0.62, 0.72, rim) * 0.38;
       #include <opaque_fragment>`,
    );
  });
  const outlineMaterial = animated(new MeshBasicMaterial({ color: new Color('#1d1530'), side: BackSide }), (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
       vec4 push = projectionMatrix * modelViewMatrix * vec4(normal, 0.0);
       gl_Position.xy += normalize(push.xy + 1e-5) * uPixel * gl_Position.w * (motion.x > 0.0 ? uStand : 1.0);`,
    );
  });
  const depthMaterial = animated(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }));

  const models = new Map<Piece, { bodies: Record<Face, BufferGeometry>; outline: BufferGeometry }>();
  const modelOf = (piece: Piece) => {
    let model = models.get(piece);
    if (!model) {
      const type = pieceType(piece);
      const faces = Object.fromEntries(FACES.map((f) => [f, faceCell(type, f)])) as Record<Face, ReturnType<typeof faceCell>>;
      model = sculptPiece(type, pieceSide(piece)).build(faces);
      models.set(piece, model);
    }
    return model;
  };

  return (piece) => {
    const { bodies, outline } = modelOf(piece);
    const root = new Mesh(bodies.normal, bodyMaterial);
    root.castShadow = true;
    root.receiveShadow = true;
    root.customDepthMaterial = depthMaterial;
    root.add(new Mesh(outline, outlineMaterial));
    return {
      root,
      setFace(face) {
        root.geometry = bodies[face];
      },
    };
  };
}

import { DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makePiece, type PieceType, type Side } from './engine/types';
import { loadHanFont } from './view/materials';
import { FACES, type Face, type PieceActor } from './view/pieces/actor';
import { createPieceFactory } from './view/pieces/factory';
import { loadStatues } from './view/pieces/statue';
import { addReflections } from './view/studio';

/** Trang xem quân: kéo để xoay, bấm để đổi biểu cảm. */
const FACE_NAMES: Record<Face, string> = { normal: 'Thường', fierce: 'Hăng', panic: 'Hoảng', dizzy: 'Choáng', smug: 'Đắc ý' };

await Promise.all([loadHanFont(), loadStatues()]);
const canvas = document.getElementById('view') as HTMLCanvasElement;
const renderer = new WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor('#4a3c78');
const scene = new Scene();
const sun = new DirectionalLight('#fff0d8', 2.6);
sun.position.set(-4, 8, 5);
scene.add(sun, new HemisphereLight('#ffffff', '#c9a7ff', 1.3));

addReflections(renderer, scene, 0.5);

const create = createPieceFactory();
const actors: PieceActor[] = [];
for (const side of [0, 1] as Side[]) {
  for (let type = 1; type <= 7; type++) {
    const actor = create(makePiece(side, type as PieceType));
    actor.root.position.set((type - 4) * 1.1, 0, side === 0 ? 0.8 : -0.8);
    actors.push(actor);
    scene.add(actor.root);
  }
}

const camera = new PerspectiveCamera(30, 1, 0.1, 100);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.4, 0);

const buttons = FACES.map((face) => {
  const button = document.createElement('button');
  button.textContent = FACE_NAMES[face];
  button.addEventListener('click', () => {
    actors.forEach((a) => a.setFace(face));
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
  });
  document.getElementById('faces')!.append(button);
  return button;
});
buttons[0]!.click();

const resize = () => {
  const { clientWidth: w, clientHeight: h } = canvas;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  camera.position.set(0, 0.82, 0.57).multiplyScalar(Math.max(7, 16 / camera.aspect)).add(controls.target);
};
addEventListener('resize', resize);
resize();
renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
});

import './style.css'
import {
    WebGLRenderer, OrthographicCamera, Scene, Color, AmbientLight, DirectionalLight,
    PCFSoftShadowMap, Vector3, AnimationMixer, Clock,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { applyToon } from './windmill/toon.js';
import { setupSails, updateSails, getWind, getSpeed } from './windmill/sails.js';
import { setupWind, updateWind } from './windmill/wind.js';
import { setupHay, updateHay } from './windmill/hay.js';
import { setupAudio, updateAudio } from './windmill/audio.js';

// Caméra, lumières et couleurs reprises de la scène Blender.

// Rendu en basse résolution puis agrandi sans lissage : chaque pixel fait PIXEL_SIZE pixels physiques de l'écran.
const PIXEL_SIZE = 3;
const renderer = new WebGLRenderer({ antialias: false });
renderer.setPixelRatio(devicePixelRatio / PIXEL_SIZE);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFSoftShadowMap;
const canvas = renderer.domElement;

canvas.style.cssText = `
position: fixed;
inset: 0;
width: 100%;
height: 100%;
image-rendering: pixelated;
`;

document.body.append(renderer.domElement)

const scene = new Scene();
scene.background = new Color().setRGB(0.42, 0.72, 0.92);

const ORTHO_SCALE = 15.556;
const camera = new OrthographicCamera();
camera.position.set(18.27, 15.24, 18.27);

// Souris : clic gauche pour tourner, molette pour zoomer, clic droit pour déplacer.
const controls = new OrbitControls(camera, canvas);
controls.target.copy(camera.position).add(new Vector3(-0.6124, -0.5, -0.6124).multiplyScalar(30));
controls.update();

const sun = new DirectionalLight(new Color().setRGB(1, 0.93, 0.82), 4);
sun.position.set(0.4797, 0.633, 0.6076).multiplyScalar(20);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 50 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.03;
// La lumière du ciel de Blender (force 0.45, x PI dans Three.js).
scene.add(sun, new AmbientLight(new Color().setRGB(0.94, 0.94, 0.91), 0.45 * Math.PI));

const onResize = () => {
    const width = globalThis.innerWidth;
    const height = globalThis.innerHeight;
    renderer.setSize(width, height);

    // Comme dans Blender : l'échelle ortho s'applique au côté le plus grand.
    const aspect = width / height;
    const size = ORTHO_SCALE / 2;
    camera.top = aspect >= 1 ? size : size / aspect;
    camera.right = aspect >= 1 ? size * aspect : size;
    camera.bottom = -camera.top;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
};

globalThis.addEventListener('resize', onResize);
onResize();

let mixer = null;
const clock = new Clock();

renderer.setAnimationLoop(() => {
    // Plafonné pour éviter un grand saut après un changement d'onglet.
    const delta = Math.min(clock.getDelta(), 0.1);

    updateSails(delta);
    if (mixer) mixer.update(delta);
    updateWind(getWind(), delta);
    updateHay(getWind(), delta);
    updateAudio(getWind(), getSpeed(), delta);
    controls.update();
    renderer.render(scene, camera);
});

const loadWindmill = async () => {
    const gltfLoader = new GLTFLoader();
    const { scene: glb, animations } = await gltfLoader.loadAsync(`${import.meta.env.BASE_URL}windmill.glb`);

    // Les ailes sont gérées dans sails.js, on ne joue que le vent dans le blé.
    mixer = new AnimationMixer(glb);
    animations.filter((clip) => clip.name !== 'Mill_Spin').forEach((clip) => {
        // Blender commence à l'image 1 : sans ce décalage, chaque boucle marque un petit arrêt.
        const start = Math.min(...clip.tracks.map((track) => track.times[0]));
        clip.tracks.forEach((track) => track.shift(-start));
        clip.resetDuration();
        mixer.clipAction(clip).play();
    });

    applyToon(glb);
    setupSails(glb, camera, canvas);
    setupWind(glb);
    await setupHay(glb, camera, canvas, controls);

    scene.add(glb);
};

loadWindmill().catch(console.error);
setupAudio(camera, canvas).catch(console.error);

import './style.css'
import { WebGLRenderer, PerspectiveCamera, Scene } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const renderer = new WebGLRenderer();
const canvas = renderer.domElement;


canvas.style.cssText = `
position: fixed;
inset: 0;
width: 100%;
height: 100%;
`;

document.body.append(renderer.domElement)

const scene = new Scene();

// Les textures du GLB contiennent déjà l'éclairage calculé dans Blender.
const loader = new GLTFLoader();
loader.load('/Scene_Baked.glb', (gltf) => {
    gltf.scene.traverse((object) => {
        if (object.isMesh && object.material.name === 'Cube_Baked_Export') {
            // La texture du petit cube a été calculée avec le deuxième jeu d'UV.
            object.material.emissiveMap.channel = 1;
            object.material.needsUpdate = true;
        }
    });
    scene.add(gltf.scene);
}, undefined, (error) => {
    console.error('Impossible de charger la scène :', error);
});

const camera = new PerspectiveCamera();

camera.position.set(3, 2.5, 3);

// Souris : clic gauche pour tourner, molette pour zoomer, clic droit pour déplacer.
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.3, 0);
controls.update();

const onResize = () => {
    const width = globalThis.innerWidth;
    const height = globalThis.innerHeight;
    renderer.setSize(width, height);

    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    onDraw();
};

globalThis.addEventListener('resize', onResize);

const onDraw = () => {
    renderer.render(scene, camera);
};

const onRender = () => {
    onDraw();
};

onRender();
onResize();

renderer.setAnimationLoop(onRender);

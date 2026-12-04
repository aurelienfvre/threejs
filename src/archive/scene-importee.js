// Archive autonome de la scène GLB avec les petits cubes animés.
// Pour la réactiver, utiliser /src/archive/scene-importee.js dans index.html
// à la place de /src/main.js.

import '../style.css'
import { WebGLRenderer, PerspectiveCamera, Scene, ShaderMaterial, Vector3 } from 'three';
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
const cubeTime = { value: 0 };

// Les textures du GLB contiennent déjà l'éclairage calculé dans Blender.
const loadScene = () => {
    const loader = new GLTFLoader();
    loader.load('/Scene_Baked.glb', (gltf) => {
        gltf.scene.traverse((object) => {
            // Applique le shader uniquement aux petits cubes.
            if (!object.isMesh || object.material.name !== 'Cube_Baked_Export') return;

            const bakedMaterial = object.material;
            object.geometry.computeBoundingBox();
            const center = object.geometry.boundingBox.getCenter(new Vector3());

            object.material = new ShaderMaterial({
                side: bakedMaterial.side,
                uniforms: {
                    uTime: cubeTime,
                    uCenter: { value: center },
                    uTexture: { value: bakedMaterial.emissiveMap },
                },
                vertexShader: `
                    attribute vec2 uv1;
                    out vec2 vUv;
                    uniform float uTime;
                    uniform vec3 uCenter;

                    void main() {
                        // Le petit cube utilise son deuxième jeu d'UV.
                        vUv = uv1;
                        vec3 pos = position - uCenter;
                        float c = cos(uTime);
                        float s = sin(uTime);
                        // Rotation autour de l'axe Y, au centre du cube.
                        pos.xz = mat2(c, -s, s, c) * pos.xz;
                        pos += uCenter;
                        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(pos, 1.0);
                    }
                `,
                fragmentShader: `
                    in vec2 vUv;
                    uniform sampler2D uTexture;

                    void main() {
                        // Conserve la texture et l'éclairage calculés dans Blender.
                        gl_FragColor = texture2D(uTexture, vUv);
                        #include <tonemapping_fragment>
                        #include <colorspace_fragment>
                    }
                `,
            });
            // La rotation GPU peut dépasser les limites de la géométrie d'origine.
            object.frustumCulled = false;
        });
        scene.add(gltf.scene);
    }, undefined, (error) => {
        console.error('Impossible de charger la scène :', error);
    });
};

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
    // Vitesse de rotation : 1 radian par seconde.
    cubeTime.value = performance.now() / 1000;
    onDraw();
};

onRender();
onResize();

renderer.setAnimationLoop(onRender);

loadScene();

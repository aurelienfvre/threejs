import './style.css'
import { WebGLRenderer, PerspectiveCamera, Scene, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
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

const loadCustomMaterial = () => {
    const plane = new Mesh(
        new PlaneGeometry(1, 1, 10, 100),
        new ShaderMaterial({
            uniforms: {
                uTime: { value: 0 },
            },
            // Applique les transformations de l'objet et la perspective de la caméra.
            vertexShader: `
                // Attributs déjà fournis par Three.js :
                // attribute vec3 position;
                // attribute vec2 uv;
                // attribute vec3 normal;

                out vec2 vUv;
                uniform float uTime;

                #define PI 3.14

                void main(void) {
                    // Transmet les coordonnées UV au fragment shader.
                    vUv = uv;
                    vec3 pos = position;
                    // Crée de petites ondulations selon la hauteur du plan.
                    pos.x += cos(uTime + PI * 5.0 * uv.y) * 0.05;
                    // Objet → monde → caméra → projection à l'écran.
                    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(pos, 1.0);
                }
            `,
            // Ce shader donne une couleur à chaque pixel du plan.
            // vec4 contient rouge, vert, bleu et opacité.
            fragmentShader: `
                in vec2 vUv;

                void main() {
                    // Distance entre le pixel et le centre des UV.
                    float circle = distance(vec2(0.5), vUv);
                    // Adoucit le bord entre les rayons 0.29 et 0.5.
                    circle = 1.0 - smoothstep(0.29, 0.5, circle);

                    // Rouge à l'extérieur, cyan à l'intérieur du disque.
                    vec3 color = mix(vec3(1.0, 0.0, 0.0), vec3(0.0, 1.0, 1.0), circle);
                    gl_FragColor = vec4(color, 1.0);
                }
            `,
        })
    );
    // plane.position.x = 0.5;
    plane.scale.setScalar(2);

    // Met à jour la matrice avec la position et l'échelle du plan.
    plane.updateMatrix();
    console.log(plane);
    scene.add(plane);

    const update = () => {
        requestAnimationFrame(update);
        // Convertit les millisecondes en secondes pour animer l'ondulation.
        const time = performance.now() / 1000;
        plane.material.uniforms.uTime.value = time * 10.0;
    };
    update();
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
// loadCustomMaterial();

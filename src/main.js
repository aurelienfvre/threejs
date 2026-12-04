import './style.css'
import { WebGLRenderer, PerspectiveCamera, Scene, Mesh, BoxGeometry, ShaderMaterial, TextureLoader, SRGBColorSpace, DoubleSide } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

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
const loadCustomMaterial = () => {
    const cube = new Mesh(
        new BoxGeometry(1, 1, 1, 1, 10),
        new ShaderMaterial({
            uniforms: {
                uTime: { value: 0 },
            },
            vertexShader: `
                out vec2 vUv;
                uniform float uTime;

                #define PI 3.14

                void main(void) {
                    vUv = uv;
                    vec3 pos = position;
                    // Crée de petites ondulations selon la hauteur du cube.
                    pos.x += cos(uTime + PI * 2.0 * uv.y) * 0.09;
                    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(pos, 1.0);
                }
            `,
            fragmentShader: `
                in vec2 vUv;

                void main() {
                    float circle = distance(vec2(0.5), vUv);
                    circle = 1.0 - smoothstep(0.2, 0.5, circle);
                    vec3 color = mix(vec3(0.0, 1.0, 0.1), vec3(1.0, 0.0, 1.0), circle);
                    gl_FragColor = vec4(color, 1.0);
                }
            `,
        })
    );
    // cube.position.x = 0.5;
    cube.scale.setScalar(2);

    // Met à jour la matrice avec la position et l'échelle du cube.
    cube.updateMatrix();
    console.log(cube);
    scene.add(cube);

    const update = () => {
        requestAnimationFrame(update);
        // Convertit les millisecondes en secondes pour animer l'ondulation.
        const time = performance.now() / 1000;
        cube.material.uniforms.uTime.value = time * 10.0;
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
    onDraw();
};

onRender();
onResize();

renderer.setAnimationLoop(onRender);

const loadBird2 = async () => {
    const textureLoader = new TextureLoader();
    const texture = await textureLoader.loadAsync('/birds.webp');
    texture.flipY = false;
    texture.colorSpace = SRGBColorSpace;
    texture.needsUpdate = true;

    const gltfLoader = new GLTFLoader();
    const { scene: glb } = await gltfLoader.loadAsync('/bird.glb');

    glb.traverse((object) => {
        if (object.isMesh && object.name === 'Plane') {
            const bird = object;
            bird.material = new ShaderMaterial({
                transparent: true,
                side: DoubleSide,
                wireframe: false,
                uniforms: {
                    uMap: { value: texture },
                    uTime: { value: 0 },
                },
                vertexShader: `
                attribute vec2 uv1;
                uniform float uTime;

                out vec2 vUv;

                    void main(void) {
                        vUv = uv;

                        vec3 pos = position;
                        float offset = 0.0;
                        offset = (uv1.x * 2.0) - 1.0;
                        offset = abs(offset);
                        // Les extrémités battent, le centre reste fixe.
                        pos.y += sin(uTime) * offset * 0.25;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
                    }
                `,
                fragmentShader: `
                uniform sampler2D uMap;
                in vec2 vUv;
                    void main(void) {
                        vec4 color = texture(uMap, vUv);
                        float mask = 1.0 - color.r;

                        if (mask <= 0.1) discard;

                        gl_FragColor = vec4(1.0, 0.0, 0.0, mask);
                    }
                `,
            });

            const update = () => {
                requestAnimationFrame(update);
                const time = performance.now() / 1000;
                // Le facteur 10 règle la vitesse des battements.
                bird.material.uniforms.uTime.value = time * 10.0;
            };
            update();
        }
    });

    // Ajoute la scène du fichier GLB à notre scène Three.js.
    scene.add(glb);
    //camera scalar et lookat
    camera.position.setScalar(5);
    camera.lookAt(glb.position);
};

loadBird2().catch(console.error);
// loadCustomMaterial();

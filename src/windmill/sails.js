import { Raycaster, Vector2, Mesh, CircleGeometry, MeshBasicMaterial } from 'three';
import { play } from './audio.js';

const MAX_SPEED = 22;

let hub = null;
let blur = null;
let speed = 1;
const millMeshes = [];
const raycaster = new Raycaster();
const pointer = new Vector2();

// 0 quand les ailes tournent normalement, 1 quand elles sont à fond.
export const getWind = () => (speed - 1) / (MAX_SPEED - 1);
export const getSpeed = () => speed;

export const setupSails = (glb, camera, canvas) => {
    hub = glb.getObjectByName('Mill_Hub');

    glb.traverse((object) => {
        let node = object;
        while (node && !node.name.startsWith('Mill_')) node = node.parent;
        if (object.isMesh && node) millMeshes.push(object);
    });

    // Disque flou façon hélice, visible seulement à grande vitesse.
    blur = new Mesh(
        new CircleGeometry(2.7, 48),
        new MeshBasicMaterial({ color: 0xf2e6cc, transparent: true, opacity: 0, depthWrite: false }),
    );
    blur.rotation.y = Math.PI / 2;
    blur.position.x = 0.05;
    hub.add(blur);

    const hitsMill = (event) => {
        pointer.set((event.clientX / innerWidth) * 2 - 1, -(event.clientY / innerHeight) * 2 + 1);
        raycaster.setFromCamera(pointer, camera);
        return raycaster.intersectObjects(millMeshes, false).length > 0;
    };

    // On ignore les clics qui sont en fait un glisser pour tourner la caméra.
    let downAt = null;
    canvas.addEventListener('pointerdown', (event) => (downAt = { x: event.clientX, y: event.clientY }));
    canvas.addEventListener('pointerup', (event) => {
        if (!downAt || Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) > 5) return;
        if (!hitsMill(event)) return;
        speed = Math.min(speed + 3, MAX_SPEED);
        // Tout petit « fwip » d'air, volontairement très bas.
        play('mill-push', { volume: 0.5 });
    });
    canvas.addEventListener('pointermove', (event) => {
        canvas.style.cursor = hitsMill(event) ? 'pointer' : '';
    });
};

export const updateSails = (delta) => {
    if (!hub) return;

    speed = Math.max(speed - 1.5 * delta, 1);
    hub.rotateX(-speed * delta);
    blur.material.opacity = Math.min(Math.max((speed - 8) / 14, 0), 1) * 0.45;
};

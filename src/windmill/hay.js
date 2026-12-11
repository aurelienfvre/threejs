import RAPIER from '@dimforge/rapier3d-compat';
import {
    Raycaster, Vector2, Vector3, Plane, Mesh, RingGeometry, MeshBasicMaterial,
    Line, BufferGeometry, BufferAttribute, LineBasicMaterial,
} from 'three';
import { windAt } from './wind.js';
import { play } from './audio.js';

const STEP = 1 / 60;
const LIFT = 1.8; // hauteur d'une botte attrapée, au-dessus de ce qu'on survole
const SPAWN_HEIGHT = 2.5; // hauteur d'où tombe une nouvelle botte
const WIND_FORCE = 1.5;
const MAX_THROW = 8;
const IMPACT_MIN = 1.2; // changement de vitesse (m/s) à partir duquel un choc s'entend
const FALL_SPEED = 1.5; // vitesse de descente (m/s) à partir de laquelle on entend la botte tomber
const WOOD = /^(Fence|Mill_|Pine_Trunk|Oak_Trunk)/;

// Ce sur quoi une botte peut tomber ou rebondir (les feuilles, le blé et les ailes sont traversés).
const SOLID = /^(Ground|Grass_Cap|Field_Soil|Fence|Mill_Body|Mill_Door|Mill_Roof|Rock|Pine_Trunk|Oak_Trunk)/;
// Un cylindre Rapier est dressé le long de Y, la botte est couchée le long de X : -90° autour de Z.
const CYLINDER_TO_BALE = { x: 0, y: 0, z: -Math.SQRT1_2, w: Math.SQRT1_2 };

const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);
const Z = new Vector3(0, 0, 1);

const raycaster = new Raycaster();
const pointer = new Vector2();
const normal = new Vector3();
const point = new Vector3();
const ground = new Plane(UP, 0);
const target = new Vector3();
const velocity = new Vector3();

let world = null;
let glb = null;
let template = null;
let ring = null;
let line = null;
let held = null;
let time = 0;
let accumulator = 0;
const bales = [];
const solids = [];
const surfaceOf = new Map(); // collider Rapier -> 'wood', 'ground' ou la botte
let events = null;

const isOutline = (mesh) => mesh.material.isMeshBasicMaterial;
const meshesOf = (object) => {
    const meshes = [];
    object.traverse((child) => child.isMesh && !isOutline(child) && meshes.push(child));
    return meshes;
};
const ownerOf = (object) => {
    while (object && object.parent !== glb) object = object.parent;
    return object;
};

// Le décor devient des collisions fixes, à partir de ses vrais triangles.
const addSolid = (mesh) => {
    const position = mesh.geometry.attributes.position;
    const vertices = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).toArray(vertices, i * 3);
    }
    const indices = mesh.geometry.index
        ? Uint32Array.from(mesh.geometry.index.array)
        : Uint32Array.from({ length: position.count }, (_, i) => i);
    const collider = world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices).setFriction(0.8));
    surfaceOf.set(collider.handle, WOOD.test(mesh.parent.name) ? 'wood' : 'ground');
    solids.push(mesh);
};

// Chaque botte devient un cylindre soumis à la gravité.
const addBale = (object) => {
    const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
            .setTranslation(object.position.x, object.position.y, object.position.z)
            .setRotation(object.quaternion)
            .setAngularDamping(3)
            .setCcdEnabled(true),
    );
    const scale = object.scale.x;
    const collider = world.createCollider(
        RAPIER.ColliderDesc.cylinder(0.36 * scale, 0.42 * scale)
            .setRotation(CYLINDER_TO_BALE)
            .setFriction(0.9)
            .setRestitution(0.2)
            .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
        body,
    );
    const bale = { object, body, meshes: meshesOf(object), felt: 0, phase: Math.random() * 10, before: { x: 0, y: 0, z: 0 }, jolts: [0, 0, 0], quietUntil: 0, listening: null, fall: null };
    surfaceOf.set(collider.handle, bale);
    bales.push(bale);
};

const removeBale = (bale) => {
    for (let i = 0; i < bale.body.numColliders(); i++) surfaceOf.delete(bale.body.collider(i).handle);
    world.removeRigidBody(bale.body);
    glb.remove(bale.object);
    bales.splice(bales.indexOf(bale), 1);
};

// Tout ce qu'on peut viser ou sur quoi on peut tomber : le décor et les bottes, sauf celle qu'on porte.
const surfaces = (ignore = null) => [
    ...solids,
    ...bales.filter((bale) => bale !== ignore).flatMap((bale) => bale.meshes),
];

// Cercle posé à plat sur la surface touchée, même en pente (caillou, toit, autre botte…).
const showRing = (hit) => {
    normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
    ring.quaternion.setFromUnitVectors(Z, normal);
    ring.position.copy(hit.point).addScaledVector(normal, 0.03);
    ring.visible = true;
};

// Le vent du moulin pousse les bottes (plus fort devant le moulin et près de lui).
const pushByWind = (bale, wind) => {
    const { direction, exposure, delay } = windAt(bale.object.position);
    bale.felt += (wind - bale.felt) * (1 - Math.exp(-STEP / delay));
    const gust = 0.75 + 0.25 * Math.sin(time * 3 + bale.phase);
    const force = bale.felt * exposure * gust * WIND_FORCE * bale.body.mass();

    bale.body.resetForces(false);
    if (force > 1e-3) bale.body.addForce({ x: direction.x * force, y: 0, z: direction.z * force }, true);
};

// La botte portée suit la souris en douceur ; on retient sa vitesse pour pouvoir la lancer.
const carry = () => {
    const current = held.body.translation();
    const follow = 1 - Math.exp(-STEP * 12);
    velocity.set(target.x - current.x, target.y - current.y, target.z - current.z).multiplyScalar(follow);
    held.body.setNextKinematicTranslation({
        x: current.x + velocity.x,
        y: current.y + velocity.y,
        z: current.z + velocity.z,
    });
    velocity.divideScalar(STEP);
};

// Rayon vers le bas depuis la botte portée : cercle là où elle va atterrir, et trait jusqu'à lui.
const showLanding = () => {
    const from = held.object.position;
    raycaster.set(from, DOWN);
    const hit = raycaster.intersectObjects(surfaces(held), false)[0];
    ring.visible = line.visible = Boolean(hit);
    if (!hit) return;

    showRing(hit);
    const positions = line.geometry.attributes.position;
    positions.setXYZ(0, from.x, from.y, from.z);
    positions.setXYZ(1, hit.point.x, hit.point.y, hit.point.z);
    positions.needsUpdate = true;
};

export const setupHay = async (scene, camera, canvas, controls) => {
    await RAPIER.init();
    world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    events = new RAPIER.EventQueue(true);
    world.timestep = STEP;
    glb = scene;
    glb.updateMatrixWorld(true);
    template = glb.getObjectByName('Hay_Bale').clone();

    glb.traverse((object) => {
        if (object.isMesh && !isOutline(object) && SOLID.test(object.parent?.name ?? '')) addSolid(object);
    });
    glb.children.filter((object) => object.name.startsWith('Hay_Bale')).forEach(addBale);

    // Indicateur : un cercle sur la surface visée, plus un trait quand on porte une botte.
    ring = new Mesh(
        new RingGeometry(0.45, 0.6, 32),
        new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false }),
    );
    line = new Line(
        new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(6), 3)),
        new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthTest: false }),
    );
    ring.renderOrder = line.renderOrder = 999;
    line.frustumCulled = false;
    ring.visible = line.visible = false;
    glb.add(ring, line);

    const surfaceUnder = (event, ignore = null) => {
        const rect = canvas.getBoundingClientRect();
        pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
        raycaster.setFromCamera(pointer, camera);
        return raycaster.intersectObjects(surfaces(ignore), false)[0];
    };
    const baleOf = (hit) => hit && bales.find((bale) => bale.meshes.includes(hit.object));
    const isMill = (hit) => ownerOf(hit.object).name.startsWith('Mill');

    // La botte portée vise un point au-dessus de ce qu'on survole.
    const aim = (event) => {
        const hit = surfaceUnder(event, held);
        if (hit) target.copy(hit.point);
        else if (!raycaster.ray.intersectPlane(ground, target)) return;
        target.y += LIFT;
    };

    let downAt = null;

    // En phase de capture pour passer avant OrbitControls et l'empêcher de tourner la caméra.
    canvas.addEventListener('pointerdown', (event) => {
        downAt = { x: event.clientX, y: event.clientY };
        if (event.button !== 0) return;

        const bale = baleOf(surfaceUnder(event));
        if (!bale) return;

        // Attrapée : la gravité ne s'applique plus, c'est la souris qui la déplace.
        held = bale;
        held.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
        play('hay-grab', { position: held.object.position });
        aim(event);
        controls.enabled = false;
        canvas.setPointerCapture(event.pointerId);
    }, { capture: true });

    canvas.addEventListener('pointermove', (event) => {
        if (held) {
            aim(event);
            canvas.style.cursor = 'grabbing';
            return;
        }

        // Survol : le cercle montre où tombera une nouvelle botte si on clique.
        const hit = surfaceUnder(event);
        ring.visible = false;
        if (baleOf(hit)) canvas.style.cursor = 'grab';
        else if (hit && !isMill(hit)) showRing(hit);
    });

    // Lâchée : elle redevient soumise à la gravité, avec l'élan du geste.
    const release = () => {
        if (!held) return;
        held.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
        held.body.setLinvel(velocity.clampLength(0, MAX_THROW), true);
        const thrown = velocity.length() / MAX_THROW;
        if (thrown > 0.3) play('hay-throw', { volume: thrown, position: held.object.position });
        held = null;
        ring.visible = line.visible = false;
        controls.enabled = true;
        canvas.style.cursor = '';
    };

    canvas.addEventListener('pointerup', (event) => {
        if (held) return release();

        // Un glisser sert à tourner la caméra : seul un vrai clic fait apparaître une botte.
        const isClick = downAt && Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) < 5;
        const hit = isClick && surfaceUnder(event);
        if (!hit || baleOf(hit) || isMill(hit)) return;

        const bale = template.clone();
        bale.position.copy(hit.point).addScaledVector(UP, SPAWN_HEIGHT);
        bale.quaternion.setFromAxisAngle(UP, Math.random() * Math.PI * 2).multiply(template.quaternion);
        glb.add(bale);
        addBale(bale);
    });
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('pointerleave', () => {
        if (!held) ring.visible = false;
    });
};

// Une botte libre qui se met à descendre vite : on joue sa chute, une seule fois jusqu'à ce qu'elle se pose.
const hearFall = (bale) => {
    const { y } = bale.body.linvel();
    if (bale !== held && y < -FALL_SPEED && !bale.falling) {
        bale.falling = true;
        bale.fall = play('hay-fall', { volume: 0.7, position: bale.object.position });
    } else if (y > -0.5) {
        bale.falling = false;
    }
};

// Chaque pas de physique, on retient de combien la vitesse de chaque botte vient de changer (3 derniers pas).
const measureJolt = (bale) => {
    const after = bale.body.linvel();
    const jolt = Math.hypot(after.x - bale.before.x, after.y - bale.before.y, after.z - bale.before.z);
    bale.jolts.unshift(jolt);
    bale.jolts.length = 3;
};

// Un contact commence : Rapier le signale à un pas près du freinage, donc on écoute le plus gros
// changement de vitesse autour de ce moment (juste avant, et pendant les pas qui suivent).
const hearContact = (handleA, handleB, started) => {
    if (!started) return;
    const a = surfaceOf.get(handleA);
    const b = surfaceOf.get(handleB);
    const bale = typeof a === 'object' ? a : b;
    if (!bale || bale === held || time < bale.quietUntil) return;
    bale.listening = { surface: bale === a ? b : a, until: time + 0.1 };
};

const hearImpact = (bale) => {
    if (!bale.listening) return;
    const impact = Math.max(...bale.jolts);

    if (impact >= IMPACT_MIN && bale !== held) {
        // Le sifflement de chute se coupe net à l'impact, comme dans un dessin animé.
        bale.fall?.stop();
        bale.fall = null;
        play(bale.listening.surface === 'wood' ? 'hay-wood' : 'hay-land', {
            volume: Math.min(impact / 7, 1),
            position: bale.object.position,
            rate: 1.05 - Math.min(impact / 40, 0.15),
        });
        // Les petits rebonds qui suivent ne relancent pas le son tout de suite.
        bale.quietUntil = time + 0.15;
        bale.listening = null;
    } else if (time > bale.listening.until) {
        bale.listening = null;
    }
};

export const updateHay = (wind, delta) => {
    if (!world) return;
    time += delta;
    accumulator += delta;

    // Pas de temps fixe : la physique reste stable quel que soit le nombre d'images par seconde.
    while (accumulator >= STEP) {
        bales.forEach((bale) => {
            if (bale === held) carry();
            else pushByWind(bale, wind);
            Object.assign(bale.before, bale.body.linvel());
        });
        world.step(events);
        bales.forEach(measureJolt);
        bales.forEach(hearFall);
        events.drainCollisionEvents(hearContact);
        bales.forEach(hearImpact);
        accumulator -= STEP;
    }

    // Les objets Three.js recopient la position calculée par Rapier.
    bales.slice().forEach((bale) => {
        const position = bale.body.translation();
        const rotation = bale.body.rotation();
        bale.object.position.set(position.x, position.y, position.z);
        bale.object.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
        // Tombée du bord du terrain : on la supprime.
        if (position.y < -10 && bale !== held) removeBale(bale);
    });

    if (held) showLanding();
};

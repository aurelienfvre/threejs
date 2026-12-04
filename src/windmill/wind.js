import { Vector3, Quaternion, Box3 } from 'three';

const UP = new Vector3(0, 1, 0);
const tilt = new Quaternion();
const random = (min, max) => min + Math.random() * (max - min);

const trees = [];
const bales = [];
let wheat = null;
let time = 0;

// Ressort : le vent pousse, la raideur ramène, l'amortissement calme.
const spring = (item, push, delta) => {
    item.velocity += (push - item.stiffness * item.value - item.damping * item.velocity) * delta;
    item.value += item.velocity * delta;
};

// Le vent part du moulin : il souffle surtout vers l'avant, faiblit avec la distance
// et met du temps à arriver (plus c'est loin, plus ça réagit tard).
const windFor = (position, hubPosition, front) => {
    const toObject = position.clone().sub(hubPosition).setY(0);
    const distance = toObject.length();
    const direction = toObject.normalize();
    const facing = 0.35 + 0.65 * Math.max(0, direction.dot(front));

    return {
        direction,
        exposure: facing / (1 + (distance / 6) ** 2),
        delay: 0.2 + distance * 0.18,
        felt: 0,
        phase: random(0, 10),
        gustSpeed: random(2, 4),
        value: 0,
        velocity: 0,
    };
};

const feel = (item, wind, delta) => {
    item.felt += (wind - item.felt) * (1 - Math.exp(-delta / item.delay));
    const gust = 0.75 + 0.25 * Math.sin(time * item.gustSpeed + item.phase);
    return item.felt * item.exposure * gust;
};

export const setupWind = (glb) => {
    const hub = glb.getObjectByName('Mill_Hub');
    const hubPosition = hub.getWorldPosition(new Vector3());
    const front = new Vector3(1, 0, 0).applyQuaternion(hub.getWorldQuaternion(new Quaternion())).setY(0).normalize();

    glb.children.forEach((object) => {
        const wind = windFor(object.position, hubPosition, front);

        if (object.name.startsWith('Pine_Trunk') || object.name.startsWith('Oak_Trunk')) {
            trees.push({
                ...wind,
                object,
                rest: object.quaternion.clone(),
                axis: new Vector3().crossVectors(UP, wind.direction).normalize(),
                strength: random(2.2, 3),
                // Les grands arbres sont plus lourds, donc plus lents.
                stiffness: random(4.5, 7) / object.scale.x,
                damping: random(1.2, 1.8),
            });
        }

        if (object.name.startsWith('Hay_Bale')) {
            // Une botte roule perpendiculairement à son axe (son axe X).
            const axis = new Vector3(1, 0, 0).applyQuaternion(object.quaternion).setY(0).normalize();
            const rollDirection = wind.direction.clone().addScaledVector(axis, -wind.direction.dot(axis)).normalize();
            bales.push({
                ...wind,
                object,
                rest: object.quaternion.clone(),
                restPosition: object.position.clone(),
                rollDirection,
                rollAxis: new Vector3().crossVectors(UP, rollDirection).normalize(),
                radius: 0.42 * object.scale.x,
                strength: 1.1 * Math.max(Math.abs(wind.direction.dot(rollDirection)), 0.6),
                stiffness: 1.2,
                damping: 2.5,
            });
        }
    });

    glb.traverse((object) => {
        if (object.morphTargetInfluences && object.name.startsWith('Wheat')) {
            const center = new Box3().setFromObject(object).getCenter(new Vector3());
            wheat = { ...windFor(center, hubPosition, front), object, stiffness: 9, damping: 1.6 };
            wheat.delay = 0.8;
        }
    });
};

export const updateWind = (wind, delta) => {
    time += delta;

    trees.forEach((tree) => {
        spring(tree, feel(tree, wind, delta) * tree.strength, delta);
        tilt.setFromAxisAngle(tree.axis, tree.value);
        tree.object.quaternion.copy(tilt).multiply(tree.rest);
    });

    bales.forEach((bale) => {
        spring(bale, feel(bale, wind, delta) * bale.strength, delta);
        bale.object.position.copy(bale.restPosition).addScaledVector(bale.rollDirection, bale.value);
        // Rouler sans glisser : angle = distance parcourue / rayon.
        tilt.setFromAxisAngle(bale.rollAxis, bale.value / bale.radius);
        bale.object.quaternion.copy(tilt).multiply(bale.rest);
    });

    if (wheat) {
        wheat.felt += (wind - wheat.felt) * (1 - Math.exp(-delta / wheat.delay));
        const gust = 0.9 + 0.1 * Math.sin(time * 2.3);
        spring(wheat, wheat.felt * 6 * gust * wheat.stiffness, delta);

        // Les 2 formes de Blender penchent les épis vers +X et vers -Z :
        // en les mélangeant, le champ se couche dans le sens du vent.
        const influences = wheat.object.morphTargetInfluences;
        const calm = 1 - 0.7 * wheat.felt;
        influences[0] = influences[0] * calm + wheat.value * wheat.direction.x;
        influences[1] = influences[1] * calm - wheat.value * wheat.direction.z;
    }
};

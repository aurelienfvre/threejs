import { Vector3 } from 'three';

// Les sons du moulin (fichiers dans public/sfx).
// Ambiances en boucle dosées par le vent, sons ponctuels joués avec un peu de hasard pour ne jamais se répéter.

const LOOPS = ['amb-breeze', 'amb-wind-strong', 'rustle', 'sail-whirr', 'birds'];
const SHOTS = ['sail-swoosh', 'mill-push', 'hay-grab', 'hay-throw', 'hay-fall', 'hay-land', 'hay-wood'];
const VERSIONS = 3;
const BLADES = 4;
const MASTER = 0.8;
// À changer quand on réexporte les sons, pour que le navigateur ne rejoue pas les anciens depuis son cache.
const SOUND_VERSION = 'cartoon-8';

const random = (min, max) => min + Math.random() * (max - min);
const clamp01 = (value) => Math.min(Math.max(value, 0), 1);
const projected = new Vector3();

let context = null;
let master = null;
let camera = null;
let muted = false;
const buffers = {};
const loops = {};
let sailAngle = 0;
let lastBlade = 0;

const load = async (name) => {
    const response = await fetch(`${import.meta.env.BASE_URL}sfx/${name}.mp3?v=${SOUND_VERSION}`);
    return context.decodeAudioData(await response.arrayBuffer());
};

const startLoops = () => {
    LOOPS.forEach((name) => {
        const gain = context.createGain();
        gain.gain.value = 0;
        gain.connect(master);
        const source = context.createBufferSource();
        source.buffer = buffers[name];
        source.loop = true;
        source.connect(gain);
        // Départ décalé dans la boucle : les ambiances ne repartent pas toutes ensemble.
        source.start(0, random(0, source.buffer.duration));
        loops[name] = { gain, source };
    });
};

// Le navigateur n'autorise le son qu'après une action de l'utilisateur : on démarre au premier clic.
export const setupAudio = async (sceneCamera, canvas) => {
    camera = sceneCamera;
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = MASTER;
    master.connect(context.destination);

    // Écouté avant le chargement : le premier clic peut arriver pendant que les fichiers se téléchargent.
    const unlock = () => context.state !== 'running' && context.resume();
    canvas.addEventListener('pointerdown', unlock);
    globalThis.addEventListener('keydown', (event) => {
        unlock();
        // M : couper / remettre le son.
        if (event.key.toLowerCase() !== 'm') return;
        muted = !muted;
        master.gain.setTargetAtTime(muted ? 0 : MASTER, context.currentTime, 0.05);
    });

    const names = [...LOOPS, ...SHOTS.flatMap((name) => Array.from({ length: VERSIONS }, (_, i) => `${name}-${i + 1}`))];
    const loaded = await Promise.all(names.map(load));
    names.forEach((name, i) => (buffers[name] = loaded[i]));
    startLoops();
};

// Gauche-droite selon la place de l'objet à l'écran.
const panOf = (position) => (position ? projected.copy(position).project(camera).x * 0.7 : 0);

// Joue une des versions d'un son, avec un léger écart de hauteur et de volume.
// Renvoie de quoi l'arrêter en douceur (null si rien n'a été joué).
export const play = (name, { volume = 1, position = null, rate = 1 } = {}) => {
    if (!context || context.state !== 'running' || volume <= 0.01) return null;

    const source = context.createBufferSource();
    source.buffer = buffers[`${name}-${1 + Math.floor(Math.random() * VERSIONS)}`];
    source.playbackRate.value = rate * random(0.95, 1.05);

    const gain = context.createGain();
    gain.gain.value = volume * random(0.85, 1);
    const pan = context.createStereoPanner();
    pan.pan.value = Math.min(Math.max(panOf(position), -1), 1);

    source.connect(gain).connect(pan).connect(master);
    source.start();

    return {
        stop: (fadeOut = 0.06) => {
            gain.gain.setTargetAtTime(0, context.currentTime, fadeOut / 3);
            source.stop(context.currentTime + fadeOut);
        },
    };
};

const fade = (name, volume, rate = 1) => {
    const { gain, source } = loops[name];
    gain.gain.setTargetAtTime(volume, context.currentTime, 0.25);
    source.playbackRate.setTargetAtTime(rate, context.currentTime, 0.25);
};

// wind : 0 au calme, 1 ailes à fond. speed : vitesse des ailes en radians par seconde.
export const updateAudio = (wind, speed, delta) => {
    if (!context || !loops.birds) return;

    // Ambiances : la brise et les oiseaux laissent la place au vent fort quand les ailes s'emballent.
    fade('amb-breeze', 0.9 - 0.4 * wind);
    fade('amb-wind-strong', 0.9 * wind ** 0.8, 0.9 + 0.2 * wind);
    fade('rustle', 0.25 + 0.75 * wind);
    fade('birds', 0.8 * (1 - wind) ** 2);

    // À grande vitesse on n'entend plus chaque aile mais un battement continu.
    const whirr = clamp01((speed - 6) / 8);
    fade('sail-whirr', 0.7 * whirr, 0.8 + 0.5 * clamp01((speed - 6) / 16));

    // Une aile passe tous les quarts de tour : un souffle par passage, tant qu'on les distingue.
    sailAngle += speed * delta;
    const blade = Math.floor(sailAngle / ((Math.PI * 2) / BLADES));
    if (blade !== lastBlade) {
        lastBlade = blade;
        play('sail-swoosh', { volume: 0.55 * (1 - whirr) * (0.6 + 0.4 * clamp01(speed / 4)), rate: 0.9 + speed * 0.02 });
    }
};

import { MeshLambertMaterial, MeshBasicMaterial } from 'three';
import { ditherFunctions } from './dither.js';

// Le groupe "Toon" de Blender réécrit en GLSL : 3 paliers d'ombre, couleur saturée, légère brillance.
const toonFunctions = /* glsl */ `
    vec3 rgb2hsv(vec3 c) {
        vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
        vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
        vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
        float d = q.x - min(q.w, q.y);
        return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10)), d / (q.x + 1e-10), q.x);
    }
    vec3 hsv2rgb(vec3 c) {
        vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
        return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
    }
`;

const toonOutput = /* glsl */ `
    // Lumière reçue, sans la couleur de l'objet (comme le "Shader to RGB" de Blender).
    vec3 received = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(diffuseColor.rgb, vec3(1e-3));
    float light = dot(received, vec3(0.2126, 0.7152, 0.0722));
    vec3 shade = light < 0.3 ? vec3(0.66, 0.66, 0.8) : (light < 0.65 ? vec3(0.88, 0.88, 0.9) : vec3(1.0));

    vec3 hsv = rgb2hsv(max(diffuseColor.rgb, vec3(0.0)));
    hsv.y = clamp(hsv.y * 1.3, 0.0, 1.0);
    hsv.z *= 1.08;
    vec3 toon = hsv2rgb(hsv) * shade;

    vec3 viewDir = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition);
    float spot = 0.0;
    #if NUM_DIR_LIGHTS > 0
        vec3 halfDir = normalize(directionalLights[0].direction + viewDir);
        spot = smoothstep(0.55, 0.85, pow(max(dot(normal, halfDir), 0.0), 16.0) * 1.3);
    #endif
    float edge = smoothstep(0.72, 0.95, pow(1.0 - abs(dot(normal, viewDir)), 0.7)) * 0.7;
    float shine = max(spot, edge) * 0.15;
    toon = 1.0 - (1.0 - toon) * (1.0 - shine);

    gl_FragColor = vec4(toon, diffuseColor.a);
`;

const makeToon = (source) => {
    const material = new MeshLambertMaterial({
        color: source.color,
        map: source.map,
        vertexColors: source.vertexColors,
    });
    material.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vDitherPosition;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDitherPosition = position;');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\n${toonFunctions}\n${ditherFunctions}`)
            .replace('#include <opaque_fragment>', toonOutput)
            .replace('#include <colorspace_fragment>', '#include <colorspace_fragment>\ngl_FragColor.rgb = ditherToon(gl_FragColor.rgb);');
    };
    return material;
};

const outlineMaterial = new MeshBasicMaterial({ color: 0x000000 });

// Remplace les matériaux du GLB par le toon, en gardant leurs couleurs et textures.
export const applyToon = (glb) => {
    const toonMaterials = new Map();

    glb.traverse((object) => {
        if (!object.isMesh) return;
        const source = object.material;

        if (source.name === 'Outline') {
            object.material = outlineMaterial;
            return;
        }

        if (!toonMaterials.has(source)) toonMaterials.set(source, makeToon(source));
        object.material = toonMaterials.get(source);
        object.castShadow = true;
        object.receiveShadow = true;
    });
};

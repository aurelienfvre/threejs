// Trame de Bayer 4x4 calée sur les pixels de l'écran, comme sur les anciennes consoles.
// Avec le rendu basse résolution, une case de la trame = un gros pixel.
export const ditherFunctions = /* glsl */ `
    const float bayer[16] = float[16](
         0.0,  8.0,  2.0, 10.0,
        12.0,  4.0, 14.0,  6.0,
         3.0, 11.0,  1.0,  9.0,
        15.0,  7.0, 13.0,  5.0
    );

    float ditherThreshold() {
        ivec2 cell = ivec2(mod(floor(gl_FragCoord.xy), 4.0));
        return (bayer[cell.y * 4 + cell.x] + 0.5) / 16.0;
    }

    // Lumière pleine = aplat. Plus c'est sombre, plus il y a de pixels d'ombre dans la trame :
    // une ombre portée devient un motif de points, et son bord flou un dégradé tramé.
    vec3 ditherShade(float light) {
        float coverage = smoothstep(0.8, 0.4, light) * 0.75;
        return coverage > ditherThreshold() ? vec3(0.42, 0.42, 0.62) : vec3(1.0);
    }
`;

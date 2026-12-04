export const ditherFunctions = /* glsl */ `
    varying vec3 vDitherPosition;

    const float ditherCellSize = 0.035;
    const float ditherSteps = 15.0;
    const float bayer[16] = float[16](
         0.0,  8.0,  2.0, 10.0,
        12.0,  4.0, 14.0,  6.0,
         3.0, 11.0,  1.0,  9.0,
        15.0,  7.0, 13.0,  5.0
    );

    vec2 projectDither(vec3 position, vec3 normal) {
        if (normal.x >= max(normal.y, normal.z)) return position.yz;
        return normal.y >= normal.z ? position.xz : position.xy;
    }

    vec3 ditherToon(vec3 color) {
        // La trame suit la surface au repos, même quand les ailes tournent ou que le blé se plie.
        vec3 dx = dFdx(vDitherPosition);
        vec3 dy = dFdy(vDitherPosition);
        vec3 normal = abs(cross(dx, dy));
        vec2 surface = projectDither(vDitherPosition, normal) / ditherCellSize;
        ivec2 cell = ivec2(mod(floor(surface), 4.0));
        float threshold = (bayer[cell.y * 4 + cell.x] + 0.5) / 16.0;
        vec3 quantized = floor(clamp(color, 0.0, 1.0) * ditherSteps + threshold) / ditherSteps;

        // Atténue le motif quand ses cases deviennent trop petites à l'écran.
        float footprint = max(length(projectDither(dx, normal)), length(projectDither(dy, normal)));
        float strength = 1.0 - smoothstep(0.5, 1.0, footprint / ditherCellSize);
        return mix(color, quantized, strength);
    }
`;

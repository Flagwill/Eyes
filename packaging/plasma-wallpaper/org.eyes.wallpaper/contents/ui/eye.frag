#version 440

layout(location = 0) in vec2 qt_TexCoord0;
layout(location = 0) out vec4 fragColor;
layout(std140, binding = 0) uniform buf {
    mat4 qt_Matrix;
    float qt_Opacity;
    vec2 surfaceSize;
    vec2 surfaceOrigin;
    vec4 eyeGeometry;
    vec4 upper0;
    vec4 upper1;
    vec4 upper2;
    vec4 upper3;
    vec4 lower0;
    vec4 lower1;
    vec4 lower2;
    vec4 lower3;
    vec4 lightGeometry;
    vec4 lightDetail;
    vec4 fragmentGeometryA;
    vec4 fragmentDetailA;
    vec4 fragmentGeometryB;
    vec4 fragmentDetailB;
    vec4 materialDetail;
};

// Coefficients are compiled once by the shared Sentient rig in JavaScript.
// The shader only evaluates them, so it cannot invent a second set of poses.
float cubic(vec4 c, float t) {
    return c.x + t * (c.y + t * (c.z + t * c.w));
}

vec2 lidEdges(float u) {
    float position = clamp((u + 1.0) * 2.0, 0.0, 4.0);
    float index = min(3.0, floor(position));
    vec4 upper = index < 0.5 ? upper0 : index < 1.5 ? upper1 : index < 2.5 ? upper2 : upper3;
    vec4 lower = index < 0.5 ? lower0 : index < 1.5 ? lower1 : index < 2.5 ? lower2 : lower3;
    return vec2(cubic(upper, position - index), cubic(lower, position - index));
}

float surfaceLight(vec2 uv, vec4 geometry, vec4 detail) {
    vec2 q = (uv - geometry.xy) / max(vec2(0.001), geometry.zw);
    float distance = detail.x > 0.5 ? max(abs(q.x), abs(q.y)) : length(q);
    float start = detail.x > 0.5 ? 0.68 : 0.16;
    return (1.0 - smoothstep(start, 1.0, distance)) * detail.z;
}

void main() {
    vec2 p = qt_TexCoord0 * surfaceSize + surfaceOrigin;
    float u = 2.0 * p.x / eyeGeometry.x;
    vec2 lids = lidEdges(u);
    vec2 edges = vec2(abs(p.x) - eyeGeometry.x * 0.5,
        max(lids.x - p.y, p.y - lids.y));
    // Pixel-sized antialiasing only. The internal material never affects alpha.
    vec2 pixelWidth = max(fwidth(edges), vec2(0.0001));
    vec2 edgeCoverage = clamp(vec2(0.5) - edges / pixelWidth, vec2(0.0), vec2(1.0));
    float coverage = edgeCoverage.x * edgeCoverage.y;

    // Match the Canvas base gradient in unrotated local coordinates.
    float top = eyeGeometry.z;
    float bottom = eyeGeometry.w;
    float vertical = clamp((p.y - top) / max(0.1, bottom - top), 0.0, 1.0);
    vec3 color = mix(vec3(85, 44, 181), vec3(114, 56, 224), min(1.0, vertical / .20));
    color = mix(color, vec3(146, 75, 237), clamp((vertical - .20) / .32, 0.0, 1.0));
    color = mix(color, vec3(175, 100, 239), clamp((vertical - .52) / .30, 0.0, 1.0));
    color = mix(color, vec3(201, 123, 246), max(0.0, (vertical - .82) / .18)) / 255.0;

    // Mood-driven internal amethyst depth (cool/warm washes, lower caustic bounce, upper shade).
    vec3 coolTint = mix(vec3(106.0, 77.0, 245.0), vec3(169.0, 123.0, 255.0), vertical) / 255.0;
    color = mix(color, coolTint, materialDetail.w * 0.14);
    vec3 warmTint = mix(vec3(192.0, 111.0, 244.0), vec3(244.0, 153.0, 221.0), vertical) / 255.0;
    color = mix(color, warmTint, materialDetail.z * 0.14);

    // v follows the full curve, rather than a flat tangent-plane approximation.
    float thickness = max(0.01, lids.y - lids.x);
    float v = (2.0 * p.y - lids.x - lids.y) / thickness;
    vec2 uv = vec2(u, v);

    float glowDist = length((uv - vec2(0.0, 0.34)) / vec2(1.12, 0.88));
    float glowAlpha = glowDist < 0.52
        ? mix(0.20, 0.09, glowDist / 0.52)
        : mix(0.09, 0.0, clamp((glowDist - 0.52) / 0.48, 0.0, 1.0));
    vec3 glowColor = mix(vec3(235.0, 176.0, 255.0), vec3(218.0, 148.0, 255.0), min(1.0, glowDist / 0.52)) / 255.0;
    color = mix(color, glowColor, glowAlpha * materialDetail.y);

    float shadeAlpha = 0.28 * materialDetail.x * max(0.0, 1.0 - vertical / 0.44);
    color = mix(color, vec3(46.0, 19.0, 108.0) / 255.0, shadeAlpha);

    vec2 axis = vec2(1.0, .36);
    float s = dot(p / eyeGeometry.xy + vec2(.6, .18), axis) / dot(axis, axis);
    float band1 = s < .30 ? mix(0.0, 38.0, clamp((s - .16) / .14, 0.0, 1.0))
        : s < .46 ? mix(38.0, 36.0, (s - .30) / .16)
        : mix(36.0, 0.0, clamp((s - .46) / .09, 0.0, 1.0));
    float band2 = s < .67 ? mix(0.0, 22.0, clamp((s - .62) / .05, 0.0, 1.0))
        : mix(22.0, 0.0, clamp((s - .67) / .06, 0.0, 1.0));
    float sheen = band1 + band2;
    color = mix(color, vec3(232, 211, 255) / 255.0, sheen / 255.0);

    float light = 1.0 - (1.0 - surfaceLight(uv, lightGeometry, lightDetail)) *
        (1.0 - surfaceLight(uv, fragmentGeometryA, fragmentDetailA)) *
        (1.0 - surfaceLight(uv, fragmentGeometryB, fragmentDetailB));
    color = mix(color, vec3(202.0, 166.0, 235.0) / 255.0, min(0.24, light));
    fragColor = vec4(color * coverage, coverage) * qt_Opacity;
}

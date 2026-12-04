/**
 * Procedural sky shared by World Settings ("Procedural sky") and the placeable Sky actor.
 *
 * Built on three.js's `Sky` addon (Preetham model) with two changes:
 *  - the mesh is a sphere instead of a box, so there are no corners and the sky has no hard edges;
 *  - a look layer (horizon/zenith tint and sun disc size, from src/core/skyLook.js) is patched into
 *    the addon's fragment shader. The physical model itself is unchanged.
 */
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

/** The addon's sun-disc cosine (66 arc seconds diameter). Sun size scales this angle. */
const SUN_DISC_COS = 0.9999566769464484;
const SUN_DISC_ANGLE = Math.acos(SUN_DISC_COS);

const FRAGMENT_MAIN = 'void main() {';
const SUN_DISC_EXPR = 'cosTheta - sunAngularDiameterCos';
const FRAGMENT_OUTPUT = 'gl_FragColor = vec4( texColor, 1.0 );';

const LOOK_UNIFORM_DECLARATIONS = `
uniform vec3 uSkyHorizon;
uniform vec3 uSkyZenith;
uniform float uSkyTint;
uniform float uSunDiscCos;
`;

// Multiplies the physical sky by a gradient. White colours and uSkyTint 0 leave it unchanged.
const LOOK_TINT_CODE = `
float skyHeight = clamp( direction.y, 0.0, 1.0 );
vec3 skyTint = mix( uSkyHorizon, uSkyZenith, pow( skyHeight, 0.6 ) );
texColor = mix( texColor, texColor * skyTint, uSkyTint );
`;

/**
 * Patch the addon's fragment shader. Returns `{ source, patched }`; when a marker is missing
 * (a different three.js build) the source is returned untouched and `patched` is false.
 */
export function patchSkyFragmentShader(source) {
  const markers = [FRAGMENT_MAIN, SUN_DISC_EXPR, FRAGMENT_OUTPUT];
  if (typeof source !== 'string' || !markers.every((m) => source.includes(m))) {
    return { source, patched: false };
  }
  let out = source.replace(FRAGMENT_MAIN, `${LOOK_UNIFORM_DECLARATIONS}\n${FRAGMENT_MAIN}`);
  out = out.replace(SUN_DISC_EXPR, 'cosTheta - uSunDiscCos');
  out = out.replace(FRAGMENT_OUTPUT, `${LOOK_TINT_CODE}\n\t\t\t${FRAGMENT_OUTPUT}`);
  return { source: out, patched: true };
}

/** Cosine of the sun disc for a sun-size multiplier (1 reproduces the addon's disc). */
export function sunDiscCos(sunSize) {
  const size = Number(sunSize) > 0 ? Number(sunSize) : 1;
  return Math.cos(SUN_DISC_ANGLE * size);
}

export function createSkyLookUniforms() {
  return {
    uSkyHorizon: { value: new THREE.Color('#ffffff') },
    uSkyZenith: { value: new THREE.Color('#ffffff') },
    uSkyTint: { value: 0 },
    uSunDiscCos: { value: SUN_DISC_COS },
  };
}

/** Write normalized look fields (src/core/skyLook.js) into the sky's uniforms. */
export function applySkyLookUniforms(uniforms, look = {}) {
  uniforms.uSkyHorizon.value.set(look.horizonColor || '#ffffff');
  uniforms.uSkyZenith.value.set(look.zenithColor || '#ffffff');
  uniforms.uSkyTint.value = Number.isFinite(look.tintStrength) ? look.tintStrength : 0;
  uniforms.uSunDiscCos.value = sunDiscCos(look.sunSize);
}

/**
 * A procedural sky mesh: the addon's material on a sphere. The caller owns the result and must
 * dispose its geometry and material (createThreeEnvironment and WorldEnvironmentController do).
 */
export function createProceduralSky() {
  const sky = new Sky();
  // The addon starts with a BoxGeometry; free it before replacing it with the sphere.
  sky.geometry.dispose();
  sky.geometry = new THREE.SphereGeometry(1, 48, 24);
  Object.assign(sky.material.uniforms, createSkyLookUniforms());
  sky.material.onBeforeCompile = (shader) => {
    const patched = patchSkyFragmentShader(shader.fragmentShader);
    if (!patched.patched) {
      console.warn('[BloodBound] Procedural sky look skipped: the three.js Sky shader changed.');
    }
    shader.fragmentShader = patched.source;
  };
  return sky;
}

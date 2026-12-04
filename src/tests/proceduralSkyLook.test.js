import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applySkyLookUniforms,
  createProceduralSky,
  createSkyLookUniforms,
  patchSkyFragmentShader,
  sunDiscCos,
} from '../runtime/proceduralSky.js';
import { normalizeSkyLook, SKY_LOOK_DEFAULTS } from '../core/skyLook.js';
import { DEFAULT_WORLD_SCENE, normalizeWorldScene } from '../core/World.js';
import { normalizeEnvironmentFields, serializeEnvironmentFields } from '../components/EnvironmentComponent.js';

const SRC = join(process.cwd(), 'src');
const read = (rel) => readFileSync(join(SRC, rel), 'utf8');

describe('procedural sky: shader look layer', () => {
  it('patches the three.js Sky fragment shader and removes the hard-coded sun disc constant', () => {
    const original = Sky.SkyShader.fragmentShader;
    const { source, patched } = patchSkyFragmentShader(original);
    expect(patched).toBe(true);
    expect(source).toContain('uniform vec3 uSkyHorizon;');
    expect(source).toContain('uniform float uSunDiscCos;');
    expect(source).toContain('cosTheta - uSunDiscCos');
    expect(source).not.toContain('cosTheta - sunAngularDiameterCos');
    // The tint runs before the output line so tonemapping and colour space still apply after it.
    expect(source.indexOf('uSkyTint')).toBeLessThan(source.indexOf('gl_FragColor = vec4( texColor, 1.0 );'));
  });

  it('leaves unknown shader source untouched and reports that it was not patched', () => {
    const { source, patched } = patchSkyFragmentShader('void main() { gl_FragColor = vec4(1.0); }');
    expect(patched).toBe(false);
    expect(source).toBe('void main() { gl_FragColor = vec4(1.0); }');
  });

  it('keeps the addon sun disc at sunSize 1 and widens it for larger sizes', () => {
    expect(sunDiscCos(1)).toBeCloseTo(0.999956676946448, 12);
    expect(sunDiscCos(4)).toBeLessThan(sunDiscCos(1));
  });

  it('maps horizon, zenith, tint and sun size into the sky uniforms', () => {
    const uniforms = createSkyLookUniforms();
    applySkyLookUniforms(uniforms, normalizeSkyLook({
      horizonColor: '#ff0000',
      zenithColor: '#0000ff',
      tintStrength: 0.5,
      sunSize: 2,
    }));
    expect(uniforms.uSkyHorizon.value.getHexString()).toBe('ff0000');
    expect(uniforms.uSkyZenith.value.getHexString()).toBe('0000ff');
    expect(uniforms.uSkyTint.value).toBe(0.5);
    expect(uniforms.uSunDiscCos.value).toBeCloseTo(sunDiscCos(2), 12);
  });

  it('defaults to a no-op look: white colours and zero tint', () => {
    const uniforms = createSkyLookUniforms();
    applySkyLookUniforms(uniforms, normalizeSkyLook(null));
    expect(uniforms.uSkyHorizon.value.getHexString()).toBe('ffffff');
    expect(uniforms.uSkyZenith.value.getHexString()).toBe('ffffff');
    expect(uniforms.uSkyTint.value).toBe(0);
  });
});

describe('procedural sky: dome mesh', () => {
  it('uses a sphere instead of the addon box and patches the shader when compiled', () => {
    const sky = createProceduralSky();
    expect(sky.geometry).toBeInstanceOf(THREE.SphereGeometry);
    expect(sky.material.uniforms.uSkyTint).toBeDefined();
    expect(typeof sky.material.onBeforeCompile).toBe('function');

    const shader = { fragmentShader: Sky.SkyShader.fragmentShader };
    sky.material.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain('uniform float uSunDiscCos;');
    sky.geometry.dispose();
    sky.material.dispose();
  });

  it('is the only place that builds the procedural sky (World and actor paths share it)', () => {
    expect(read('runtime/WorldEnvironmentController.js')).toContain('createProceduralSky()');
    expect(read('runtime/WorldEnvironmentController.js')).not.toContain('new Sky()');
    expect(read('runtime/createThreeEnvironment.js')).toContain('createProceduralSky()');
    expect(read('runtime/createThreeEnvironment.js')).not.toContain('new Sky()');
  });
});

describe('sky look data', () => {
  it('fills defaults on the World sky and clamps out-of-range values on load', () => {
    expect(DEFAULT_WORLD_SCENE.sky.tintStrength).toBe(0);
    expect(DEFAULT_WORLD_SCENE.sky.sunSize).toBe(1);
    expect(DEFAULT_WORLD_SCENE.sky.horizonColor).toBe('#ffffff');

    const scene = normalizeWorldScene({
      sky: { horizonColor: 'not-a-colour', tintStrength: 9, sunSize: -3, zenithColor: '#00FF80' },
    });
    expect(scene.sky.horizonColor).toBe(SKY_LOOK_DEFAULTS.horizonColor);
    expect(scene.sky.tintStrength).toBe(1);
    expect(scene.sky.sunSize).toBe(0.1);
    expect(scene.sky.zenithColor).toBe('#00ff80');
  });

  it('keeps a legacy World sky without look fields on the no-op look', () => {
    const scene = normalizeWorldScene({ sky: { turbidity: 4, elevation: 10 } });
    expect(scene.sky.turbidity).toBe(4);
    expect(scene.sky.tintStrength).toBe(0);
    expect(scene.sky.sunSize).toBe(1);
    expect(scene.sky.scale).toBe(DEFAULT_WORLD_SCENE.sky.scale);
  });

  it('round-trips the Sky actor look fields through EnvironmentComponent', () => {
    const env = normalizeEnvironmentFields({
      envType: 'sky',
      horizonColor: '#112233',
      zenithColor: '#445566',
      tintStrength: 0.25,
      sunSize: 3,
      skyScale: 1000,
    });
    expect(env.horizonColor).toBe('#112233');
    expect(env.tintStrength).toBe(0.25);
    const saved = serializeEnvironmentFields(env);
    expect(saved.zenithColor).toBe('#445566');
    expect(saved.sunSize).toBe(3);
    const again = normalizeEnvironmentFields(JSON.parse(JSON.stringify(saved)));
    expect(again.horizonColor).toBe('#112233');
    expect(again.tintStrength).toBe(0.25);
    expect(again.sunSize).toBe(3);
  });

  it('gives the Sky actor the no-op look when the fields are missing', () => {
    const env = normalizeEnvironmentFields({ envType: 'sky' });
    expect(env.horizonColor).toBe('#ffffff');
    expect(env.tintStrength).toBe(0);
    expect(env.sunSize).toBe(1);
  });
});

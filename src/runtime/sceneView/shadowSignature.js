/**
 * Everything a shadow map depends on, flattened into numbers so two frames can be compared.
 * Duck-typed (no Three.js import): it reads Object3D, Light, Material and BufferGeometry fields.
 *
 * `sample()` returns true only when the inputs match the previous sample for the same scene.
 * Anything it cannot cheaply prove static (skinned, batched or morphing casters) makes it return false.
 */

class NumberBuffer {
  constructor() {
    this.data = new Float64Array(2048);
    this.length = 0;
  }

  push(value) {
    if (this.length === this.data.length) {
      const grown = new Float64Array(this.data.length * 2);
      grown.set(this.data);
      this.data = grown;
    }
    this.data[this.length] = value;
    this.length += 1;
  }

  pushMatrix(elements) {
    for (let i = 0; i < 16; i += 1) this.push(elements[i]);
  }

  equals(other) {
    if (this.length !== other.length) return false;
    const a = this.data;
    const b = other.data;
    for (let i = 0; i < this.length; i += 1) if (a[i] !== b[i]) return false;
    return true;
  }

  reset() {
    this.length = 0;
  }
}

function hasActiveMorph(obj) {
  const influences = obj.morphTargetInfluences;
  if (!influences) return false;
  for (let i = 0; i < influences.length; i += 1) if (influences[i] !== 0) return true;
  return false;
}

function pushMaterial(buf, material) {
  if (!material) {
    buf.push(0);
    return;
  }
  buf.push(material.id);
  buf.push(material.version || 0);
  buf.push(material.alphaTest || 0);
  buf.push(material.side || 0);
}

function pushLight(buf, light, shadowMap) {
  buf.push(light.id);
  buf.pushMatrix(light.matrixWorld.elements);
  const shadow = light.shadow;
  buf.push(shadow?.map ? 1 : 0);
  if (shadow) {
    buf.push(shadow.mapSize?.x || 0);
    buf.push(shadow.mapSize?.y || 0);
    buf.push(shadow.bias || 0);
    buf.push(shadow.normalBias || 0);
    buf.push(shadow.radius || 0);
    const cam = shadow.camera;
    if (cam) {
      buf.push(cam.near || 0);
      buf.push(cam.far || 0);
      buf.push(cam.left || 0);
      buf.push(cam.right || 0);
      buf.push(cam.top || 0);
      buf.push(cam.bottom || 0);
    }
  }
  buf.push(light.angle || 0);
  buf.push(light.distance || 0);
  buf.push(light.penumbra || 0);
  if (light.target?.matrixWorld) buf.pushMatrix(light.target.matrixWorld.elements);
  buf.push(shadowMap?.type || 0);
}

export class ShadowSignature {
  constructor() {
    this._previous = new WeakMap();
    this._scratch = new NumberBuffer();
  }

  /**
   * @param {object} scene
   * @param {object[]} lights lights that cast shadows this frame
   * @param {{ type?: number }} shadowMap
   * @returns {boolean} true when nothing changed since the last sample of this scene
   */
  sample(scene, lights, shadowMap) {
    const buf = this._scratch;
    buf.reset();
    const state = { dynamic: false };
    buf.push(lights?.length || 0);
    for (const light of lights || []) pushLight(buf, light, shadowMap);
    this._visit(scene, buf, state);

    let previous = this._previous.get(scene);
    if (!previous) {
      previous = new NumberBuffer();
      this._previous.set(scene, previous);
    }
    const same = !state.dynamic && previous.equals(buf);
    if (!same) {
      // Swap storage so the new sample becomes "previous" without copying.
      const { data, length } = previous;
      previous.data = buf.data;
      previous.length = buf.length;
      buf.data = data;
      buf.length = length;
    }
    return same;
  }

  _visit(obj, buf, state) {
    if (!obj.visible) return;
    if ((obj.isMesh || obj.isLine || obj.isPoints) && obj.castShadow) {
      if (obj.isSkinnedMesh || obj.isBatchedMesh || hasActiveMorph(obj)) {
        state.dynamic = true;
      } else {
        buf.push(obj.id);
        buf.pushMatrix(obj.matrixWorld.elements);
        const geometry = obj.geometry;
        buf.push(geometry?.id || 0);
        buf.push(geometry?.attributes?.position?.version || 0);
        buf.push(geometry?.drawRange?.count || 0);
        if (Array.isArray(obj.material)) {
          for (const m of obj.material) pushMaterial(buf, m);
        } else {
          pushMaterial(buf, obj.material);
        }
        if (obj.isInstancedMesh) {
          buf.push(obj.count || 0);
          buf.push(obj.instanceMatrix?.version || 0);
        }
      }
    }
    const children = obj.children;
    for (let i = 0; i < children.length; i += 1) this._visit(children[i], buf, state);
  }
}

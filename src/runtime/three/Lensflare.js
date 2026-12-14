/**
 * Vendored from three@0.187 `examples/jsm/objects/Lensflare.js` with BloodBound fixes:
 * 1. Host mesh material: no color/depth writes (stock opacity-0 mesh wrote depth → SSAO discs).
 * 2. Flare sprites: `depthTest: false` (stock true → floor crescents).
 * 3. Sprites: CustomBlending One/One with premultiplied RGB; framebuffer alpha untouched.
 * 4. Framebuffer occlusion RTT disabled (copy → pink → restore). That path punches dark discs
 *    into the PP composer HDR/MSAA buffer and flashed the frame when run as an overlay.
 *    Wall blocking is `applyLensflareWallOcclusion` (camera→light ray) in SceneView, not RTT.
 *
 * Re-check when bumping three; prefer upstream if they land equivalent fixes.
 */
import {
	AddEquation,
	BufferGeometry,
	Color,
	CustomBlending,
	InterleavedBuffer,
	InterleavedBufferAttribute,
	Mesh,
	MeshBasicMaterial,
	OneFactor,
	RawShaderMaterial,
	Vector2,
	Vector3,
	Vector4,
	ZeroFactor
} from 'three';

/**
 * Creates a simulated lens flare that tracks a light.
 *
 * @augments Mesh
 */
class Lensflare extends Mesh {

	constructor() {

		super( Lensflare.Geometry, new MeshBasicMaterial( {
			opacity: 0,
			transparent: true,
			depthTest: false,
			depthWrite: false,
			colorWrite: false
		} ) );

		this.isLensflare = true;
		this.type = 'Lensflare';
		this.frustumCulled = false;
		this.renderOrder = Infinity;
		// Screen-space sprites only — the host unit quad must not steal editor raycasts.
		this.raycast = () => {};
		this.userData.pickable = false;

		const positionScreen = new Vector3();
		const positionView = new Vector3();
		const geometry = Lensflare.Geometry;
		const elements = [];
		const shader = LensflareElement.Shader;

		const material2 = new RawShaderMaterial( {
			name: shader.name,
			uniforms: {
				'map': { value: null },
				'color': { value: new Color( 0xffffff ) },
				'scale': { value: new Vector2() },
				'screenPosition': { value: new Vector3() }
			},
			vertexShader: shader.vertexShader,
			fragmentShader: shader.fragmentShader,
			blending: CustomBlending,
			blendEquation: AddEquation,
			blendSrc: OneFactor,
			blendDst: OneFactor,
			blendEquationAlpha: AddEquation,
			blendSrcAlpha: ZeroFactor,
			blendDstAlpha: OneFactor,
			transparent: true,
			depthTest: false,
			depthWrite: false,
			toneMapped: false
		} );

		const mesh2 = new Mesh( geometry, material2 );

		this.addElement = function ( element ) {

			elements.push( element );

		};

		const viewport = new Vector4();

		this.onBeforeRender = function ( renderer, scene, camera ) {

			renderer.getCurrentViewport( viewport );

			positionView.setFromMatrixPosition( this.matrixWorld );
			positionView.applyMatrix4( camera.matrixWorldInverse );

			if ( positionView.z > 0 ) return; // behind the camera

			positionScreen.copy( positionView ).applyMatrix4( camera.projectionMatrix );

			// NDC cull (no 16px occlusion region).
			if ( Math.abs( positionScreen.x ) > 1.4 || Math.abs( positionScreen.y ) > 1.4 ) return;

			const vecX = - positionScreen.x * 2;
			const vecY = - positionScreen.y * 2;
			const invAspect = viewport.w / viewport.z;

			// Blending/depth come from material2 via renderBufferDirect — do not call
			// renderer.state.setDepthTest/setBlending here; that leaked into later PP
			// passes and washed out the whole frame.

			for ( let i = 0, l = elements.length; i < l; i ++ ) {

				const element = elements[ i ];
				const uniforms = material2.uniforms;

				uniforms[ 'color' ].value.copy( element.color );
				uniforms[ 'map' ].value = element.texture;
				uniforms[ 'screenPosition' ].value.x = positionScreen.x + vecX * element.distance;
				uniforms[ 'screenPosition' ].value.y = positionScreen.y + vecY * element.distance;
				uniforms[ 'screenPosition' ].value.z = positionScreen.z;

				const size = element.size / viewport.w;
				uniforms[ 'scale' ].value.set( size * invAspect, size );

				material2.uniformsNeedUpdate = true;
				renderer.renderBufferDirect( camera, null, geometry, material2, mesh2, null );

			}

		};

		this.dispose = function () {

			material2.dispose();

			for ( let i = 0, l = elements.length; i < l; i ++ ) {

				elements[ i ].texture.dispose();

			}

		};

	}

}

class LensflareElement {

	constructor( texture, size = 1, distance = 0, color = new Color( 0xffffff ) ) {

		this.texture = texture;
		this.size = size;
		this.distance = distance;
		this.color = color;

	}

}

LensflareElement.Shader = {

	name: 'LensflareElementShader',

	uniforms: {

		'map': { value: null },
		'color': { value: null },
		'scale': { value: null },
		'screenPosition': { value: null }

	},

	vertexShader: /* glsl */`

		precision highp float;

		uniform vec3 screenPosition;
		uniform vec2 scale;

		attribute vec3 position;
		attribute vec2 uv;

		varying vec2 vUV;

		void main() {

			vUV = uv;
			gl_Position = vec4( ( position.xy * scale + screenPosition.xy ).xy, screenPosition.z, 1.0 );

		}`,

	fragmentShader: /* glsl */`

		precision highp float;

		uniform sampler2D map;
		uniform vec3 color;

		varying vec2 vUV;

		void main() {

			vec4 tex = texture2D( map, vUV );
			// Premultiply for One/One — adds light, never replaces/darkens the scene.
			float a = tex.a;
			gl_FragColor = vec4( tex.rgb * color * a, 0.0 );

		}`

};

Lensflare.Geometry = ( function () {

	const geometry = new BufferGeometry();

	const float32Array = new Float32Array( [
		- 1, - 1, 0, 0, 0,
		1, - 1, 0, 1, 0,
		1, 1, 0, 1, 1,
		- 1, 1, 0, 0, 1
	] );

	const interleavedBuffer = new InterleavedBuffer( float32Array, 5 );

	geometry.setIndex( [ 0, 1, 2,	0, 2, 3 ] );
	geometry.setAttribute( 'position', new InterleavedBufferAttribute( interleavedBuffer, 3, 0, false ) );
	geometry.setAttribute( 'uv', new InterleavedBufferAttribute( interleavedBuffer, 2, 3, false ) );

	return geometry;

} )();

export { Lensflare, LensflareElement };

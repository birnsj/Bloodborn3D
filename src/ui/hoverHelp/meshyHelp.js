/** Meshy / Tripo preview help — kept out of helpContent.js (line budget). */

export const MESHY_HELP = {
  'meshy.pbrMaps': {
    title: 'PBR map files',
    body: 'Fetch separate map files from a finished Meshy task (free) for Content Browser import. Albedo / normal / roughness / metallic on the mesh are under the 3D preview.',
  },
  'meshy.materialMaps': {
    title: 'Material maps',
    body: 'Albedo, normal, roughness, metallic, specular, AO, and emission from the loaded mesh. Collapsed by default (Meshy/Tripo above Staging; Characters/Animation under the preview). Packed metal-rough maps are split into channels. Empty slots were not authored on this mesh (common for Specular / AO / Emission). Click a map to inspect.',
  },
  'tripo.category': {
    title: 'Tripo asset category',
    body: 'Object for props/environment. Character applies the High quality preset (T-pose, auto-size, Mixamo rig spec) and unlocks Pose / Age / Include objects.',
    tips: 'Switching Category loads that category’s default quality preset (Object → Medium, Character → High).',
  },
  'tripo.preset': {
    title: 'Tripo generation preset',
    body: 'Quality recipes for Object or Character: High / Medium / Low / High (Quad). No Stylized (Tripo has no N1). Object default Medium = 5k · standard texture; Character default High = 15k · detailed. Each fills a readable texture_prompt.',
    tips: 'Tweaking Model / Topology / Face limit / Texture quality / Texture prompt shows Custom until you re-pick a tier.',
  },
};

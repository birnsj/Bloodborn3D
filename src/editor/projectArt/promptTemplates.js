/**
 * Data-driven prompt templates (NOT vision / image analysis).
 * Builds production-oriented prompts from a template, designer instruction,
 * optional selected-region note, and reference titles.
 */
import {
  characterObjectsInstruction,
  characterPoseInstruction,
  hasTilingLanguage,
  tilingInstruction,
} from '../aiAssets/promptComposition.js';

const ORTHOGRAPHIC_CONSTRAINT =
  'Front-facing orthographic view, neutral even lighting, no perspective, no vanishing point, flat to camera. '
  + 'If the reference is skewed, trapezoidal, or shot at an angle, straighten and rectify it into a rectangular flat surface '
  + 'with horizontal and vertical lines parallel to the image edges.';

/** Extra deskew language for flat surface / tiling textures from region crops. */
const FLAT_SURFACE_DESKEW_CONSTRAINTS = Object.freeze([
  'Straighten any perspective skew so mortar lines, planks, tiles or seams run axis-aligned.',
  'Output must look like a flat scan or elevation, not an angled photograph.',
]);

const ISOLATED_CONSTRAINT =
  'Single isolated object on a plain neutral background, no surrounding scene.';

// Constraint wording deliberately avoids "seamless ... tiling": tiling language
// comes from the checkboxes, and composeGenerationPrompt skips its append when
// the body already contains it.
function template(def) {
  return Object.freeze({
    tilingRelevant: false,
    orthographicRequired: false,
    isolatedObject: false,
    ...def,
    technicalConstraints: Object.freeze([...(def.technicalConstraints || [])]),
    suggestedDefaults: Object.freeze({ ...(def.suggestedDefaults || {}) }),
  });
}

export const PROMPT_TEMPLATES = Object.freeze([
  template({
    id: 'environment_concept',
    label: 'Environment Concept (Interior)',
    description: 'Atmospheric indoor / interior environment concept art for look-dev and reference.',
    framing:
      'Interior environment concept art — enclosed rooms or indoor spaces with indoor lighting, '
      + 'readable architecture, and a coherent material language.',
    technicalConstraints: [
      'Clear architectural readability, coherent indoor lighting, consistent material language.',
    ],
    outputType: 'concept_art',
  }),
  template({
    id: 'environment_concept_outdoor',
    label: 'Environment Concept (Outdoor)',
    description: 'Atmospheric outdoor / exterior environment concept art for look-dev and reference.',
    framing:
      'Outdoor environment concept art — exterior landscape, streetscape, or open-air setting with '
      + 'natural or urban outdoor lighting, readable scale, and a coherent material language.',
    technicalConstraints: [
      'Clear spatial readability, coherent outdoor lighting, consistent material and atmosphere language.',
    ],
    outputType: 'concept_art',
  }),
  template({
    id: 'wall_texture',
    label: 'Wall Texture',
    description:
      'Flat wall surface texture from a reference crop — front-facing, suitable for tiling in-engine. The image model interprets material from the attached reference.',
    framing:
      'Recreate the wall material shown in the reference image as a flat, front-facing game texture. Preserve the material, colors, construction patterns, surface details and weathering. Remove perspective distortion, straighten skewed or angled surfaces, remove directional lighting and unrelated architectural elements.',
    technicalConstraints: [
      'Uniform detail density across the whole surface.',
      ...FLAT_SURFACE_DESKEW_CONSTRAINTS,
    ],
    outputType: 'texture',
    tilingRelevant: true,
    orthographicRequired: true,
    suggestedDefaults: { tileHorizontal: true, tileVertical: false },
  }),
  template({
    id: 'full_wall_texture',
    label: 'Full Wall Texture',
    description:
      'Complete floor-to-ceiling wall elevation for production: baseboards, paneling, main surface, trim and crown. Orthographic albedo suitable for horizontal tiling in-engine.',
    framing:
      'Recreate the complete wall shown in the selected reference image as a production-ready game environment texture. '
      + 'Preserve the architectural style, materials, colors, decorative details, proportions and weathering of the reference. '
      + 'Include the entire vertical wall structure from floor to ceiling, including baseboards, lower decorative paneling, main wall surface, ornamental trim and crown molding.',
    technicalConstraints: [
      'Perfectly straight-on orthographic view.',
      'No perspective distortion.',
      'If the reference is skewed or trapezoidal, straighten it into a rectangular elevation.',
      'Flat, uniform lighting suitable for a base-color texture.',
      'No baked shadows, reflections or highlights.',
      'No furniture, doors, windows, floor or ceiling surfaces.',
      'Wall texture fills the entire image, edge to edge.',
      'Consistent architectural proportions across the full width.',
      ...FLAT_SURFACE_DESKEW_CONSTRAINTS,
    ],
    outputType: 'texture',
    tilingRelevant: true,
    // Orthographic / lighting / isolation are listed in technicalConstraints above
    // to match the approved Full Wall Texture wording exactly (avoid duplicate ORTHOGRAPHIC_CONSTRAINT).
    orthographicRequired: false,
    isolatedObject: false,
    suggestedDefaults: { tileHorizontal: true, tileVertical: false },
  }),
  template({
    id: 'floor_texture',
    label: 'Floor Texture',
    description: 'Top-down floor surface texture, suitable for tiling in-engine.',
    framing:
      'Recreate the floor material shown in the reference image as a flat, top-down game texture. '
      + 'Preserve the material, colors, construction patterns, surface details and weathering. '
      + 'Remove perspective distortion, straighten skewed or angled surfaces, remove directional lighting '
      + 'and unrelated furniture or architectural elements.',
    technicalConstraints: [
      'Uniform detail density across the whole surface, no baked-in shadows.',
      ...FLAT_SURFACE_DESKEW_CONSTRAINTS,
    ],
    outputType: 'texture',
    tilingRelevant: true,
    orthographicRequired: true,
    suggestedDefaults: { tileHorizontal: true, tileVertical: true },
  }),
  template({
    id: 'ceiling_texture',
    label: 'Ceiling Texture',
    description: 'Ceiling surface texture, viewed straight up, suitable for tiling in-engine.',
    framing:
      'Recreate the ceiling material shown in the reference image as a flat, orthographic game texture '
      + 'viewed straight up. Preserve the material, colors, construction patterns, surface details and weathering. '
      + 'Remove perspective distortion, straighten skewed or angled surfaces, remove directional lighting '
      + 'and unrelated fixtures or architectural elements.',
    technicalConstraints: [
      'Uniform detail density across the whole surface, no baked-in shadows.',
      ...FLAT_SURFACE_DESKEW_CONSTRAINTS,
    ],
    outputType: 'texture',
    tilingRelevant: true,
    orthographicRequired: true,
    suggestedDefaults: { tileHorizontal: true, tileVertical: true },
  }),
  template({
    id: 'architectural_element',
    label: 'Architectural Element',
    description: 'Moldings, columns, arches, trim and other modular architectural pieces.',
    framing:
      'Architectural element for a modular game environment — moldings, columns, arches, cornices, '
      + 'brackets or trim. Preserve the profile, proportions, materials, colors and ornamental detail. '
      + 'Present a clean orthographic elevation of the single piece on a plain neutral background. '
      + 'Exclude full rooms, furniture, and surrounding wall runs.',
    technicalConstraints: [
      'Clean silhouette, consistent material language, readable profile.',
      'Entire element visible; do not crop ends or ornament.',
    ],
    outputType: 'object_sheet',
    tilingRelevant: true,
    orthographicRequired: true,
    isolatedObject: true,
  }),
  template({
    id: 'door_window',
    label: 'Door / Window',
    description: 'Doors, windows and other wall openings.',
    framing:
      'Door or window wall opening as a production game asset. Preserve style, materials, colors, '
      + 'proportions and decorative detail. Show the complete frame, panels or glazing, and hardware clearly '
      + 'in a straight-on orthographic elevation. Exclude surrounding wall furniture, floors, ceilings and '
      + 'unrelated architecture.',
    technicalConstraints: [
      'Show frame, panels and hardware clearly.',
      'Entire opening visible edge to edge; plain neutral background.',
    ],
    outputType: 'object_sheet',
    orthographicRequired: true,
    isolatedObject: true,
  }),
  template({
    id: 'furniture',
    label: 'Furniture',
    description: 'Furniture pieces shown as a clean, isolated reference.',
    framing:
      'Isolated furniture piece for game set dressing. Preserve design, proportions, construction, '
      + 'materials, colors and wear. Present the complete object with a clear silhouette and readable '
      + 'material breakup under even studio lighting on a plain neutral background. '
      + 'Exclude surrounding room scenery, other furniture and floor context.',
    technicalConstraints: [
      'Clear silhouette and material breakup, even lighting.',
      'Entire piece visible; do not crop legs, tops or ornament.',
    ],
    outputType: 'object_sheet',
    isolatedObject: true,
  }),
  template({
    id: 'decorative_object',
    label: 'Decorative Object',
    description: 'Ornamental objects such as vases, busts, frames and trophies.',
    framing:
      'Isolated decorative object for game set dressing — vase, bust, picture frame, trophy or similar '
      + 'ornament. Preserve form, materials, colors and fine detail. Present the complete object with a '
      + 'clear silhouette under even lighting on a plain neutral background. '
      + 'Exclude shelves, walls and surrounding furniture.',
    technicalConstraints: [
      'Clear silhouette and material breakup, even lighting.',
      'Entire object visible; readable ornamental detail.',
    ],
    outputType: 'object_sheet',
    isolatedObject: true,
  }),
  template({
    id: 'prop',
    label: 'Prop',
    description: 'Small gameplay or set-dressing props.',
    framing:
      'Isolated small gameplay or set-dressing prop. Preserve design, proportions, materials, colors '
      + 'and surface detail. Present the complete object with a production-readable silhouette under even '
      + 'lighting on a plain neutral background. Exclude hands, characters, furniture and environment scenery.',
    technicalConstraints: [
      'Clear silhouette and material breakup, even lighting.',
      'Entire prop visible; do not crop functional parts.',
    ],
    outputType: 'object_sheet',
    isolatedObject: true,
  }),
  template({
    id: 'object_list',
    label: 'Object List',
    description:
      'Multi-object production reference sheet for concept → Image-to-3D (Meshy / Tripo). '
      + 'One image listing several props; each item should be croppable later.',
    framing:
      'Production reference sheet of multiple game props on one image. Arrange each named object as a '
      + 'separate, complete item with a clear silhouette, even studio lighting, and a plain neutral '
      + 'background. Keep objects spatially separated so each can be cropped for Image-to-3D later. '
      + 'Show three-quarter or readable full views; do not merge items into a single pile or scene. '
      + 'Exclude environment scenery, characters, hands, furniture stages and dramatic shadows.',
    technicalConstraints: [
      'Each listed object fully visible with its own clear silhouette.',
      'Even studio lighting, minimal shadows, plain neutral background.',
      'Items separated on the sheet — not a crowded still life or room layout.',
    ],
    outputType: 'concept_art',
    // Must stay false: ISOLATED_CONSTRAINT would contradict a multi-object sheet.
    isolatedObject: false,
    orthographicRequired: false,
    suggestedDefaults: { tileHorizontal: false, tileVertical: false },
  }),
  template({
    id: 'lighting_fixture',
    label: 'Lighting Fixture',
    description: 'Chandeliers, sconces, lamps and other light fixtures.',
    framing:
      'Isolated lighting fixture — chandelier, sconce, lamp or similar. Preserve structure, materials, '
      + 'colors and ornamental detail. Show the fixture unlit so form and materials stay clear under even '
      + 'studio lighting on a plain neutral background. Exclude room lighting bake, walls, ceilings and '
      + 'glowing bloom that hides the silhouette.',
    technicalConstraints: [
      'Fixture shown unlit with clear structure and materials.',
      'Entire fixture visible; no dramatic emission bloom.',
    ],
    outputType: 'object_sheet',
    isolatedObject: true,
  }),
  template({
    id: 'character',
    label: 'Character',
    description: 'Character design reference.',
    framing:
      'Character design reference for game production. Preserve costume, proportions, materials, colors '
      + 'and identifying details. Show a full-body figure in a clear readable pose under even lighting on a '
      + 'plain neutral background. Exclude environment scenery and crowded multi-character compositions.',
    technicalConstraints: ['Full body visible, neutral pose, even lighting.'],
    outputType: 'character_sheet',
    isolatedObject: true,
  }),
  template({
    id: 'weapon',
    label: 'Weapon',
    description: 'Weapon design reference.',
    framing:
      'Weapon design reference for game production. Preserve silhouette, proportions, materials, colors '
      + 'and mechanical or ornamental detail. Present the full weapon side-on under even lighting on a plain '
      + 'neutral background. Exclude hands, characters and environment scenery.',
    technicalConstraints: [
      'Full weapon visible side-on, clear silhouette, even lighting.',
      'Entire weapon visible; do not crop blade tip, stock or hilt.',
    ],
    outputType: 'object_sheet',
    isolatedObject: true,
  }),
  template({
    id: 'model_3d_reference',
    label: '3D Model Reference',
    description:
      'Isolated three-quarter game-prop reference for Image-to-3D (Meshy). Project-editable.',
    framing:
      'Recreate the selected object as a complete, isolated three-dimensional game prop. '
      + 'Preserve its design, proportions, construction, materials, colors and ornamental details. '
      + 'Present the entire object in a three-quarter view against a plain neutral background. '
      + 'Use even lighting, clear silhouettes and minimal shadows. '
      + 'Exclude surrounding architecture, unrelated objects, floor surfaces and environmental scenery. '
      + 'Do not crop any portion of the object.',
    technicalConstraints: [
      'Entire object visible edge-to-edge with clear silhouette.',
      'Even studio lighting, minimal shadows, no dramatic rim light.',
      'Plain neutral background only.',
    ],
    outputType: 'model_reference',
    // Three-quarter presentation is intentional for Meshy — not orthographic.
    orthographicRequired: false,
    isolatedObject: true,
    suggestedDefaults: { tileHorizontal: false, tileVertical: false },
  }),
  template({
    id: 'transparent_clouds',
    label: 'Transparent Clouds',
    description:
      'Cloud shapes only, on a transparent background, with edges that tile so the texture can scroll on a sky sphere.',
    framing:
      'Transparent cloud texture for a scrolling sky sphere. Draw cloud shapes only, with a transparent background and no sky, horizon, ground, buildings or sun. '
      + 'Keep the left and right edges matching, and the top and bottom edges matching, so the texture tiles while it scrolls. '
      + 'Use soft cloud density with clear gaps so the sky behind the clouds stays visible.',
    technicalConstraints: [
      'Cloud shapes only; transparent background.',
      'Tileable left-right and top-bottom for scrolling.',
      'No landscape, buildings, sun disc or opaque plate.',
    ],
    outputType: 'texture',
    tilingRelevant: true,
    suggestedDefaults: { tileHorizontal: true, tileVertical: true },
  }),
  template({
    id: 'sprite',
    label: 'Sprite',
    description: 'Isolated 2D game sprite with clean edges.',
    framing:
      'Isolated 2D game sprite suitable for transparency cut-out. Preserve design, proportions, colors '
      + 'and readable silhouette. Present a single subject with clean edges and consistent lighting direction '
      + 'on a plain neutral background. Exclude busy scenery and soft photographic blur that softens the edge.',
    technicalConstraints: [
      'Clean readable edges suitable for transparency cut-out, consistent lighting direction.',
      'Entire subject visible; high-contrast silhouette against the background.',
    ],
    outputType: 'sprite',
    isolatedObject: true,
  }),
  template({
    id: 'other',
    label: 'Other',
    description: 'General-purpose asset with no category-specific constraints.',
    framing:
      'General-purpose game production asset. Preserve the subject’s design, materials, colors and '
      + 'readable detail. Present a clear, well-lit image suitable for a production pipeline.',
    outputType: 'general',
  }),
]);

/** Dropdown entries derived from PROMPT_TEMPLATES (kept for compatibility). */
export const ASSET_CATEGORIES = Object.freeze(
  PROMPT_TEMPLATES.map((t) => Object.freeze({ id: t.id, label: t.label })),
);

export function getPromptTemplate(id) {
  return PROMPT_TEMPLATES.find((t) => t.id === id) || null;
}

/** Human summary of a template's constraints for UI help text. */
export function summarizeTemplateConstraints(tpl) {
  if (!tpl) return '';
  const bits = [];
  if (tpl.orthographicRequired) bits.push('orthographic view');
  if (tpl.isolatedObject) bits.push('isolated object');
  if (tpl.tilingRelevant) bits.push('tiling-relevant');
  bits.push(...tpl.technicalConstraints);
  return bits.join('; ');
}

/** "x 12%, y 20%, 40% × 30%" style summary of a normalized region. */
export function describeRegionCoords(region) {
  if (!region) return '';
  const pct = (n) => `${Math.round(Number(n || 0) * 100)}%`;
  const box = `x ${pct(region.x)}, y ${pct(region.y)}, ${pct(region.width)} × ${pct(region.height)}`;
  return Array.isArray(region.corners) && region.corners.length === 4
    ? `${box} (4-corner)`
    : box;
}

/**
 * Compose a production-oriented prompt string from a template + metadata.
 * This is template composition — not image vision analysis.
 *
 * `includeTiling` (default true) appends tiling sentences via tilingInstruction.
 * The OpenArt path passes false because composeGenerationPrompt appends tiling
 * from the checkboxes; either way tiling is never duplicated.
 *
 * @returns {{ promptText: string, notes: string[], source: 'template', assetCategory: string, templateId: string }}
 */
export function composeTemplateAssetPrompt({
  assetCategory = 'other',
  templateId = null,
  instruction = '',
  tileHorizontal = false,
  tileVertical = false,
  referenceTitles = [],
  includeTiling = true,
  characterPose = '',
  includeObjects = true,
} = {}) {
  const tpl = getPromptTemplate(templateId || assetCategory) || getPromptTemplate('other');
  const notes = [
    'Composed via prompt template. The image model interprets visual characteristics from any attached reference image — no separate vision analysis.',
  ];

  const parts = [tpl.framing];

  const titles = Array.isArray(referenceTitles)
    ? referenceTitles.map((t) => String(t).trim()).filter(Boolean)
    : [];
  if (titles.length) {
    parts.push(`Source concept: ${titles.join('; ')}.`);
    notes.push(`Included ${titles.length} source title(s) in the prompt.`);
  }

  const body = String(instruction || '').trim();
  if (body) {
    parts.push(body);
  } else if (!tpl.framing.toLowerCase().includes('reference image')) {
    parts.push(`Generate a high-quality ${tpl.label.toLowerCase()} suitable for a game production pipeline.`);
    notes.push('No designer instruction provided; used template default phrasing.');
  }

  if (tpl.orthographicRequired) {
    parts.push(ORTHOGRAPHIC_CONSTRAINT);
    notes.push('Appended orthographic / neutral-lighting constraints.');
  }
  if (tpl.isolatedObject) {
    parts.push(ISOLATED_CONSTRAINT);
    notes.push('Appended isolated-object constraint.');
  }
  for (const c of tpl.technicalConstraints) {
    // Character pose dropdown replaces the generic "neutral pose" constraint.
    if (tpl.id === 'character' && characterPose
      && String(c).toLowerCase().includes('neutral pose')) {
      continue;
    }
    parts.push(c);
  }

  if (tpl.id === 'character') {
    const poseLine = characterPoseInstruction(characterPose);
    if (poseLine) {
      parts.push(poseLine);
      notes.push(`Appended Character pose: ${characterPose}.`);
    }
    parts.push(characterObjectsInstruction(includeObjects !== false));
    notes.push(includeObjects !== false
      ? 'Appended include-objects (weapons / held props).'
      : 'Appended character-only (exclude held objects).');
  }

  let promptText = parts.join(' ').replace(/\s+/g, ' ').trim();

  const tiling = tilingInstruction({ tileHorizontal, tileVertical });
  if (tiling && includeTiling) {
    if (hasTilingLanguage(promptText)) {
      notes.push('Body already contains tiling language; not appended again.');
    } else {
      promptText = `${promptText} ${tiling}`;
      notes.push('Appended tiling technical constraints.');
    }
  } else if (tiling) {
    notes.push('Tiling language is appended from the checkboxes at submit time.');
  } else if (tpl.tilingRelevant) {
    notes.push('Tiling-relevant template without tiling flags.');
  }

  return {
    promptText,
    notes,
    source: 'template',
    assetCategory: tpl.id,
    templateId: tpl.id,
  };
}

/**
 * Region workflow: template prompt for a cropped region attached as the OpenArt
 * --image reference. The crop carries visual detail; this only scaffolds wording.
 */
export function assembleRegionTemplatePrompt({
  templateId = 'other',
  regionDescription = '',
  instruction = '',
  tileHorizontal = false,
  tileVertical = false,
  referenceTitles = [],
  itemTitle = '',
  includeTiling = true,
  characterPose = '',
  includeObjects = true,
} = {}) {
  const region = String(regionDescription || '').trim();
  const title = String(itemTitle || '').trim();
  const userText = String(instruction || '').trim();

  const focus = title
    ? `The attached reference image is a cropped region from "${title}".`
    : 'The attached reference image is a cropped region of the source concept.';
  const tplForDeskew = getPromptTemplate(templateId || 'other');
  const deskewNote = tplForDeskew?.tilingRelevant
    ? 'The crop may be perspective-skewed; straighten and rectify it into a flat orthographic surface texture before other edits.'
    : '';
  const noteBits = [
    region ? `Crop bounds: ${region}.` : '',
    deskewNote,
    userText,
  ].filter(Boolean);
  const combined = [focus, ...noteBits].join(' ');

  const result = composeTemplateAssetPrompt({
    templateId,
    instruction: combined,
    tileHorizontal,
    tileVertical,
    referenceTitles,
    includeTiling,
    characterPose,
    includeObjects,
  });
  result.notes.push(
    'Cropped region is submitted as the image reference; the model interprets its visual characteristics.',
  );
  if (deskewNote) {
    result.notes.push('Asked the model to straighten / deskew skewed flat-surface crops.');
  }
  return result;
}

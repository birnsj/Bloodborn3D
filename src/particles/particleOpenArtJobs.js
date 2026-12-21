/**
 * OpenArt job planner for Visual FX particle art.
 * Pure: builds prompts and one text-to-image job. OpenArt is Emitter or Flipbook, not both.
 */

export const OPENART_PARTICLE_MODE = 'text2image';
export const OPENART_PARTICLE_REFINE_MODE = 'image2image';

export const OPENART_PARTICLE_DEFAULTS = Object.freeze({
  modelId: 'nano-banana-2',
  aspectRatio: '1:1',
  resolution: '1K',
});

/** Default Flipbook sheet matches Engine Content Fire Ball 01: 8×8, 64 frames, 12 fps. */
export const OPENART_FLIPBOOK_SHEET = Object.freeze({
  columns: 8,
  rows: 8,
  frameCount: 64,
  fps: 12,
});

/** Default Emitter stills sheet at 1K: 4×4 random variations of the described sprite. */
export const OPENART_EMITTER_STILLS = Object.freeze({
  columns: 4,
  rows: 4,
  frameCount: 16,
  fps: 0,
});

/** Chaos and Size sliders for the next OpenArt particle generate. Chaos 0–200, Size 0–100. */
export const OPENART_GENERATION_SLIDERS = Object.freeze({
  chaos: 200,
  size: 60,
});

export const OPENART_CHAOS_MAX = 200;

function clampInt(value, min, max, fallback) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** Clamp OpenArt flipbook cols / rows / fps. Frame count defaults to columns × rows. */
export function normalizeOpenArtFlipbookSheet(input = {}) {
  const columns = clampInt(input.columns, 1, 64, OPENART_FLIPBOOK_SHEET.columns);
  const rows = clampInt(input.rows, 1, 64, OPENART_FLIPBOOK_SHEET.rows);
  const fpsRaw = Number(input.fps);
  const fps = Number.isFinite(fpsRaw)
    ? Math.min(120, Math.max(0, fpsRaw))
    : OPENART_FLIPBOOK_SHEET.fps;
  const cells = columns * rows;
  return {
    columns,
    rows,
    frameCount: clampInt(input.frameCount, 1, cells, cells),
    fps,
  };
}

/**
 * Cols / rows / fps are the 1K sheet. A larger image keeps that cell size and adds cells.
 * Used frames stay the 1K cols × rows. Extra cells stay empty. Playback stores at most 64×64.
 */
export function scaleOpenArtFlipbookGrid({
  columns,
  rows,
  fps,
  width,
  height,
  baseWidth,
  baseHeight,
} = {}) {
  const sheet = normalizeOpenArtFlipbookSheet({ columns, rows, fps });
  const outW = Math.round(Number(width));
  const outH = Math.round(Number(height));
  const baseW = Math.round(Number(baseWidth));
  const baseH = Math.round(Number(baseHeight));
  if (!(outW > 0) || !(outH > 0) || !(baseW > 0) || !(baseH > 0)) return sheet;
  const nextColumns = clampInt(Math.round(sheet.columns * outW / baseW), 1, 64, sheet.columns);
  const nextRows = clampInt(Math.round(sheet.rows * outH / baseH), 1, 64, sheet.rows);
  return {
    columns: nextColumns,
    rows: nextRows,
    frameCount: Math.min(sheet.frameCount, nextColumns * nextRows),
    fps: sheet.fps,
  };
}

/**
 * Emitter stills at 1K are 4×4. A larger image keeps that cell size and adds stills.
 * Every cell is used. fps stays 0.
 */
export function scaleOpenArtEmitterStills({
  columns = OPENART_EMITTER_STILLS.columns,
  rows = OPENART_EMITTER_STILLS.rows,
  width,
  height,
  baseWidth,
  baseHeight,
} = {}) {
  const scaled = scaleOpenArtFlipbookGrid({
    columns,
    rows,
    fps: 0,
    width,
    height,
    baseWidth,
    baseHeight,
  });
  return {
    columns: scaled.columns,
    rows: scaled.rows,
    frameCount: scaled.columns * scaled.rows,
    fps: 0,
  };
}

function spriteConstraints(sheet, chaos, size) {
  const width = Number(sheet?.width);
  const height = Number(sheet?.height);
  const cellWidth = Number(sheet?.cellWidth);
  const cellHeight = Number(sheet?.cellHeight);
  const columns = Number(sheet?.columns) || OPENART_EMITTER_STILLS.columns;
  const rows = Number(sheet?.rows) || OPENART_EMITTER_STILLS.rows;
  const frameCount = Number(sheet?.frameCount) || columns * rows;
  const sizeLine = width > 0 && height > 0
    ? `Sheet size ${width}x${height} pixels.${
      cellWidth > 0 && cellHeight > 0 ? ` Each cell ${cellWidth}x${cellHeight} pixels.` : ''
    }`
    : '';
  return [
    'Game particle sprite sheet of still variations.',
    'Fill the page with random versions of the described sprite.',
    'Make a lot of variations. Every cell is a different still of the same sprite, not a frame of an animation.',
    `Exact ${columns}x${rows} grid, ${frameCount} stills, left to right then top to bottom.`,
    'Each cell is one isolated variation, centered, readable at small size.',
    particleOpenArtChaosConstraint('sprite', chaos),
    particleOpenArtSizeConstraint(size),
    'This is not an animation flipbook.',
    sizeLine,
    'Equal cells. Transparent background only.',
    'Draw each sprite alone on empty transparency. Do not paint a checkerboard, grey squares, white squares, black plate, or any transparency grid.',
    'No labels, gutters, text, numbers, scenery, ground, or extra objects.',
  ].filter(Boolean).join(' ');
}

/** Greyscale checkbox language for the OpenArt job. */
export const OPENART_BLACK_AND_WHITE_CONSTRAINT =
  'Greyscale only. White and grey artwork, no colour.';

/** Default keeps the current game-VFX look. Other styles add a prompt sentence. */
export const OPENART_PARTICLE_STYLE_DEFAULT = 'vfx';

export const OPENART_PARTICLE_STYLES = Object.freeze([
  Object.freeze({ id: 'vfx', label: 'Game VFX' }),
  Object.freeze({ id: 'pixel', label: 'Pixel art' }),
  Object.freeze({ id: 'realistic', label: 'Realistic' }),
  Object.freeze({ id: 'painted', label: 'Painted / illustrated' }),
  Object.freeze({ id: 'cartoon', label: 'Cartoon / stylized' }),
]);

const OPENART_STYLE_CONSTRAINTS = Object.freeze({
  pixel: 'Pixel art style. Chunky pixels, hard edges, limited palette, no smooth photographic shading.',
  realistic: 'Realistic style. Natural texture, photographic lighting, no cartoon outlines.',
  painted: 'Painted illustration style. Visible brushwork and illustrated lighting.',
  cartoon: 'Cartoon stylized style. Bold shapes, clean outlines, simplified shading.',
});

/** Keep an unknown Style id on the current game-VFX look. */
export function normalizeOpenArtParticleStyle(style) {
  const id = String(style || OPENART_PARTICLE_STYLE_DEFAULT);
  return OPENART_PARTICLE_STYLES.some((row) => row.id === id)
    ? id
    : OPENART_PARTICLE_STYLE_DEFAULT;
}

/** Style language for the OpenArt particle sheet. Game VFX adds nothing. */
export function particleOpenArtStyleConstraint(style = OPENART_PARTICLE_STYLE_DEFAULT) {
  return OPENART_STYLE_CONSTRAINTS[normalizeOpenArtParticleStyle(style)] || '';
}

/** Clamp OpenArt Chaos to 0–200 and Size to 0–100. Style defaults to Game VFX. */
export function normalizeOpenArtGenerationSliders(input = {}) {
  return {
    chaos: clampInt(input.chaos, 0, OPENART_CHAOS_MAX, OPENART_GENERATION_SLIDERS.chaos),
    size: clampInt(input.size, 0, 100, OPENART_GENERATION_SLIDERS.size),
    style: normalizeOpenArtParticleStyle(input.style),
  };
}

function chaosBand(chaos) {
  const n = normalizeOpenArtGenerationSliders({ chaos }).chaos;
  if (n >= 160) return 'wild';
  if (n >= 120) return 'high';
  if (n >= 80) return 'mid';
  if (n >= 40) return 'low';
  return 'calm';
}

function sizeBand(size) {
  const n = normalizeOpenArtGenerationSliders({ size }).size;
  if (n >= 75) return 'large';
  if (n >= 50) return 'medium';
  if (n >= 25) return 'modest';
  return 'small';
}

/** Drawn size language for the OpenArt particle sheet. */
export function particleOpenArtSizeConstraint(size = OPENART_GENERATION_SLIDERS.size) {
  const band = sizeBand(size);
  if (band === 'large') {
    return 'Draw the effect large in each cell, filling most of the cell with only a thin margin. Keep the same scale in every cell.';
  }
  if (band === 'medium') {
    return 'Draw the effect at a medium size, centered, with a clear margin inside each cell. Keep the same scale in every cell.';
  }
  if (band === 'modest') {
    return 'Draw the effect at a modest size, centered, with more empty margin inside each cell. Keep the same scale in every cell.';
  }
  return 'Draw the effect small in each cell, with a large empty margin around it. Keep the same scale in every cell.';
}

/** Chaos language for an OpenArt Emitter stills sheet or Flipbook. */
export function particleOpenArtChaosConstraint(kind, chaos = OPENART_GENERATION_SLIDERS.chaos) {
  const band = chaosBand(chaos);
  if (kind === 'flipbook') {
    if (band === 'wild') {
      return 'The motion is wild: the shape breaks apart and reforms, pieces leap, and the silhouette changes drastically from frame to frame. Neighboring frames must look obviously different. Do not keep the same outline.';
    }
    if (band === 'high') {
      return 'The motion is chaotic: the shape splits, curls, and snaps, and the silhouette changes sharply. Neighboring frames must look clearly different. Do not copy the previous frame.';
    }
    if (band === 'mid') {
      return 'The motion is lively: the shape flickers and the silhouette changes from frame to frame. Neighboring frames must look different.';
    }
    if (band === 'low') {
      return 'The motion is moderate: neighboring frames differ, but the silhouette stays recognizable.';
    }
    return 'The motion is calm: only a small flicker, and the silhouette stays close from frame to frame.';
  }
  if (band === 'wild') {
    return 'Each still is drastically different from the others: shape, pose, brightness, and silhouette change wildly.';
  }
  if (band === 'high') {
    return 'Each still is clearly different from the others: shape, pose, brightness, and silhouette change sharply.';
  }
  if (band === 'mid') {
    return 'Each still is noticeably different from the others, while staying the same kind of sprite.';
  }
  if (band === 'low') {
    return 'Each still is only a little different from the others.';
  }
  return 'Each still stays close to the others, with only a slight variation.';
}

/** Loop checkbox language for the OpenArt sprite or flipbook job. */
export function particleOpenArtLoopConstraint(kind, looping = true, chaos = OPENART_GENERATION_SLIDERS.chaos) {
  if (kind === 'flipbook') {
    const motion = particleOpenArtChaosConstraint('flipbook', chaos);
    return looping !== false
      ? `Looping animation of one continuous effect, not separate pictures. Same subject and placement in every cell. Each frame continues the previous frame. ${motion} Last frames ease back to the first frame so the cycle loops.`
      : `One-shot animation of one continuous effect, not separate pictures. Same subject and placement in every cell. Each frame continues the previous frame. ${motion} The effect starts, builds to a peak, then fades. Last frame empty.`;
  }
  return looping !== false
    ? 'Continuous spray of this sprite.'
    : 'Single burst of this sprite.';
}

function withLoopConstraint(text, kind, looping, chaos) {
  const line = particleOpenArtLoopConstraint(kind, looping, chaos);
  const body = String(text || '').trim();
  if (!body) return line;
  return body.includes(line) ? body : `${body} ${line}`;
}

function withSliderConstraints(text, kind, chaos, size) {
  const body = String(text || '').trim();
  const lines = [
    kind === 'flipbook' ? '' : particleOpenArtChaosConstraint('sprite', chaos),
    particleOpenArtSizeConstraint(size),
  ].filter(Boolean);
  return lines.reduce((next, line) => (next.includes(line) ? next : `${next} ${line}`.trim()), body);
}

function withBlackAndWhite(text, blackAndWhite) {
  const body = String(text || '').trim();
  if (!blackAndWhite) return body;
  if (!body) return OPENART_BLACK_AND_WHITE_CONSTRAINT;
  return body.includes(OPENART_BLACK_AND_WHITE_CONSTRAINT)
    ? body
    : `${body} ${OPENART_BLACK_AND_WHITE_CONSTRAINT}`;
}

function withStyle(text, style) {
  const line = particleOpenArtStyleConstraint(style);
  const body = String(text || '').trim();
  if (!line) return body;
  if (!body) return line;
  return body.includes(line) ? body : `${body} ${line}`;
}

function nearestMultiple(size, parts) {
  const n = Math.max(1, Math.round(Number(size) || 0));
  const p = Math.max(1, Math.round(Number(parts) || 1));
  const down = Math.floor(n / p) * p;
  const up = down + p;
  if (down < p) return up;
  return (n - down) <= (up - n) ? down : up;
}

/**
 * Sheet size OpenArt should draw for the requested grid.
 * Uses the current output size when it already divides; otherwise the nearest size that does.
 */
export function openArtFlipbookTemplate({
  width,
  height,
  columns,
  rows,
  frameCount,
} = {}) {
  const sheet = normalizeOpenArtFlipbookSheet({ columns, rows, frameCount });
  const outputWidth = Math.max(1, Math.round(Number(width) || 1024));
  const outputHeight = Math.max(1, Math.round(Number(height) || 1024));
  const divides = outputWidth % sheet.columns === 0 && outputHeight % sheet.rows === 0;
  const templateWidth = divides ? outputWidth : nearestMultiple(outputWidth, sheet.columns);
  const templateHeight = divides ? outputHeight : nearestMultiple(outputHeight, sheet.rows);
  return {
    columns: sheet.columns,
    rows: sheet.rows,
    frameCount: sheet.frameCount,
    outputWidth,
    outputHeight,
    width: templateWidth,
    height: templateHeight,
    cellWidth: templateWidth / sheet.columns,
    cellHeight: templateHeight / sheet.rows,
    divides,
  };
}

function flipbookMotionLine(chaos) {
  const band = chaosBand(chaos);
  if (band === 'wild') {
    return 'with wild flicker and a drastically different silhouette in each frame';
  }
  if (band === 'high') {
    return 'with chaotic flicker and a clearly different silhouette in each frame';
  }
  if (band === 'mid') {
    return 'with lively flicker and a visible silhouette change in each frame';
  }
  if (band === 'low') {
    return 'with moderate flicker and a recognizable silhouette in each frame';
  }
  return 'with a calm flicker and a close silhouette from frame to frame';
}

function flipbookConstraints(sheet, chaos, size) {
  const width = Number(sheet?.width);
  const height = Number(sheet?.height);
  const cellWidth = Number(sheet?.cellWidth);
  const cellHeight = Number(sheet?.cellHeight);
  const sizeLine = width > 0 && height > 0
    ? `Sheet size ${width}x${height} pixels.${
      cellWidth > 0 && cellHeight > 0 ? ` Each cell ${cellWidth}x${cellHeight} pixels.` : ''
    }`
    : '';
  return [
    'Game VFX flipbook sprite sheet.',
    'One continuous particle animation of the described effect.',
    `Exact ${sheet.columns}x${sheet.rows} grid, ${sheet.frameCount} frames, left to right then top to bottom.`,
    sheet.frameCount < sheet.columns * sheet.rows
      ? 'Leave unused cells empty and transparent.'
      : '',
    sizeLine,
    `Equal cells, subject centered in each cell. Consecutive frames continue one motion, left to right then top to bottom, ${flipbookMotionLine(chaos)}. Fill every used cell. Do not leave later cells empty, jump to a new unrelated pose, or repeat the same drawing.`,
    'Keep the same placement, colour, and scale in every frame. Each frame must read as a game particle at small size.',
    particleOpenArtSizeConstraint(size),
    'Transparent background only. Draw the effect alone on empty transparency. Do not paint a checkerboard, grey squares, white squares, black plate, or any transparency grid.',
    'No labels, gutters, text, numbers, scenery, ground, or extra objects.',
  ].filter(Boolean).join(' ');
}

/**
 * @param {string} hint
 * @param {'sprite'|'flipbook'} kind
 * @param {{ columns?: number, rows?: number, fps?: number, width?: number, height?: number, cellWidth?: number, cellHeight?: number }} [sheet]
 * @param {boolean} [looping]
 * @param {boolean} [blackAndWhite]
 */
export function buildParticleOpenArtPrompt(
  hint,
  kind,
  sheet,
  looping = true,
  blackAndWhite = false,
  sliders = OPENART_GENERATION_SLIDERS,
) {
  const next = normalizeOpenArtGenerationSliders(sliders);
  // Emitter stills are separate sprites. Spray loop language belongs to playback, not the sheet.
  const subject = withStyle(
    withBlackAndWhite(
      withSliderConstraints(
        kind === 'flipbook' ? withLoopConstraint(hint, kind, looping, next.chaos) : String(hint || '').trim(),
        kind,
        next.chaos,
        next.size,
      ),
      blackAndWhite,
    ),
    next.style,
  );
  const constraints = kind === 'flipbook'
    ? flipbookConstraints({ ...normalizeOpenArtFlipbookSheet(sheet), ...sheet }, next.chaos, next.size)
    : spriteConstraints({
      ...normalizeOpenArtFlipbookSheet({
        ...OPENART_EMITTER_STILLS,
        ...sheet,
        fps: 0,
      }),
      ...sheet,
    }, next.chaos, next.size);
  return subject ? `${subject}\n\n${constraints}` : constraints;
}

/**
 * One OpenArt job: Emitter stills sheet or Flipbook. Both checked is refused.
 * @returns {{ error: string|null, jobs: object[] }}
 */
export function planParticleOpenArtJobs({
  hint = '',
  includeEmitters = true,
  includeFlipbooks = false,
  emitterLoop = true,
  flipbookLoop = true,
  blackAndWhite = false,
  modelId = OPENART_PARTICLE_DEFAULTS.modelId,
  aspectRatio = OPENART_PARTICLE_DEFAULTS.aspectRatio,
  resolution = OPENART_PARTICLE_DEFAULTS.resolution,
  flipbookColumns = OPENART_FLIPBOOK_SHEET.columns,
  flipbookRows = OPENART_FLIPBOOK_SHEET.rows,
  flipbookFps = OPENART_FLIPBOOK_SHEET.fps,
  flipbookSheetWidth,
  flipbookSheetHeight,
  flipbookBaseWidth,
  flipbookBaseHeight,
  chaos = OPENART_GENERATION_SLIDERS.chaos,
  size = OPENART_GENERATION_SLIDERS.size,
  style = OPENART_PARTICLE_STYLE_DEFAULT,
} = {}) {
  const promptHint = String(hint || '').trim();
  if (!promptHint) {
    return { error: 'Enter a hint for OpenArt.', jobs: [] };
  }
  if (!includeEmitters && !includeFlipbooks) {
    return { error: 'Check Emitter or Flipbook.', jobs: [] };
  }
  if (includeEmitters && includeFlipbooks) {
    return { error: 'Choose Emitter or Flipbook.', jobs: [] };
  }

  const settings = {
    mode: OPENART_PARTICLE_MODE,
    modelId: String(modelId || OPENART_PARTICLE_DEFAULTS.modelId),
    aspectRatio: String(aspectRatio || OPENART_PARTICLE_DEFAULTS.aspectRatio),
    resolution: String(resolution || OPENART_PARTICLE_DEFAULTS.resolution),
  };
  const sliders = normalizeOpenArtGenerationSliders({ chaos, size, style });

  const jobs = [];
  if (includeEmitters) {
    const sheet = scaleOpenArtEmitterStills({
      width: flipbookSheetWidth,
      height: flipbookSheetHeight,
      baseWidth: flipbookBaseWidth,
      baseHeight: flipbookBaseHeight,
    });
    const template = (Number(flipbookSheetWidth) > 0 && Number(flipbookSheetHeight) > 0)
      ? openArtFlipbookTemplate({
        width: flipbookSheetWidth,
        height: flipbookSheetHeight,
        columns: sheet.columns,
        rows: sheet.rows,
        frameCount: sheet.frameCount,
      })
      : null;
    jobs.push({
      kind: 'sprite',
      prompt: buildParticleOpenArtPrompt(
        promptHint,
        'sprite',
        template ? { ...sheet, ...template } : sheet,
        emitterLoop,
        blackAndWhite,
        sliders,
      ),
      columns: sheet.columns,
      rows: sheet.rows,
      frameCount: sheet.frameCount,
      fps: 0,
      ...(template ? {
        sheetWidth: template.width,
        sheetHeight: template.height,
        cellWidth: template.cellWidth,
        cellHeight: template.cellHeight,
      } : {}),
      ...settings,
    });
  }
  if (includeFlipbooks) {
    const sheet = scaleOpenArtFlipbookGrid({
      columns: flipbookColumns,
      rows: flipbookRows,
      fps: flipbookFps,
      width: flipbookSheetWidth,
      height: flipbookSheetHeight,
      baseWidth: flipbookBaseWidth,
      baseHeight: flipbookBaseHeight,
    });
    const template = (Number(flipbookSheetWidth) > 0 && Number(flipbookSheetHeight) > 0)
      ? openArtFlipbookTemplate({
        width: flipbookSheetWidth,
        height: flipbookSheetHeight,
        columns: sheet.columns,
        rows: sheet.rows,
        frameCount: sheet.frameCount,
      })
      : null;
    jobs.push({
      kind: 'flipbook',
      prompt: buildParticleOpenArtPrompt(
        promptHint,
        'flipbook',
        template ? { ...sheet, ...template } : sheet,
        flipbookLoop,
        blackAndWhite,
        sliders,
      ),
      columns: sheet.columns,
      rows: sheet.rows,
      frameCount: sheet.frameCount,
      fps: sheet.fps,
      ...(template ? {
        sheetWidth: template.width,
        sheetHeight: template.height,
        cellWidth: template.cellWidth,
        cellHeight: template.cellHeight,
      } : {}),
      ...settings,
    });
  }
  return { error: null, jobs };
}

/** Image-to-image refine of the current OpenArt particle sheet. */
export function buildParticleOpenArtRefinePrompt(
  refinePrompt,
  kind,
  sheet,
  looping = true,
  blackAndWhite = false,
  sliders = OPENART_GENERATION_SLIDERS,
) {
  const change = String(refinePrompt || '').trim();
  const next = normalizeOpenArtGenerationSliders(sliders);
  const subject = withStyle(
    withBlackAndWhite(
      withSliderConstraints(
        kind === 'flipbook' ? withLoopConstraint(change, kind, looping, next.chaos) : change,
        kind,
        next.chaos,
        next.size,
      ),
      blackAndWhite,
    ),
    next.style,
  );
  const constraints = kind === 'flipbook'
    ? flipbookConstraints({ ...normalizeOpenArtFlipbookSheet(sheet), ...sheet }, next.chaos, next.size)
    : spriteConstraints({
      ...normalizeOpenArtFlipbookSheet({
        ...OPENART_EMITTER_STILLS,
        ...sheet,
        fps: 0,
      }),
      ...sheet,
    }, next.chaos, next.size);
  return [
    'Refine the attached particle sprite sheet. Keep the same subject, grid, cell count, and layout.',
    subject,
    constraints,
  ].filter(Boolean).join('\n\n');
}

/**
 * One image-to-image job that edits the current OpenArt sheet.
 * @returns {{ error: string|null, jobs: object[] }}
 */
export function planParticleOpenArtRefine({
  refinePrompt = '',
  kind = 'flipbook',
  looping = true,
  blackAndWhite = false,
  modelId = OPENART_PARTICLE_DEFAULTS.modelId,
  aspectRatio = OPENART_PARTICLE_DEFAULTS.aspectRatio,
  resolution = OPENART_PARTICLE_DEFAULTS.resolution,
  columns,
  rows,
  fps,
  frameCount,
  sheetWidth,
  sheetHeight,
  chaos = OPENART_GENERATION_SLIDERS.chaos,
  size = OPENART_GENERATION_SLIDERS.size,
  style = OPENART_PARTICLE_STYLE_DEFAULT,
} = {}) {
  const change = String(refinePrompt || '').trim();
  if (!change) return { error: 'Enter a refine prompt for OpenArt.', jobs: [] };
  const flipbook = kind === 'flipbook';
  const sliders = normalizeOpenArtGenerationSliders({ chaos, size, style });
  const sheet = flipbook
    ? normalizeOpenArtFlipbookSheet({ columns, rows, fps, frameCount })
    : normalizeOpenArtFlipbookSheet({
      ...OPENART_EMITTER_STILLS,
      columns: columns || OPENART_EMITTER_STILLS.columns,
      rows: rows || OPENART_EMITTER_STILLS.rows,
      frameCount,
      fps: 0,
    });
  const template = (Number(sheetWidth) > 0 && Number(sheetHeight) > 0)
    ? openArtFlipbookTemplate({
      width: sheetWidth,
      height: sheetHeight,
      columns: sheet.columns,
      rows: sheet.rows,
      frameCount: sheet.frameCount,
    })
    : null;
  return {
    error: null,
    jobs: [{
      kind: flipbook ? 'flipbook' : 'sprite',
      prompt: buildParticleOpenArtRefinePrompt(
        change,
        flipbook ? 'flipbook' : 'sprite',
        template ? { ...sheet, ...template } : sheet,
        looping,
        blackAndWhite,
        sliders,
      ),
      columns: sheet.columns,
      rows: sheet.rows,
      frameCount: sheet.frameCount,
      fps: flipbook ? sheet.fps : 0,
      ...(template ? {
        sheetWidth: template.width,
        sheetHeight: template.height,
        cellWidth: template.cellWidth,
        cellHeight: template.cellHeight,
      } : {}),
      mode: OPENART_PARTICLE_REFINE_MODE,
      modelId: String(modelId || OPENART_PARTICLE_DEFAULTS.modelId),
      aspectRatio: String(aspectRatio || OPENART_PARTICLE_DEFAULTS.aspectRatio),
      resolution: String(resolution || OPENART_PARTICLE_DEFAULTS.resolution),
    }],
  };
}

/**
 * A 2K/4K request scales the 1K grid and keeps the used frame count.
 * If OpenArt returns a 1K picture anyway, play the 1K used grid so each
 * frame is a whole cell instead of a quarter of one.
 */
export function playbackOpenArtSheetForImage(sheet, imageWidth, imageHeight) {
  const next = normalizeOpenArtFlipbookSheet(sheet);
  const width = Math.round(Number(imageWidth));
  const height = Math.round(Number(imageHeight));
  if (!(width > 0) || !(height > 0)) return next;
  if (next.frameCount >= next.columns * next.rows) return next;
  let usedColumns = next.columns;
  let usedRows = next.rows;
  while (
    usedColumns % 2 === 0
    && usedRows % 2 === 0
    && (usedColumns / 2) * (usedRows / 2) >= next.frameCount
  ) {
    usedColumns /= 2;
    usedRows /= 2;
  }
  if (usedColumns === next.columns && usedRows === next.rows) return next;
  if (width % usedColumns !== 0 || height % usedRows !== 0) return next;
  const recordedCell = width / next.columns;
  const oneKCell = 1024 / usedColumns;
  if (!(recordedCell + 0.01 < oneKCell)) return next;
  return {
    columns: usedColumns,
    rows: usedRows,
    frameCount: next.frameCount,
    fps: next.fps,
  };
}

/**
 * Picture size must divide evenly by the requested grid.
 * Defaults match the 8×8 Fire Ball sheet.
 */
export function isUsableOpenArtFlipbookSheet(width, height, columns = 8, rows = 8) {
  const w = Number(width);
  const h = Number(height);
  const cols = clampInt(columns, 1, 64, 8);
  const rowCount = clampInt(rows, 1, 64, 8);
  if (!Number.isFinite(w) || !Number.isFinite(h)) return false;
  if (w < cols || h < rowCount) return false;
  return w % cols === 0 && h % rowCount === 0;
}

/**
 * Read PNG or JPEG pixel size from image bytes. Returns null when unknown.
 * @param {Uint8Array|ArrayBuffer} bytes
 */
export function readImageDimensions(bytes) {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (buf.length >= 24
    && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
    && buf[12] === 0x49 && buf[13] === 0x48 && buf[14] === 0x44 && buf[15] === 0x52) {
    const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) break;
      const marker = buf[i + 1];
      const len = (buf[i + 2] << 8) + buf[i + 3];
      if (marker >= 0xc0 && marker <= 0xc3) {
        return {
          height: (buf[i + 5] << 8) + buf[i + 6],
          width: (buf[i + 7] << 8) + buf[i + 8],
        };
      }
      if (len < 2) break;
      i += 2 + len;
    }
  }
  return null;
}

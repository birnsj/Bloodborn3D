/**
 * Compact SVG schematics for Encyclopedia Metrics entries.
 * Keys match EncyclopediaEntry.diagram.
 */

function DiagramFrame({ title, children, viewBox = '0 0 320 220' }) {
  return (
    <figure className="bb-encyclopedia-diagram">
      <svg
        className="bb-encyclopedia-diagram__svg"
        viewBox={viewBox}
        role="img"
        aria-label={title}
      >
        <title>{title}</title>
        {children}
      </svg>
      <figcaption className="bb-encyclopedia-diagram__caption">{title}</figcaption>
    </figure>
  );
}

/** Side view: floor, wall module, ceiling, door, eye, character heights. */
export function BuildingSetDiagram() {
  // Scale: 1 m = 40 px. Floor top at y=180; wall rises 120 px (3 m).
  const floorTop = 180;
  const wallH = 120;
  const wallTop = floorTop - wallH;
  const doorH = 88; // 2.2 m
  const eyeY = floorTop - 64; // 1.6 m
  const body17Y = floorTop - 68; // 1.7 m
  const body175Y = floorTop - 70; // 1.75 m
  const wallX = 70;
  const wallW = 8; // ~0.2 m visual
  const roomW = 140;

  return (
    <DiagramFrame title="Building set (side view)">
      {/* Floor slab */}
      <rect x={wallX} y={floorTop} width={roomW} height={8} fill="currentColor" opacity="0.35" />
      {/* Ceiling slab */}
      <rect x={wallX} y={wallTop - 8} width={roomW} height={8} fill="currentColor" opacity="0.35" />
      {/* Wall */}
      <rect x={wallX} y={wallTop} width={wallW} height={wallH} fill="currentColor" opacity="0.55" />
      {/* Door opening cut (lighter gap) */}
      <rect
        x={wallX}
        y={floorTop - doorH}
        width={wallW}
        height={doorH}
        fill="var(--bb-bg-panel, #1a1f28)"
        opacity="0.95"
      />
      <rect
        x={wallX}
        y={floorTop - doorH}
        width={wallW}
        height={doorH}
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
        strokeDasharray="3 2"
        opacity="0.7"
      />

      {/* Height dimension: wall module */}
      <line x1={40} y1={floorTop} x2={40} y2={wallTop} stroke="currentColor" strokeWidth="1" />
      <line x1={36} y1={floorTop} x2={44} y2={floorTop} stroke="currentColor" strokeWidth="1" />
      <line x1={36} y1={wallTop} x2={44} y2={wallTop} stroke="currentColor" strokeWidth="1" />
      <text x={28} y={(floorTop + wallTop) / 2} fill="currentColor" fontSize="9" textAnchor="end" dominantBaseline="middle">
        3 m
      </text>
      <text x={28} y={(floorTop + wallTop) / 2 + 11} fill="currentColor" fontSize="7" textAnchor="end" opacity="0.75">
        300 eu
      </text>

      {/* Door height */}
      <line x1={92} y1={floorTop} x2={92} y2={floorTop - doorH} stroke="currentColor" strokeWidth="1" opacity="0.85" />
      <line x1={88} y1={floorTop} x2={96} y2={floorTop} stroke="currentColor" strokeWidth="1" opacity="0.85" />
      <line x1={88} y1={floorTop - doorH} x2={96} y2={floorTop - doorH} stroke="currentColor" strokeWidth="1" opacity="0.85" />
      <text x={100} y={floorTop - doorH / 2} fill="currentColor" fontSize="8" dominantBaseline="middle">
        door 2.2 m
      </text>

      {/* Character stick + marks */}
      <line x1={150} y1={floorTop} x2={150} y2={body175Y} stroke="currentColor" strokeWidth="1.5" />
      <circle cx={150} cy={body175Y - 4} r={4} fill="none" stroke="currentColor" strokeWidth="1.2" />
      {/* Eye */}
      <line x1={150} y1={eyeY} x2={168} y2={eyeY} stroke="currentColor" strokeWidth="1" />
      <circle cx={150} cy={eyeY} r={2} fill="currentColor" />
      <text x={172} y={eyeY} fill="currentColor" fontSize="8" dominantBaseline="middle">
        eye 1.6 m
      </text>
      {/* Body heights */}
      <line x1={150} y1={body17Y} x2={168} y2={body17Y} stroke="currentColor" strokeWidth="1" opacity="0.75" />
      <text x={172} y={body17Y} fill="currentColor" fontSize="7.5" dominantBaseline="middle" opacity="0.85">
        Teenager 1.65 m
      </text>
      <line x1={150} y1={body175Y} x2={168} y2={body175Y} stroke="currentColor" strokeWidth="1" opacity="0.75" />
      <text x={172} y={body175Y - 10} fill="currentColor" fontSize="7.5" dominantBaseline="middle" opacity="0.85">
        Adult 1.75 m
      </text>

      {/* Floor / ceiling labels */}
      <text x={wallX + roomW / 2} y={floorTop + 18} fill="currentColor" fontSize="8" textAnchor="middle" opacity="0.8">
        floor 0.2 m thick
      </text>
      <text x={wallX + roomW / 2} y={wallTop - 14} fill="currentColor" fontSize="8" textAnchor="middle" opacity="0.8">
        ceiling @ 3 m
      </text>
      <text x={wallX - 4} y={wallTop + 14} fill="currentColor" fontSize="7" textAnchor="end" opacity="0.7">
        wall
      </text>
    </DiagramFrame>
  );
}

/** Four grid cells = 1 m = 1 UV tile; wall module = 3 tiles. */
export function TextureTileDiagram() {
  const cell = 28;
  const originX = 36;
  const originY = 40;
  const tiles = 3;

  return (
    <DiagramFrame title="Texture tile vs grid" viewBox="0 0 320 270">
      {/* Wall face: 3 stacked UV tiles */}
      {[0, 1, 2].map((i) => {
        const y = originY + i * cell * 2;
        return (
          <g key={`tile-${i}`}>
            <rect
              x={originX}
              y={y}
              width={cell * 4}
              height={cell * 2}
              fill="currentColor"
              opacity={i % 2 === 0 ? 0.18 : 0.28}
              stroke="currentColor"
              strokeWidth="1.2"
            />
            <text
              x={originX + cell * 2}
              y={y + cell}
              fill="currentColor"
              fontSize="9"
              textAnchor="middle"
              dominantBaseline="middle"
            >
              {`UV ${tiles - i}`}
            </text>
          </g>
        );
      })}

      {/* One meter / four cells callout under bottom tile */}
      <g>
        {[0, 1, 2, 3].map((i) => (
          <rect
            key={`cell-${i}`}
            x={originX + i * cell}
            y={originY + tiles * cell * 2 + 8}
            width={cell}
            height={cell}
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            opacity="0.85"
          />
        ))}
        <text
          x={originX + cell * 2}
          y={originY + tiles * cell * 2 + 8 + cell + 14}
          fill="currentColor"
          fontSize="8"
          textAnchor="middle"
        >
          4 × 25 eu = 1 m = 1 UV tile
        </text>
      </g>

      {/* Labels */}
      <text x={originX + cell * 4 + 12} y={originY + cell} fill="currentColor" fontSize="8" dominantBaseline="middle">
        1 m / 2048²
      </text>
      <text x={originX + cell * 4 + 12} y={originY + cell * 3} fill="currentColor" fontSize="8" dominantBaseline="middle">
        wall = 3 tiles
      </text>
      <text x={originX + cell * 4 + 12} y={originY + cell * 5} fill="currentColor" fontSize="8" dominantBaseline="middle">
        (300 eu / 3 m)
      </text>
    </DiagramFrame>
  );
}

function PixelGrid({ x, y, width, height = width, divisions, divisionsY, opacity = 0.85 }) {
  const cols = divisions;
  const rows = divisionsY ?? Math.max(1, Math.round(divisions * (height / width)));
  const stepX = width / cols;
  const stepY = height / rows;
  const lines = [];
  for (let i = 0; i <= cols; i += 1) {
    lines.push(
      <line key={`v-${i}`} x1={x + i * stepX} y1={y} x2={x + i * stepX} y2={y + height} stroke="currentColor" strokeWidth="0.7" opacity={opacity} />,
    );
  }
  for (let i = 0; i <= rows; i += 1) {
    lines.push(
      <line key={`h-${i}`} x1={x} y1={y + i * stepY} x2={x + width} y2={y + i * stepY} stroke="currentColor" strokeWidth="0.7" opacity={opacity} />,
    );
  }
  return <g>{lines}</g>;
}

/** Same 1 m tile at 2048 and 1024, then one 2048 map stretched across a 3 m wall. */
export function TexelDensityDiagram() {
  const tile = 48;
  const wallH = tile * 3;
  const top = 28;
  const cols = [28, 128, 228];
  const tileLabelY = top + tile + 26;
  const wallLabelY = top + wallH + 14;

  return (
    <DiagramFrame title="Texel density" viewBox="0 0 340 234">
      <text x={170} y={16} fill="currentColor" fontSize="8" textAnchor="middle" opacity="0.8">
        Density = map pixels ÷ meters covered
      </text>

      {[
        { x: cols[0], divisions: 8, size: '2048² on 1 m', density: '~2048 px/m', note: 'target' },
        { x: cols[1], divisions: 4, size: '1024² on 1 m', density: '~1024 px/m', note: 'half density' },
      ].map((item) => (
        <g key={item.size}>
          <rect x={item.x} y={top} width={tile} height={tile} fill="currentColor" opacity="0.16" stroke="currentColor" strokeWidth="1.2" />
          <PixelGrid x={item.x} y={top} width={tile} divisions={item.divisions} />
          <text x={item.x + tile / 2} y={top + tile + 12} fill="currentColor" fontSize="7" textAnchor="middle" opacity="0.75">
            1 m
          </text>
          <text x={item.x + tile / 2} y={tileLabelY} fill="currentColor" fontSize="8" textAnchor="middle">
            {item.size}
          </text>
          <text x={item.x + tile / 2} y={tileLabelY + 12} fill="currentColor" fontSize="8" textAnchor="middle">
            {item.density}
          </text>
          <text x={item.x + tile / 2} y={tileLabelY + 24} fill="currentColor" fontSize="7" textAnchor="middle" opacity="0.75">
            {item.note}
          </text>
        </g>
      ))}

      <g>
        <rect x={cols[2]} y={top} width={tile} height={wallH} fill="currentColor" opacity="0.12" stroke="currentColor" strokeWidth="1.2" />
        {/* Same 8×8 schematic map as the 2048 tile, stretched so each texel covers 3× the height. */}
        <PixelGrid x={cols[2]} y={top} width={tile} height={wallH} divisions={8} divisionsY={8} opacity="0.75" />
        {[1, 2].map((band) => (
          <line
            key={`meter-${band}`}
            x1={cols[2]}
            y1={top + tile * band}
            x2={cols[2] + tile}
            y2={top + tile * band}
            stroke="currentColor"
            strokeWidth="1.1"
            strokeDasharray="3 2"
            opacity="0.9"
          />
        ))}
        <line x1={cols[2] + tile + 8} y1={top} x2={cols[2] + tile + 8} y2={top + wallH} stroke="currentColor" strokeWidth="1" opacity="0.8" />
        <line x1={cols[2] + tile + 5} y1={top} x2={cols[2] + tile + 11} y2={top} stroke="currentColor" strokeWidth="1" opacity="0.8" />
        <line x1={cols[2] + tile + 5} y1={top + wallH} x2={cols[2] + tile + 11} y2={top + wallH} stroke="currentColor" strokeWidth="1" opacity="0.8" />
        <text x={cols[2] + tile + 14} y={top + wallH / 2} fill="currentColor" fontSize="8" dominantBaseline="middle">
          3 m
        </text>
        <text x={cols[2] + tile / 2} y={wallLabelY} fill="currentColor" fontSize="8" textAnchor="middle">
          2048² across 3 m
        </text>
        <text x={cols[2] + tile / 2} y={wallLabelY + 12} fill="currentColor" fontSize="8" textAnchor="middle">
          ~683 px/m
        </text>
        <text x={cols[2] + tile / 2} y={wallLabelY + 24} fill="currentColor" fontSize="7" textAnchor="middle" opacity="0.75">
          stretched, too low
        </text>
      </g>

      <text x={170} y={228} fill="currentColor" fontSize="8" textAnchor="middle" opacity="0.85">
        Keep one map on one 1 m tile. Tile a 3 m wall instead of stretching.
      </text>
    </DiagramFrame>
  );
}

/** Stable wrapper so the dialog does not resolve components during render. */
export function EncyclopediaDiagram({ diagramId }) {
  if (diagramId === 'building-set') return <BuildingSetDiagram />;
  if (diagramId === 'texture-tile') return <TextureTileDiagram />;
  if (diagramId === 'texel-density') return <TexelDensityDiagram />;
  return null;
}

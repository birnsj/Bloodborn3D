/** Level viewport Show menu help — kept out of helpContent.js (line budget). */
export const VIEWPORT_SHOW_HELP = {
  'viewport.show': {
    title: 'Show',
    body: 'Show list for this display. Each window lists only the flags it uses. Level panes toggle Lights, Player Start, Characters, Particles, Environment handles, Folders, Subtract fill, Subtract edges, Collision, Selection bounds, Grid, Grid snap, Game View, Fog, Flare, Post Processing, and Measuring. Grid snap starts on. Preview and stage windows list their own overlay flags plus Grid snap and Measuring.',
    tips: 'Unavailable Level Flare and Post Processing rows stay off the menu. Last choices are remembered, including Measuring. Game View (G) hides the helpers checked in Edit → Settings → Game View. Selection bounds stay in Game View. Collision draws the same static Rapier shapes Play uses: walls, floors, stairs, and collidable props. A static mesh also needs Details → Show collision helper. Subtract cutters have no collider. No Navigation row until a nav mesh exists.',
  },
};

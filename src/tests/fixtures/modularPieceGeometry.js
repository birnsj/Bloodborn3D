/** A valid off-origin convex brush: a square pyramid 160 x 128 x 128 editor units. */
export const PYRAMID = {
  vertices: [
    { id: 'v0', p: [100, 10, 100] },
    { id: 'v1', p: [260, 10, 100] },
    { id: 'v2', p: [260, 10, 228] },
    { id: 'v3', p: [100, 10, 228] },
    { id: 'v4', p: [180, 138, 164] },
  ],
  faces: [
    { id: 'f0', loop: ['v0', 'v1', 'v2', 'v3'] },
    { id: 'f1', loop: ['v0', 'v4', 'v1'] },
    { id: 'f2', loop: ['v1', 'v4', 'v2'] },
    { id: 'f3', loop: ['v2', 'v4', 'v3'] },
    { id: 'f4', loop: ['v3', 'v4', 'v0'] },
  ],
};

// Where things are on the stage, in metres: x right, y up from the floor, z towards you. Shared by the rules and the picture.
// Holes: knee height, arm's length and overhead, near and wide. All of them are within a lean or a small step of the middle.
export const HOLES = [[-0.58, 0.64], [0.58, 0.64], [-1.06, 0.8], [1.06, 0.8], [-0.56, 1.14], [0.56, 1.14], [-1.05, 1.3], [1.05, 1.3], [-0.48, 1.82], [0.48, 1.82], [-0.97, 1.86], [0.97, 1.86]];
export const KINGS = [[0, 2.3], [-0.82, 1.78], [0.82, 1.78]];      // where the king may appear
export const PIT_Z = -1.24, OUT_Z = -0.42;      // depth of a mole that is down in its hole, and of one that is all the way out

// HOW BIG THINGS ARE. `m` is the size in metres (the longest side; small things are drawn a bit bigger than
// life so you can tap them). `b` is where the thing sits inside its 256 x 256 picture: left, top, width, height.
// `foot` is the part that touches the ground, so its shadow falls in the right place.
export interface Goods { m: number; b: [number, number, number, number]; foot: [number, number] }
export const GOODS: Record<string, Goods> = {
  camera: { m: 0.55, b: [20, 39, 216, 180], foot: [0.12, 0.92] },
  coin: { m: 0.46, b: [37, 22, 185, 212], foot: [0.25, 0.75] },
  comic: { m: 0.55, b: [36, 23, 191, 208], foot: [0.21, 0.51] },
  console: { m: 0.6, b: [16, 49, 224, 165], foot: [0.37, 0.58] },
  cricketbat: { m: 1.05, b: [56, 19, 136, 218], foot: [0.03, 0.39] },
  crown: { m: 0.58, b: [26, 22, 205, 212], foot: [0.11, 0.89] },
  duck: { m: 0.5, b: [47, 37, 168, 182], foot: [0.1, 0.83] },
  flowerpot: { m: 0.64, b: [48, 16, 167, 223], foot: [0.21, 0.73] },
  football: { m: 0.5, b: [22, 23, 212, 210], foot: [0.25, 0.75] },
  fossil: { m: 0.66, b: [26, 32, 202, 190], foot: [0.27, 0.88] },
  guitar: { m: 1.2, b: [88, 7, 80, 242], foot: [0.06, 0.91] },
  lamp: { m: 0.74, b: [43, 19, 189, 219], foot: [0.15, 0.99] },
  mug: { m: 0.48, b: [39, 39, 197, 183], foot: [0.09, 0.64] },
  necklace: { m: 0.54, b: [20, 35, 216, 186], foot: [0.27, 0.71] },
  newspapers: { m: 0.54, b: [26, 34, 203, 188], foot: [0.46, 0.78] },
  painting: { m: 0.8, b: [22, 18, 216, 219], foot: [0.0, 0.59] },
  pocketwatch: { m: 0.52, b: [18, 22, 225, 219], foot: [0.64, 0.84] },
  radio: { m: 0.62, b: [22, 31, 213, 202], foot: [0.23, 0.45] },
  ring: { m: 0.46, b: [50, 24, 156, 207], foot: [0.08, 0.54] },
  sneakers: { m: 0.6, b: [13, 39, 233, 177], foot: [0.27, 0.8] },
  socks: { m: 0.64, b: [19, 35, 222, 192], foot: [0.37, 0.62] },
  sword: { m: 0.84, b: [14, 79, 227, 114], foot: [0.18, 0.44] },
  teaset: { m: 0.64, b: [12, 22, 235, 214], foot: [0.5, 0.97] },
  telescope: { m: 0.88, b: [22, 25, 211, 209], foot: [0.26, 0.79] },
  typewriter: { m: 0.64, b: [16, 34, 227, 197], foot: [0.36, 0.66] },
  vase: { m: 0.76, b: [51, 21, 154, 217], foot: [0.22, 0.77] },
  vinyl: { m: 0.6, b: [18, 32, 222, 183], foot: [0.31, 0.5] },
  watch: { m: 0.5, b: [51, 25, 161, 206], foot: [0.26, 0.76] },
};

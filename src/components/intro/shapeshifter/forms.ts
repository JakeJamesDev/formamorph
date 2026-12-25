type G = CanvasRenderingContext2D;

const shape = (g: G, points: [number, number][], round = 10) => {
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  g.closePath();
  g.lineJoin = 'round';
  g.lineWidth = round;
  g.fill();
  g.stroke();
};
const oval = (g: G, x: number, y: number, rx: number, ry: number) => {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
};
const limb = (g: G, width: number, path: string) => {
  g.lineWidth = width;
  g.lineCap = g.lineJoin = 'round';
  g.stroke(new Path2D(path));
};

/** The silhouettes the body takes. Each stands on y = 115 and is about 230 high. */
export const FORMS = {
  castle: (g: G) => {
    shape(g, [[-88, 30], [88, 30], [88, 110], [-88, 110]]);
    shape(g, [[-34, -30], [34, -30], [34, 60], [-34, 60]]);
    shape(g, [[-44, -30], [0, -110], [44, -30]]);
    for (const side of [-1, 1]) {
      shape(g, [[side * 62, 0], [side * 104, 0], [side * 104, 110], [side * 62, 110]]);
      shape(g, [[side * 54, 2], [side * 83, -58], [side * 112, 2]]);
    }
    // The gate.
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.arc(0, 82, 21, Math.PI, 0);
    g.lineTo(21, 130);
    g.lineTo(-21, 130);
    g.fill();
  },
  fox: (g: G) => {
    // It sits side on and looks at the player, with its tail around behind.
    g.fill(new Path2D('M -40 115 C -62 108 -56 40 -36 -20 L 28 -20 C 58 24 72 82 50 115 Z'));
    oval(g, 22, 82, 44, 33);
    g.fill(new Path2D('M 40 112 C 96 122 128 84 116 30 C 112 8 104 -8 92 -22 C 90 14 74 26 62 44 C 52 62 48 84 40 112 Z'));
    g.fill(new Path2D('M -74 -58 C -66 -84 -34 -92 -8 -92 C 18 -92 50 -84 58 -58 C 56 -32 24 -8 -8 10 C -40 -8 -72 -32 -74 -58 Z'));
    shape(g, [[-66, -64], [-60, -122], [-22, -84]], 8);
    shape(g, [[50, -64], [44, -122], [6, -84]], 8);
  },
  hero: (g: G) => {
    oval(g, -4, -72, 25, 27);
    g.fill(new Path2D('M -34 -40 C -20 -50 12 -50 26 -40 L 24 34 L -28 34 Z'));
    limb(g, 24, 'M -16 30 L -30 104 M 12 30 L 32 104');
    limb(g, 18, 'M -30 106 L -42 106 M 32 106 L 44 106');
    limb(g, 19, 'M 20 -34 L 54 -56');
    limb(g, 19, 'M -28 -34 L -48 -4 L -32 14');
    // The cape blows out behind.
    g.fill(new Path2D('M -30 -44 C -62 -20 -92 30 -112 74 C -92 72 -78 82 -64 92 C -50 66 -34 48 -20 30 Z'));
    // The sword.
    limb(g, 11, 'M 54 -56 L 88 -122');
    limb(g, 9, 'M 46 -78 L 76 -62');
  },
};
export type FormName = keyof typeof FORMS;
/** The top of the hero's head, above its middle. */
export const HERO_TOP = 99;

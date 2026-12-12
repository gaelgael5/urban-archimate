/**
 * Aligner et distribuer les blocs d'une sélection : les calculs seuls,
 * sans diagramme.
 */

import { describe, it, expect } from 'vitest';

import { alignmentDeltas, distributionDeltas } from '../../src/editor/align.ts';

/** A (100, 100, 150 × 60), B (300, 180, 100 × 40), C (500, 60, 200 × 80). */
const A = { x: 100, y: 100, width: 150, height: 60 };
const B = { x: 300, y: 180, width: 100, height: 40 };
const C = { x: 500, y: 60, width: 200, height: 80 };

const moved = (boxes, deltas) => boxes.map((box, index) => ({
  ...box, x: box.x + deltas[ index ].x, y: box.y + deltas[ index ].y
}));

describe('aligner', () => {

  it('à gauche : sur le bord gauche le plus à gauche ; seuls les x changent', () => {
    const after = moved([ A, B, C ], alignmentDeltas([ A, B, C ], 'left'));

    expect(after.map((box) => box.x)).toEqual([ 100, 100, 100 ]);
    expect(after.map((box) => box.y)).toEqual([ 100, 180, 60 ]);
  });

  it('à droite : sur le bord droit le plus à droite', () => {
    const after = moved([ A, B, C ], alignmentDeltas([ A, B, C ], 'right'));

    expect(after.map((box) => box.x + box.width)).toEqual([ 700, 700, 700 ]);
  });

  it('centrer : sur le milieu de la sélection (de 100 à 700, donc 400)', () => {
    const after = moved([ A, B, C ], alignmentDeltas([ A, B, C ], 'center'));

    expect(after.map((box) => box.x + box.width / 2)).toEqual([ 400, 400, 400 ]);
  });

  it('en haut, en bas, au milieu : les mêmes règles sur la hauteur ; seuls les y changent', () => {
    expect(moved([ A, B, C ], alignmentDeltas([ A, B, C ], 'top')).map((box) => box.y))
      .toEqual([ 60, 60, 60 ]);
    expect(moved([ A, B, C ], alignmentDeltas([ A, B, C ], 'bottom'))
      .map((box) => box.y + box.height)).toEqual([ 220, 220, 220 ]);

    const middle = moved([ A, B, C ], alignmentDeltas([ A, B, C ], 'middle'));
    expect(middle.map((box) => box.y + box.height / 2)).toEqual([ 140, 140, 140 ]);
    expect(middle.map((box) => box.x)).toEqual([ 100, 300, 500 ]);
  });

  it('un milieu au demi-pixel est arrondi : les positions restent des pixels entiers', () => {
    const odd = { x: 0, y: 0, width: 51, height: 31 };
    const other = { x: 200, y: 0, width: 100, height: 100 };

    const deltas = alignmentDeltas([ odd, other ], 'center');

    for (const delta of deltas) {
      expect(Number.isInteger(delta.x)).toBe(true);
    }
  });

  it('moins de 2 blocs, ou déjà alignés : rien ne bouge', () => {
    expect(alignmentDeltas([ A ], 'left')).toEqual([ { x: 0, y: 0 } ]);
    expect(alignmentDeltas([ A, { ...B, x: 100 } ], 'left'))
      .toEqual([ { x: 0, y: 0 }, { x: 0, y: 0 } ]);
  });
});

describe('distribuer', () => {

  it('horizontalement : les deux blocs extrêmes restent, les écarts deviennent égaux', () => {
    const D = { x: 800, y: 140, width: 120, height: 60 };
    const boxes = [ C, A, D, B ];

    const after = moved(boxes, distributionDeltas(boxes, 'horizontal'));
    const [ c, a, d, b ] = after;

    expect(a.x).toBe(100);
    expect(d.x).toBe(800);

    // A | B | C | D : écarts de (920 - 100 - 570) / 3 = 83,3 px
    const gaps = [ b.x - (a.x + a.width), c.x - (b.x + b.width), d.x - (c.x + c.width) ];
    for (const gap of gaps) {
      expect(Math.abs(gap - 250 / 3)).toBeLessThanOrEqual(1);
    }

    // les y ne changent pas
    expect(after.map((box) => box.y)).toEqual(boxes.map((box) => box.y));
  });

  it('verticalement : même chose sur la hauteur', () => {
    const top = { x: 0, y: 0, width: 50, height: 20 };
    const mid = { x: 300, y: 30, width: 50, height: 40 };
    const bottom = { x: 100, y: 300, width: 50, height: 60 };

    const [ t, m, b ] = moved([ top, mid, bottom ], distributionDeltas([ top, mid, bottom ], 'vertical'));

    expect(t.y).toBe(0);
    expect(b.y).toBe(300);
    expect(m.y - (t.y + t.height)).toBe(b.y - (m.y + m.height));
    expect(m.x).toBe(300);
  });

  it('moins de 3 blocs : rien ne bouge', () => {
    expect(distributionDeltas([ A, C ], 'horizontal'))
      .toEqual([ { x: 0, y: 0 }, { x: 0, y: 0 } ]);
  });
});

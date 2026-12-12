/**
 * La place d'un bout de flèche le long d'un côté (ticket b59e8c9e) :
 * les calculs seuls, sans diagramme.
 */

import { describe, it, expect } from 'vitest';

import {
  endPlaceOf,
  placeOnSide,
  pointOnSide,
  syncConnectionEnds
} from '../../src/editor/connection-ends.ts';

const bloc = { x: 100, y: 50, width: 200, height: 80 };

describe('côté et place d\'un point du contour', () => {

  it('pointOnSide : de gauche à droite en haut et en bas, de haut en bas à gauche et à droite', () => {
    expect(pointOnSide(bloc, { ancre: 'haut', place: 0.25 })).toEqual({ x: 150, y: 50 });
    expect(pointOnSide(bloc, { ancre: 'bas', place: 1 })).toEqual({ x: 300, y: 130 });
    expect(pointOnSide(bloc, { ancre: 'gauche', place: 0.5 })).toEqual({ x: 100, y: 90 });
    expect(pointOnSide(bloc, { ancre: 'droite', place: 0 })).toEqual({ x: 300, y: 50 });

    // a place outside 0..1 stays on the side
    expect(pointOnSide(bloc, { ancre: 'haut', place: 1.5 })).toEqual({ x: 300, y: 50 });
  });

  it('placeOnSide : le côté le plus proche, et l\'aller-retour garde le point', () => {
    expect(placeOnSide({ x: 150, y: 50 }, bloc)).toEqual({ ancre: 'haut', place: 0.25 });
    expect(placeOnSide({ x: 300, y: 70 }, bloc)).toEqual({ ancre: 'droite', place: 0.25 });
    expect(placeOnSide({ x: 101, y: 129 }, bloc)).toEqual({ ancre: 'bas', place: 0.005 });

    // 4 decimals; read back, the point is the same within a pixel
    const place = placeOnSide({ x: 100, y: 77 }, bloc);
    expect(place).toEqual({ ancre: 'gauche', place: 0.3375 });

    const back = pointOnSide(bloc, placeOnSide({ x: 233, y: 130 }, bloc));
    expect(Math.abs(back.x - 233)).toBeLessThan(0.05);
    expect(back.y).toBe(130);
  });
});

/** A drawn connection from `source` to `target`. */
function connection(waypoints, { source = bloc, target = { x: 500, y: 50, width: 100, height: 80 } } = {}) {
  return { waypoints, source, target, businessObject: { hostConnexionId: 'C1' } };
}

describe('bout placé à la main ou non', () => {

  it('un bout dont l\'ancre est le centre du bloc suit la ligne : rien à garder', () => {
    const line = connection([
      { x: 300, y: 90, original: { x: 200, y: 90 } },
      { x: 500, y: 90, original: { x: 550, y: 90 } }
    ]);

    expect(endPlaceOf(line, 'source')).toBeUndefined();
    expect(endPlaceOf(line, 'cible')).toBeUndefined();
  });

  it('un bout dont l\'ancre est ailleurs (lâché à la souris) garde son côté et sa place', () => {
    const line = connection([
      { x: 300, y: 70, original: { x: 290, y: 70 } },
      { x: 500, y: 90, original: { x: 550, y: 90 } }
    ]);

    expect(endPlaceOf(line, 'source')).toEqual({ ancre: 'droite', place: 0.25 });
    expect(endPlaceOf(line, 'cible')).toBeUndefined();
  });

  it('un bout placé qui n\'a pas bougé garde sa place telle que chargée', () => {
    const previous = { ancre: 'droite', place: 0.2537 };

    // the docking is rounded to the pixel by diagram-js
    const line = connection([
      { x: 300, y: 70, original: { x: 250, y: 75 } },
      { x: 500, y: 90 }
    ]);

    expect(endPlaceOf(line, 'source', previous)).toBe(previous);
  });

  it('un bout accroché à une autre relation n\'a pas de côté', () => {
    const line = connection([
      { x: 300, y: 70, original: { x: 290, y: 70 } },
      { x: 500, y: 90, original: { x: 520, y: 90 } }
    ], { target: { waypoints: [ { x: 0, y: 0 }, { x: 10, y: 0 } ] } });

    expect(endPlaceOf(line, 'cible')).toBeUndefined();
  });

  it('syncConnectionEnds : écrit les bouts placés, et efface tout quand ils reviennent au centre', () => {
    const line = connection([
      { x: 300, y: 70, original: { x: 290, y: 70 } },
      { x: 500, y: 90, original: { x: 550, y: 90 } }
    ]);

    syncConnectionEnds(line);
    expect(line.businessObject.uaEnds).toEqual({ source: { ancre: 'droite', place: 0.25 } });

    line.waypoints[ 0 ] = { x: 300, y: 90, original: { x: 200, y: 90 } };
    syncConnectionEnds(line);
    expect(line.businessObject.uaEnds).toBeUndefined();
  });

  it('syncConnectionEnds ignore une connexion qui n\'est pas une connexion de l\'hôte', () => {
    const line = connection([
      { x: 300, y: 70, original: { x: 290, y: 70 } },
      { x: 500, y: 90 }
    ]);
    line.businessObject = {};

    syncConnectionEnds(line);
    expect(line.businessObject.uaEnds).toBeUndefined();
  });
});

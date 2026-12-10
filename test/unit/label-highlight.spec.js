/**
 * Une étiquette de relation vaut sa relation pour la sélection
 * (ticket ab9f348f) : la règle seule, sans diagramme.
 */

import { describe, it, expect } from 'vitest';

import { UaSelection, isConnectionLabel } from '../../src/editor/label-highlight.ts';

/** Bus minimal : garde les événements émis. */
function fakeEventBus() {
  const fired = [];

  return {
    fired,
    on() {},
    fire(type, event) {
      fired.push({ type, ...event });
    }
  };
}

const root = { id: 'root' };
const canvas = { getRootElement: () => root, findRoot: () => root };

function build() {
  const relation = { id: 'C1', waypoints: [ { x: 0, y: 0 }, { x: 100, y: 0 } ], labels: [] };
  const labels = [ 0, 1, 2 ].map((rang) => ({
    id: `C1_label_${ rang }`, labelTarget: relation, uaRang: rang
  }));
  relation.labels = labels;

  const node = { id: 'N1', labels: [] };
  const nodeLabel = { id: 'N1_label', labelTarget: node };
  const eventBus = fakeEventBus();
  const selection = new UaSelection(eventBus, canvas);

  return { relation, labels, node, nodeLabel, eventBus, selection };
}

describe('sélection : une étiquette de relation vaut sa relation', () => {

  it('reconnaît les étiquettes de relation, pas celles d\'un élément', () => {
    const { relation, labels, node, nodeLabel } = build();

    expect(isConnectionLabel(labels[ 0 ])).toBe(true);
    expect(isConnectionLabel(relation)).toBe(false);
    expect(isConnectionLabel(node)).toBe(false);
    expect(isConnectionLabel(nodeLabel)).toBe(false);
  });

  it('sélectionner une étiquette sélectionne sa relation, une seule fois', () => {
    const { relation, labels, node, selection } = build();

    selection.select([ labels[ 0 ], labels[ 2 ], relation, node ]);

    expect(selection.get()).toEqual([ relation, node ]);
  });

  it('ajouter une étiquette ajoute sa relation', () => {
    const { relation, labels, node, selection } = build();

    selection.select(node);
    selection.select(labels[ 1 ], true);

    expect(selection.get()).toEqual([ node, relation ]);
  });

  it('une étiquette est « sélectionnée » quand sa relation l\'est', () => {
    const { relation, labels, selection } = build();

    expect(selection.isSelected(labels[ 1 ])).toBe(false);

    selection.select(relation);

    expect(selection.isSelected(labels[ 1 ])).toBe(true);
  });

  it('désélectionner une étiquette désélectionne sa relation', () => {
    const { relation, labels, node, selection } = build();

    selection.select([ relation, node ]);
    selection.deselect(labels[ 2 ]);

    expect(selection.get()).toEqual([ node ]);
  });

  it('l\'étiquette d\'un élément reste sélectionnable pour elle-même', () => {
    const { nodeLabel, selection } = build();

    selection.select(nodeLabel);

    expect(selection.get()).toEqual([ nodeLabel ]);
  });

  it('vider la sélection : rien de sélectionné, un seul événement', () => {
    const { labels, eventBus, selection } = build();

    selection.select(labels[ 0 ]);
    selection.select(null);

    expect(selection.get()).toEqual([]);
    expect(eventBus.fired.map((event) => event.type))
      .toEqual([ 'selection.changed', 'selection.changed' ]);
  });
});

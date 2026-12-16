/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Two small commands of the edit mode, so that every gesture stays one
 * undo step:
 *
 * - GROUP_COMMAND nests the commands its `run` executes (connect, label
 *   creation, removal...): one undo reverts them all;
 * - SWAP_COMMAND sets fields on objects already drawn (a view element,
 *   its shape, a concept) and restores them on undo: what the drawn
 *   element stands for changes in place, its id, place, size, links and
 *   nested elements stay.
 */

/** Command whose `run` executes nested commands (one undo step). */
export const GROUP_COMMAND = 'urban.group';

/** Command that sets fields in place and restores them on undo. */
export const SWAP_COMMAND = 'urban.swap';

/**
 * The same, for the legend (ticket 2095cf26): its items, the marks of
 * an element, the box of a view. Its own name lets the editor tell
 * what changed (`scope`: the model, or the graphics of the view).
 */
export const LEGEND_COMMAND = 'urban.legend';

/** Fields to set on one object; `undefined` removes the field. */
export interface SwapChange {
  target: any;
  values: Record<string, unknown>;
}

interface SwapContext {
  changes: SwapChange[];

  /** What a legend change touches: 'model' or 'graphics'. */
  scope?: string;

  /** Drawn elements to redraw after the change (and after its undo). */
  elements: any[];

  previous?: Record<string, unknown>[];
}

function assignFields(target: any, values: Record<string, unknown>): void {
  for (const [ field, value ] of Object.entries(values)) {
    if (value === undefined) {
      delete target[ field ];
    } else {
      target[ field ] = value;
    }
  }
}

/** Registers both commands on the command stack of the editor. */
export function registerViewCommands(commandStack: any): void {
  commandStack.register(GROUP_COMMAND, {
    preExecute: (context: { run: () => void }) => context.run()
  });

  const swap = {
    execute(context: SwapContext) {
      context.previous = context.changes.map(({ target, values }) =>
        Object.fromEntries(Object.keys(values).map((field) => [ field, target[ field ] ])));

      for (const { target, values } of context.changes) {
        assignFields(target, values);
      }

      return context.elements;
    },

    revert(context: SwapContext) {
      for (let index = context.changes.length - 1; index >= 0; index--) {
        assignFields(context.changes[ index ].target, context.previous![ index ]);
      }

      return context.elements;
    }
  };

  commandStack.register(SWAP_COMMAND, swap);
  commandStack.register(LEGEND_COMMAND, swap);
}

/** Runs `run` as one undo step (its nested commands are grouped). */
export function runGrouped(commandStack: any, run: () => void): void {
  commandStack.execute(GROUP_COMMAND, { run });
}

/** Sets the fields in place, as one undo step, and redraws `elements`. */
export function swapFields(commandStack: any, changes: SwapChange[], elements: any[]): void {
  commandStack.execute(SWAP_COMMAND, { changes, elements });
}

/**
 * Changes the legend in place, as one undo step; the editor redraws
 * the dots and the box after it (and after its undo).
 */
export function swapLegend(commandStack: any, changes: SwapChange[], scope: 'model' | 'graphics'): void {
  commandStack.execute(LEGEND_COMMAND, { changes, elements: [], scope });
}

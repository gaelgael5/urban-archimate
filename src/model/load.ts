import { load as parseYaml } from 'js-yaml';

import type {
  HydratedModel,
  LoadOptions,
  ModelIssue,
  ModelView
} from '../contract/types.ts';

import { ModelValidationError } from './errors.ts';
import { validateHydratedModel } from './validate.ts';

/**
 * Parses (when given YAML text) and validates a hydrated model. An
 * invalid model is refused with a {@link ModelValidationError} whose
 * issues name the offending elements. Warnings (extra graphics
 * entries, ...) are returned alongside the model.
 */
export function loadHydratedModel(
    input: string | HydratedModel
): { model: HydratedModel, warnings: ModelIssue[] } {

  let model: HydratedModel;

  if (typeof input === 'string') {
    try {
      model = parseYaml(input) as HydratedModel;
    } catch (error) {
      throw new ModelValidationError([ {
        code: 'yaml',
        message: `document YAML illisible : ${ (error as Error).message }`
      } ]);
    }
  } else {
    model = input;
  }

  if (!model || typeof model !== 'object') {
    throw new ModelValidationError([ {
      code: 'vide',
      message: 'le document du modèle est vide'
    } ]);
  }

  const { errors, warnings } = validateHydratedModel(model);

  if (errors.length) {
    throw new ModelValidationError(errors);
  }

  return { model, warnings };
}

/**
 * The view to open first: `options.vue` when the model has it, the
 * first view otherwise. An unknown `options.vue` adds a
 * `vue-a-ouvrir-inconnue` warning to `warnings`.
 */
export function vueToOpen(
    model: HydratedModel,
    options: LoadOptions,
    warnings: ModelIssue[]
): ModelView | null {
  const vues = model.vues || [];

  if (options.vue !== undefined) {
    const asked = vues.find((vue) => vue.id === options.vue);

    if (asked) {
      return asked;
    }

    warnings.push({
      code: 'vue-a-ouvrir-inconnue',
      message: `la vue « ${ options.vue } » demandée à l'ouverture n'existe pas : la première vue est ouverte`,
      element: options.vue
    });
  }

  return vues[ 0 ] || null;
}

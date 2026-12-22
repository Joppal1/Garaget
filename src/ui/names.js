// Names shown for things that have a built-in name in each language.
import { builtInName } from '../i18n/index.js';

/** The name shown for a component. A name that is not one of the built-in names is a custom name and is kept. */
export const componentName = c => builtInName(`category.${c.category}`, c.name);

// Names shown for things that have a built-in name in each language.
import { builtInName, t } from '../i18n/index.js';

/** The name shown for a component. A name that is not one of the built-in names is a custom name and is kept. */
export const componentName = c => builtInName(`category.${c.category}`, c.name);

/** The name shown for a wheelset, or a general name if the user left it empty. */
export const wheelsetName = set => set.name || t('wheelset.unnamed');

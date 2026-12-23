// Choices of equipment in a form: every bike (or wheelset, on the bikes that have them) and every shoe.
import { state } from '../core/index.js';
import { wheelsetName } from './names.js';

/** The value of a choice. Ids never contain a slash. */
export const targetValue = target => (target?.shoe ? target.shoe.id : !target ? ''
  : target.bike.wheelsets ? `${target.bike.id}/${target.wheelset ?? target.bike.activeWheelset}` : target.bike.id);

/** { value: name } for rides or for runs. */
export function targetOptions(kind) {
  if (kind === 'run') return Object.fromEntries(state.shoes.filter(s => !s.retired).map(s => [s.id, s.name]));
  const options = {};
  for (const bike of state.bikes) {
    if (!bike.wheelsets) options[bike.id] = bike.name;
    else for (const set of bike.wheelsets) options[`${bike.id}/${set.id}`] = `${bike.name} · ${wheelsetName(set)}`;
  }
  return options;
}

/** The bike and wheelset, or the shoe, that a value stands for, or null. */
export function targetFrom(value) {
  const [id, wheelset] = value.split('/');
  const bike = state.bikes.find(b => b.id === id);
  if (bike) return { bike, wheelset };
  const shoe = state.shoes.find(s => s.id === id);
  return shoe ? { shoe } : null;
}

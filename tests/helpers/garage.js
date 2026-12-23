// A garage with several bikes and shoes, with pictures, for tests that need more than the built-in samples.
import { newBike, newShoe } from '../../src/data.js';
import { NEWS } from '../../src/news.js';

const PICTURE = 'data:image/png;base64,iVBORw0KGgo=';

export function demoBikes() {
  const bikes = [
    newBike({ name: 'Inflite', brand: 'Canyon', model: 'Inflite CF SL 6', type: 'cyclocross',
      image: PICTURE, hue: 0.632, sat: 0.677 }),
    newBike({ name: 'Speed Concept', brand: 'Trek', model: 'Speed Concept 7.0', year: 2012, type: 'tt',
      image: PICTURE, hue: 0.589, sat: 0.696 }),
    newBike({ name: 'RR 9.6', brand: 'Superior', model: 'RR 9.6', type: 'road',
      image: PICTURE, background: 'black' }),
    newBike({ name: 'Addict', brand: 'Scott', model: 'Addict R4', year: 2008, type: 'road', brakes: 'rim',
      image: PICTURE, background: 'red' }),
  ];
  // Details as in the app's sample data.
  const set = (bike, cats, brand, model) => bike.components
    .filter(c => cats.includes(c.category)).forEach(c => { c.brand = brand; c.model = model; });
  set(bikes[0], ['tireFront', 'tireRear'], 'Continental', 'Grand Prix 5000');
  set(bikes[1], ['tireFront', 'tireRear'], 'Bontrager', '');
  set(bikes[2], ['chainrings'], 'Shimano', '105');
  set(bikes[2], ['tireFront', 'tireRear'], 'Schwalbe', 'Pro One');
  bikes[3].components = bikes[3].components.filter(c => c.category !== 'sealant');
  return bikes;
}

export function demoShoes() {
  return [
    newShoe({ name: 'Superblast 3', brand: 'Asics', model: 'Superblast 3', foam: 'peba',
      recoveryHours: 48, lifespanKm: 600, image: PICTURE, background: 'green' }),
    newShoe({ name: 'Metaspeed Edge Tokyo', brand: 'Asics', model: 'Metaspeed Edge Tokyo', foam: 'peba',
      recoveryHours: 48, lifespanKm: 350, image: PICTURE, background: 'blue' }),
    newShoe({ name: 'GT-4000 4', brand: 'Asics', model: 'GT-4000 4', foam: 'eva',
      recoveryHours: 24, lifespanKm: 700, image: PICTURE, hue: 0.63, sat: 0.472 }),
  ];
}

export const demoGarage = () => ({ version: 1, bikes: demoBikes(), shoes: demoShoes(), settings: { newsSeen: NEWS[0].id } });

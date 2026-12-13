import { installWheelArt } from './wheel-art.js';

// The same seat positions (+X forward, Y up), helmet scales and raised roof
// offsets as CrewArt.swift. Each windshield shares the driver's local frame.
const mounts = {
  rita:  {base:'LegacyDriver', seat:[-.108, .202, 0], scale:.116},
  bob:   {base:'LegacyCabin', seat:[-.049, .196, -.024], scale:.102},
  papi:  {base:'LegacyCabin', seat:[.148, .174, -.038], scale:.099},
  gigi:  {base:'LegacyDriver', seat:[-.041, .188, 0], scale:.110},
  prune: {base:'LegacyCabin', seat:[-.067, .185, -.024], scale:.090, lift:.070},
  baron: {base:'LegacyCabin', seat:[-.064, .196, -.024], scale:.094, lift:.072},
  lola:  {base:'LegacyDriver', seat:[-.078, .200, 0], scale:.132},
  malia: {base:'LegacyDriver', seat:[-.054, .168, .067], scale:.117}
};

// Runs before the car is uploaded or cloned for a second driver. An incomplete
// or stale optional asset must leave the entire original car ready to race.
export function installCrew(car, id, model) {
  if (!Object.hasOwn(mounts, id) || !model?.getObjectByName('Body')) return false;
  const mount = mounts[id];
  const head = model.getObjectByName('Head');
  const dog = model.getObjectByName('Pampy');
  const original = car.getObjectByName(mount.base);
  const number = mount.lift && car.getObjectByName('RoofNumber');
  if (!head || !original?.parent || (id === 'malia' && !dog) || (mount.lift && !number)) return false;
  const body = original.parent;
  head.name = 'Driver head';
  if (dog) dog.name = 'Pampy golden retriever passenger';
  if (number) number.position.y += mount.lift;
  model.name = 'Crew-'+id;
  model.position.fromArray(mount.seat);
  model.scale.setScalar(mount.scale);
  original.removeFromParent();
  body.add(model);
  installWheelArt(car,id);
  return true;
}

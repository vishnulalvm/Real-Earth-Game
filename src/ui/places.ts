/** Good places to start from, for those who do not want to say where they are. */
import type { Place } from '../world/geo'
export const PLACES: (Place & { name: string; note: string })[] = [
  { name: 'Palakkad', note: 'Rice fields and palms', lat: 10.7745, lon: 76.6545 },
  { name: 'Munnar', note: 'Tea hills', lat: 10.0889, lon: 77.0595 },
  { name: 'Varkala', note: 'Cliffs by the sea', lat: 8.7351, lon: 76.7032 },
  { name: 'Fort Kochi', note: 'Old harbour', lat: 9.9658, lon: 76.2421 },
  { name: 'Paris', note: 'By the Seine', lat: 48.8556, lon: 2.3492 },
  { name: 'Zermatt', note: 'Under the Matterhorn', lat: 46.0207, lon: 7.7491 },
  { name: 'Cape Town', note: 'Table Mountain', lat: -33.9321, lon: 18.4132 },
  { name: 'Kyoto', note: 'Eastern hills', lat: 34.9949, lon: 135.785 },
  { name: 'Rio de Janeiro', note: 'Bay and hills', lat: -22.9519, lon: -43.1822 },
  { name: 'Queenstown', note: 'Lake and peaks', lat: -45.0312, lon: 168.6626 },
]

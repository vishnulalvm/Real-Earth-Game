/** The coats that each kind can have. One of them is drawn by lot for each animal. */
import type { PATTERN } from './coat'
import type { Name } from './kinds'

export interface Coat { tone: string; second?: string; pattern?: keyof typeof PATTERN; /** How much of the second tone, or how strong. */ much?: number; horns?: boolean; /** How often, against the others (1). */ often?: number }
export const LOOKS: Record<Name, Coat[]> = {
  zebu: [{ tone: '#d9d2c6' }, { tone: '#8a4f2e' }, { tone: '#b98c5e' }, { tone: '#3a2a22', often: 0.6 }, { tone: '#9d978e' }, { tone: '#d8cfbf', second: '#7a452a', pattern: 'patches', much: 0.55, often: 0.7 }],
  buffalo: [{ tone: '#3b3735', pattern: 'hide', second: '#3b3735', much: 0.25 }, { tone: '#4a4340', pattern: 'hide', second: '#4a4340', much: 0.25 }, { tone: '#2c2928', pattern: 'hide', second: '#2c2928', much: 0.25 }],
  goat: [{ tone: '#6b4128' }, { tone: '#231c19' }, { tone: '#d6cdbd' }, { tone: '#d8cfc0', second: '#5b3622', pattern: 'patches', much: 0.5 }, { tone: '#2a211d', second: '#cfc5b4', pattern: 'patches', much: 0.6 }, { tone: '#a97848', horns: false }],
  dog: [{ tone: '#b08552' }, { tone: '#c69a63' }, { tone: '#8a5c37' }, { tone: '#d9cbb2', second: '#a06d3e', pattern: 'patches', much: 0.5 }, { tone: '#2b2421', often: 0.6 }, { tone: '#b38555', second: '#33261e', pattern: 'saddle', much: 0.72, often: 0.6 }],
  cat: [{ tone: '#8d7a64', second: '#2f2721', pattern: 'tabby' }, { tone: '#c27a3e', second: '#8c4a20', pattern: 'tabby' }, { tone: '#7f7f7d', second: '#2e2e2f', pattern: 'tabby' }, { tone: '#1d1a19', often: 0.6 }, { tone: '#dcd4c8', second: '#2a2523', pattern: 'patches', much: 0.52 }],
  elephant: [{ tone: '#7f766d', second: '#a88474', pattern: 'hide', much: 1 }, { tone: '#6f6861', second: '#9c7a6c', pattern: 'hide', much: 1 }, { tone: '#877b6e', second: '#a88474', pattern: 'hide', much: 1, horns: false }],
  camel: [{ tone: '#b98f5f' }, { tone: '#c9a677' }, { tone: '#9c7349' }, { tone: '#d3bd97', often: 0.6 }],
  cow: [{ tone: '#ddd5c6', second: '#7a462b', pattern: 'patches', much: 0.46 }, { tone: '#8b7866' }, { tone: '#d9d2c5', second: '#2a2422', pattern: 'patches', much: 0.5, horns: false }, { tone: '#a07a55' }, { tone: '#6f5a49' }],
  sheep: [{ tone: '#d6cfbf', pattern: 'wool' }, { tone: '#cfc6b3', pattern: 'wool' }, { tone: '#c6bda9', pattern: 'wool' }, { tone: '#5a463a', pattern: 'wool', often: 0.12 }],
  ibex: [{ tone: '#8a7258', second: '#4c3b2e', pattern: 'saddle', much: 0.94 }, { tone: '#79624b', second: '#42332a', pattern: 'saddle', much: 0.94 }],
  deer: [{ tone: '#9a6a43', horns: false }, { tone: '#8a5e3d', horns: false }, { tone: '#85593a', often: 0.7 }],
  sika: [{ tone: '#a4663a', second: '#e6d9c2', pattern: 'spots', much: 0.85, horns: false }, { tone: '#98603a', second: '#e6d9c2', pattern: 'spots', much: 0.7, horns: false }, { tone: '#8a5534', second: '#e6d9c2', pattern: 'spots', much: 0.55, often: 0.6 }],
  springbok: [{ tone: '#b97d48', second: '#4a2a1a', pattern: 'band' }, { tone: '#c08650', second: '#532f1d', pattern: 'band' }],
  zebra: [{ tone: '#ded8cd', second: '#1b1716', pattern: 'stripes' }],
  horse: [{ tone: '#6b3d24' }, { tone: '#4a2c1d' }, { tone: '#8a5230' }, { tone: '#a39b92', often: 0.4 }],
  capybara: [{ tone: '#8a5e3c' }, { tone: '#7a5236' }, { tone: '#9a6e46' }],
  reindeer: [{ tone: '#6d5c4f' }, { tone: '#7f7064' }, { tone: '#5b4a3f' }, { tone: '#b3a99b', often: 0.4 }],
  llama: [{ tone: '#ddd3c1', pattern: 'wool' }, { tone: '#7a4c30', pattern: 'wool' }, { tone: '#d6cbb8', second: '#5f3b28', pattern: 'patches', much: 0.5 }, { tone: '#4a3429', pattern: 'wool', often: 0.6 }],
  tiger: [{ tone: '#b97834', second: '#14100e', pattern: 'tiger' }, { tone: '#c4853f', second: '#171210', pattern: 'tiger' }, { tone: '#ad6c2e', second: '#120f0d', pattern: 'tiger' }],
  lion: [{ tone: '#b08a58' }, { tone: '#a67c4a' }, { tone: '#b99565' }],
  lioness: [{ tone: '#b08c5c' }, { tone: '#a88252' }, { tone: '#bb9a6b' }],
  leopard: [{ tone: '#bd8b4a', second: '#1a1411', pattern: 'roses' }, { tone: '#c49656', second: '#1a1411', pattern: 'roses' }, { tone: '#1b1817', second: '#0f0d0c', pattern: 'roses', often: 0.12 }],
  bear: [{ tone: '#4a3323' }, { tone: '#2b211c' }, { tone: '#6b4a30' }, { tone: '#1f1a18', often: 0.8 }],
  wolf: [{ tone: '#74685a' }, { tone: '#655d55' }, { tone: '#7f6e58' }],
  boar: [{ tone: '#4a3d33' }, { tone: '#3a312b' }, { tone: '#5a4838' }, { tone: '#4a3d33', horns: false }],
}

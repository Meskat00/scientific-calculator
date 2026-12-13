/**
 * CONST and CONV.
 *
 * The constants are CODATA 2010 recommended values, typed here from that
 * public table, in a fixed menu order (check each
 * value and the order against published references). The conversions use
 * NIST SP 811 (2008) factors (check the list and each factor).
 */
import { D, store, type Num } from './number';

export interface Constant {
  readonly id: string;
  /** Symbol as it shows in the input line and the menu. */
  readonly symbol: string;
  readonly name: string;
  readonly value: string;
}

export interface Category<T> { readonly name: string; readonly items: readonly T[] }

const c = (id: string, symbol: string, name: string, value: string): Constant => ({ id: `const.${id}`, symbol, name, value });

export const CONST_CATEGORIES: readonly Category<Constant>[] = [
  {
    name: 'Universal',
    items: [
      c('h', 'h', 'Planck constant', '6.62606957e-34'),
      c('hbar', 'ħ', 'reduced Planck constant', '1.054571726e-34'),
      c('c0', 'c₀', 'speed of light in vacuum', '299792458'),
      c('eps0', 'ε₀', 'electric constant', '8.854187817e-12'),
      c('mu0', 'μ₀', 'magnetic constant', '1.2566370614e-6'),
      c('Z0', 'Z₀', 'characteristic impedance of vacuum', '376.730313461'),
      c('G', 'G', 'Newtonian constant of gravitation', '6.67384e-11'),
      c('lP', 'lₚ', 'Planck length', '1.616199e-35'),
      c('tP', 'tₚ', 'Planck time', '5.39106e-44'),
    ],
  },
  {
    name: 'Electromagnetic',
    items: [
      c('muN', 'μɴ', 'nuclear magneton', '5.05078353e-27'),
      c('muB', 'μʙ', 'Bohr magneton', '9.27400968e-24'),
      c('e', 'e', 'elementary charge', '1.602176565e-19'),
      c('Phi0', 'Φ₀', 'magnetic flux quantum', '2.067833758e-15'),
      c('G0', 'G₀', 'conductance quantum', '7.7480917346e-5'),
      c('KJ', 'Kⱼ', 'Josephson constant', '4.8359787e14'),
      c('RK', 'Rₖ', 'von Klitzing constant', '25812.8074434'),
    ],
  },
  {
    name: 'Atomic&Nuclear',
    items: [
      c('mp', 'mₚ', 'proton mass', '1.672621777e-27'),
      c('mn', 'mₙ', 'neutron mass', '1.674927351e-27'),
      c('me', 'mₑ', 'electron mass', '9.10938291e-31'),
      c('mmu', 'mμ', 'muon mass', '1.883531475e-28'),
      c('a0', 'a₀', 'Bohr radius', '5.2917721092e-11'),
      c('alpha', 'α', 'fine-structure constant', '7.2973525698e-3'),
      c('re', 'rₑ', 'classical electron radius', '2.8179403267e-15'),
      c('lambdaC', 'λc', 'Compton wavelength', '2.4263102389e-12'),
      c('gammap', 'γₚ', 'proton gyromagnetic ratio', '2.675222005e8'),
      c('lambdaCp', 'λcₚ', 'proton Compton wavelength', '1.32140985623e-15'),
      c('lambdaCn', 'λcₙ', 'neutron Compton wavelength', '1.3195909068e-15'),
      c('Rinf', 'R∞', 'Rydberg constant', '10973731.568539'),
      c('mup', 'μₚ', 'proton magnetic moment', '1.410606743e-26'),
      c('mue', 'μₑ', 'electron magnetic moment', '-9.28476430e-24'),
      c('mun', 'μₙ', 'neutron magnetic moment', '-9.6623647e-27'),
      c('mumu', 'μμ', 'muon magnetic moment', '-4.49044807e-26'),
      c('mtau', 'mτ', 'tau mass', '3.16747e-27'),
    ],
  },
  {
    name: 'Physico-Chem',
    items: [
      c('u', 'u', 'atomic mass constant', '1.660538921e-27'),
      c('F', 'F', 'Faraday constant', '96485.3365'),
      c('NA', 'Nₐ', 'Avogadro constant', '6.02214129e23'),
      c('k', 'k', 'Boltzmann constant', '1.3806488e-23'),
      c('Vm', 'Vₘ', 'molar volume of ideal gas', '0.022413968'),
      c('R', 'R', 'molar gas constant', '8.3144621'),
      c('c1', 'c₁', 'first radiation constant', '3.74177153e-16'),
      c('c2', 'c₂', 'second radiation constant', '0.014387770'),
      c('sigma', 'σ', 'Stefan–Boltzmann constant', '5.670373e-8'),
    ],
  },
  {
    name: 'Adopted Values',
    items: [
      c('g', 'g', 'standard acceleration of gravity', '9.80665'),
      c('atm', 'atm', 'standard atmosphere', '101325'),
      c('RK90', 'Rₖ₋₉₀', 'conventional von Klitzing constant', '25812.807'),
      c('KJ90', 'Kⱼ₋₉₀', 'conventional Josephson constant', '4.835979e14'),
    ],
  },
  { name: 'Other', items: [c('t', 't', 'Celsius temperature', '-273.15')] },
];

export const CONSTANTS: ReadonlyMap<string, Constant> = new Map(CONST_CATEGORIES.flatMap((cat) => cat.items.map((k) => [k.id, k])));

export const constValue = (id: string): Num | null => {
  const k = CONSTANTS.get(id);
  return k ? new D(k.value) : null;
};

export interface Conversion {
  readonly id: string;
  /** Label as in the menu and input line, such as in▶cm. */
  readonly label: string;
  /** y = x × factor; temperatures add an offset first: y = (x + before) × factor + after. */
  readonly factor: string;
  readonly divide?: boolean;
  readonly before?: string;
  readonly after?: string;
}

/** A pair of one-way commands, a▶b and b▶a, from one factor (1 a = factor b). */
function pair(a: string, b: string, factor: string, id: string): Conversion[] {
  return [
    { id: `conv.${id}`, label: `${a}▶${b}`, factor },
    { id: `conv.${id}r`, label: `${b}▶${a}`, factor, divide: true },
  ];
}

export const CONV_CATEGORIES: readonly Category<Conversion>[] = [
  {
    name: 'Length',
    items: [
      ...pair('in', 'cm', '2.54', 'in'), ...pair('ft', 'm', '0.3048', 'ft'), ...pair('yd', 'm', '0.9144', 'yd'),
      ...pair('mile', 'km', '1.609344', 'mile'), ...pair('n mile', 'm', '1852', 'nmile'), ...pair('pc', 'km', '3.085678e13', 'pc'),
    ],
  },
  { name: 'Area', items: pair('acre', 'm²', '4046.873', 'acre') },
  { name: 'Volume', items: [...pair('gal(US)', 'ℓ', '3.785411784', 'galus'), ...pair('gal(UK)', 'ℓ', '4.54609', 'galuk')] },
  { name: 'Mass', items: [...pair('oz', 'g', '28.34952', 'oz'), ...pair('lb', 'kg', '0.45359237', 'lb')] },
  { name: 'Velocity', items: pair('km/h', 'm/s', '0.2777777777777777777777777777777777777778', 'kmh') },
  {
    name: 'Pressure',
    items: [
      ...pair('atm', 'Pa', '101325', 'atm'), ...pair('mmHg', 'Pa', '133.3224', 'mmhg'),
      ...pair('kgf/cm²', 'Pa', '98066.5', 'kgfcm'), ...pair('lbf/in²', 'kPa', '6.894757', 'psi'),
    ],
  },
  { name: 'Energy', items: [...pair('kgf•m', 'J', '9.80665', 'kgfm'), ...pair('J', 'cal', '0.2389201', 'cal')] },
  { name: 'Power', items: pair('hp', 'kW', '0.7456999', 'hp') },
  {
    name: 'Temperature',
    items: [
      { id: 'conv.fc', label: '°F▶°C', factor: '0.5555555555555555555555555555555555555556', before: '-32' },
      { id: 'conv.cf', label: '°C▶°F', factor: '1.8', after: '32' },
    ],
  },
];

export const CONVERSIONS: ReadonlyMap<string, Conversion> = new Map(CONV_CATEGORIES.flatMap((cat) => cat.items.map((k) => [k.id, k])));

/** Apply a conversion command to a value. */
export function convert(id: string, x: Num, pos: number | null = null): Num {
  const k = CONVERSIONS.get(id);
  if (!k) return x;
  // km/h ▶ m/s and cal use exact ratios: 1 km/h = 1/3.6 m/s, 1 cal(15 °C) = 4.1855 J.
  let y: Num;
  if (k.id === 'conv.kmh') y = x.div('3.6');
  else if (k.id === 'conv.kmhr') y = x.times('3.6');
  else if (k.id === 'conv.cal') y = x.div('4.1855');
  else if (k.id === 'conv.calr') y = x.times('4.1855');
  else if (k.id === 'conv.fc') y = x.minus(32).times(5).div(9);
  else if (k.id === 'conv.cf') y = x.times(9).div(5).plus(32);
  else y = k.divide ? x.div(k.factor) : x.times(k.factor);
  return store(new D(y), pos);
}

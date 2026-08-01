export type SizeUnit = 'cm' | 'in'

export const CM_PER_INCH = 2.54

export function fromCentimeters(value: number, unit: SizeUnit): number {
  return unit === 'in' ? value / CM_PER_INCH : value
}

export function toCentimeters(value: number, unit: SizeUnit): number {
  return unit === 'in' ? value * CM_PER_INCH : value
}

export function fromSquareCentimeters(value: number, unit: SizeUnit): number {
  return unit === 'in' ? value / CM_PER_INCH ** 2 : value
}

export function unitLabel(unit: SizeUnit): string {
  return unit === 'in' ? 'in' : 'cm'
}

export function areaUnitLabel(unit: SizeUnit): string {
  return unit === 'in' ? 'in²' : 'cm²'
}

export function displaySize(value: number, rounded: boolean): number {
  return rounded ? Math.round(value) : Math.round(value * 10) / 10
}
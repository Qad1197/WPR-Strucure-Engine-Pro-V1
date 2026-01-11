
export const PHI_FLEXURE = 0.90;
export const PHI_SHEAR = 0.75;
export const PHI_COMPRESSION_TIED = 0.65;
export const PHI_COMPRESSION_SPIRAL = 0.75;

export const REBAR_DATABASE = [
  { label: 'D10', area: 78.54 },
  { label: 'D13', area: 132.73 },
  { label: 'D16', area: 201.06 },
  { label: 'D19', area: 283.53 },
  { label: 'D22', area: 380.13 },
  { label: 'D25', area: 490.87 },
  { label: 'D29', area: 660.52 },
  { label: 'D32', area: 804.25 },
];

export const WIREMESH_DATABASE = [
  { label: 'M6', area: 188.50, diameter: 6 },
  { label: 'M7', area: 256.60, diameter: 7 },
  { label: 'M8', area: 335.10, diameter: 8 },
  { label: 'M9', area: 424.10, diameter: 9 },
  { label: 'M10', area: 523.60, diameter: 10 },
];

export const BONDECK_DATABASE = [
  { label: 'Tanpa Bondeck (Konvensional)', value: 0 },
  { label: 'Bondeck 0.65 mm', value: 0.65 },
  { label: 'Bondeck 0.75 mm', value: 0.75 },
  { label: 'Bondeck 1.00 mm', value: 1.00 },
];

export const CONCRETE_MODULUS = (fc: number) => 4700 * Math.sqrt(fc);

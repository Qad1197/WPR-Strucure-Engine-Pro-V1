
export enum MemberType {
  BEAM = 'Balok',
  COLUMN = 'Kolom',
  SLAB = 'Plat',
  FOOTING = 'Pondasi'
}

export interface MaterialProps {
  fc: number; // Concrete compressive strength (MPa)
  fy: number; // Steel yield strength (MPa)
  fy_shear: number; // Stirrup yield strength (MPa)
}

export interface GeometryProps {
  width: number; // mm
  height: number; // mm
  depth?: number; // mm (for footing)
  cover: number; // mm (concrete cover)
  length: number; // mm
}

export interface LoadingProps {
  moment_u: number; // kNm
  shear_u: number; // kN
  axial_u?: number; // kN (for column/footing)
  soil_capacity?: number; // kPa (for footing)
}

export interface AnalysisDetail {
  label: string;
  value: string | number;
  formula?: string;
}

export interface AnalysisResult {
  phi_Mn: number;
  phi_Vn: number;
  phi_Pn?: number;
  utilization_moment: number;
  utilization_shear: number;
  utilization_axial?: number;
  required_as: number;
  provided_as: number;
  status: 'SAFE' | 'UNSAFE';
  messages: string[];
  details: AnalysisDetail[];
}

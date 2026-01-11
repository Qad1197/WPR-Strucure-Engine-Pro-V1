
import { MaterialProps, GeometryProps, LoadingProps, AnalysisResult, AnalysisDetail, MemberType } from '../types';
import { PHI_FLEXURE, PHI_SHEAR, PHI_COMPRESSION_TIED } from '../constants';

export const calculateBeam = (
  mat: MaterialProps,
  geo: GeometryProps,
  load: LoadingProps,
  rebarCount: number,
  rebarArea: number,
  isSlab: boolean = false,
  bondeckThick: number = 0
): AnalysisResult => {
  const b = isSlab ? 1000 : geo.width;
  const h = geo.height;
  const d = h - geo.cover - (isSlab ? 5 : 10); 
  
  const As_rebar = rebarCount * rebarArea;
  const As_bondeck = isSlab && bondeckThick > 0 ? (bondeckThick * b * 0.8) : 0; 
  const As_provided = As_rebar + As_bondeck;
  
  // SNI 2847:2019 Clause 9.6.1.2 (As min)
  const As_min1 = (0.25 * Math.sqrt(mat.fc) / mat.fy) * b * d;
  const As_min2 = (1.4 / mat.fy) * b * d;
  const As_min = isSlab ? (0.0018 * b * h) : Math.max(As_min1, As_min2);

  // Kapasitas Lentur
  const a = (As_provided * mat.fy) / (0.85 * mat.fc * b);
  const Mn = As_provided * mat.fy * (d - a / 2) / 1_000_000;
  const phiMn = PHI_FLEXURE * Mn;
  
  // Kapasitas Geser Beton (Vc)
  const Vc = (0.17 * Math.sqrt(mat.fc) * b * d) / 1_000;
  const phiVn = PHI_SHEAR * Vc;

  const utilM = phiMn > 0 ? load.moment_u / phiMn : 999;
  const utilV = phiVn > 0 ? load.shear_u / phiVn : 999;

  const details: AnalysisDetail[] = [
    { label: 'Tinggi Efektif (d)', value: `${d.toFixed(1)} mm`, formula: 'h - cover - rebar_radius' },
    { label: 'Blok Tekan (a)', value: `${a.toFixed(2)} mm`, formula: '(As * fy) / (0.85 * fc * b)' },
    { label: 'As Minimum', value: `${As_min.toFixed(0)} mm²`, formula: 'SNI 2847 Clause 9.6.1' },
    { label: 'As Terpasang', value: `${As_provided.toFixed(0)} mm²`, formula: 'n * Area_bar' },
    { label: 'Momen Nominal (Mn)', value: `${Mn.toFixed(2)} kNm`, formula: 'As * fy * (d - a/2)' },
    { label: 'Geser Beton (Vc)', value: `${Vc.toFixed(2)} kN`, formula: '0.17 * sqrt(fc) * b * d' }
  ];

  const messages = [];
  if (utilM > 1) messages.push("Kapasitas Momen (φMn) tidak mencukupi.");
  if (utilV > 1) messages.push("Kapasitas Geser Beton (φVc) tidak mencukupi. Perlu sengkang/perbesar dimensi.");
  if (As_provided < As_min) messages.push(`Tulangan (${As_provided.toFixed(0)}mm²) di bawah syarat minimum SNI (${As_min.toFixed(0)}mm²).`);

  return {
    phi_Mn: phiMn,
    phi_Vn: phiVn,
    utilization_moment: utilM,
    utilization_shear: utilV,
    required_as: As_min,
    provided_as: As_provided,
    status: (utilM <= 1 && utilV <= 1 && As_provided >= As_min) ? 'SAFE' : 'UNSAFE',
    messages,
    details
  };
};

export const calculateColumn = (
  mat: MaterialProps,
  geo: GeometryProps,
  load: LoadingProps,
  rebarCount: number,
  rebarArea: number
): AnalysisResult => {
  const Ag = geo.width * geo.height;
  const As_provided = rebarCount * rebarArea;
  const rho = As_provided / Ag;
  
  const Pn_max = 0.80 * (0.85 * mat.fc * (Ag - As_provided) + mat.fy * As_provided) / 1_000;
  const phiPn = PHI_COMPRESSION_TIED * Pn_max;
  const utilP = phiPn > 0 ? (load.axial_u || 0) / phiPn : 999;
  
  const details: AnalysisDetail[] = [
    { label: 'Luas Gross (Ag)', value: `${Ag} mm²`, formula: 'b * h' },
    { label: 'Rasio Tulangan (ρ)', value: `${(rho * 100).toFixed(2)} %`, formula: 'As / Ag' },
    { label: 'Kapasitas φPn', value: `${phiPn.toFixed(2)} kN`, formula: '0.65 * 0.80 * Pn_max' }
  ];

  const messages = [];
  if (utilP > 1) messages.push("Beban Aksial melebihi kapasitas tekan kolom.");
  if (rho < 0.01) messages.push("Rasio tulangan < 1% (Syarat minimum SNI).");
  if (rho > 0.08) messages.push("Rasio tulangan > 8% (Terlalu rapat).");

  return {
    phi_Mn: 0, 
    phi_Vn: 0, 
    phi_Pn: phiPn,
    utilization_moment: 0,
    utilization_shear: 0,
    utilization_axial: utilP,
    required_as: 0.01 * Ag,
    provided_as: As_provided,
    status: (utilP <= 1 && rho >= 0.01 && rho <= 0.08) ? 'SAFE' : 'UNSAFE',
    messages,
    details
  };
};

export const calculateFooting = (
  mat: MaterialProps,
  geo: GeometryProps,
  load: LoadingProps,
  rebarCount: number,
  rebarArea: number
): AnalysisResult => {
  const B = geo.width;
  const L = geo.length;
  const H = geo.height;
  const Pu = load.axial_u || 0;
  const qa = load.soil_capacity || 0;
  
  const area = (B * L) / 1_000_000;
  const pressure = Pu / area;
  const utilSoil = qa > 0 ? pressure / qa : 999;
  
  const d = H - geo.cover - 15;
  const pedestal = 300;
  const bo = 4 * (pedestal + d);
  
  // Geser Pons (SNI 2847)
  const Vc_pons = 0.33 * Math.sqrt(mat.fc) * bo * d / 1_000;
  const phiVn_pons = PHI_SHEAR * Vc_pons;
  const Vu_pons = Pu * (area - Math.pow((pedestal + d)/1000, 2)) / area;
  const utilV = phiVn_pons > 0 ? Vu_pons / phiVn_pons : 999;

  const details: AnalysisDetail[] = [
    { label: 'Tekanan Tanah', value: `${pressure.toFixed(2)} kPa`, formula: 'Pu / (B * L)' },
    { label: 'Keliling Kritis (bo)', value: `${bo.toFixed(0)} mm`, formula: '4 * (pedestal + d)' },
    { label: 'Kapasitas Pons', value: `${phiVn_pons.toFixed(2)} kN`, formula: '0.75 * 0.33 * sqrt(fc) * bo * d' }
  ];

  const messages = [];
  if (utilSoil > 1) messages.push("Tegangan tanah melebihi kapasitas ijin.");
  if (utilV > 1) messages.push("Gagal Geser Pons (Punching). Pertebal pondasi.");

  return {
    phi_Mn: 0,
    phi_Vn: phiVn_pons,
    phi_Pn: qa * area,
    utilization_moment: 0,
    utilization_shear: utilV,
    utilization_axial: utilSoil,
    required_as: 0.0018 * L * H,
    provided_as: rebarCount * rebarArea,
    status: (utilSoil <= 1 && utilV <= 1) ? 'SAFE' : 'UNSAFE',
    messages,
    details
  };
};

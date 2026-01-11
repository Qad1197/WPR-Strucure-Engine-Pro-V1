
import { MaterialProps, GeometryProps, LoadingProps, AnalysisResult, MemberType } from '../types';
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
  // Untuk plat, lebar analisis biasanya 1000mm (per meter lari)
  const b = isSlab ? 1000 : geo.width;
  const d = geo.height - geo.cover - (isSlab ? 5 : 10); 
  
  // Total luas tulangan = jumlah batang/lapis * luas penampang per unit
  const As_rebar = rebarCount * rebarArea;
  const As_bondeck = isSlab && bondeckThick > 0 ? (bondeckThick * b * 0.8) : 0; 
  const As_provided = As_rebar + As_bondeck;
  
  // Kapasitas Lentur
  const a = (As_provided * mat.fy) / (0.85 * mat.fc * b);
  const Mn = As_provided * mat.fy * (d - a / 2) / 1_000_000;
  const phiMn = PHI_FLEXURE * Mn;
  
  // Kapasitas Geser
  const Vc = (1/6) * Math.sqrt(mat.fc) * b * d / 1_000;
  const phiVn = PHI_SHEAR * Vc;

  const utilM = phiMn > 0 ? load.moment_u / phiMn : 999;
  const utilV = phiVn > 0 ? load.shear_u / phiVn : 999;

  // Rasio Tulangan Perlu (SNI)
  const Rn = (load.moment_u * 1_000_000) / (PHI_FLEXURE * b * d * d);
  const m = mat.fy / (0.85 * mat.fc);
  const rho_req = (1/m) * (1 - Math.sqrt(Math.max(0, 1 - (2 * m * Rn / mat.fy))));
  const As_req = rho_req * b * d;

  const messages = [];
  if (utilM > 1) messages.push("Kapasitas Momen (φMn) tidak mencukupi.");
  if (utilV > 1) messages.push("Kapasitas Geser tidak mencukupi.");
  if (As_provided < As_req) messages.push(`Luas tulangan (${As_provided.toFixed(0)}mm²) kurang dari syarat minimum (${As_req.toFixed(0)}mm²).`);
  
  if (isSlab) {
    if (rebarCount < 2 && !bondeckThick) {
      messages.push("Info: Standar plat lantai gedung biasanya memerlukan 2 lapis (Atas & Bawah).");
    }
    if (bondeckThick > 0) {
      messages.push(`Menggunakan kontribusi Bondeck ${bondeckThick}mm sebagai tulangan tarik.`);
    }
  }

  return {
    phi_Mn: phiMn,
    phi_Vn: phiVn,
    utilization_moment: utilM,
    utilization_shear: utilV,
    required_as: As_req,
    provided_as: As_provided,
    status: (utilM <= 1 && utilV <= 1) ? 'SAFE' : 'UNSAFE',
    messages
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
  
  const Pn_max = 0.80 * (0.85 * mat.fc * (Ag - As_provided) + mat.fy * As_provided) / 1_000;
  const phiPn = PHI_COMPRESSION_TIED * Pn_max;

  const utilP = phiPn > 0 ? (load.axial_u || 0) / phiPn : 999;
  
  const messages = [];
  if (utilP > 1) messages.push("Beban Aksial (Pu) melebihi kapasitas tekan beton kolom.");
  if (As_provided < 0.01 * Ag) messages.push("Rasio tulangan < 1% (Di bawah syarat minimum SNI).");
  if (As_provided > 0.08 * Ag) messages.push("Rasio tulangan > 8% (Terlalu rapat).");

  return {
    phi_Mn: 0, 
    phi_Vn: 0, 
    phi_Pn: phiPn,
    utilization_moment: 0,
    utilization_shear: 0,
    utilization_axial: utilP,
    required_as: 0.01 * Ag,
    provided_as: As_provided,
    status: (utilP <= 1 && As_provided >= 0.01 * Ag && As_provided <= 0.08 * Ag) ? 'SAFE' : 'UNSAFE',
    messages
  };
};

export const calculateFooting = (
  mat: MaterialProps,
  geo: GeometryProps,
  load: LoadingProps,
  rebarCount: number,
  rebarArea: number
): AnalysisResult => {
  const B = geo.width; // mm
  const L = geo.length; // mm
  const H = geo.height; // mm
  const Pu = load.axial_u || 0; // kN
  const qa = load.soil_capacity || 0; // kPa (kN/m2)
  
  const area = (B * L) / 1_000_000; // m2
  const pressure = Pu / area; // kPa
  
  const utilSoil = qa > 0 ? pressure / qa : 999;
  
  // Asumsi kolom pedestal 300x300 untuk cek geser pons
  const pedestal = 300;
  const d = H - geo.cover - 15;
  
  // Geser Pons (Punching)
  const bo = 4 * (pedestal + d);
  const Vc_pons = 0.33 * Math.sqrt(mat.fc) * bo * d / 1_000;
  const phiVn_pons = PHI_SHEAR * Vc_pons;
  const Vu_pons = Pu * (area - Math.pow((pedestal + d)/1000, 2)) / area;
  const utilV = phiVn_pons > 0 ? Vu_pons / phiVn_pons : 999;

  // Lentur (Momen di muka pedestal)
  const cantilever = (B - pedestal) / 2 / 1000; // m
  const Mu = 0.5 * pressure * L/1000 * Math.pow(cantilever, 2); // kNm
  
  const As_provided = rebarCount * rebarArea;
  const a = (As_provided * mat.fy) / (0.85 * mat.fc * L);
  const Mn = As_provided * mat.fy * (d - a / 2) / 1_000_000;
  const phiMn = PHI_FLEXURE * Mn;
  const utilM = phiMn > 0 ? Mu / phiMn : 999;

  // Rebar Required
  const Rn = (Mu * 1_000_000) / (PHI_FLEXURE * L * d * d);
  const m = mat.fy / (0.85 * mat.fc);
  const rho_req = (1/m) * (1 - Math.sqrt(Math.max(0, 1 - (2 * m * Rn / mat.fy))));
  const As_req = Math.max(rho_req * L * d, 0.0018 * L * H);

  const messages = [];
  if (utilSoil > 1) messages.push("Tegangan tanah melebihi kapasitas ijin (qa).");
  if (utilV > 1) messages.push("Gagal Geser Pons (Punching). Pertebal pondasi.");
  if (utilM > 1) messages.push("Kapasitas lentur tidak mencukupi.");
  if (As_provided < As_req) messages.push(`Tulangan kurang dari luas perlu (${As_req.toFixed(0)}mm²).`);

  return {
    phi_Mn: phiMn,
    phi_Vn: phiVn_pons, // Kita tampilkan kapasitas pons sebagai Vn
    phi_Pn: qa * area, // Kita tampilkan kapasitas tanah sebagai Pn
    utilization_moment: utilM,
    utilization_shear: utilV,
    utilization_axial: utilSoil,
    required_as: As_req,
    provided_as: As_provided,
    status: (utilSoil <= 1 && utilV <= 1 && utilM <= 1 && As_provided >= As_req) ? 'SAFE' : 'UNSAFE',
    messages
  };
};

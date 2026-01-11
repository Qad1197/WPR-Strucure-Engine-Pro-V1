
import React, { useState, useMemo, useEffect } from 'react';
import { 
  MemberType, 
  MaterialProps, 
  GeometryProps, 
  LoadingProps, 
  AnalysisResult 
} from './types';
import { calculateBeam, calculateColumn, calculateFooting } from './services/structuralEngine';
import { REBAR_DATABASE, WIREMESH_DATABASE, BONDECK_DATABASE } from './constants';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';

const SCENARIOS = [
  { id: 'custom', label: 'Custom (Input Manual)', qd: 0, ql: 0 },
  { id: 'res2', label: 'Rumah Tinggal 2 Lantai', qd: 4.5, ql: 1.92 },
  { id: 'res2root', label: 'Rumah Tinggal 2 Lantai + Rooftop', qd: 5.2, ql: 1.92 },
  { id: 'res3', label: 'Rumah Tinggal 3 Lantai', qd: 4.8, ql: 1.92 },
  { id: 'res4plus', label: 'Rumah Tinggal > 3 Lantai', qd: 5.5, ql: 2.40 },
];

const CONCRETE_GRADES = [
  { label: 'K.125 (10.4 MPa)', value: 10.4 },
  { label: 'K.150 (12.5 MPa)', value: 12.5 },
  { label: 'K.175 (14.5 MPa)', value: 14.5 },
  { label: 'K.200 (16.6 MPa)', value: 16.6 },
  { label: 'K.225 (18.7 MPa)', value: 18.7 },
  { label: 'K.250 (20.8 MPa)', value: 20.8 },
  { label: 'K.300 (24.9 MPa)', value: 24.9 },
  { label: 'K.350 (29.1 MPa)', value: 29.1 },
];

// --- LOGIKA ENKRIPSI KODE (ADMIN ONLY) ---
const SECRET_SALT = "WPR_ENGINE_2026";

const generateValidationCode = (seed: string) => {
  let hash = 0;
  const combined = seed + SECRET_SALT;
  for (let i = 0; i < combined.length; i++) {
    hash = ((hash << 5) - hash) + combined.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(36).toUpperCase().substring(0, 4);
};

const validateStructuralCode = (code: string) => {
  if (!code || !code.startsWith("WPR-")) return false;
  const parts = code.split("-");
  if (parts.length !== 3) return false;
  const expectedValidation = generateValidationCode(parts[1]);
  return parts[2] === expectedValidation;
};

const createNewPremiumCode = () => {
  const randomSeed = Math.random().toString(36).substring(2, 6).toUpperCase();
  const validation = generateValidationCode(randomSeed);
  return `WPR-${randomSeed}-${validation}`;
};

// --- VISUALISASI GAMBAR KERJA ---
const StructuralDrawing: React.FC<{
  type: MemberType;
  geo: GeometryProps;
  rebar: { count: number; area: number };
  slabSystem?: string;
  bondeck?: number;
  spacing?: number;
}> = ({ type, geo, rebar, slabSystem, bondeck, spacing }) => {
  const width = 300;
  const height = 220;
  const padding = 40;
  
  const getRebarLabel = () => {
    const db = REBAR_DATABASE.find(r => r.area === rebar.area);
    const wm = WIREMESH_DATABASE.find(w => w.area === rebar.area);
    return db?.label || wm?.label || "D?";
  };

  const renderContent = () => {
    const scale = Math.min((width - padding * 2) / (geo.width || 1000), (height - padding * 2) / (geo.height || 1000));
    const drawW = (geo.width || 1000) * scale;
    const drawH = (geo.height || 1000) * scale;
    const startX = (width - drawW) / 2;
    const startY = (height - drawH) / 2;

    if (type === MemberType.BEAM || type === MemberType.COLUMN) {
      const rebarRadius = 3;
      const c = geo.cover * scale;
      const positions = [];
      const n = rebar.count;
      const rows = 2; 
      const perRow = Math.ceil(n / rows);
      for(let i=0; i<n; i++) {
        const row = Math.floor(i / perRow);
        const col = i % perRow;
        const x = startX + c + (col * (drawW - 2*c) / Math.max(1, perRow - 1));
        const y = row === 0 ? startY + c : startY + drawH - c;
        positions.push({x, y});
      }
      return (
        <g>
          <rect x={startX} y={startY} width={drawW} height={drawH} fill="none" stroke="white" strokeWidth="2" />
          <rect x={startX + c} y={startY + c} width={drawW - 2*c} height={drawH - 2*c} fill="none" stroke="#f97316" strokeWidth="1" strokeDasharray="2" />
          {positions.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={rebarRadius} fill="#f97316" />
          ))}
          <text x={startX + drawW / 2} y={startY - 10} fill="#71717a" fontSize="10" textAnchor="middle" fontWeight="bold">b={geo.width}mm</text>
          <text x={startX - 10} y={startY + drawH / 2} fill="#71717a" fontSize="10" textAnchor="end" fontWeight="bold" transform={`rotate(-90, ${startX - 10}, ${startY + drawH / 2})`}>h={geo.height}mm</text>
          <text x={startX + drawW / 2} y={startY + drawH + 20} fill="#f97316" fontSize="10" textAnchor="middle" fontWeight="bold">{n} {getRebarLabel()}</text>
        </g>
      );
    }

    if (type === MemberType.SLAB) {
      const c = geo.cover * scale;
      const isWM = slabSystem === 'wiremesh';
      const isBondeck = bondeck && bondeck > 0;
      return (
        <g>
          <rect x={startX} y={startY} width={drawW} height={drawH} fill="none" stroke="white" strokeWidth="2" />
          {rebar.count >= 2 && (
            <line x1={startX + 5} y1={startY + c} x2={startX + drawW - 5} y2={startY + c} stroke="#f97316" strokeWidth="1.5" />
          )}
          <line x1={startX + 5} y1={startY + drawH - c} x2={startX + drawW - 5} y2={startY + drawH - c} stroke="#f97316" strokeWidth="1.5" />
          {isBondeck && (
            <path d={`M ${startX} ${startY + drawH} L ${startX + 10} ${startY + drawH - 5} L ${startX + 20} ${startY + drawH} L ${startX + 30} ${startY + drawH - 5} L ${drawW + startX} ${startY + drawH}`} fill="none" stroke="#71717a" strokeWidth="1" />
          )}
          <text x={startX + drawW / 2} y={startY - 10} fill="#71717a" fontSize="10" textAnchor="middle" fontWeight="bold">Strip 1000mm</text>
          <text x={startX - 10} y={startY + drawH / 2} fill="#71717a" fontSize="10" textAnchor="end" fontWeight="bold" transform={`rotate(-90, ${startX - 10}, ${startY + drawH / 2})`}>t={geo.height}mm</text>
          <text x={startX + drawW / 2} y={startY + drawH + 20} fill="#f97316" fontSize="10" textAnchor="middle" fontWeight="bold">
            {isWM ? `${rebar.count} Lapis ${getRebarLabel()}` : `D${getRebarLabel().replace('D','')} @ ${spacing}mm`}
          </text>
        </g>
      );
    }

    if (type === MemberType.FOOTING) {
      const c = geo.cover * scale;
      const gridCount = rebar.count;
      const step = (drawW - 2*c) / (gridCount - 1);
      return (
        <g>
          <rect x={startX} y={startY} width={drawW} height={drawH} fill="none" stroke="white" strokeWidth="2" />
          <rect x={startX + drawW/2 - 15} y={startY + drawH/2 - 15} width="30" height="30" fill="none" stroke="#71717a" strokeWidth="1" strokeDasharray="2" />
          {[...Array(gridCount)].map((_, i) => (
            <React.Fragment key={i}>
              <line x1={startX + c + (i * step)} y1={startY + c} x2={startX + c + (i * step)} y2={startY + drawH - c} stroke="#f97316" strokeWidth="0.8" />
              <line x1={startX + c} y1={startY + c + (i * step)} x2={startX + drawW - c} y2={startY + c + (i * step)} stroke="#f97316" strokeWidth="0.8" />
            </React.Fragment>
          ))}
          <text x={startX + drawW / 2} y={startY - 10} fill="#71717a" fontSize="10" textAnchor="middle" fontWeight="bold">B={geo.width}mm</text>
          <text x={startX - 10} y={startY + drawH / 2} fill="#71717a" fontSize="10" textAnchor="end" fontWeight="bold" transform={`rotate(-90, ${startX - 10}, ${startY + drawH / 2})`}>L={geo.length}mm</text>
          <text x={startX + drawW / 2} y={startY + drawH + 25} fill="#f97316" fontSize="10" textAnchor="middle" fontWeight="bold">{gridCount} {getRebarLabel()} (2 Arah)</text>
        </g>
      );
    }
  };

  return (
    <div className="flex flex-col items-center bg-zinc-900 p-6 rounded-3xl border border-zinc-800 mt-4">
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {renderContent()}
      </svg>
      <div className="mt-4 text-[9px] text-zinc-500 font-black uppercase tracking-widest text-center">
        Skema Penulangan {type} • Not for Construction
      </div>
    </div>
  );
};

const InputField: React.FC<{
  label: string;
  value: number;
  onChange: (val: number) => void;
  unit?: string;
  disabled?: boolean;
  isFail?: boolean;
  suggestion?: string;
}> = ({ label, value, onChange, unit, disabled, isFail, suggestion }) => (
  <div className="w-full relative">
    <label className={`flex items-center text-[10px] font-black mb-1.5 uppercase tracking-wider ${isFail ? 'text-rose-600 font-black' : 'text-zinc-500'}`}>
      {label} {unit && <span className={`ml-1 normal-case font-bold ${isFail ? 'text-rose-400' : 'text-zinc-400'}`}>({unit})</span>}
    </label>
    <div className="relative group">
      <input 
        type="number" 
        value={value} 
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))} 
        className={`w-full border-2 rounded-xl py-3 px-4 outline-none font-mono text-base font-bold transition-all placeholder:text-zinc-300 ${
          disabled 
          ? 'bg-zinc-100 border-zinc-200 text-zinc-400 cursor-not-allowed' 
          : isFail 
            ? 'bg-rose-50 border-rose-500 text-rose-900 focus:ring-4 focus:ring-rose-500/10'
            : 'bg-zinc-50 border-zinc-200 focus:ring-4 focus:ring-orange-500/10 focus:border-orange-500 focus:bg-white text-zinc-800'
        }`}
      />
      {suggestion && (
        <div className="absolute -bottom-6 left-0 right-0 flex items-center gap-1 text-[9px] font-black text-rose-600 uppercase italic animate-pulse">
          <i className="fas fa-arrow-up"></i> {suggestion}
        </div>
      )}
    </div>
  </div>
);

const AdminPanel: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [password, setPassword] = useState('');
  const [generatedCode, setGeneratedCode] = useState('');

  const handleLogin = () => {
    if (password === "adminwpr2026") {
      setIsAuthenticated(true);
    } else {
      alert("Password Salah!");
    }
  };

  const handleGenerate = () => {
    setGeneratedCode(createNewPremiumCode());
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(generatedCode);
    alert("Kode disalin ke clipboard!");
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[300] bg-zinc-950/95 flex items-center justify-center p-6 backdrop-blur-xl">
      <div className="bg-zinc-900 border border-zinc-800 p-8 rounded-[3rem] w-full max-w-md shadow-2xl relative animate-in fade-in zoom-in duration-300">
        <button onClick={onClose} className="absolute top-8 right-8 text-zinc-500 hover:text-white transition-colors">
          <i className="fas fa-times text-2xl"></i>
        </button>

        {!isAuthenticated ? (
          <div className="space-y-6 text-center">
            <i className="fas fa-user-shield text-5xl text-orange-500 mb-4"></i>
            <h2 className="text-2xl font-black text-white uppercase italic tracking-tighter">Admin Dashboard</h2>
            <p className="text-zinc-500 text-xs font-bold uppercase tracking-widest">Otentikasi Diperlukan</p>
            <input 
              type="password" 
              placeholder="Admin Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-zinc-800 border-2 border-zinc-700 rounded-2xl py-4 px-6 text-white text-center outline-none focus:border-orange-500"
            />
            <button 
              onClick={handleLogin}
              className="w-full bg-white text-zinc-900 py-4 rounded-2xl font-black uppercase tracking-widest text-xs"
            >
              LOG IN
            </button>
          </div>
        ) : (
          <div className="space-y-8 text-center">
             <i className="fas fa-microchip text-5xl text-emerald-500 mb-4"></i>
             <h2 className="text-2xl font-black text-white uppercase italic tracking-tighter">Code Generator</h2>
             <div className="bg-zinc-800 p-6 rounded-2xl border border-zinc-700 min-h-[100px] flex items-center justify-center">
                {generatedCode ? (
                  <p className="text-2xl font-mono font-black text-orange-500 tracking-widest">{generatedCode}</p>
                ) : (
                  <p className="text-zinc-600 text-[10px] font-black uppercase italic">Klik tombol di bawah untuk men-generate kode premium baru</p>
                )}
             </div>
             <div className="flex gap-4">
                <button 
                  onClick={handleGenerate}
                  className="flex-1 bg-orange-600 text-white py-4 rounded-2xl font-black uppercase tracking-widest text-[10px]"
                >
                  Generate Kode
                </button>
                {generatedCode && (
                  <button 
                    onClick={handleCopy}
                    className="flex-1 bg-emerald-600 text-white py-4 rounded-2xl font-black uppercase tracking-widest text-[10px]"
                  >
                    Copy Kode
                  </button>
                )}
             </div>
             <p className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest leading-relaxed">
                Kirim kode ini kepada pengguna yang telah melakukan pembayaran. Satu kode berlaku selamanya di perangkat mereka.
             </p>
          </div>
        )}
      </div>
    </div>
  );
};

const TrialExpiredOverlay: React.FC<{ onUnlock: (code: string) => void; onClose?: () => void; isOptional?: boolean }> = ({ onUnlock, onClose, isOptional }) => {
  const [code, setCode] = useState('');
  return (
    <div className="fixed inset-0 z-[200] bg-zinc-950/90 flex items-center justify-center p-6 backdrop-blur-xl">
      <div className="bg-zinc-900 border border-zinc-800 p-8 md:p-12 rounded-[3rem] w-full max-w-lg shadow-2xl text-center space-y-8 animate-in fade-in zoom-in duration-500 relative">
        {isOptional && (
          <button onClick={onClose} className="absolute top-8 right-8 text-zinc-500 hover:text-white transition-colors">
            <i className="fas fa-times text-xl"></i>
          </button>
        )}
        <div className="w-24 h-24 bg-orange-500/10 rounded-full flex items-center justify-center mx-auto border border-orange-500/20">
          <i className="fas fa-key text-4xl text-orange-500"></i>
        </div>
        <div className="space-y-3">
          <h2 className="text-3xl font-black tracking-tighter text-white uppercase italic">Aktivasi Premium</h2>
          <p className="text-zinc-400 text-sm leading-relaxed">Buka seluruh fitur analisis struktur profesional tanpa batas waktu dengan kode aktivasi resmi.</p>
        </div>
        <div className="space-y-4">
          <div className="relative">
            <input 
              type="text" 
              placeholder="Masukkan Kode Aktivasi..." 
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full bg-zinc-800 border-2 border-zinc-700 rounded-2xl py-4 px-6 text-white font-mono text-center tracking-widest outline-none focus:border-orange-500 transition-all"
            />
          </div>
          <button 
            onClick={() => onUnlock(code)}
            className="w-full bg-orange-600 hover:bg-orange-500 text-white py-4 rounded-2xl font-black uppercase tracking-widest text-sm shadow-xl shadow-orange-900/20 transition-all"
          >
            Aktifkan Sekarang
          </button>
        </div>
        <div className="pt-6 border-t border-zinc-800">
          <p className="text-[10px] text-zinc-500 font-bold uppercase mb-4 tracking-widest">Belum memiliki kode?</p>
          <button 
            onClick={() => window.open('https://wa.me/6281234567890?text=Halo%20Admin%20WPR%20STUDIO,%20saya%20ingin%20membeli%20kode%20Premium%20StructEngine%20Pro', '_blank')}
            className="flex items-center justify-center gap-3 mx-auto text-emerald-500 font-black uppercase text-[11px] tracking-widest hover:text-emerald-400 transition-colors"
          >
            <i className="fab fa-whatsapp text-lg"></i> Hubungi Admin (Payment)
          </button>
        </div>
      </div>
    </div>
  );
};

const ModalTC: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[400] bg-zinc-950/90 flex items-center justify-center p-6 backdrop-blur-xl">
      <div className="bg-white border border-zinc-200 p-8 md:p-12 rounded-[3rem] w-full max-w-2xl shadow-2xl relative overflow-y-auto max-h-[80vh] animate-in fade-in zoom-in duration-300">
        <button onClick={onClose} className="absolute top-8 right-8 text-zinc-400 hover:text-zinc-900 transition-colors">
          <i className="fas fa-times text-2xl"></i>
        </button>
        <div className="space-y-6">
          <h2 className="text-2xl font-black text-zinc-900 uppercase italic tracking-tighter">Syarat & Ketentuan Penggunaan</h2>
          <div className="space-y-4 text-sm text-zinc-600 leading-relaxed font-medium">
            <p>1. <strong>Tujuan Edukasi:</strong> Perangkat lunak ini dikembangkan oleh WPR Studio untuk tujuan edukasi, referensi awal, dan pemeriksaan cepat. Hasil perhitungan tidak boleh digunakan langsung untuk konstruksi tanpa verifikasi dari Insinyur Struktur profesional berlisensi.</p>
            <p>2. <strong>Tanggung Jawab:</strong> WPR Studio tidak bertanggung jawab atas kegagalan struktur, kerugian finansial, atau cedera yang diakibatkan oleh penggunaan aplikasi ini tanpa pengawasan ahli.</p>
            <p>3. <strong>Lisensi Premium:</strong> Satu kode aktivasi berlaku untuk satu perangkat selamanya. Kode yang telah dibeli tidak dapat dikembalikan atau dipindahkan ke perangkat lain.</p>
            <p>4. <strong>Standar Teknis:</strong> Algoritma perhitungan didasarkan pada SNI 2847:2019 dan SNI 1726:2019.</p>
          </div>
          <button onClick={onClose} className="w-full bg-zinc-900 text-white py-4 rounded-2xl font-black uppercase tracking-widest text-xs mt-4">SAYA MENGERTI & SETUJU</button>
        </div>
      </div>
    </div>
  );
};

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<MemberType>(MemberType.BEAM);
  const [isGeneratorMode, setIsGeneratorMode] = useState(true);
  const [showDrawing, setShowDrawing] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  // Trial & Premium State
  const [installDate, setInstallDate] = useState<number | null>(null);
  const [isPremium, setIsPremium] = useState<boolean>(false);
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [isUnlockModalManual, setIsUnlockModalManual] = useState<boolean>(false);
  
  // Admin Panel States
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [adminClickCount, setAdminClickCount] = useState(0);

  // States Utama
  const [materials, setMaterials] = useState<MaterialProps>({ fc: 20.8, fy: 420, fy_shear: 240 });
  const [geo, setGeo] = useState<GeometryProps>({ width: 300, height: 120, length: 3000, cover: 20 });
  const [loads, setLoads] = useState<LoadingProps>({ moment_u: 5, shear_u: 2, axial_u: 0, soil_capacity: 150 });
  const [rebar, setRebar] = useState({ count: 4, area: REBAR_DATABASE[4].area });
  const [bondeckThick, setBondeckThick] = useState(0);
  const [slabSystem, setSlabSystem] = useState<'wiremesh' | 'conventional'>('wiremesh');
  const [rebarSpacing, setRebarSpacing] = useState(150); 
  const [genData, setGenData] = useState({ dead: 4.5, live: 1.92, area: 1, floors: 1 });

  const [conclusion, setConclusion] = useState<string>('');
  const [showConclusion, setShowConclusion] = useState(false);

  useEffect(() => {
    const storedInstallDate = localStorage.getItem('wpr_install_date');
    const storedPremium = localStorage.getItem('wpr_premium_active');
    if (storedPremium === 'true') {
      setIsPremium(true);
    } else {
      let date: number;
      if (!storedInstallDate) {
        date = Date.now();
        localStorage.setItem('wpr_install_date', date.toString());
      } else {
        date = parseInt(storedInstallDate);
      }
      setInstallDate(date);
      const daysElapsed = (Date.now() - date) / (1000 * 60 * 60 * 24);
      if (daysElapsed > 7) {
        setIsLocked(true);
      }
    }
  }, []);

  const handleAdminClick = () => {
    setAdminClickCount(prev => {
      const next = prev + 1;
      if (next === 5) {
        setIsAdminOpen(true);
        return 0;
      }
      return next;
    });
    setTimeout(() => setAdminClickCount(0), 3000);
  };

  const handleUnlock = (code: string) => {
    if (validateStructuralCode(code)) {
      localStorage.setItem('wpr_premium_active', 'true');
      setIsPremium(true);
      setIsLocked(false);
      setIsUnlockModalManual(false);
      alert('Aktivasi Berhasil! Selamat datang di Layanan Premium WPR Studio.');
    } else {
      alert('Kode tidak valid.');
    }
  };

  const trialDaysRemaining = useMemo(() => {
    if (isPremium || !installDate) return 7;
    const remaining = 7 - (Date.now() - installDate) / (1000 * 60 * 60 * 24);
    return Math.max(0, Math.floor(remaining));
  }, [installDate, isPremium]);

  useEffect(() => {
    if (activeTab === MemberType.SLAB) {
      setGeo(prev => ({ ...prev, height: 120, width: 1000, cover: 20 }));
      setRebar(prev => ({ count: 2, area: WIREMESH_DATABASE[1].area })); 
    } else if (activeTab === MemberType.COLUMN) {
      setGeo(prev => ({ ...prev, width: 300, height: 300, cover: 40 }));
      setRebar(prev => ({ count: 4, area: REBAR_DATABASE[4].area }));
    } else if (activeTab === MemberType.FOOTING) {
      setGeo(prev => ({ ...prev, width: 1000, length: 1000, height: 300, cover: 50 }));
      setRebar(prev => ({ count: 6, area: REBAR_DATABASE[2].area })); 
    } else {
      setGeo(prev => ({ ...prev, width: 300, height: 500, length: 3000, cover: 40 }));
      setRebar(prev => ({ count: 4, area: REBAR_DATABASE[4].area }));
    }
    setShowDrawing(false);
    setShowConclusion(false);
  }, [activeTab]);

  useEffect(() => {
    if (isGeneratorMode) {
      const qu = (1.2 * genData.dead) + (1.6 * genData.live);
      if (activeTab === MemberType.BEAM || activeTab === MemberType.SLAB) {
        const q_line = qu * genData.area; 
        const L_m = geo.length / 1000;
        const Mu = (1/8) * q_line * L_m * L_m;
        const Vu = (1/2) * q_line * L_m;
        setLoads(prev => ({ ...prev, moment_u: Number(Mu.toFixed(2)), shear_u: Number(Vu.toFixed(2)) }));
      } else if (activeTab === MemberType.COLUMN || activeTab === MemberType.FOOTING) {
        const Pu = qu * (genData.area || 1) * genData.floors;
        setLoads(prev => ({ ...prev, axial_u: Number(Pu.toFixed(2)) }));
      }
    }
  }, [isGeneratorMode, genData, geo.length, activeTab]);

  const result = useMemo(() => {
    if (activeTab === MemberType.BEAM || activeTab === MemberType.SLAB) {
      let finalCount = rebar.count;
      let finalArea = rebar.area;
      if (activeTab === MemberType.SLAB && slabSystem === 'conventional') {
        finalCount = (1000 / Math.max(rebarSpacing, 50)) * rebar.count;
      }
      return calculateBeam(materials, geo, loads, finalCount, finalArea, activeTab === MemberType.SLAB, bondeckThick);
    }
    if (activeTab === MemberType.COLUMN) return calculateColumn(materials, geo, loads, rebar.count, rebar.area);
    if (activeTab === MemberType.FOOTING) return calculateFooting(materials, geo, loads, rebar.count, rebar.area);
    return null;
  }, [activeTab, materials, geo, loads, rebar, bondeckThick, slabSystem, rebarSpacing]);

  const isGlobalFail = result?.status === 'UNSAFE';

  const inputSugs = useMemo(() => {
    const sugs: Record<string, string> = {};
    if (!result || result.status === 'SAFE') return sugs;
    const reqAs = result.required_as;
    const barArea = rebar.area;
    if (activeTab === MemberType.BEAM || activeTab === MemberType.SLAB) {
      if (result.utilization_moment > 1 || result.provided_as < result.required_as) {
        sugs['height'] = activeTab === MemberType.SLAB ? "Pertebal Plat" : "Naikkan Tinggi (h)";
        if (activeTab === MemberType.BEAM) sugs['count'] = `Gunakan min. ${Math.ceil(reqAs / barArea)} batang`;
      }
      if (result.utilization_shear > 1) sugs['width'] = "Naikkan Lebar (b)";
    } else if (activeTab === MemberType.COLUMN) {
      if (result.utilization_axial && result.utilization_axial > 1) sugs['width'] = "Perbesar Dimensi Kolom";
    } else if (activeTab === MemberType.FOOTING) {
      if (result.utilization_axial && result.utilization_axial > 1) sugs['width'] = "Perlebar Dimensi B";
    }
    return sugs;
  }, [result, activeTab, bondeckThick, slabSystem, rebar]);

  const generateOfflineConclusion = () => {
    if (!result) return;
    
    let text = `BERITA ACARA ANALISIS TEKNIS (${activeTab.toUpperCase()})\n`;
    text += `==========================================\n\n`;
    text += `Berdasarkan parameter yang diinput, berikut adalah kesimpulan engineer otomatis (Offline):\n\n`;
    
    if (result.status === 'SAFE') {
      text += `✅ STATUS: AMAN (PASS)\n`;
      text += `Penampang struktur memiliki kapasitas yang memadai untuk memikul beban rencana sesuai SNI 2847.\n`;
      text += `Rasio utilisasi tertinggi berada pada angka ${(Math.max(result.utilization_moment || 0, result.utilization_shear || 0, result.utilization_axial || 0) * 100).toFixed(1)}%.\n`;
      text += `\nREKOMENDASI:\n- Struktur layak untuk dilanjutkan ke tahap detail konstruksi.\n- Pastikan pelaksanaan di lapangan sesuai dengan mutu material yang direncanakan.`;
    } else {
      text += `❌ STATUS: TIDAK AMAN (FAIL)\n`;
      text += `Ditemukan kegagalan pada elemen struktur dengan utilisasi melebihi 100%.\n\n`;
      text += `POIN KEGAGALAN:\n`;
      result.messages.forEach(msg => text += `- ${msg}\n`);
      
      text += `\nSOLUSI TEKNIS ENGINEER:\n`;
      if (result.utilization_moment > 1) {
        text += `1. PERKUAT LENTUR: Perlu penambahan tinggi penampang (h) atau penambahan jumlah tulangan tarik.\n`;
      }
      if (result.utilization_shear > 1) {
        text += `2. PERKUAT GESER: Perbesar dimensi lebar (b) atau naikkan mutu beton (f'c) untuk menambah nilai Vc.\n`;
      }
      if (result.utilization_axial > 1) {
        text += `3. PERBESAR DIMENSI: Penampang beton tidak mampu menahan beban aksial tekan. Perbesar dimensi total elemen.\n`;
      }
      if (result.provided_as < result.required_as) {
        text += `4. TULANGAN MINIMUM: Luas tulangan terpasang di bawah syarat minimum SNI. Tambahkan diameter atau jumlah batang.\n`;
      }
    }
    
    text += `\n\nCatatan: Analisis ini dihitung secara matematis menggunakan standar SNI 2847:2019 (Offline Mode).`;
    setConclusion(text);
    setShowConclusion(true);
  };

  const exportToWord = () => {
    if (!conclusion) return;
    
    // Format HTML sederhana agar Word bisa membacanya dengan rapi
    const htmlContent = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head><meta charset="utf-8"><title>Resume Analisis Struktur</title>
      <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; }
        h1 { color: #f97316; border-bottom: 2px solid #f97316; padding-bottom: 10px; }
        .footer { font-size: 10px; color: #777; margin-top: 50px; border-top: 1px solid #ddd; padding-top: 10px; }
        pre { white-space: pre-wrap; background: #f4f4f5; padding: 20px; border-radius: 10px; border: 1px solid #e4e4e7; }
      </style>
      </head>
      <body>
        <h1>LAPORAN ANALISIS STRUKTUR - WPR STUDIO</h1>
        <pre>${conclusion}</pre>
        <div class="footer">Dibuat secara otomatis melalui aplikasi StructEngine Pro (Offline Mode). Hak Cipta &copy; 2026 WPR Studio.</div>
      </body>
      </html>
    `;

    const blob = new Blob(['\ufeff', htmlContent], {
      type: 'application/msword'
    });

    const fileName = `Analysis_${activeTab}_${new Date().getTime()}.doc`;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    alert(`Export Berhasil!\n\nFile: ${fileName}\n\nLokasi Penyimpanan:\nFile telah tersimpan di folder 'Downloads' atau 'Unduhan' pada memori internal ponsel Anda.`);
  };

  const chartData = [
    { name: activeTab === MemberType.FOOTING ? 'Tanah' : (activeTab === MemberType.COLUMN ? 'Aksial' : 'Momen'), demand: (activeTab === MemberType.FOOTING ? (loads.axial_u || 0) / ((geo.width * geo.length) / 1000000) : (activeTab === MemberType.COLUMN ? loads.axial_u : loads.moment_u)) || 0, capacity: (activeTab === MemberType.FOOTING ? loads.soil_capacity : (activeTab === MemberType.COLUMN ? result?.phi_Pn : result?.phi_Mn)) || 0 },
    { name: activeTab === MemberType.FOOTING ? 'Pons' : 'Geser', demand: activeTab === MemberType.FOOTING ? (result?.utilization_shear ? (result.phi_Vn * result.utilization_shear) : 0) : loads.shear_u, capacity: result?.phi_Vn || 0 },
  ];

  return (
    <div className="min-h-screen bg-zinc-50 pb-12 font-sans selection:bg-orange-100 selection:text-orange-900 relative">
      {(isLocked || isUnlockModalManual) && (
        <TrialExpiredOverlay 
          onUnlock={handleUnlock} 
          onClose={() => setIsUnlockModalManual(false)} 
          isOptional={isUnlockModalManual && !isLocked} 
        />
      )}
      
      <AdminPanel isOpen={isAdminOpen} onClose={() => setIsAdminOpen(false)} />
      
      <header className="bg-zinc-950 text-white p-6 shadow-2xl sticky top-0 z-50 border-b border-zinc-800">
        <div className="container mx-auto flex justify-between items-center">
          <div className="flex items-center gap-4">
            <div>
              <h1 className="text-xl font-black tracking-tighter flex items-center gap-3">
                <i className="fas fa-building-columns text-orange-500 drop-shadow-[0_0_12px_rgba(249,115,22,0.6)]"></i>
                <span className="tracking-tighter">
                  <span className="text-orange-500">WPR</span>
                  <span className="text-zinc-100">.STRUCTURE ANALYSIS</span>
                </span>
              </h1>
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] mt-1 select-none">
                <span className="text-zinc-500">SNI 2847:2019 • </span>
                <span className="text-white">dibuat oleh </span>
                <span onClick={handleAdminClick} className="text-orange-500 cursor-pointer hover:text-orange-400 transition-colors">WPR Studio</span>
              </p>
            </div>
            
            {isPremium ? (
              <div className="px-4 py-1.5 rounded-full flex items-center gap-2 border bg-emerald-500/10 border-emerald-500/30 text-emerald-400">
                <i className="fas fa-crown text-[10px]"></i>
                <span className="text-[9px] font-black uppercase tracking-widest">Premium Active</span>
              </div>
            ) : (
              <button 
                onClick={() => setIsUnlockModalManual(true)}
                className="px-4 py-1.5 rounded-full flex items-center gap-2 border bg-orange-500/20 border-orange-500/50 text-orange-400 hover:bg-orange-500 transition-all group shadow-lg"
              >
                <i className="fas fa-unlock-keyhole text-[10px]"></i>
                <span className="text-[9px] font-black uppercase tracking-widest flex items-center gap-2">
                  Unlock Premium <span className="text-[8px] opacity-60 font-medium normal-case italic">({trialDaysRemaining} Hari Sisa)</span>
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      <nav className="bg-white border-b border-zinc-200 flex overflow-x-auto sticky top-[88px] z-40 shadow-sm scrollbar-hide">
        {Object.values(MemberType).map((type) => (
          <button 
            key={type} 
            onClick={() => setActiveTab(type)} 
            className={`flex-1 py-4 px-6 text-[10px] font-black uppercase tracking-[0.2em] transition-all border-b-4 ${
              activeTab === type 
                ? 'border-orange-500 text-orange-600 bg-orange-50/30' 
                : 'border-transparent text-zinc-400 hover:text-zinc-600 hover:bg-zinc-50'
            }`}
          >
            {type}
          </button>
        ))}
      </nav>

      <main className="container mx-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-8 mt-6 mb-16">
        <div className="lg:col-span-4 space-y-6">
          <section className={`bg-white rounded-3xl shadow-sm border p-6 transition-all duration-300 ${isGlobalFail ? 'border-rose-400 bg-rose-50/20' : 'border-zinc-200'}`}>
            <h3 className={`text-[10px] font-black uppercase tracking-widest flex items-center mb-5 ${isGlobalFail ? 'text-rose-700' : 'text-zinc-800'}`}>
              <i className="fas fa-flask mr-2 text-orange-500"></i>Data Material
            </h3>
            <div className="w-full relative">
              <label className={`text-[10px] font-black mb-1.5 uppercase tracking-wider block ${isGlobalFail ? 'text-rose-600 font-black' : 'text-zinc-500'}`}>Mutu Beton (K / f'c)</label>
              <select 
                value={materials.fc}
                className={`w-full border-2 rounded-xl py-3 px-4 outline-none font-bold text-sm transition-all ${isGlobalFail ? 'bg-rose-50 border-rose-500 text-rose-900' : 'bg-zinc-50 border-zinc-200'}`}
                onChange={(e) => setMaterials({...materials, fc: Number(e.target.value)})}
              >
                {CONCRETE_GRADES.map(g => <option key={g.label} value={g.value}>{g.label}</option>)}
              </select>
            </div>
          </section>

          <section className={`bg-white rounded-3xl shadow-sm border p-6 transition-all duration-300 ${isGlobalFail ? 'border-rose-400 bg-rose-50/20' : 'border-zinc-200'}`}>
            <h3 className={`text-[10px] font-black uppercase tracking-widest flex items-center mb-5 ${isGlobalFail ? 'text-rose-700' : 'text-zinc-800'}`}>
              <i className="fas fa-ruler-combined mr-2 text-orange-500"></i>Geometri {activeTab}
            </h3>
            <div className="grid grid-cols-2 gap-y-10 gap-x-4">
              <InputField label="Lebar (b/B)" unit="mm" value={geo.width} onChange={(v) => setGeo({...geo, width: v})} isFail={isGlobalFail} suggestion={inputSugs['width']} />
              <InputField label="Tinggi (h/H)" unit="mm" value={geo.height} onChange={(v) => setGeo({...geo, height: v})} isFail={isGlobalFail} suggestion={inputSugs['height']} />
              <InputField label="Panjang (L)" unit="mm" value={geo.length} onChange={(v) => setGeo({...geo, length: v})} isFail={isGlobalFail} suggestion={inputSugs['length']} />
              <InputField label="Selimut" unit="mm" value={geo.cover} onChange={(v) => setGeo({...geo, cover: v})} isFail={isGlobalFail} />
            </div>
          </section>

          <section className={`bg-white rounded-3xl shadow-sm border p-6 transition-all duration-300 ${isGlobalFail ? 'border-rose-400 bg-rose-50/20' : 'border-zinc-200'}`}>
            <h3 className={`text-[10px] font-black uppercase tracking-widest flex items-center mb-5 ${isGlobalFail ? 'text-rose-700' : 'text-zinc-800'}`}>
              <i className="fas fa-layer-group mr-2 text-orange-500"></i>Penulangan
            </h3>
            <div className="grid grid-cols-2 gap-y-10 gap-x-4">
              <InputField label="Jumlah" value={rebar.count} onChange={(v) => setRebar({...rebar, count: v})} isFail={isGlobalFail} suggestion={inputSugs['count']} />
              <div className="w-full">
                <label className="text-[10px] font-black mb-1.5 uppercase tracking-wider block text-zinc-500">Diameter</label>
                <select className="w-full border-2 rounded-xl py-3 px-4 font-bold text-sm bg-zinc-50" onChange={(e) => setRebar({...rebar, area: Number(e.target.value)})}>
                  {REBAR_DATABASE.map(r => <option key={r.label} value={r.area} selected={r.area === rebar.area}>{r.label}</option>)}
                </select>
              </div>
            </div>
          </section>

          <section className="bg-orange-50 rounded-3xl shadow-sm border-2 border-orange-200 p-6">
            <h3 className="text-[10px] font-black uppercase tracking-widest flex items-center mb-5 text-orange-700">
              <i className="fas fa-bolt-lightning mr-2"></i>Analisa Beban
            </h3>
            <div className="space-y-4">
              <InputField label="Momen (Mu)" unit="kNm" value={loads.moment_u} onChange={(v) => setLoads({...loads, moment_u: v})} isFail={isGlobalFail} />
              <InputField label="Geser (Vu)" unit="kN" value={loads.shear_u} onChange={(v) => setLoads({...loads, shear_u: v})} isFail={isGlobalFail} />
              {(activeTab === MemberType.COLUMN || activeTab === MemberType.FOOTING) && (
                <InputField label="Aksial (Pu)" unit="kN" value={loads.axial_u || 0} onChange={(v) => setLoads({...loads, axial_u: v})} isFail={isGlobalFail} />
              )}
            </div>
          </section>
        </div>

        <div className="lg:col-span-8 space-y-8">
          <div className={`rounded-[2.5rem] p-8 md:p-10 flex flex-col md:flex-row items-center justify-between shadow-2xl transition-all border-8 ${
            result?.status === 'SAFE' ? 'bg-emerald-950 border-emerald-500 text-white' : 'bg-rose-950 border-rose-600 text-white'
          }`}>
            <div className="space-y-4 text-center md:text-left w-full md:w-3/4">
              <p className="text-[11px] uppercase font-black opacity-40 tracking-[0.5em]">Capacity Validation</p>
              <h3 className="text-5xl md:text-6xl font-black italic tracking-tighter">
                {result?.status === 'SAFE' ? <span>SAFETY: <span className="text-emerald-400">PASS</span></span> : <span>SAFETY: <span className="text-rose-400">FAIL</span></span>}
              </h3>
            </div>
            <div className={`text-8xl md:text-9xl opacity-20 mt-8 md:mt-0 ${result?.status === 'SAFE' ? 'text-emerald-400' : 'text-rose-400'}`}>
              <i className={result?.status === 'SAFE' ? 'fas fa-shield-check' : 'fas fa-circle-xmark'}></i>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="bg-white rounded-[2rem] shadow-sm p-8 border border-zinc-200">
              <h3 className="text-[11px] font-black uppercase text-zinc-400 mb-8 flex items-center gap-2 tracking-widest">
                <i className="fas fa-chart-bar text-orange-500"></i> Rasio Utilisasi
              </h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} layout="vertical" margin={{ left: -10, right: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f4f4f5" />
                    <XAxis type="number" domain={[0, 'dataMax + 20']} hide />
                    <YAxis dataKey="name" type="category" fontSize={10} tickLine={false} axisLine={false} fontWeight="900" stroke="#71717a" />
                    <Tooltip cursor={{fill: '#fff7ed'}} />
                    <Bar dataKey="demand" fill={isGlobalFail ? "#e11d48" : "#f97316"} radius={[0, 12, 12, 0]} barSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-[2rem] shadow-sm p-8 border border-zinc-200">
              <h3 className="text-[11px] font-black uppercase text-zinc-400 mb-8 flex items-center gap-2 tracking-widest">
                <i className="fas fa-table-list text-orange-500"></i> Kapasitas Desain
              </h3>
              <div className="space-y-3">
                {[
                  { label: "Lentur (φMn)", val: result?.phi_Mn, unit: "kNm" },
                  { label: "Geser (φVn)", val: result?.phi_Vn, unit: "kN" },
                  { label: "Baja Perlu (As)", val: result?.required_as, unit: "mm²" },
                  { label: "Baja Ada (As)", val: result?.provided_as, unit: "mm²" }
                ].map((item, idx) => (
                  <div key={idx} className="p-4 rounded-2xl border border-zinc-100 flex justify-between items-center bg-zinc-50">
                    <span className="text-[10px] font-black uppercase text-zinc-500">{item.label}</span>
                    <span className="text-sm font-black font-mono">{item.val?.toFixed(1)} <span className="text-[10px] font-sans text-zinc-400">{item.unit}</span></span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          
          <div className="bg-zinc-950 text-white rounded-[2.5rem] shadow-2xl p-10 border-t-8 border-orange-500 overflow-hidden text-center">
            <div className="flex flex-col sm:flex-row justify-center gap-4">
              <button onClick={generateOfflineConclusion} className="flex-1 bg-orange-600 text-white text-[10px] px-6 py-4 rounded-2xl font-black shadow-2xl hover:bg-orange-500 transition-all flex items-center justify-center gap-3 tracking-widest uppercase">
                <i className="fas fa-file-invoice"></i> Buat Resume Analisis (Offline)
              </button>
              <button onClick={() => setShowDrawing(!showDrawing)} className="flex-1 bg-zinc-800 text-white text-[10px] px-6 py-4 rounded-2xl font-black shadow-2xl hover:bg-zinc-700 transition-all flex items-center justify-center gap-3 tracking-widest uppercase">
                <i className="fas fa-pencil-ruler"></i> {showDrawing ? "Sembunyikan Gambar" : "Hasilkan Gambar Kerja"}
              </button>
            </div>
            {showDrawing && (
              <div className="animate-in fade-in zoom-in-95 duration-300">
                <StructuralDrawing type={activeTab} geo={geo} rebar={rebar} />
              </div>
            )}
            {showConclusion && conclusion && (
              <div className="mt-8 space-y-4 animate-in slide-in-from-bottom-4 duration-500">
                <div className="bg-zinc-900 p-8 rounded-3xl border border-zinc-800 text-[12px] leading-relaxed font-mono text-zinc-300 text-left whitespace-pre-wrap">
                  {conclusion}
                </div>
                <div className="flex justify-end gap-3">
                  <button 
                    onClick={exportToWord}
                    className="bg-zinc-100 text-zinc-900 text-[10px] px-6 py-3 rounded-xl font-black shadow-xl hover:bg-white transition-all flex items-center gap-2 uppercase tracking-widest"
                  >
                    <i className="fas fa-file-word text-blue-600"></i> Simpan ke MS Word (.doc)
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="container mx-auto px-4 py-8 mt-12 border-t border-zinc-200">
        <div className="flex flex-col md:flex-row justify-between items-center gap-6 text-center md:text-left">
          <div className="space-y-1">
            <p className="text-[10px] font-black text-zinc-800 uppercase tracking-widest">&copy; 2026 Qadryansyah Dr. WPR STUDIO</p>
            <p className="text-[9px] text-zinc-500 font-bold uppercase tracking-tighter">100% Offline Structural Calculation Standard SNI 2847</p>
          </div>
          <button onClick={() => setIsModalOpen(true)} className="text-xs font-black text-orange-600 hover:text-orange-700 uppercase tracking-widest transition-colors">Syarat & Ketentuan</button>
        </div>
      </footer>
      <ModalTC isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </div>
  );
};

export default App;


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
      return (
        <g>
          <rect x={startX} y={startY} width={drawW} height={drawH} fill="none" stroke="white" strokeWidth="2" />
          <line x1={startX + 5} y1={startY + drawH - c} x2={startX + drawW - 5} y2={startY + drawH - c} stroke="#f97316" strokeWidth="1.5" />
          <text x={startX + drawW / 2} y={startY - 10} fill="#71717a" fontSize="10" textAnchor="middle" fontWeight="bold">Strip 1000mm</text>
          <text x={startX - 10} y={startY + drawH / 2} fill="#71717a" fontSize="10" textAnchor="end" fontWeight="bold" transform={`rotate(-90, ${startX - 10}, ${startY + drawH / 2})`}>t={geo.height}mm</text>
          <text x={startX + drawW / 2} y={startY + drawH + 20} fill="#f97316" fontSize="10" textAnchor="middle" fontWeight="bold">{getRebarLabel()}</text>
        </g>
      );
    }

    if (type === MemberType.FOOTING) {
      const c = geo.cover * scale;
      return (
        <g>
          <rect x={startX} y={startY} width={drawW} height={drawH} fill="none" stroke="white" strokeWidth="2" />
          <rect x={startX + drawW/2 - 15} y={startY + drawH/2 - 15} width="30" height="30" fill="none" stroke="#71717a" strokeWidth="1" strokeDasharray="2" />
          <text x={startX + drawW / 2} y={startY - 10} fill="#71717a" fontSize="10" textAnchor="middle" fontWeight="bold">B={geo.width}mm</text>
          <text x={startX + drawW / 2} y={startY + drawH + 25} fill="#f97316" fontSize="10" textAnchor="middle" fontWeight="bold">{rebar.count} {getRebarLabel()} (2 Arah)</text>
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
        Skema Penulangan {type} • SNI 2847 Compliance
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
}> = ({ label, value, onChange, unit, disabled, isFail }) => (
  <div className="w-full relative">
    <label className={`flex items-center text-[10px] font-black mb-1.5 uppercase tracking-wider ${isFail ? 'text-rose-600' : 'text-zinc-500'}`}>
      {label} {unit && <span className="ml-1 normal-case font-bold">({unit})</span>}
    </label>
    <input 
      type="number" 
      value={value} 
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))} 
      className={`w-full border-2 rounded-xl py-3 px-4 outline-none font-mono text-base font-bold transition-all ${
        disabled 
        ? 'bg-zinc-100 border-zinc-200 text-zinc-400 cursor-not-allowed' 
        : isFail 
          ? 'bg-rose-50 border-rose-500 text-rose-900'
          : 'bg-zinc-50 border-zinc-200 focus:border-orange-500 focus:bg-white text-zinc-800'
      }`}
    />
  </div>
);

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<MemberType>(MemberType.BEAM);
  const [showDrawing, setShowDrawing] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  
  const [materials, setMaterials] = useState<MaterialProps>({ fc: 20.8, fy: 420, fy_shear: 240 });
  const [geo, setGeo] = useState<GeometryProps>({ width: 300, height: 500, length: 3000, cover: 40 });
  const [loads, setLoads] = useState<LoadingProps>({ moment_u: 50, shear_u: 30, axial_u: 0, soil_capacity: 150 });
  const [rebar, setRebar] = useState({ count: 4, area: REBAR_DATABASE[4].area });

  useEffect(() => {
    if (activeTab === MemberType.SLAB) {
      setGeo({ width: 1000, height: 120, length: 3000, cover: 20 });
      setLoads({ moment_u: 15, shear_u: 10, axial_u: 0 });
    } else if (activeTab === MemberType.COLUMN) {
      setGeo({ width: 300, height: 300, length: 3500, cover: 40 });
      setLoads({ moment_u: 10, shear_u: 5, axial_u: 500 });
    } else if (activeTab === MemberType.FOOTING) {
      setGeo({ width: 1200, length: 1200, height: 350, cover: 75 });
      setLoads({ moment_u: 0, shear_u: 0, axial_u: 800, soil_capacity: 150 });
    } else {
      setGeo({ width: 300, height: 500, length: 3000, cover: 40 });
      setLoads({ moment_u: 50, shear_u: 30, axial_u: 0 });
    }
  }, [activeTab]);

  const result = useMemo(() => {
    if (activeTab === MemberType.BEAM || activeTab === MemberType.SLAB) {
      return calculateBeam(materials, geo, loads, rebar.count, rebar.area, activeTab === MemberType.SLAB);
    }
    if (activeTab === MemberType.COLUMN) return calculateColumn(materials, geo, loads, rebar.count, rebar.area);
    if (activeTab === MemberType.FOOTING) return calculateFooting(materials, geo, loads, rebar.count, rebar.area);
    return null;
  }, [activeTab, materials, geo, loads, rebar]);

  const chartData = [
    { name: 'Lentur', demand: loads.moment_u, capacity: result?.phi_Mn || 0 },
    { name: 'Geser', demand: loads.shear_u, capacity: result?.phi_Vn || 0 },
    ...(activeTab === MemberType.COLUMN ? [{ name: 'Aksial', demand: loads.axial_u || 0, capacity: result?.phi_Pn || 0 }] : []),
    ...(activeTab === MemberType.FOOTING ? [{ name: 'Tanah', demand: (loads.axial_u || 0) / ((geo.width * geo.length) / 1e6), capacity: loads.soil_capacity || 0 }] : [])
  ];

  return (
    <div className="min-h-screen bg-zinc-50 pb-12 font-sans">
      <header className="bg-zinc-950 text-white p-6 shadow-xl sticky top-0 z-50 border-b border-zinc-800">
        <div className="container mx-auto flex justify-between items-center">
          <h1 className="text-xl font-black tracking-tighter flex items-center gap-3">
            <i className="fas fa-microchip text-orange-500"></i>
            <span>STRUCTENGINE <span className="text-orange-500">PRO</span></span>
          </h1>
          <div className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest hidden md:block">
            SNI 2847:2019 • Offline Mode
          </div>
        </div>
      </header>

      <nav className="bg-white border-b border-zinc-200 flex overflow-x-auto sticky top-[72px] z-40">
        {Object.values(MemberType).map((type) => (
          <button 
            key={type} 
            onClick={() => setActiveTab(type)} 
            className={`flex-1 py-4 px-6 text-[10px] font-black uppercase tracking-widest transition-all border-b-4 ${
              activeTab === type ? 'border-orange-500 text-orange-600 bg-orange-50/30' : 'border-transparent text-zinc-400'
            }`}
          >
            {type}
          </button>
        ))}
      </nav>

      <main className="container mx-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-8 mt-6">
        <div className="lg:col-span-4 space-y-6">
          <section className="bg-white rounded-3xl shadow-sm border p-6">
            <h3 className="text-[10px] font-black uppercase tracking-widest flex items-center mb-5 text-zinc-800">
              <i className="fas fa-flask mr-2 text-orange-500"></i>Data Material
            </h3>
            <div className="space-y-4">
              <InputField label="Mutu Beton (fc)" unit="MPa" value={materials.fc} onChange={(v) => setMaterials({...materials, fc: v})} />
              <InputField label="Leleh Baja (fy)" unit="MPa" value={materials.fy} onChange={(v) => setMaterials({...materials, fy: v})} />
            </div>
          </section>

          <section className="bg-white rounded-3xl shadow-sm border p-6">
            <h3 className="text-[10px] font-black uppercase tracking-widest flex items-center mb-5 text-zinc-800">
              <i className="fas fa-ruler-combined mr-2 text-orange-500"></i>Geometri
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <InputField label="Lebar (b)" unit="mm" value={geo.width} onChange={(v) => setGeo({...geo, width: v})} />
              <InputField label="Tinggi (h)" unit="mm" value={geo.height} onChange={(v) => setGeo({...geo, height: v})} />
              <InputField label="Panjang" unit="mm" value={geo.length} onChange={(v) => setGeo({...geo, length: v})} />
              <InputField label="Selimut" unit="mm" value={geo.cover} onChange={(v) => setGeo({...geo, cover: v})} />
            </div>
          </section>

          <section className="bg-orange-50 rounded-3xl shadow-sm border-2 border-orange-100 p-6">
            <h3 className="text-[10px] font-black uppercase tracking-widest flex items-center mb-5 text-orange-700">
              <i className="fas fa-bolt-lightning mr-2"></i>Analisa Beban
            </h3>
            <div className="space-y-4">
              <InputField label="Momen (Mu)" unit="kNm" value={loads.moment_u} onChange={(v) => setLoads({...loads, moment_u: v})} />
              <InputField label="Geser (Vu)" unit="kN" value={loads.shear_u} onChange={(v) => setLoads({...loads, shear_u: v})} />
              {(activeTab === MemberType.COLUMN || activeTab === MemberType.FOOTING) && (
                <InputField label="Aksial (Pu)" unit="kN" value={loads.axial_u || 0} onChange={(v) => setLoads({...loads, axial_u: v})} />
              )}
            </div>
          </section>
        </div>

        <div className="lg:col-span-8 space-y-8">
          <div className={`rounded-[2.5rem] p-10 flex flex-col md:flex-row items-center justify-between shadow-2xl transition-all border-8 ${
            result?.status === 'SAFE' ? 'bg-emerald-950 border-emerald-500 text-white' : 'bg-rose-950 border-rose-600 text-white'
          }`}>
            <div>
              <p className="text-[10px] uppercase font-black opacity-40 tracking-[0.5em] mb-2">Technical Validation</p>
              <h3 className="text-5xl font-black italic tracking-tighter">
                {result?.status === 'SAFE' ? 'STATUS: PASS' : 'STATUS: FAIL'}
              </h3>
              <div className="mt-4 flex flex-wrap gap-2">
                {result?.messages.map((m, i) => (
                  <span key={i} className="bg-white/10 text-[9px] font-bold px-3 py-1 rounded-full uppercase">{m}</span>
                ))}
              </div>
            </div>
            <i className={`text-8xl opacity-20 mt-8 md:mt-0 fas ${result?.status === 'SAFE' ? 'fa-shield-check' : 'fa-circle-xmark'}`}></i>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="bg-white rounded-[2rem] shadow-sm p-8 border border-zinc-200">
              <h3 className="text-[10px] font-black uppercase text-zinc-400 mb-6 flex items-center gap-2">
                <i className="fas fa-chart-line text-orange-500"></i> Kapasitas vs Beban
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f1f1" />
                    <XAxis dataKey="name" fontSize={10} fontWeight="bold" />
                    <YAxis hide />
                    <Tooltip cursor={{fill: '#fff7ed'}} />
                    <Bar dataKey="capacity" fill="#10b981" radius={[8, 8, 0, 0]} name="Kapasitas (φRn)" />
                    <Bar dataKey="demand" fill="#f97316" radius={[8, 8, 0, 0]} name="Beban (Ru)" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-[2rem] shadow-sm p-8 border border-zinc-200">
              <h3 className="text-[10px] font-black uppercase text-zinc-400 mb-6 flex items-center gap-2">
                <i className="fas fa-list-check text-orange-500"></i> Ringkasan SNI
              </h3>
              <div className="space-y-3">
                <div className="p-4 rounded-2xl border bg-zinc-50 flex justify-between items-center">
                  <span className="text-[10px] font-black text-zinc-500 uppercase">Luas Baja Perlu</span>
                  <span className="text-sm font-black font-mono">{result?.required_as.toFixed(0)} mm²</span>
                </div>
                <div className="p-4 rounded-2xl border bg-zinc-50 flex justify-between items-center">
                  <span className="text-[10px] font-black text-zinc-500 uppercase">Luas Baja Ada</span>
                  <span className={`text-sm font-black font-mono ${result && result.provided_as < result.required_as ? 'text-rose-600' : 'text-emerald-600'}`}>
                    {result?.provided_as.toFixed(0)} mm²
                  </span>
                </div>
              </div>
              <button 
                onClick={() => setShowDetails(!showDetails)}
                className="w-full mt-6 py-3 rounded-xl border-2 border-zinc-100 text-[9px] font-black uppercase tracking-widest hover:bg-zinc-50 transition-all"
              >
                {showDetails ? 'Tutup Detail' : 'Lihat Detail Perhitungan'}
              </button>
            </div>
          </div>

          {showDetails && result && (
            <div className="bg-white rounded-[2rem] shadow-2xl p-8 border-t-8 border-orange-500 animate-in slide-in-from-bottom-4">
              <h3 className="text-[11px] font-black uppercase text-zinc-800 mb-6 tracking-widest">Langkah Perhitungan (SNI 2847:2019)</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {result.details.map((d, i) => (
                  <div key={i} className="p-4 rounded-xl border border-zinc-100 bg-zinc-50/50">
                    <p className="text-[9px] font-bold text-zinc-400 uppercase mb-1">{d.label}</p>
                    <p className="text-base font-black text-zinc-800">{d.value}</p>
                    {d.formula && <p className="text-[8px] font-mono text-orange-600 mt-2">Formula: {d.formula}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-zinc-950 rounded-[2.5rem] p-8 text-center border border-zinc-800">
            <button 
              onClick={() => setShowDrawing(!showDrawing)}
              className="bg-white text-zinc-950 px-8 py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest hover:bg-orange-500 hover:text-white transition-all shadow-xl"
            >
              {showDrawing ? 'Sembunyikan Gambar' : 'Hasilkan Gambar Kerja'}
            </button>
            {showDrawing && <StructuralDrawing type={activeTab} geo={geo} rebar={rebar} />}
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;

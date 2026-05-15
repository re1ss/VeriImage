import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Upload, 
  Image as ImageIcon, 
  ShieldAlert, 
  LineChart, 
  Search, 
  Zap, 
  Info, 
  Download,
  Terminal,
  ScanSearch,
  Eye,
  Maximize2,
  FileCode
} from 'lucide-react';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';
import { getHistogramData, applySobel, performELA, HistogramData } from './lib/imageProcessing.ts';

export default function App() {
  const [image, setImage] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [analyzing, setAnalyzing] = useState(false);
  const [histogramData, setHistogramData] = useState<HistogramData[]>([]);
  const [elaMultiplier, setElaMultiplier] = useState(20);
  
  const originalCanvasRef = useRef<HTMLCanvasElement>(null);
  const elaCanvasRef = useRef<HTMLCanvasElement>(null);
  const sobelCanvasRef = useRef<HTMLCanvasElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setFileName(file.name);
      const reader = new FileReader();
      reader.onload = (event) => {
        setImage(event.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const processImage = async () => {
    if (!image || !originalCanvasRef.current) return;
    setAnalyzing(true);

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = image;
    
    await new Promise((resolve) => {
      img.onload = async () => {
        const canvas = originalCanvasRef.current!;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;

        // Max dimension for processing
        const MAX_DIM = 800;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_DIM) {
            height *= MAX_DIM / width;
            width = MAX_DIM;
          }
        } else {
          if (height > MAX_DIM) {
            width *= MAX_DIM / height;
            height = MAX_DIM;
          }
        }

        canvas.width = width;
        canvas.height = height;
        ctx.drawImage(img, 0, 0, width, height);

        const imageData = ctx.getImageData(0, 0, width, height);

        // 1. Histogram
        const hist = getHistogramData(imageData);
        setHistogramData(hist);

        // 2. Sobel
        if (sobelCanvasRef.current) {
          const sobelCtx = sobelCanvasRef.current.getContext('2d')!;
          sobelCanvasRef.current.width = width;
          sobelCanvasRef.current.height = height;
          const sobelResult = applySobel(imageData);
          sobelCtx.putImageData(sobelResult, 0, 0);
        }

        // 3. ELA
        if (elaCanvasRef.current) {
          try {
            const elaResult = await performELA(canvas, 0.95, elaMultiplier);
            elaCanvasRef.current.width = width;
            elaCanvasRef.current.height = height;
            const elaCtx = elaCanvasRef.current.getContext('2d')!;
            elaCtx.putImageData(elaResult, 0, 0);
          } catch (err) {
            console.error("ELA error:", err);
          }
        }

        setAnalyzing(false);
        resolve(null);
      };
    });
  };

  useEffect(() => {
    if (image) {
      processImage();
    }
  }, [image, elaMultiplier]);

  const generateVisualReport = () => {
    if (!originalCanvasRef.current || !elaCanvasRef.current || !sobelCanvasRef.current) return;
    
    const orig = originalCanvasRef.current;
    const ela = elaCanvasRef.current;
    const sobel = sobelCanvasRef.current;

    // Create an offscreen canvas
    const reportCanvas = document.createElement('canvas');
    const ctx = reportCanvas.getContext('2d');
    if (!ctx) return;

    // Lay out original and processed views side by side in a clean dashboard image
    const panelW = Math.min(600, orig.width);
    const panelH = Math.round((orig.height / orig.width) * panelW);
    
    const padding = 30;
    const headerHeight = 140;
    const footerHeight = 80;
    
    const reportW = panelW * 2 + padding * 3;
    const reportH = panelH * 2 + headerHeight + footerHeight + padding * 3;

    reportCanvas.width = reportW;
    reportCanvas.height = reportH;

    // Background style (technical dark mode theme)
    ctx.fillStyle = "#0F0F0F";
    ctx.fillRect(0, 0, reportW, reportH);

    // Grid lines for high tech feel
    ctx.strokeStyle = "rgba(42, 42, 42, 0.25)";
    ctx.lineWidth = 1;
    const gridSpacing = 40;
    for (let x = 0; x < reportW; x += gridSpacing) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, reportH);
      ctx.stroke();
    }
    for (let y = 0; y < reportH; y += gridSpacing) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(reportW, y);
      ctx.stroke();
    }

    // Report outer border
    ctx.strokeStyle = "#2A2A2A";
    ctx.lineWidth = 2;
    ctx.strokeRect(15, 15, reportW - 30, reportH - 30);

    // Line dividing header
    ctx.beginPath();
    ctx.moveTo(15, headerHeight);
    ctx.lineTo(reportW - 15, headerHeight);
    ctx.stroke();

    // Line dividing footer
    ctx.beginPath();
    ctx.moveTo(15, reportH - footerHeight);
    ctx.lineTo(reportW - 15, reportH - footerHeight);
    ctx.stroke();

    // App header title
    ctx.font = "bold 24px monospace";
    ctx.fillStyle = "#38BDF8"; // Sky blue accent
    ctx.fillText("VERIIMAGE // RELATÓRIO DE ANÁLISE FORENSE", 40, 60);

    ctx.font = "12px monospace";
    ctx.fillStyle = "#8E9299"; // Gray
    ctx.fillText("SISTEMA DE VERIFICAÇÃO DE INTEGRIDADE DIGITAL E ERRO DE COMPRESSÃO", 40, 85);
    ctx.fillText("MOTOR: JS_CORE_CANVAS_V1 // FREQUÊNCIA: 60HZ // PROTOCOLO_ALPHA", 40, 105);

    const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19) + " UTC";
    ctx.fillStyle = "#F5F5F5";
    ctx.fillText(`ARQUIVO: ${fileName}`, reportW - 350, 60);
    ctx.fillText(`DATA: ${timestamp}`, reportW - 350, 85);
    ctx.fillText(`SENSIBILIDADE ELA: ${elaMultiplier}x`, reportW - 350, 105);

    // Drawing Quadrant 1: Original Image
    const q1x = padding;
    const q1y = headerHeight + padding;
    ctx.drawImage(orig, q1x, q1y, panelW, panelH);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
    ctx.strokeRect(q1x, q1y, panelW, panelH);
    // Panel label overlay
    ctx.fillStyle = "rgba(15, 15, 15, 0.9)";
    ctx.fillRect(q1x + 10, q1y + 10, 260, 26);
    ctx.font = "bold 10px monospace";
    ctx.fillStyle = "#F5F5F5";
    ctx.fillText("01 // CANAL_VISUAL_BRUTO.RAW (ORIGINAL)", q1x + 20, q1y + 26);

    // Drawing Quadrant 2: ELA Map
    const q2x = panelW + padding * 2;
    const q2y = headerHeight + padding;
    ctx.drawImage(ela, q2x, q2y, panelW, panelH);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.3)";
    ctx.strokeRect(q2x, q2y, panelW, panelH);
    // Panel label overlay
    ctx.fillStyle = "rgba(15, 15, 15, 0.9)";
    ctx.fillRect(q2x + 10, q2y + 10, 260, 26);
    ctx.font = "bold 10px monospace";
    ctx.fillStyle = "#38BDF8";
    ctx.fillText("02 // ELA_FILTER.MAP (NÍVEL DE ERRO)", q2x + 20, q2y + 26);

    // Drawing Quadrant 3: Sobel Edge Map
    const q3x = padding;
    const q3y = headerHeight + panelH + padding * 2;
    ctx.drawImage(sobel, q3x, q3y, panelW, panelH);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
    ctx.strokeRect(q3x, q3y, panelW, panelH);
    // Panel label overlay
    ctx.fillStyle = "rgba(15, 15, 15, 0.9)";
    ctx.fillRect(q3x + 10, q3y + 10, 260, 26);
    ctx.font = "bold 10px monospace";
    ctx.fillStyle = "#F5F5F5";
    ctx.fillText("03 // SOBEL_FILTER.EDG (DETECÇÃO_BORDAS)", q3x + 20, q3y + 26);

    // Drawing Quadrant 4: Informational / Report Data Sheet
    const q4x = panelW + padding * 2;
    const q4y = headerHeight + panelH + padding * 2;
    ctx.fillStyle = "#141414";
    ctx.fillRect(q4x, q4y, panelW, panelH);
    ctx.strokeStyle = "#2A2A2A";
    ctx.strokeRect(q4x, q4y, panelW, panelH);

    // Title overlay
    ctx.fillStyle = "rgba(15, 15, 15, 0.9)";
    ctx.fillRect(q4x + 10, q4y + 10, 260, 26);
    ctx.font = "bold 10px monospace";
    ctx.fillStyle = "#38BDF8";
    ctx.fillText("04 // DIAGNÓSTICO E PARECER TÉCNICO", q4x + 20, q4y + 26);

    // Text block
    ctx.fillStyle = "#F5F5F5";
    ctx.font = "bold 13px monospace";
    ctx.fillText("MÉTRICAS DA COMPRESSÃO RECENTE:", q4x + 30, q4y + 70);

    ctx.font = "11px monospace";
    ctx.fillStyle = "#8E9299";
    ctx.fillText(`- Amostra Analisada: ${fileName}`, q4x + 30, q4y + 95);
    ctx.fillText(`- Escala Dinâmica ELA: ${elaMultiplier}x`, q4x + 30, q4y + 115);
    ctx.fillText(`- Resolução Máxima: ${orig.width}x${orig.height}px`, q4x + 30, q4y + 135);
    ctx.fillText(`- Nível de Qualidade Alvo: 95% JPEG`, q4x + 30, q4y + 155);

    ctx.fillStyle = "#F5F5F5";
    ctx.font = "bold 13px monospace";
    ctx.fillText("DIRETRIZES DE REVISÃO E INTERPRETAÇÃO:", q4x + 30, q4y + 195);

    ctx.font = "11px monospace";
    ctx.fillStyle = "#8E9299";
    ctx.fillText("1. Verifique por anomalias de brilho extremo localizado no mapa ELA.", q4x + 30, q4y + 220);
    ctx.fillText("2. Texturas com compressões similares devem ter brilhos uniformes.", q4x + 30, q4y + 240);
    ctx.fillText("3. Áreas de transição excessivamente limpas sugerem uso de blur.", q4x + 30, q4y + 260);

    // Stamp block
    ctx.strokeStyle = "rgba(56, 189, 248, 0.3)";
    ctx.lineWidth = 1;
    ctx.strokeRect(q4x + 20, q4y + panelH - 90, panelW - 40, 60);
    ctx.fillStyle = "rgba(56, 189, 248, 0.05)";
    ctx.fillRect(q4x + 20, q4y + panelH - 90, panelW - 40, 60);

    ctx.font = "bold 11px monospace";
    ctx.fillStyle = "#38BDF8";
    ctx.fillText("CHAVE_SISTEMA: ENIAC_AUTHORIZED_FORENSIC_RUN", q4x + 35, q4y + panelH - 65);
    ctx.font = "10px monospace";
    ctx.fillStyle = "#A3A3A3";
    ctx.fillText("OS DADOS SÃO ADQUIRIDOS EM TEMPO REAL PELAS TEXTURAS DO CANVAS.", q4x + 35, q4y + panelH - 45);

    // Footer text
    ctx.font = "10px monospace";
    ctx.fillStyle = "#525252";
    ctx.fillText("© 2026 VERIIMAGE_UNIT // PRODUTO DE USO FORENSE EXPERIMENTAL // NÃO VALIDADO JUDICIALMENTE", 35, reportH - 45);

    // Download
    const downloadLink = document.createElement('a');
    downloadLink.download = `veriimage-forensic-report-${fileName.split('.')[0]}.png`;
    downloadLink.href = reportCanvas.toDataURL('image/png');
    downloadLink.click();
  };

  const exportMetadataJSON = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify({
      report_id: `VERI-FILE-${Math.floor(Math.random() * 100000)}`,
      timestamp: new Date().toISOString(),
      file_name: fileName,
      analysis_settings: {
        ela_multiplier: elaMultiplier,
        recompression_quality: "95% JPEG",
        histogram_points: histogramData.length,
        engine: "JS_CORE_CANVAS"
      },
      interpretation_guidelines: [
        { label: "ELA Uniforme", desc: "Se uma área tem brilho radicalmente diferente de outras com texturas similares, pode ter sido inserida posteriormente." },
        { label: "Ruído de Borda", desc: "Bordas extremamente suaves no mapa Sobel em contraste com o resto da imagem podem indicar o uso de Photoshop." },
        { label: "Histograma Pente", desc: "Gaps bruscos sugerem manipulação de cor ou posterização agressiva." }
      ]
    }, null, 2));
    
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `veriimage-forensic-data-${fileName.split('.')[0]}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  return (
    <div className="min-h-screen bg-bg text-ink selection:bg-accent selection:text-bg font-sans overflow-x-hidden">
      {/* Background Grid */}
      <div className="fixed inset-0 technical-grid opacity-10 pointer-events-none" />

      {/* Header */}
      <header className="relative z-10 border-b border-border bg-bg/80 backdrop-blur-md px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-accent/20 border border-accent flex items-center justify-center rounded-lg shadow-[0_0_15px_rgba(56,189,248,0.2)]">
            <ScanSearch className="text-accent w-6 h-6" />
          </div>
          <div>
            <h1 className="font-mono font-medium text-lg leading-none tracking-tight">VERIIMAGE <span className="text-accent text-[10px] bg-accent/10 px-1.5 py-0.5 rounded ml-1 border border-accent/20">v1.0-STABLE</span></h1>
            <p className="text-muted text-xs font-mono mt-1">SISTEMA DE ANÁLISE FORENSE DE IMAGENS</p>
          </div>
        </div>
        
        <div className="flex items-center gap-6 text-[11px] font-mono opacity-60 uppercase tracking-widest hidden md:flex">
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
            SISTEMA OPERANTE
          </div>
          <div className="flex items-center gap-2">
            <Terminal className="w-3.5 h-3.5" />
            FREQUÊNCIA: 60HZ
          </div>
        </div>
      </header>

      <main className="relative z-10 p-6 max-w-[1600px] mx-auto">
        <AnimatePresence mode="wait">
          {!image ? (
            <motion.div 
              key="uploader"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.02 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center justify-center min-h-[60vh] py-12"
            >
              <div className="max-w-xl w-full">
                <div className="text-center mb-10">
                  <motion.h2 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    className="text-3xl font-light mb-3 tracking-tight"
                  >
                    Detecte Manipulações Digitais
                  </motion.h2>
                  <motion.p 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                    className="text-muted text-sm leading-relaxed"
                  >
                    Carregue uma imagem para aplicar algoritmos de detecção de erros de compressão (ELA), histogramas colorimétricos e análise de bordas.
                  </motion.p>
                </div>

                <label className="group relative block w-full aspect-[21/9] cursor-pointer">
                  <div className="absolute inset-0 border-2 border-dashed border-border rounded-2xl group-hover:border-accent transition-all duration-300 flex flex-col items-center justify-center bg-surface/30 group-hover:bg-accent/[0.03] overflow-hidden">
                    {/* Animated corner lines */}
                    <div className="absolute top-4 left-4 w-4 h-4 border-t-2 border-l-2 border-accent/40 group-hover:border-accent" />
                    <div className="absolute top-4 right-4 w-4 h-4 border-t-2 border-r-2 border-accent/40 group-hover:border-accent" />
                    <div className="absolute bottom-4 left-4 w-4 h-4 border-b-2 border-l-2 border-accent/40 group-hover:border-accent" />
                    <div className="absolute bottom-4 right-4 w-4 h-4 border-b-2 border-r-2 border-accent/40 group-hover:border-accent" />
                    
                    <div className="w-16 h-16 bg-surface border border-border rounded-full flex items-center justify-center mb-4 group-hover:scale-110 transition-transform duration-500 shadow-[0_0_20px_rgba(0,0,0,0.5)]">
                      <Upload className="w-8 h-8 text-muted group-hover:text-accent transition-colors" />
                    </div>
                    <p className="font-medium font-mono text-xs uppercase tracking-widest">ARQUIVO_SUBMISSAO.EXE</p>
                    <p className="text-[10px] text-muted mt-2 font-mono">JPG, PNG, WEBP (MÁX 10MB)</p>
                  </div>
                  <input type="file" className="hidden" accept="image/*" onChange={handleFileUpload} />
                </label>

                <div className="grid grid-cols-3 gap-6 mt-12">
                  {[
                    { icon: ShieldAlert, title: "Análise ELA", desc: "Identifica discrepâncias de compressão." },
                    { icon: LineChart, title: "Frequência", desc: "Histograma detalhado de canais RGB." },
                    { icon: Zap, title: "Detecção Sobel", desc: "Análise de bordas e frequências." }
                  ].map((item, i) => (
                    <motion.div 
                      key={i}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.3 + i * 0.1 }}
                      className="text-center p-4 border border-border/20 rounded-xl hover:border-accent/20 transition-colors"
                    >
                      <item.icon className="w-5 h-5 text-accent/60 mx-auto mb-3" />
                      <h3 className="text-[10px] font-mono font-bold mb-1 uppercase tracking-widest">{item.title}</h3>
                      <p className="text-[11px] text-muted leading-tight">{item.desc}</p>
                    </motion.div>
                  ))}
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div 
              key="dashboard"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="grid grid-cols-1 lg:grid-cols-4 gap-6"
            >
              {/* Sidebar Controls */}
              <div className="lg:col-span-1 space-y-6">
                <div className="bg-surface/50 border border-border rounded-xl p-5 backdrop-blur-sm">
                  <div className="flex items-center justify-between mb-6">
                    <h2 className="font-mono text-[10px] font-bold uppercase tracking-widest flex items-center gap-2">
                       <Terminal className="w-4 h-4 text-accent" /> INFO_ARQUIVO
                    </h2>
                    <button 
                      onClick={() => setImage(null)}
                      className="text-[9px] text-muted hover:text-red-400 font-mono uppercase tracking-widest transition-colors border border-border px-2 py-1 rounded"
                    >
                      Resetar
                    </button>
                  </div>
                  <div className="space-y-4 font-mono">
                    <div className="pb-3 border-b border-border/50">
                      <p className="text-[10px] text-muted uppercase mb-1">Nome</p>
                      <p className="text-xs truncate text-accent">{fileName}</p>
                    </div>
                    <div className="flex justify-between pb-3 border-b border-border/50">
                      <div>
                        <p className="text-[10px] text-muted uppercase mb-1">Status</p>
                        <p className="text-xs text-green-400">{analyzing ? "ANALISANDO..." : "PRONTO"}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted uppercase mb-1">Motor</p>
                        <p className="text-xs">JS_CORE_CANVAS</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-surface/50 border border-border rounded-xl p-5 backdrop-blur-sm">
                  <h2 className="font-mono text-[10px] font-bold uppercase tracking-widest flex items-center gap-2 mb-6">
                     <Zap className="w-4 h-4 text-accent" /> CONFIG_ALGORITMO
                  </h2>
                  <div className="space-y-6">
                    <div>
                      <div className="flex justify-between items-center mb-3">
                        <label className="text-[10px] font-mono text-muted uppercase tracking-wider">Sensibilidade ELA</label>
                        <span className="text-[10px] font-mono bg-accent/20 px-1.5 py-0.5 rounded text-accent border border-accent/20">{elaMultiplier}x</span>
                      </div>
                      <input 
                        type="range" 
                        min="5" 
                        max="100" 
                        value={elaMultiplier}
                        onChange={(e) => setElaMultiplier(parseInt(e.target.value))}
                        className="w-full accent-accent h-1 bg-border rounded-lg appearance-none cursor-pointer"
                      />
                      <p className="text-[10px] text-muted mt-3 leading-tight italic opacity-70">
                        * Aumente para destacar diferenças sutis de compressão. Áreas com cores brilhantes ou heterogêneas podem indicar manipulação.
                      </p>
                    </div>
                    
                    <div className="pt-4 border-t border-border/50">
                      <h3 className="text-[10px] font-mono uppercase mb-4 flex items-center gap-2 tracking-wider">
                        <LineChart className="w-3.5 h-3.5 text-accent" /> Histograma_RGB
                      </h3>
                      <div className="h-40 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={histogramData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#222" vertical={false} />
                            <Tooltip 
                              contentStyle={{ backgroundColor: '#1A1A1A', border: '1px solid #2A2A2A', fontSize: '10px', fontFamily: 'JetBrains Mono' }}
                              itemStyle={{ padding: 0 }}
                              labelStyle={{ display: 'none' }}
                            />
                            <Area isAnimationActive={false} type="monotone" dataKey="r" stroke="#ef4444" fill="#ef4444" fillOpacity={0.1} />
                            <Area isAnimationActive={false} type="monotone" dataKey="g" stroke="#22c55e" fill="#22c55e" fillOpacity={0.1} />
                            <Area isAnimationActive={false} type="monotone" dataKey="b" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.1} />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-accent/5 border border-accent/20 rounded-xl p-5">
                   <div className="flex gap-3">
                      <Info className="w-5 h-5 text-accent shrink-0" />
                      <p className="text-[11px] leading-relaxed text-accent/80 font-medium font-sans">
                        O algoritmo ELA (Error Level Analysis) salva a imagem a 95% de qualidade e subtrai da original. Superfícies idênticas devem ter brilho similar no mapa ELA.
                      </p>
                   </div>
                </div>
              </div>

              {/* Main Analysis Panels */}
              <div className="lg:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-6 h-fit">
                
                {/* Original */}
                <div className="bg-surface/30 border border-border rounded-xl overflow-hidden shadow-2xl flex flex-col group hover:border-white/10 transition-colors">
                  <div className="px-4 py-2.5 bg-bg/50 border-b border-border flex items-center justify-between">
                    <span className="font-mono text-[9px] font-bold uppercase tracking-widest flex items-center gap-2">
                      <Eye className="w-3 h-3 text-accent" /> INPUT_STREAM.RAW
                    </span>
                    <ImageIcon className="w-3 h-3 text-muted/50" />
                  </div>
                  <div className="flex-1 p-4 flex items-center justify-center bg-black/40 min-h-[300px]">
                    <canvas ref={originalCanvasRef} className="max-w-full h-auto shadow-2xl rounded-sm ring-1 ring-white/5" />
                  </div>
                </div>

                {/* ELA Analysis */}
                <div className="bg-surface/30 border border-border rounded-xl overflow-hidden shadow-2xl flex flex-col group hover:border-accent/40 transition-colors">
                  <div className="px-4 py-2.5 bg-bg/50 border-b border-border flex items-center justify-between">
                    <span className="font-mono text-[9px] font-bold uppercase tracking-widest flex items-center gap-2 text-accent">
                      <Search className="w-3 h-3" /> ELA_FILTER.MAP
                    </span>
                    <div className="w-2 h-2 bg-accent rounded-full animate-pulse shadow-[0_0_8px_rgba(56,189,248,0.5)]" />
                  </div>
                  <div className="flex-1 p-4 flex items-center justify-center bg-black/40 min-h-[300px]">
                    <canvas ref={elaCanvasRef} className="max-w-full h-auto shadow-2xl rounded-sm ring-1 ring-white/5" />
                  </div>
                </div>

                {/* Sobel Edges */}
                <div className="bg-surface/30 border border-border rounded-xl overflow-hidden shadow-2xl flex flex-col group hover:border-white/10 transition-colors">
                  <div className="px-4 py-2.5 bg-bg/50 border-b border-border flex items-center justify-between">
                    <span className="font-mono text-[9px] font-bold uppercase tracking-widest flex items-center gap-2">
                      <Maximize2 className="w-3 h-3 text-white/40" /> SOBEL_OPERATOR.EDG
                    </span>
                    <span className="text-[8px] font-mono text-muted/60 uppercase">High_Freq_Pass</span>
                  </div>
                  <div className="flex-1 p-4 flex items-center justify-center bg-black/40 min-h-[300px]">
                    <canvas ref={sobelCanvasRef} className="max-w-full h-auto shadow-2xl rounded-sm ring-1 ring-white/5" />
                  </div>
                </div>

                {/* Legend/Context Panel */}
                <div className="bg-surface/30 border border-border rounded-xl p-6 flex flex-col justify-center backdrop-blur-sm">
                  <h3 className="font-mono text-[10px] font-bold mb-5 uppercase tracking-[0.2em] text-accent flex items-center gap-2">
                    <Terminal className="w-4 h-4" /> GUIA_INTERPRETACAO
                  </h3>
                  <ul className="space-y-5">
                    {[
                      { 
                        title: "ELA Uniforme", 
                        desc: "Se uma área tem brilho radicalmente diferente de outras com texturas similares, pode ter sido inserida posteriormente.",
                        color: "bg-accent"
                      },
                      { 
                        title: "Ruído de Borda", 
                        desc: "Bordas extremamente suaves no mapa Sobel em contraste com o resto da imagem podem indicar o uso de Photoshop (Blur/Clone).",
                        color: "bg-white/20"
                      },
                      { 
                        title: "Histograma Pente", 
                        desc: "Gaps bruscos (efeito pente) sugerem manipulação de cor ou posterização agressiva.",
                        color: "bg-accent/40"
                      }
                    ].map((item, idx) => (
                      <li key={idx} className="flex gap-4">
                        <div className={`w-1.5 h-1.5 rounded-full ${item.color} mt-1.5 shrink-0 shadow-[0_0_5px_currentColor]`} />
                        <div className="space-y-1">
                          <p className="text-[12px] font-bold font-mono uppercase tracking-tight">{item.title}</p>
                          <p className="text-[10px] text-muted leading-relaxed font-sans">
                            {item.desc}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                  
                  <div className="mt-8 space-y-4 font-mono">
                    <button 
                      onClick={generateVisualReport}
                      className="w-full flex items-center justify-center gap-3 bg-accent text-bg py-3.5 px-4 rounded-lg text-[10px] font-bold uppercase tracking-[0.2em] hover:brightness-110 transition-all active:scale-95 shadow-[0_4px_20px_rgba(56,189,248,0.25)] cursor-pointer"
                    >
                      <Download className="w-4 h-4" /> Exportar Relatório (PNG)
                    </button>
                    
                    <button 
                      onClick={exportMetadataJSON}
                      className="w-full flex items-center justify-center gap-3 bg-transparent border border-border text-ink hover:bg-surface py-3 px-4 rounded-lg text-[10px] font-bold uppercase tracking-[0.2em] hover:border-accent/40 transition-all active:scale-95 cursor-pointer"
                    >
                      <FileCode className="w-4 h-4 text-accent" /> Exportar Telemetria (JSON)
                    </button>
                  </div>
                </div>

              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className="relative z-10 p-8 border-t border-border mt-auto opacity-40 hover:opacity-100 transition-opacity">
        <div className="max-w-[1600px] mx-auto flex flex-col md:flex-row justify-between items-center gap-6 font-mono text-[9px] uppercase tracking-[0.25em]">
          <p>© 2026 VERIIMAGE_UNIT // PROTOCOLO_ALPHA</p>
          <div className="flex gap-10">
            <span className="flex items-center gap-2"><div className="w-1 h-1 bg-green-500 rounded-full" /> NODE_0248</span>
            <span>SECURE_ENCRYPTION_V4</span>
            <span className="text-accent">ENIAC_AUTHORIZED</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

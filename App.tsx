import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  LayoutDashboard, 
  GitCommit, 
  Bug, 
  ShieldAlert, 
  DollarSign, 
  Network, 
  MessageSquare,
  Menu,
  X,
  Github,
  ArrowRight,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Cloud,
  Lock,
  Target,
  Shield,
  Sparkles,
  Zap,
  Bot,
  Play,
  Pause,
  Timer,
  Rocket,
  Cpu
} from 'lucide-react';
import { EngineType, AnalysisResult } from './types';
import { DevDNAView, BugPredictorView, ArchGuardView, CloudCostView, DataLineageView } from './components/EngineViews';
import { ThreatHunterView, SecureVaultView, PenTestView } from './components/SecurityEngines';
import { Chat } from './components/Chat';
import AgentDashboard from './components/AgentDashboard';
import GeminiCliHelp from './components/GeminiCliHelp';
import PatchList from './components/PatchList';
import { analyzeRepository } from './services/geminiService';

const App: React.FC = () => {
  const [activeEngine, setActiveEngine] = useState<EngineType>(EngineType.DASHBOARD);
  const [isChatOpen, setIsChatOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showGeminiCliHelp, setShowGeminiCliHelp] = React.useState(false);
  
  // Repo Input State
  const [repoUrl, setRepoUrl] = useState('');
  const [hasAnalyzed, setHasAnalyzed] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStep, setAnalysisStep] = useState(0);
  const [analysisData, setAnalysisData] = useState<AnalysisResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Pull Request UI State (global so PR button is available even when analysisData exists)
  const [prOptionsOpen, setPrOptionsOpen] = useState(false);
  const [prModalOpen, setPrModalOpen] = useState(false);
  const [prLoading, setPrLoading] = useState(false);
  const [prUrl, setPrUrl] = useState<string | null>(null);
  const [prTitleInput, setPrTitleInput] = useState<string>('');
  const [prBodyInput, setPrBodyInput] = useState<string>('');
  const [prBase, setPrBase] = useState<string>('');
  // Dry-run edits preview state
  const [prEdits, setPrEdits] = useState<{ path: string; updatedContent: string; summary?: string }[]>([]);
  const [prError, setPrError] = useState<any>(null);

  const downloadPrEdits = () => {
    if (!prEdits || prEdits.length === 0) return;
    const zip = prEdits.map(e => `--- ${e.path} ---\n${e.updatedContent}\n\n`).join('\n');
    const blob = new Blob([zip], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pr-edits.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const fetchDemoEdits = async () => {
    try {
      const res = await fetch('/api/demo-edits', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ repoUrl }) });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      setPrEdits(data.edits || []);
      setPrOptionsOpen(true);
      setPrError(null);
    } catch (e: any) {
      console.error('Failed to fetch demo edits', e);
      alert('Failed to fetch demo edits: ' + (e.message || e));
    }
  };

  // Agent State
  const [agentMode, setAgentMode] = useState<'manual' | 'autonomous'>('manual');
  const [isAgentActive, setIsAgentActive] = useState(false);
  const [nextScanIn, setNextScanIn] = useState(60); // minutes
  const [totalScansToday, setTotalScansToday] = useState(0);
  const [deploymentStatus, setDeploymentStatus] = useState<'local' | 'vertex'>('local');
  const [showPatches, setShowPatches] = useState(false);

  const ANALYSIS_STEPS = [
    "Initializing AI Analysis Engine...",
    "Fetching Commit History (DevDNA)...",
    "Deep-scanning Critical Source Files (BugPredictor)...",
    "Running OWASP Top 10 Threat Scan (ThreatHunter)...",
    "Detecting Secrets & Credentials (SecureVault)...",
    "Executing Penetration Tests (PenTest)...",
    "Calculating Cloud Infrastructure Costs...",
    "Tracing Data Lineage & Schema...",
    "Finalizing Gemini AI Intelligence Report..."
  ];

  const handleAnalyze = async () => {
    if (!repoUrl) return;
    setIsAnalyzing(true);
    setErrorMsg(null);
    
    // Start visual steps
    const stepInterval = setInterval(() => {
        setAnalysisStep(prev => {
            if (prev < ANALYSIS_STEPS.length - 1) return prev + 1;
            return prev;
        });
    }, 1500); // Slower for "Deep" analysis feel

    try {
      const result = await analyzeRepository(repoUrl);
      clearInterval(stepInterval);
      setAnalysisStep(ANALYSIS_STEPS.length); // Done
      setAnalysisData(result);
      setHasAnalyzed(true);
    } catch (error: any) {
      clearInterval(stepInterval);
      console.error("Analysis error:", error);
      
      // Provide specific error message
      let errorMessage = "Failed to analyze repository. ";
      if (error.message?.includes("API key")) {
        errorMessage += "Please check your GEMINI_API_KEY in .env.local file.";
      } else if (error.message?.includes("404")) {
        errorMessage += "Repository not found or Gemini model unavailable. Please check the GitHub URL.";
      } else if (error.message?.includes("429")) {
        errorMessage += "Rate limit exceeded. Please wait a moment and try again.";
      } else {
        errorMessage += error.message || "Please check your configuration and try again.";
      }
      
      setErrorMsg(errorMessage);
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Global PR creation flow (works from dashboard regardless of analysisData)
  const handleCreatePR = async (options: { dryRun?: boolean } = {}) => {
    if (!repoUrl) return alert('Please enter a repository URL first (top input).');
    try {
      setPrLoading(true);
      setPrUrl(null);
      const body: any = { repoUrl, dryRun: !!options.dryRun };
      if (prTitleInput) body.prTitle = prTitleInput;
      if (prBodyInput) body.prBody = prBodyInput;
      if (prBase) body.prBase = prBase;
      // If we have previewed edits (demo or dry-run), submit them so server uses these edits instead of re-generating
      if (prEdits && prEdits.length > 0) body.edits = prEdits;

      // Use /api/scan which runs generation + PR creation (server-side config may require AUTO_PR)
      const res = await fetch('/api/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const text = await res.text();
      let data: any = {};
      try { data = JSON.parse(text); } catch { data = text; }
      if (!res.ok) {
        // If server returned structured JSON about quota, surface it to UI
        if (data && data.quotaExceeded) {
          setPrError(data);
          return;
        }
        throw new Error(data?.error || text || 'Server error');
      }

      if (options.dryRun) {
        const edits = data.edits || [];
        setPrEdits(edits);
        // If the server indicated demo edits were returned because of quota, show a friendly message
        if (data?.demoFallback) {
          setPrError({ message: `Gemini quota exceeded; demo edits were used for the dry-run (retry after ${data.retryAfter || 'unknown'}s).`, demo: true, retryAfter: data.retryAfter });
        }
        // Keep the PR options modal open so user can review edits, and show the edits preview
        console.log('Dry-run edits:', edits);
        return;
      }

      // Handle 'no fixes proposed' gracefully
      if (data?.noPatches) {
        setPrError({ message: data.message || 'No fixes proposed by the AI. Try a different repo, adjust scan settings, or use Demo Edits.', noPatches: true });
        setPrOptionsOpen(true);
        setPrEdits([]);
        return;
      }

      const url = data.html_url || data.pr?.html_url || data.url || null;
      if (url) {
        setPrUrl(url);
        setPrModalOpen(true);
        setPrOptionsOpen(false);
        // If the PR was created using demo edits due to quota, notify the user
        if (data?.demoFallback || data?.guardianai_demoFallback || data?.pr?.guardianai_demoFallback) {
          const retry = data?.retryAfter || data?.guardianai_retryAfter || data?.pr?.guardianai_retryAfter;
          setPrError({ message: `Gemini quota exceeded; demo edits were used to create this PR (retry after ${retry || 'unknown'}s).`, demo: true, retryAfter: retry });
        }
      } else {
        alert('No PR URL returned. Check server logs or console.');
        console.log('Scan response:', data);
      }
    } catch (e: any) {
      console.error('Create PR failed', e);
      // If we received structured quota error on the catch path, show it
      if (e && e.quotaExceeded) {
        setPrError(e);
        return;
      }
      // Otherwise show a user-friendly message
      setPrError({ message: e.message || String(e) });
    } finally {
      setPrLoading(false);
    }
  };

  const NavItem = ({ engine, icon: Icon, label }: { engine: EngineType; icon: any; label: string }) => (
    <motion.button
      onClick={() => {
        setActiveEngine(engine);
        setMobileMenuOpen(false);
      }}
      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all relative overflow-hidden group ${
        activeEngine === engine 
          ? 'bg-gradient-to-r from-blue-600/30 to-cyan-600/30 text-white border-r-2 border-blue-400 shadow-lg shadow-blue-500/20' 
          : 'text-slate-400 hover:bg-slate-800/50 hover:text-white backdrop-blur-sm'
      }`}
      whileHover={{ scale: 1.02, x: 4 }}
      whileTap={{ scale: 0.98 }}
      transition={{ type: "spring", stiffness: 400, damping: 17 }}
    >
      {activeEngine === engine && (
        <motion.div
          className="absolute inset-0 bg-gradient-to-r from-blue-500/20 to-cyan-500/20"
          layoutId="activeNav"
          transition={{ type: "spring", stiffness: 380, damping: 30 }}
        />
      )}
      <Icon size={20} className={`relative z-10 ${activeEngine === engine ? 'animate-pulse' : ''}`} />
      <span className="font-medium relative z-10">{label}</span>
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 translate-x-[-100%] group-hover:translate-x-[100%] transform" />
    </motion.button>
  );

  // 1. Repo Input Screen
  if (!hasAnalyzed && !isAnalyzing) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-blue-950/20 to-slate-950 flex flex-col items-center justify-center p-4 relative overflow-hidden">
        {/* Animated Background */}
        <div className="absolute inset-0 overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-blue-900/30 via-slate-950 to-slate-950"></div>
          <motion.div 
            className="absolute top-1/4 left-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl"
            animate={{ 
              scale: [1, 1.2, 1],
              opacity: [0.3, 0.5, 0.3],
            }}
            transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.div 
            className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl"
            animate={{ 
              scale: [1.2, 1, 1.2],
              opacity: [0.3, 0.5, 0.3],
            }}
            transition={{ duration: 8, repeat: Infinity, ease: "easeInOut", delay: 4 }}
          />
        </div>
        
        <div className="relative z-10 max-w-4xl w-full mx-auto px-4">
          <header className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gradient-to-br from-blue-600 to-cyan-400 rounded-full shadow-md">
                <Bot className="w-8 h-8 text-white" />
              </div>
              <div className="text-xl font-semibold text-white">GuardianAI</div>
            </div>
            <div className="flex items-center gap-3">
              <button onClick={() => setShowPatches(true)} className="px-3 py-2 bg-slate-800/60 rounded text-sm text-slate-200 hover:bg-slate-800">View Patches</button>
              <button onClick={() => setDeploymentStatus('vertex')} className="px-3 py-2 bg-purple-600 hover:bg-purple-700 rounded text-sm text-white">Deploy</button>
            </div>
          </header>

          <motion.div 
            className="relative z-10 max-w-xl w-full text-center space-y-8"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
          >
          <motion.div 
            className="space-y-4"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.8 }}
          >
            <div className="flex items-center justify-center gap-3 mb-6">
              <motion.div
                animate={{ rotate: [0, 360] }}
                transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
              >
                <Bot className="w-10 h-10 text-blue-400" />
              </motion.div>
              <h1 className="text-6xl font-bold bg-gradient-to-r from-blue-400 via-cyan-400 to-blue-400 bg-clip-text text-transparent animate-gradient bg-[length:200%_auto]">
                GuardianAI
              </h1>
              <motion.div
                animate={{ scale: [1, 1.2, 1] }}
                transition={{ duration: 2, repeat: Infinity }}
              >
                <Shield className="w-10 h-10 text-cyan-400" />
              </motion.div>
            </div>
            <motion.div 
              className="text-slate-300 text-lg font-light"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4, duration: 0.8 }}
            >
              <div>Your 24/7 Autonomous Security Engineer powered by <span className="text-white font-semibold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent">Google ADK + Vertex AI</span></div>
              <div className="block text-sm text-slate-300 mt-2 flex items-center gap-2">Supports Gemini API (optional <span className="font-semibold">gcloud</span> CLI) <button title="Gemini CLI help" onClick={()=>setShowGeminiCliHelp(true)} className="text-slate-400 hover:text-white text-xs px-2 py-1 rounded bg-slate-800">?</button></div>
            </motion.div>
            <motion.div
              className="flex items-center justify-center gap-2 mt-3 text-xs text-slate-400"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5, duration: 0.8 }}
            >
              <Sparkles className="w-3 h-3" />
              <span>24/7 Protection • 100+ Vulnerability Patterns • Self-Learning AI</span>
              <Sparkles className="w-3 h-3" />
            </motion.div>
          </motion.div>

          <motion.div 
            className="bg-slate-900/50 backdrop-blur-xl p-8 rounded-3xl border border-slate-700/50 shadow-2xl relative overflow-hidden"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.6, duration: 0.8 }}
          >
            {/* Glassmorphism shine effect */}
            <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent pointer-events-none" />
            
            <motion.div 
              className="flex items-center gap-3 mb-6 text-left relative z-10"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.8, duration: 0.6 }}
            >
              <div className="p-3 bg-gradient-to-br from-blue-500/20 to-cyan-500/20 rounded-xl backdrop-blur-sm">
                <Github className="text-white w-6 h-6" />
              </div>
              <div>
                <h3 className="text-white font-semibold text-lg">Connect Repository</h3>
                <p className="text-slate-400 text-sm">Enter a public GitHub URL for AI-powered analysis</p>
              </div>
            </motion.div>

            <AnimatePresence>
              {errorMsg && (
                <motion.div 
                  className="bg-red-900/30 backdrop-blur-sm border border-red-700/50 text-red-300 px-4 py-3 rounded-xl mb-4 text-sm flex items-center gap-2 shadow-lg"
                  initial={{ opacity: 0, y: -10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.95 }}
                  transition={{ duration: 0.3 }}
                >
                  <AlertCircle size={16} />
                  {errorMsg}
                </motion.div>
              )}
            </AnimatePresence>

            <motion.div 
              className="flex gap-3 relative z-10"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1, duration: 0.6 }}
            >
              <input 
                type="text" 
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/username/repo"
                className="flex-1 bg-slate-950/80 backdrop-blur-sm border border-slate-700/50 rounded-xl px-5 py-4 text-white placeholder:text-slate-500 focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50 focus:outline-none transition-all duration-300 shadow-inner"
                onKeyDown={(e) => e.key === 'Enter' && handleAnalyze()}
              />
              <motion.button 
                onClick={handleAnalyze}
                disabled={!repoUrl}
                className="bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white px-8 py-4 rounded-xl font-semibold flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg shadow-blue-500/25 hover:shadow-blue-500/40 hover:shadow-xl relative overflow-hidden group"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                <span className="relative z-10">Analyze</span>
                <ArrowRight size={20} className="relative z-10 group-hover:translate-x-1 transition-transform" />
                <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
              </motion.button>
            </motion.div>
            
            {/* Agent Mode Toggle */}
            <motion.div 
              className="mt-6 flex items-center justify-center gap-4 relative z-10"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.1, duration: 0.6 }}
            >
              <span className="text-sm text-slate-400">Agent Mode:</span>
              <button
                onClick={() => setAgentMode(agentMode === 'manual' ? 'autonomous' : 'manual')}
                className={`px-4 py-2 rounded-lg font-medium transition-all ${
                  agentMode === 'manual' 
                    ? 'bg-slate-700 text-slate-300' 
                    : 'bg-gradient-to-r from-green-600 to-emerald-600 text-white shadow-lg shadow-green-500/25'
                }`}
              >
                {agentMode === 'manual' ? '🔧 Manual Scan' : '🤖 Autonomous 24/7'}
              </button>
            </motion.div>

            <motion.div 
              className="mt-6 flex justify-center gap-6 text-sm text-slate-400 relative z-10"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.2, duration: 0.6 }}
            >
              <motion.span 
                className="flex items-center gap-2 px-3 py-1 bg-slate-800/50 rounded-full backdrop-blur-sm"
                whileHover={{ scale: 1.05, backgroundColor: "rgba(30, 41, 59, 0.7)" }}
              >
                <Bot size={14} className="text-blue-400" /> ADK Agent
              </motion.span>
              <motion.span 
                className="flex items-center gap-2 px-3 py-1 bg-slate-800/50 rounded-full backdrop-blur-sm"
                whileHover={{ scale: 1.05, backgroundColor: "rgba(30, 41, 59, 0.7)" }}
              >
                <Cloud size={14} className="text-cyan-400" /> Vertex AI
              </motion.span>
              <motion.span 
                className="flex items-center gap-2 px-3 py-1 bg-slate-800/50 rounded-full backdrop-blur-sm"
                whileHover={{ scale: 1.05, backgroundColor: "rgba(30, 41, 59, 0.7)" }}
              >
                <ShieldAlert size={14} className="text-purple-400" /> 100+ Patterns
              </motion.span>
            </motion.div>
          </motion.div>
        </motion.div>
        </div>
      </div>
    );
  }

  // 2. Analysis Loading Screen
  if (isAnalyzing) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-blue-950/20 to-slate-950 flex flex-col items-center justify-center p-4 relative overflow-hidden">
        {/* Animated Background */}
        <motion.div 
          className="absolute top-1/3 left-1/2 w-96 h-96 bg-blue-500/20 rounded-full blur-3xl"
          animate={{ 
            scale: [1, 1.3, 1],
            x: [-50, 50, -50],
            y: [-50, 50, -50],
          }}
          transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
        />
        
        <motion.div 
          className="max-w-2xl w-full space-y-8 text-center relative z-10"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
        >
          {/* Animated Loader */}
          <div className="relative w-32 h-32 mx-auto">
            <motion.div 
              className="absolute inset-0 border-4 border-slate-800/50 rounded-full"
              animate={{ rotate: 360 }}
              transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
            />
            <motion.div 
              className="absolute inset-0 border-4 border-transparent border-t-blue-500 border-r-cyan-500 rounded-full"
              animate={{ rotate: 360 }}
              transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
            />
            <motion.div 
              className="absolute inset-4 border-4 border-transparent border-b-purple-500 border-l-pink-500 rounded-full"
              animate={{ rotate: -360 }}
              transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
            />
            <motion.div 
              className="absolute inset-0 flex items-center justify-center"
              animate={{ scale: [1, 1.1, 1] }}
              transition={{ duration: 2, repeat: Infinity }}
            >
              <Cloud className="w-12 h-12 text-blue-400" />
            </motion.div>
          </div>
          
          <motion.div 
            className="space-y-3"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <h2 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent">
              Running Deep Analysis...
            </h2>
            <p className="text-slate-400 text-sm font-mono truncate max-w-md mx-auto px-4 py-2 bg-slate-900/50 rounded-lg backdrop-blur-sm">
              {repoUrl}
            </p>
          </motion.div>

          <motion.div 
            className="space-y-2 text-left bg-slate-900/50 backdrop-blur-xl p-8 rounded-2xl border border-slate-700/50 shadow-2xl"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
          >
            <AnimatePresence>
              {ANALYSIS_STEPS.map((step, index) => (
                <motion.div 
                  key={index} 
                  className={`flex items-center gap-3 p-3 rounded-lg transition-all ${
                    index <= analysisStep 
                      ? 'text-white bg-gradient-to-r from-blue-600/20 to-cyan-600/20' 
                      : 'text-slate-600'
                  }`}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.1 }}
                >
                  {index < analysisStep ? (
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: "spring", stiffness: 500, damping: 25 }}
                    >
                      <CheckCircle2 size={20} className="text-green-400" />
                    </motion.div>
                  ) : index === analysisStep ? (
                    <motion.div
                      animate={{ rotate: 360 }}
                      transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                    >
                      <Loader2 size={20} className="text-blue-400" />
                    </motion.div>
                  ) : (
                    <div className="w-5 h-5 rounded-full border-2 border-slate-700" />
                  )}
                  <span className={`flex-1 ${index === analysisStep ? 'font-semibold' : ''}`}>
                    {step}
                  </span>
                  {index < analysisStep && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="text-xs text-green-400 font-medium"
                    >
                      ✓ Done
                    </motion.div>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      </div>
    );
  }

  // 3. Main Dashboard
  return (
    <div className="min-h-screen flex bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-200 overflow-hidden font-sans relative">
      {/* Ambient Background Effects */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <motion.div 
          className="absolute -top-40 -left-40 w-80 h-80 bg-blue-600/10 rounded-full blur-3xl"
          animate={{ 
            scale: [1, 1.2, 1],
            opacity: [0.3, 0.5, 0.3]
          }}
          transition={{ duration: 8, repeat: Infinity }}
        />
        <motion.div 
          className="absolute top-1/3 right-20 w-96 h-96 bg-cyan-600/10 rounded-full blur-3xl"
          animate={{ 
            scale: [1.2, 1, 1.2],
            opacity: [0.2, 0.4, 0.2]
          }}
          transition={{ duration: 10, repeat: Infinity }}
        />
      </div>
      
      {/* Sidebar - Desktop */}
      <motion.aside 
        className="hidden md:flex flex-col w-64 bg-slate-900/80 backdrop-blur-xl border-r border-slate-700/50 h-screen sticky top-0 z-10"
        initial={{ x: -300, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
      >
        <div className="p-6 border-b border-slate-700/50 space-y-3">
          <div className="flex items-center gap-2">
            <Bot className="w-6 h-6 text-blue-400" />
            <motion.h1 
              className="text-2xl font-bold bg-gradient-to-r from-blue-400 via-cyan-400 to-blue-400 bg-clip-text text-transparent"
              animate={{ backgroundPosition: ["0%", "100%", "0%"] }}
              transition={{ duration: 5, repeat: Infinity }}
              style={{ backgroundSize: "200%" }}
            >
              GuardianAI
            </motion.h1>
          </div>
          <p className="text-xs text-slate-400 truncate" title={repoUrl}>
            {repoUrl.replace('https://github.com/', '')}
          </p>
          
          {/* Agent Status */}
          <div className="space-y-2">
            <motion.div 
              className={`text-[10px] px-3 py-1.5 rounded-full inline-flex items-center gap-1.5 border ${
                agentMode === 'autonomous' 
                  ? 'text-green-400 bg-gradient-to-r from-green-900/30 to-emerald-900/30 border-green-700/30'
                  : 'text-blue-400 bg-gradient-to-r from-blue-900/30 to-cyan-900/30 border-blue-700/30'
              }`}
              animate={{ boxShadow: agentMode === 'autonomous' ? ["0 0 0 rgba(34, 197, 94, 0)", "0 0 20px rgba(34, 197, 94, 0.3)", "0 0 0 rgba(34, 197, 94, 0)"] : undefined }}
              transition={{ duration: 2, repeat: Infinity }}
            >
              <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${agentMode === 'autonomous' ? 'bg-green-400' : 'bg-blue-400'}`}></span>
              {agentMode === 'autonomous' ? 'Agent Active 24/7' : 'Manual Mode'}
            </motion.div>
            
            {deploymentStatus === 'vertex' && (
              <motion.div 
                className="text-[10px] text-purple-400 bg-gradient-to-r from-purple-900/30 to-pink-900/30 px-3 py-1.5 rounded-full inline-flex items-center gap-1.5 border border-purple-700/30"
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <Cloud size={10} />
                Vertex AI Deployed
              </motion.div>
            )}
          </div>
        </div>
        
        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
          <NavItem engine={EngineType.DASHBOARD} icon={LayoutDashboard} label="Dashboard" />
          <div className="pt-4 pb-2 px-4 text-xs font-semibold text-red-600 uppercase tracking-wider">🔐 Security Engines</div>
          <NavItem engine={EngineType.THREATHUNTER} icon={Target} label="ThreatHunter" />
          <NavItem engine={EngineType.SECUREVAULT} icon={Lock} label="SecureVault" />
          <NavItem engine={EngineType.PENTEST} icon={Shield} label="PenTest" />
          <div className="pt-4 pb-2 px-4 text-xs font-semibold text-slate-600 uppercase tracking-wider">Analysis Engines</div>
          <NavItem engine={EngineType.DEVDNA} icon={GitCommit} label="DevDNA" />
          <NavItem engine={EngineType.BUGPREDICTOR} icon={Bug} label="BugPredictor" />
          <NavItem engine={EngineType.ARCHGUARD} icon={ShieldAlert} label="ArchGuard" />
          <NavItem engine={EngineType.CLOUDCOST} icon={DollarSign} label="CloudCost" />
          <NavItem engine={EngineType.DATALINEAGE} icon={Network} label="DataLineage" />
          <div className="pt-4 pb-2 px-4 text-xs font-semibold text-purple-600 uppercase tracking-wider">🚀 AI Tools</div>
          <NavItem engine={EngineType.ROCKETCHAT} icon={Cpu} label="RocketChat Analyzer" />
        </nav>

        <div className="p-4 border-t border-slate-700/50 space-y-3">
          {/* Deploy to Vertex AI Button */}
          {deploymentStatus === 'local' && (
            <motion.button
              onClick={() => setDeploymentStatus('vertex')}
              className="w-full py-3 text-sm font-semibold text-white bg-gradient-to-r from-purple-600 to-pink-600 rounded-lg shadow-lg shadow-purple-500/25 relative overflow-hidden group mb-3"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <span className="relative z-10 flex items-center justify-center gap-2">
                <Rocket size={16} />
                Deploy to Vertex AI
              </span>
              <motion.div 
                className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0"
                initial={{ x: "-100%" }}
                whileHover={{ x: "100%" }}
                transition={{ duration: 0.5 }}
              />
            </motion.button>
          )}

          {/* Agent Stats */}
          {agentMode === 'autonomous' && (
            <div className="bg-slate-800/50 rounded-lg p-3 space-y-2 text-xs">
              <div className="flex justify-between text-slate-400">
                <span>Scans Today:</span>
                <span className="text-green-400 font-semibold">{totalScansToday}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Next Scan:</span>
                <span className="text-cyan-400 font-semibold flex items-center gap-1">
                  <Timer size={12} />
                  {nextScanIn}m
                </span>
              </div>
            </div>
          )}

          <motion.button 
            onClick={() => { setHasAnalyzed(false); setRepoUrl(''); setErrorMsg(null); }} 
            className="w-full py-2.5 text-sm text-slate-300 border border-slate-600/50 rounded-lg bg-slate-800/50 backdrop-blur-sm relative overflow-hidden group"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <span className="relative z-10">Switch Repository</span>
            <motion.div 
              className="absolute inset-0 bg-gradient-to-r from-blue-600/20 to-cyan-600/20"
              initial={{ x: "-100%" }}
              whileHover={{ x: "0%" }}
              transition={{ duration: 0.3 }}
            />
          </motion.button>
          <motion.div 
            className="flex items-center gap-3 p-2 rounded-lg hover:bg-slate-800/50 transition-colors cursor-pointer"
            whileHover={{ x: 2 }}
          >
            <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-blue-600 to-cyan-500 flex items-center justify-center text-white font-bold">
              AI
            </div>
            <div>
              <div className="text-sm font-medium text-white">AI Admin</div>
              <div className="text-xs text-slate-400">Enterprise</div>
            </div>
          </motion.div>
        </div>
      </motion.aside>

      {/* Main Content */}
      <main className={`flex-1 flex flex-col h-screen overflow-hidden transition-all duration-300 ${isChatOpen ? 'mr-96' : ''}`}>
        
        {/* Mobile Header */}
        <header className="md:hidden flex items-center justify-between p-4 bg-slate-900 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Bot className="w-5 h-5 text-blue-400" />
            <h1 className="font-bold text-white">GuardianAI</h1>
          </div>
          <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="text-white">
            {mobileMenuOpen ? <X /> : <Menu />}
          </button>
        </header>

        {/* Mobile Menu Overlay */}
        {mobileMenuOpen && (
          <div className="md:hidden absolute inset-0 z-50 bg-slate-900 p-4">
             <nav className="space-y-2">
                <NavItem engine={EngineType.DASHBOARD} icon={LayoutDashboard} label="Dashboard" />
                <NavItem engine={EngineType.DEVDNA} icon={GitCommit} label="DevDNA" />
                <NavItem engine={EngineType.BUGPREDICTOR} icon={Bug} label="BugPredictor" />
                <NavItem engine={EngineType.ARCHGUARD} icon={ShieldAlert} label="ArchGuard" />
                <NavItem engine={EngineType.CLOUDCOST} icon={DollarSign} label="CloudCost" />
                <NavItem engine={EngineType.DATALINEAGE} icon={Network} label="DataLineage" />
             </nav>
          </div>
        )}

        {/* Header Toolbar */}
        <motion.div 
          className="h-16 border-b border-slate-700/50 flex items-center justify-between px-8 bg-slate-900/50 backdrop-blur-xl sticky top-0 z-10"
          initial={{ y: -50, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.4 }}
        >
          <motion.h2 
            className="text-xl font-semibold bg-gradient-to-r from-white to-slate-300 bg-clip-text text-transparent"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
          >
            {activeEngine}
          </motion.h2>
          <motion.button 
            onClick={() => setIsChatOpen(!isChatOpen)}
            className={`px-4 py-2 rounded-xl transition-all flex items-center gap-2 relative overflow-hidden ${
              isChatOpen 
                ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow-lg shadow-blue-500/50' 
                : 'bg-slate-800/50 text-slate-300 hover:bg-slate-700/50 border border-slate-600/50'
            }`}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            <MessageSquare size={18} />
            <span className="text-sm hidden sm:inline font-medium">AI Copilot</span>
            {isChatOpen && (
              <motion.span 
                className="absolute top-1 right-1 w-2 h-2 bg-green-400 rounded-full"
                animate={{ scale: [1, 1.2, 1] }}
                transition={{ duration: 2, repeat: Infinity }}
              />
            )}
          </motion.button>

          {/* Create PR button (global) */}
          <motion.button
            onClick={() => {
              if (!repoUrl) return alert('Please enter a repository URL first.');
              setPrTitleInput(`GuardianAI: Automated Fixes ${new Date().toISOString().split('T')[0]}`);
              setPrBodyInput('Proposed fixes generated by GuardianAI autonomous patch generator.');
              setPrBase('');
              setPrOptionsOpen(true);
            }}
            className="ml-3 px-4 py-2 rounded-xl bg-indigo-600 text-white flex items-center gap-2"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            <Rocket size={16} />
            <span className="text-sm font-medium">Create PR</span>
          </motion.button>

          <motion.button
            onClick={() => setShowPatches(true)}
            className="ml-3 px-4 py-2 rounded-xl bg-slate-700 text-white flex items-center gap-2"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            <GitCommit size={16} />
            <span className="text-sm font-medium">View Patches</span>
          </motion.button>
        </motion.div>

        {/* View Content */}
        <div className="flex-1 overflow-y-auto">
          <div className="max-w-6xl mx-auto">
            
            {/* Agent Dashboard - Always show when on dashboard */}
            {activeEngine === EngineType.DASHBOARD && !analysisData && (
              <AgentDashboard
                agentMode={agentMode}
                isAgentActive={isAgentActive}
                deploymentStatus={deploymentStatus}
                totalScansToday={totalScansToday}
                nextScanIn={nextScanIn}
                repoUrl={repoUrl}
              />
            )}

            {showPatches && <PatchList onClose={() => setShowPatches(false)} /> }
            {showGeminiCliHelp && <GeminiCliHelp onClose={() => setShowGeminiCliHelp(false)} /> }

            {activeEngine === EngineType.DASHBOARD && analysisData && (
              <motion.div 
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ staggerChildren: 0.1 }}
              >
                {/* Health Score Card */}
                <motion.div 
                  className="col-span-1 md:col-span-3 bg-gradient-to-r from-blue-900/40 via-slate-900/40 to-slate-900 backdrop-blur-xl border border-blue-700/50 p-8 rounded-2xl flex items-center justify-between relative overflow-hidden group"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  whileHover={{ scale: 1.01 }}
                  transition={{ duration: 0.3 }}
                >
                  <motion.div 
                    className="absolute inset-0 bg-gradient-to-r from-blue-600/10 to-cyan-600/10"
                    initial={{ x: "-100%" }}
                    whileHover={{ x: "100%" }}
                    transition={{ duration: 0.8 }}
                  />
                  <div className="relative z-10">
                    <h3 className="text-3xl font-bold text-white mb-2">System Health Score</h3>
                    <p className="text-slate-300 text-sm">{analysisData.summary}</p>
                  </div>
                  <motion.div 
                    className="text-6xl font-bold bg-gradient-to-br from-blue-400 to-cyan-400 bg-clip-text text-transparent relative z-10"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 200, delay: 0.2 }}
                  >
                    {analysisData.healthScore}
                    <span className="text-2xl text-slate-400">/100</span>
                  </motion.div>
                </motion.div>

                {/* Security Posture Card */}
                <motion.div 
                  className="bg-slate-900/50 backdrop-blur-xl p-6 rounded-2xl border border-red-700/50 hover:border-red-500/70 transition-all cursor-pointer relative overflow-hidden group"
                  onClick={() => setActiveEngine(EngineType.THREATHUNTER)}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={{ scale: 1.05, y: -5 }}
                  transition={{ duration: 0.3 }}
                >
                  <motion.div 
                    className="absolute inset-0 bg-gradient-to-br from-red-900/20 to-orange-900/20 opacity-0 group-hover:opacity-100 transition-opacity"
                  />
                  <div className="flex justify-between items-start mb-4 relative z-10">
                    <motion.div 
                      className="p-3 bg-red-900/30 rounded-xl text-red-400"
                      whileHover={{ rotate: [0, -10, 10, -10, 0] }}
                      transition={{ duration: 0.5 }}
                    >
                      <Target />
                    </motion.div>
                    <motion.span 
                      className={`font-bold px-3 py-1 rounded-lg text-xs shadow-lg ${
                        analysisData.securityPosture?.threatLevel === 'CRITICAL' ? 'bg-red-600 text-white' :
                        analysisData.securityPosture?.threatLevel === 'HIGH' ? 'bg-orange-600 text-white' : 'bg-yellow-600 text-white'
                      }`}
                      animate={{ scale: [1, 1.05, 1] }}
                      transition={{ duration: 2, repeat: Infinity }}
                    >
                      {analysisData.securityPosture?.threatLevel || 'UNKNOWN'}
                    </motion.span>
                  </div>
                  <div className="text-4xl font-bold text-white mb-2 relative z-10">{analysisData.securityPosture?.overallScore || 0}%</div>
                  <div className="text-slate-400 text-sm relative z-10">Security Posture Score</div>
                </motion.div>

                {/* Secrets Detected */}
                <motion.div 
                  className="bg-slate-900/50 backdrop-blur-xl p-6 rounded-2xl border border-orange-700/50 hover:border-orange-500/70 transition-all cursor-pointer relative overflow-hidden group"
                  onClick={() => setActiveEngine(EngineType.SECUREVAULT)}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={{ scale: 1.05, y: -5 }}
                  transition={{ duration: 0.3, delay: 0.1 }}
                >
                  <motion.div 
                    className="absolute inset-0 bg-gradient-to-br from-orange-900/20 to-red-900/20 opacity-0 group-hover:opacity-100 transition-opacity"
                  />
                  <div className="flex justify-between items-start mb-4 relative z-10">
                    <motion.div 
                      className="p-3 bg-orange-900/30 rounded-xl text-orange-400"
                      whileHover={{ rotate: [0, -5, 5, 0], scale: 1.1 }}
                      transition={{ duration: 0.4 }}
                    >
                      <Lock />
                    </motion.div>
                    <span className="text-orange-400 font-bold bg-orange-900/30 px-3 py-1 rounded-lg text-xs shadow-lg">SECRETS</span>
                  </div>
                  <div className="text-4xl font-bold text-white mb-2 relative z-10">{(analysisData.secrets || []).length}</div>
                  <div className="text-slate-400 text-sm relative z-10">Credentials Exposed</div>
                </motion.div>

                {/* Vulnerabilities Card */}
                <motion.div 
                  className="bg-slate-900/50 backdrop-blur-xl p-6 rounded-2xl border border-red-700/50 hover:border-red-500/70 transition-all cursor-pointer relative overflow-hidden group"
                  onClick={() => setActiveEngine(EngineType.BUGPREDICTOR)}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={{ scale: 1.05, y: -5 }}
                  transition={{ duration: 0.3, delay: 0.2 }}
                >
                  <motion.div 
                    className="absolute inset-0 bg-gradient-to-br from-red-900/20 to-pink-900/20 opacity-0 group-hover:opacity-100 transition-opacity"
                  />
                  <div className="flex justify-between items-start mb-4 relative z-10">
                    <motion.div 
                      className="p-3 bg-red-900/30 rounded-xl text-red-400"
                      whileHover={{ scale: 1.1, rotate: 5 }}
                    >
                      <Bug />
                    </motion.div>
                    <span className="text-red-400 font-bold bg-red-900/30 px-3 py-1 rounded-lg text-xs shadow-lg">CRITICAL</span>
                  </div>
                  <div className="text-4xl font-bold text-white mb-2 relative z-10">{(analysisData.bugs || []).filter(b => b.severity === 'CRITICAL').length}</div>
                  <div className="text-slate-400 text-sm relative z-10">Vulnerabilities (OWASP Top 10)</div>
                </motion.div>

                {/* Cloud Cost Card */}
                <motion.div 
                  className="bg-slate-900/50 backdrop-blur-xl p-6 rounded-2xl border border-green-700/50 hover:border-green-500/70 transition-all cursor-pointer relative overflow-hidden group"
                  onClick={() => setActiveEngine(EngineType.CLOUDCOST)}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={{ scale: 1.05, y: -5 }}
                  transition={{ duration: 0.3, delay: 0.3 }}
                >
                  <motion.div 
                    className="absolute inset-0 bg-gradient-to-br from-green-900/20 to-emerald-900/20 opacity-0 group-hover:opacity-100 transition-opacity"
                  />
                  <div className="flex justify-between items-start mb-4 relative z-10">
                    <motion.div 
                      className="p-3 bg-green-900/30 rounded-xl text-green-400"
                      whileHover={{ scale: 1.1, rotate: -5 }}
                    >
                      <DollarSign />
                    </motion.div>
                    <span className="text-green-400 font-bold bg-green-900/30 px-3 py-1 rounded-lg text-xs shadow-lg">COST OPTIMIZATION</span>
                  </div>
                  <div className="text-4xl font-bold text-white mb-2 relative z-10">
                    ${((analysisData.costs || []).reduce((a,c) => a + c.current, 0) - (analysisData.costs || []).reduce((a,c) => a + c.optimized, 0)).toLocaleString()}
                  </div>
                  <div className="text-slate-400 text-sm relative z-10">Projected Monthly Cloud Savings</div>
                </motion.div>

                {/* PenTest Card */}
                <motion.div 
                  className="bg-slate-900/50 backdrop-blur-xl p-6 rounded-2xl border border-purple-700/50 hover:border-purple-500/70 transition-all cursor-pointer relative overflow-hidden group"
                  onClick={() => setActiveEngine(EngineType.PENTEST)}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={{ scale: 1.05, y: -5 }}
                  transition={{ duration: 0.3, delay: 0.4 }}
                >
                  <motion.div 
                    className="absolute inset-0 bg-gradient-to-br from-purple-900/20 to-pink-900/20 opacity-0 group-hover:opacity-100 transition-opacity"
                  />
                  <div className="flex justify-between items-start mb-4 relative z-10">
                    <motion.div 
                      className="p-3 bg-purple-900/30 rounded-xl text-purple-400"
                      whileHover={{ scale: 1.1 }}
                    >
                      <Shield />
                    </motion.div>
                    <span className="text-purple-400 font-bold bg-purple-900/30 px-3 py-1 rounded-lg text-xs shadow-lg">PENTEST</span>
                  </div>
                  <div className="text-4xl font-bold text-white mb-2 relative z-10">{(analysisData.pentestFindings || []).length}</div>
                  <div className="text-slate-400 text-sm relative z-10">Penetration Test Findings</div>
                </motion.div>

                <motion.div 
                  className="md:col-span-3"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5 }}
                >
                  <DevDNAView data={analysisData} />
                </motion.div>
              </motion.div>
            )}

            {activeEngine === EngineType.THREATHUNTER && analysisData && <ThreatHunterView data={analysisData} />}
            {activeEngine === EngineType.SECUREVAULT && analysisData && <SecureVaultView data={analysisData} />}
            {activeEngine === EngineType.PENTEST && analysisData && <PenTestView data={analysisData} />}
            {activeEngine === EngineType.DEVDNA && analysisData && <DevDNAView data={analysisData} />}
            {activeEngine === EngineType.BUGPREDICTOR && analysisData && <BugPredictorView data={analysisData} />}
            {activeEngine === EngineType.ARCHGUARD && analysisData && <ArchGuardView data={analysisData} />}
            {activeEngine === EngineType.CLOUDCOST && analysisData && <CloudCostView data={analysisData} />}
            {activeEngine === EngineType.DATALINEAGE && analysisData && <DataLineageView data={analysisData} />}

          </div>
        </div>
      </main>

      {/* PR Options Modal (global) */}
      {prOptionsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-[#0b1220] rounded-xl shadow-2xl max-w-2xl w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-lg font-bold">Create Pull Request</h4>
              <button onClick={() => setPrOptionsOpen(false)} className="text-slate-400 hover:text-white">Close</button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-sm text-slate-300">Repository</label>
                <input disabled value={repoUrl} className="w-full mt-1 p-2 rounded bg-[#071021] text-sm text-slate-200" />
              </div>
              <div>
                <label className="text-sm text-slate-300">Base branch (optional)</label>
                <input value={prBase} onChange={(e) => setPrBase(e.target.value)} placeholder="main" className="w-full mt-1 p-2 rounded bg-[#071021] text-sm text-slate-200" />
              </div>
              <div>
                <label className="text-sm text-slate-300">PR Title</label>
                <input value={prTitleInput} onChange={(e) => setPrTitleInput(e.target.value)} className="w-full mt-1 p-2 rounded bg-[#071021] text-sm text-slate-200" />
              </div>
              <div>
                <label className="text-sm text-slate-300">PR Body</label>
                <textarea value={prBodyInput} onChange={(e) => setPrBodyInput(e.target.value)} rows={4} className="w-full mt-1 p-2 rounded bg-[#071021] text-sm text-slate-200" />
              </div>
              <p className="text-xs text-slate-400 mt-1">Note: The server may require <code>AUTO_PR</code> enabled and a configured <code>GITHUB_TOKEN</code> to create PRs. Use Dry Run first to preview edits.</p>

              {/* Error / Quota Info */}
              {prError && (
                <div className="bg-red-900/30 rounded p-3 mt-3 text-sm">
                  <div className="font-semibold text-white">Error: {prError.message || prError.error || 'Unknown error'}</div>
                  {prError.quotaExceeded && (
                    <div className="mt-2 text-slate-300">
                      <p>Quota exceeded for Gemini API. Suggested retry after <strong>{prError.retryAfter || 10}s</strong>.</p>
                      <div className="flex items-center gap-2 mt-3">
                        <button onClick={fetchDemoEdits} className="px-3 py-1 bg-indigo-600 rounded text-sm text-white">Use Demo Edits</button>
                        <button onClick={() => setPrError(null)} className="px-3 py-1 bg-slate-700 rounded text-sm">Dismiss</button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Edits preview (shows when dry-run returns edits) */}
              {prEdits.length > 0 && (
                <div className="bg-slate-800/60 rounded p-3 mt-3 text-sm">
                  <div className="flex items-center justify-between mb-2">
                    <div className="font-medium text-white">Proposed Edits ({prEdits.length})</div>
                    <div className="flex items-center gap-2">
                      <button onClick={downloadPrEdits} className="px-2 py-1 bg-slate-700 rounded text-xs">Download</button>
                      <button onClick={() => setPrEdits([])} className="px-2 py-1 bg-slate-700 rounded text-xs">Clear</button>
                    </div>
                  </div>
                  <div className="space-y-2 max-h-64 overflow-auto">
                    {prEdits.map((e, i) => (
                      <details key={i} className="bg-[#071021] rounded p-2">
                        <summary className="cursor-pointer font-semibold text-sm">{e.path}</summary>
                        <pre className="mt-2 text-xs whitespace-pre-wrap break-words bg-[#041019] p-2 rounded text-slate-300 overflow-auto">{e.updatedContent}</pre>
                      </details>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button onClick={() => { setPrOptionsOpen(false); setPrEdits([]); }} className="px-3 py-2 bg-slate-700 rounded text-sm">Cancel</button>
                <button onClick={() => handleCreatePR({ dryRun: true })} className="px-3 py-2 bg-slate-600 rounded text-sm text-white">Dry Run</button>
                <button onClick={() => handleCreatePR({ dryRun: false })} className="px-3 py-2 bg-emerald-600 rounded text-sm text-white" disabled={prEdits.length === 0 || prLoading}>{prLoading ? 'Creating...' : 'Confirm Create PR'}</button>
                {prEdits.length === 0 && (
                  <div className="text-xs text-slate-400 mt-2">No preview edits available. Run <button onClick={() => handleCreatePR({ dryRun: true })} className="underline">Dry Run</button> or <button onClick={fetchDemoEdits} className="underline">Use Demo Edits</button>.</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pull Request Created Modal */}
      {prModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-[#0b1220] rounded-xl shadow-2xl max-w-md w-full p-6">
            <h4 className="text-lg font-bold mb-2">Pull Request Created</h4>
            {prUrl ? (
              <div className="space-y-4">
                <p className="text-slate-300">A pull request was created successfully.</p>
                <a href={prUrl} target="_blank" rel="noreferrer" className="text-blue-400 underline break-words">{prUrl}</a>
                <div className="flex items-center justify-end gap-2">
                  <button onClick={() => { navigator.clipboard.writeText(prUrl || ''); alert('PR URL copied'); }} className="px-3 py-2 bg-slate-700 rounded text-sm">Copy Link</button>
                  <button onClick={() => setPrModalOpen(false)} className="px-3 py-2 bg-blue-600 rounded text-sm text-white">Close</button>
                </div>
              </div>
            ) : (
              <div className="text-slate-400">No PR URL available.</div>
            )}
          </div>
        </div>
      )}

      {/* Floating Create PR button - always visible on dashboard */}
      <div className="fixed bottom-6 right-6 z-50 md:block hidden">
        <button
          onClick={() => {
            if (!repoUrl) return alert('Please enter a repository URL first.');
            setPrTitleInput(`GuardianAI: Automated Fixes ${new Date().toISOString().split('T')[0]}`);
            setPrBodyInput('Proposed fixes generated by GuardianAI autonomous patch generator.');
            setPrBase('');
            setPrOptionsOpen(true);
          }}
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-3 rounded-full shadow-xl flex items-center gap-3"
        >
          <Rocket className="w-4 h-4" />
          <span className="hidden md:inline">Create PR</span>
        </button>
      </div>

      {/* Chat Sidebar */}
      <Chat isOpen={isChatOpen} analysisData={analysisData} repoUrl={repoUrl} />

    </div>
  );
};

export default App;

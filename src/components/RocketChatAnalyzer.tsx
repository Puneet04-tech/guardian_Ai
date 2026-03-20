import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Search, 
  Zap, 
  Database, 
  Shield, 
  Clock, 
  TrendingUp, 
  FileText,
  GitBranch,
  Cpu,
  HardDrive
} from 'lucide-react';
import { ContextReductionEngine, createContextReducer, AnalysisScope } from '../services/ContextReductionEngine';

interface RocketChatAnalyzerProps {
  isOpen: boolean;
  onClose: () => void;
}

type AnalysisDomain = 'security' | 'performance' | 'architecture' | 'dependencies';

export const RocketChatAnalyzer: React.FC<RocketChatAnalyzerProps> = ({ isOpen, onClose }) => {
  const [repoUrl, setRepoUrl] = useState('https://github.com/RocketChat/Rocket.Chat');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [selectedDomain, setSelectedDomain] = useState<AnalysisDomain>('security');
  const [analysisScope, setAnalysisScope] = useState<AnalysisScope | null>(null);
  const [compressionLevel, setCompressionLevel] = useState<'low' | 'medium' | 'high'>('medium');
  const [currentStep, setCurrentStep] = useState(0);

  const analysisSteps = [
    '🔍 Discovering repository structure...',
    '📊 Applying domain-specific filters...',
    '⚡ Reducing context with AI...',
    '🔗 Building dependency map...',
    '📈 Optimizing for token usage...',
    '✅ Analysis complete!'
  ];

  const domains = [
    {
      id: 'security' as AnalysisDomain,
      name: '🛡️ Security Analysis',
      description: 'OWASP Top 10 vulnerabilities, authentication flaws, data breaches',
      color: 'from-red-600 to-orange-600',
      icon: Shield,
      estimatedTokens: '8K',
      timeEstimate: '2-3 min'
    },
    {
      id: 'performance' as AnalysisDomain,
      name: '⚡ Performance Analysis',
      description: 'Bottlenecks, memory leaks, async patterns, optimization opportunities',
      color: 'from-yellow-600 to-amber-600',
      icon: Zap,
      estimatedTokens: '6K',
      timeEstimate: '1-2 min'
    },
    {
      id: 'architecture' as AnalysisDomain,
      name: '🏗️ Architecture Analysis',
      description: 'Module dependencies, design patterns, technical debt, coupling',
      color: 'from-blue-600 to-cyan-600',
      icon: GitBranch,
      estimatedTokens: '10K',
      timeEstimate: '3-4 min'
    },
    {
      id: 'dependencies' as AnalysisDomain,
      name: '📦 Dependency Analysis',
      description: 'Package updates, vulnerabilities, license compliance, version conflicts',
      color: 'from-green-600 to-emerald-600',
      icon: Database,
      estimatedTokens: '4K',
      timeEstimate: '1 min'
    }
  ];

  const handleAnalyze = async () => {
    if (!repoUrl) return;
    
    setIsAnalyzing(true);
    setAnalysisScope(null);
    setCurrentStep(0);

    try {
      // Create context reduction engine for selected domain
      const config = {
        maxTokens: selectedDomain === 'architecture' ? 10000 : 
                  selectedDomain === 'security' ? 8000 :
                  selectedDomain === 'performance' ? 6000 : 4000,
        domain: selectedDomain,
        priorityFiles: [],
        excludePatterns: ['**/test/**', '**/node_modules/**', '**/dist/**'],
        compressionLevel
      };

      const engine = new ContextReductionEngine(config);

      // Simulate step-by-step analysis
      for (let i = 0; i < analysisSteps.length - 1; i++) {
        await new Promise(resolve => setTimeout(resolve, 800));
        setCurrentStep(i + 1);
      }

      // Perform actual context reduction
      const scope = await engine.reduceContext('./', selectedDomain);
      setAnalysisScope(scope);

    } catch (error) {
      console.error('Analysis failed:', error);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const selectedDomainConfig = domains.find(d => d.id === selectedDomain);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.9, opacity: 0 }}
          className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden border border-slate-700"
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="p-6 border-b border-slate-700">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-gradient-to-br from-purple-600 to-pink-600 rounded-lg">
                  <Cpu className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-white">Rocket.Chat Code Analyzer</h2>
                  <p className="text-slate-400 text-sm">Agentic Inference Context Reduction</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="text-slate-400 hover:text-white transition-colors"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="p-6 overflow-y-auto max-h-[calc(90vh-200px)]">
            {/* Repository Input */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Repository URL
              </label>
              <div className="flex gap-3">
                <input
                  type="text"
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  placeholder="https://github.com/username/repo"
                  className="flex-1 bg-slate-800 border border-slate-600 rounded-lg px-4 py-3 text-white placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <button
                  onClick={handleAnalyze}
                  disabled={isAnalyzing || !repoUrl}
                  className="px-6 py-3 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-all duration-200 flex items-center gap-2"
                >
                  {isAnalyzing ? (
                    <>
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                      >
                        <Clock className="w-4 h-4" />
                      </motion.div>
                      Analyzing...
                    </>
                  ) : (
                    <>
                      <Search className="w-4 h-4" />
                      Analyze
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Domain Selection */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-slate-300 mb-3">
                Analysis Domain
              </label>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {domains.map((domain) => (
                  <motion.button
                    key={domain.id}
                    onClick={() => setSelectedDomain(domain.id)}
                    className={`p-4 rounded-lg border-2 transition-all duration-200 ${
                      selectedDomain === domain.id
                        ? 'border-blue-500 bg-gradient-to-br ' + domain.color + ' text-white shadow-lg'
                        : 'border-slate-600 bg-slate-800 text-slate-300 hover:border-slate-500'
                    }`}
                    whileHover={{ scale: 1.02, y: -2 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <div className="flex items-center gap-3 mb-2">
                      <domain.icon className="w-5 h-5" />
                      <span className="font-semibold">{domain.name}</span>
                    </div>
                    <p className="text-xs opacity-80 text-left">{domain.description}</p>
                    <div className="flex items-center justify-between mt-3 text-xs">
                      <span className="opacity-70">~{domain.estimatedTokens} tokens</span>
                      <span className="opacity-70">{domain.timeEstimate}</span>
                    </div>
                  </motion.button>
                ))}
              </div>
            </div>

            {/* Compression Level */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-slate-300 mb-3">
                Compression Level
              </label>
              <div className="flex gap-3">
                {[
                  { id: 'low', label: 'Low', desc: 'Preserve more context' },
                  { id: 'medium', label: 'Medium', desc: 'Balance context and tokens' },
                  { id: 'high', label: 'High', desc: 'Maximum reduction' }
                ].map((level) => (
                  <button
                    key={level.id}
                    onClick={() => setCompressionLevel(level.id as any)}
                    className={`flex-1 p-3 rounded-lg border transition-all duration-200 ${
                      compressionLevel === level.id
                        ? 'border-blue-500 bg-blue-600/20 text-blue-400'
                        : 'border-slate-600 bg-slate-800 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="font-medium">{level.label}</div>
                    <div className="text-xs opacity-70">{level.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Analysis Progress */}
            <AnimatePresence>
              {isAnalyzing && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className="mb-6 p-4 bg-slate-800/50 rounded-lg border border-slate-600"
                >
                  <div className="space-y-3">
                    {analysisSteps.map((step, index) => (
                      <div
                        key={index}
                        className={`flex items-center gap-3 p-2 rounded-lg transition-all duration-300 ${
                          index <= currentStep
                            ? 'bg-gradient-to-r from-blue-600/20 to-cyan-600/20 text-white'
                            : 'text-slate-500'
                        }`}
                      >
                        {index < currentStep ? (
                          <div className="w-4 h-4 rounded-full bg-green-500 flex items-center justify-center">
                            ✓
                          </div>
                        ) : index === currentStep ? (
                          <motion.div
                            animate={{ rotate: 360 }}
                            transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                            className="w-4 h-4 rounded-full bg-blue-500"
                          />
                        ) : (
                          <div className="w-4 h-4 rounded-full border-2 border-slate-600" />
                        )}
                        <span className={`flex-1 ${index === currentStep ? 'font-medium' : ''}`}>
                          {step}
                        </span>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Results */}
            <AnimatePresence>
              {analysisScope && !isAnalyzing && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className="space-y-6"
                >
                  {/* Summary Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <motion.div
                      initial={{ scale: 0.9, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ delay: 0.1 }}
                      className="p-4 bg-gradient-to-br from-blue-600/20 to-cyan-600/20 rounded-lg border border-blue-500/30"
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <FileText className="w-4 h-4 text-blue-400" />
                        <span className="text-blue-300 font-medium">Files Analyzed</span>
                      </div>
                      <div className="text-2xl font-bold text-white">
                        {analysisScope.metadata.analyzedFiles}
                      </div>
                      <div className="text-xs text-blue-400">
                        of {analysisScope.metadata.totalFiles} total
                      </div>
                    </motion.div>

                    <motion.div
                      initial={{ scale: 0.9, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ delay: 0.2 }}
                      className="p-4 bg-gradient-to-br from-green-600/20 to-emerald-600/20 rounded-lg border border-green-500/30"
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <TrendingUp className="w-4 h-4 text-green-400" />
                        <span className="text-green-300 font-medium">Compression</span>
                      </div>
                      <div className="text-2xl font-bold text-white">
                        {Math.round(analysisScope.context.compressionRatio * 100)}%
                      </div>
                      <div className="text-xs text-green-400">
                        Context reduced
                      </div>
                    </motion.div>

                    <motion.div
                      initial={{ scale: 0.9, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ delay: 0.3 }}
                      className="p-4 bg-gradient-to-br from-purple-600/20 to-pink-600/20 rounded-lg border border-purple-500/30"
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <Cpu className="w-4 h-4 text-purple-400" />
                        <span className="text-purple-300 font-medium">Tokens Used</span>
                      </div>
                      <div className="text-2xl font-bold text-white">
                        {analysisScope.context.tokenCount.toLocaleString()}
                      </div>
                      <div className="text-xs text-purple-400">
                        Estimated tokens
                      </div>
                    </motion.div>

                    <motion.div
                      initial={{ scale: 0.9, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ delay: 0.4 }}
                      className="p-4 bg-gradient-to-br from-orange-600/20 to-red-600/20 rounded-lg border border-orange-500/30"
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <HardDrive className="w-4 h-4 text-orange-400" />
                        <span className="text-orange-300 font-medium">Savings</span>
                      </div>
                      <div className="text-2xl font-bold text-white">
                        {Math.round((1 - analysisScope.context.compressionRatio) * 100)}%
                      </div>
                      <div className="text-xs text-orange-400">
                        Cost reduction
                      </div>
                    </motion.div>
                  </div>

                  {/* Context Summary */}
                  <div className="p-4 bg-slate-800/50 rounded-lg border border-slate-600">
                    <h3 className="text-lg font-semibold text-white mb-3 flex items-center gap-2">
                      {selectedDomainConfig?.icon && <selectedDomainConfig.icon className="w-5 h-5" />}
                      {selectedDomainConfig?.name || 'Analysis'} Summary
                    </h3>
                    <div className="text-slate-300 text-sm whitespace-pre-line">
                      {analysisScope.context.summary}
                    </div>
                  </div>

                  {/* Key Patterns */}
                  <div className="p-4 bg-slate-800/50 rounded-lg border border-slate-600">
                    <h3 className="text-lg font-semibold text-white mb-3">🔑 Key Patterns Identified</h3>
                    <div className="flex flex-wrap gap-2">
                      {analysisScope.context.keyPatterns.map((pattern, index) => (
                        <motion.span
                          key={index}
                          initial={{ opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ delay: index * 0.1 }}
                          className="px-3 py-1 bg-gradient-to-r from-blue-600/20 to-cyan-600/20 border border-blue-500/30 rounded-full text-xs text-blue-300"
                        >
                          {pattern}
                        </motion.span>
                      ))}
                    </div>
                  </div>

                  {/* Critical Sections */}
                  <div className="p-4 bg-slate-800/50 rounded-lg border border-slate-600">
                    <h3 className="text-lg font-semibold text-white mb-3">⚡ Critical Sections</h3>
                    <div className="space-y-2">
                      {analysisScope.context.criticalSections.slice(0, 10).map((section, index) => (
                        <motion.div
                          key={index}
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: index * 0.1 }}
                          className="p-3 bg-slate-900/50 rounded-lg border border-slate-700"
                        >
                          <div className="flex items-start gap-3">
                            <div className={`w-2 h-2 rounded-full mt-1.5 ${
                              section.type === 'security' ? 'bg-red-500' :
                              section.type === 'performance' ? 'bg-yellow-500' :
                              section.type === 'architecture' ? 'bg-blue-500' :
                              'bg-green-500'
                            }`} />
                            <div className="flex-1">
                              <div className="text-xs text-slate-400 mb-1">
                                {section.location} • {section.type}
                              </div>
                              <div className="text-sm text-slate-300 font-mono">
                                {section.content}
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

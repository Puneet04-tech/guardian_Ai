/**
 * Enhanced Gemini Server with Context Reduction
 * Integrates context reduction mechanics with existing Gemini CLI functionality
 */

import { GoogleGenAI } from "@google/genai";
import fetch from 'node-fetch';
import { exec as _exec } from 'child_process';
import { promisify } from 'util';
import { ContextReductionEngine, CodeContext, CodeFile } from './contextReduction';
import { RocketChatAnalyzer, RocketChatAnalysisResult } from './rocketChatAnalyzer';

const exec = promisify(_exec);

// Enhanced interfaces for context reduction
export interface EnhancedAnalysisRequest {
  repoUrl: string;
  query: string;
  useContextReduction: boolean;
  targetRepo?: 'rocketchat' | 'general';
  maxTokens?: number;
  securityFocus?: boolean;
}

export interface EnhancedAnalysisResult {
  originalContext?: CodeContext;
  reducedContext?: CodeContext;
  analysis: any;
  tokenMetrics: TokenMetrics;
  contextReductionReport?: ContextReductionReport;
  rocketChatInsights?: any;
}

export interface TokenMetrics {
  originalTokens: number;
  reducedTokens: number;
  reductionPercentage: number;
  estimatedCost: number;
  estimatedSavings: number;
}

export interface ContextReductionReport {
  strategy: string[];
  filesFiltered: number;
  filesRetained: number;
  securityFilesIncluded: number;
  relevanceScores: { file: string; score: number }[];
  processingTime: number;
}

let genAI: any = null;
console.log('Loaded enhanced geminiServer module with context reduction');

// Initialize context reduction engines
const contextEngine = new ContextReductionEngine();
const rocketChatAnalyzer = new RocketChatAnalyzer();

// Existing Gemini CLI integration
const ensureGenAI = () => {
  const key = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || '';
  if (!key) return null;
  if (!genAI) {
    genAI = new GoogleGenAI({ apiKey: key });
  }
  return genAI;
};

const USE_GEMINI_CLI = (process.env.USE_GEMINI_CLI === 'true' || process.env.VITE_USE_GEMINI_CLI === 'true');
const GCLOUD_PROJECT = process.env.VITE_VERTEX_PROJECT_ID || process.env.VITE_GCLOUD_PROJECT || process.env.GCLOUD_PROJECT || '';
const GCLOUD_LOCATION = process.env.VITE_VERTEX_LOCATION || process.env.VITE_GCLOUD_LOCATION || process.env.GCLOUD_LOCATION || 'us-central1';

/**
 * Enhanced Gemini call with context reduction
 */
export async function callGeminiWithContextReduction(
  request: EnhancedAnalysisRequest
): Promise<EnhancedAnalysisResult> {
  const startTime = Date.now();
  console.log(`🚀 Starting enhanced analysis for ${request.repoUrl}`);
  console.log(`📊 Context reduction: ${request.useContextReduction ? 'ENABLED' : 'DISABLED'}`);
  console.log(`🎯 Target repo: ${request.targetRepo || 'general'}`);
  console.log(`🔍 Query: ${request.query}`);

  try {
    // Step 1: Fetch repository context
    const fullContext = await fetchRepositoryContext(request.repoUrl);
    const originalTokens = estimateTokens(fullContext.files);
    
    console.log(`📁 Fetched ${fullContext.files.length} files`);
    console.log(`📏 Original context: ~${originalTokens.toLocaleString()} tokens`);

    let reducedContext: CodeContext | undefined;
    let contextReductionReport: ContextReductionReport | undefined;
    let rocketChatInsights: any;

    // Step 2: Apply context reduction if enabled
    if (request.useContextReduction) {
      console.log('🔧 Applying context reduction...');
      
      if (request.targetRepo === 'rocketchat') {
        // Use Rocket.Chat specific analyzer
        const rocketChatResult = await rocketChatAnalyzer.analyzeRocketChatRepo(
          request.repoUrl, 
          request.query
        );
        
        reducedContext = rocketChatResult.context;
        rocketChatInsights = rocketChatResult.rocketChatInsights;
        
        contextReductionReport = {
          strategy: ['rocket-chat-domain-specific', 'security-first', 'semantic-scoping'],
          filesFiltered: fullContext.files.length - reducedContext.files.length,
          filesRetained: reducedContext.files.length,
          securityFilesIncluded: reducedContext.files.filter(f => f.securityScore > 70).length,
          relevanceScores: reducedContext.files.map(f => ({ file: f.path, score: f.relevanceScore })),
          processingTime: Date.now() - startTime
        };
      } else {
        // Use general context reduction
        const reducedResult = await contextEngine.reduceContext(fullContext, request.query);
        
        reducedContext = {
          files: reducedResult.files,
          dependencies: fullContext.dependencies,
          securityRelevance: fullContext.securityRelevance,
          metadata: fullContext.metadata
        };
        
        contextReductionReport = {
          strategy: reducedResult.strategy,
          filesFiltered: fullContext.files.length - reducedContext.files.length,
          filesRetained: reducedContext.files.length,
          securityFilesIncluded: reducedContext.files.filter(f => f.securityScore > 70).length,
          relevanceScores: reducedContext.files.map(f => ({ file: f.path, score: f.relevanceScore })),
          processingTime: Date.now() - startTime
        };
      }
      
      const reducedTokens = estimateTokens(reducedContext.files);
      console.log(`✂️  Reduced context: ~${reducedTokens.toLocaleString()} tokens`);
      console.log(`💾 Token reduction: ${((originalTokens - reducedTokens) / originalTokens * 100).toFixed(1)}%`);
    }

    // Step 3: Generate analysis with reduced context
    const analysisContext = reducedContext || fullContext;
    const analysis = await generateAnalysis(analysisContext, request);

    // Step 4: Calculate token metrics
    const reducedTokens = reducedContext ? estimateTokens(reducedContext.files) : originalTokens;
    const tokenMetrics: TokenMetrics = {
      originalTokens,
      reducedTokens,
      reductionPercentage: ((originalTokens - reducedTokens) / originalTokens) * 100,
      estimatedCost: calculateGeminiCost(reducedTokens),
      estimatedSavings: calculateGeminiCost(originalTokens - reducedTokens)
    };

    console.log(`💰 Estimated cost: $${tokenMetrics.estimatedCost.toFixed(4)}`);
    console.log(`💸 Estimated savings: $${tokenMetrics.estimatedSavings.toFixed(4)}`);
    console.log(`⏱️  Total processing time: ${Date.now() - startTime}ms`);

    return {
      originalContext: fullContext,
      reducedContext,
      analysis,
      tokenMetrics,
      contextReductionReport,
      rocketChatInsights
    };

  } catch (error: any) {
    console.error('❌ Enhanced analysis failed:', error);
    throw error;
  }
}

/**
 * Fetch repository context (existing logic enhanced)
 */
async function fetchRepositoryContext(repoUrl: string): Promise<CodeContext> {
  const match = repoUrl.match(/github\.com\/([^\/]+)\/([^\/]+)/);
  if (!match) throw new Error("Invalid GitHub URL");
  
  const owner = match[1];
  const repo = match[2];
  const baseUrl = `https://api.github.com/repos/${owner}/${repo}`;
  
  const headers: HeadersInit = {
    "Accept": "application/vnd.github.v3+json"
  };
  
  const token = process.env.GITHUB_TOKEN || process.env.VITE_GITHUB_TOKEN;
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  // Fetch repository data
  const [repoData, treeData] = await Promise.all([
    fetch(baseUrl, { headers }).then(res => res.json()),
    fetch(`${baseUrl}/git/trees/main?recursive=1`, { headers })
      .then(res => res.json())
      .catch(() => fetch(`${baseUrl}/git/trees/master?recursive=1`, { headers }).then(res => res.json()))
  ]);

  const files = await Promise.all(
    treeData.tree
      .filter((item: any) => item.type === 'blob')
      .slice(0, 100) // Limit for demo
      .map(async (item: any) => {
        try {
          const contentRes = await fetch(item.url, { headers });
          const contentData = await contentRes.json();
          const content = atob(contentData.content);
          
          return {
            path: item.path,
            content: content.substring(0, 2000), // Truncate for demo
            language: detectLanguage(item.path),
            size: content.length,
            lastModified: new Date().toISOString(),
            securityScore: calculateSecurityScore(item.path, content),
            relevanceScore: 0.5
          } as CodeFile;
        } catch (error) {
          return null;
        }
      })
  );

  const validFiles = files.filter(Boolean) as CodeFile[];

  return {
    files: validFiles,
    dependencies: { nodes: new Map(), edges: new Map() },
    securityRelevance: buildSecurityRelevanceMap(validFiles),
    metadata: {
      totalFiles: treeData.tree.length,
      languages: ['typescript', 'javascript'],
      framework: detectFramework(repoData),
      architecture: 'monorepo',
      securityPosture: 'medium'
    }
  };
}

/**
 * Generate analysis using Gemini (enhanced with context reduction)
 */
async function generateAnalysis(context: CodeContext, request: EnhancedAnalysisRequest): Promise<any> {
  const contextString = buildContextString(context);
  const prompt = buildAnalysisPrompt(contextString, request.query, request.securityFocus);

  try {
    // Try CLI first if enabled
    if (USE_GEMINI_CLI) {
      try {
        const result = await callGeminiCli(
          "You are a code security expert. Analyze the provided code context.",
          prompt,
          true
        );
        return parseAnalysisResult(result);
      } catch (cliError) {
        console.warn('CLI failed, falling back to SDK:', cliError);
      }
    }

    // Use SDK
    const client = ensureGenAI();
    if (!client) throw new Error("GEMINI_MISSING");

    const response = await client.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: { temperature: 0.2, maxOutputTokens: 8192 }
    });

    return parseAnalysisResult(response.text || '');

  } catch (error: any) {
    console.error('Analysis generation failed:', error);
    
    // Fallback to local intelligence
    return generateLocalAnalysis(context, request.query);
  }
}

/**
 * Helper functions
 */
function buildContextString(context: CodeContext): string {
  const files = context.files.slice(0, 20).map(file => {
    return `File: ${file.path}\nLanguage: ${file.language}\nSecurity Score: ${file.securityScore}\n\n${file.content.substring(0, 1000)}\n---`;
  }).join('\n');

  return `Repository Analysis Context\n\nFiles:\n${files}`;
}

function buildAnalysisPrompt(context: string, query: string, securityFocus?: boolean): string {
  const focus = securityFocus ? 'security vulnerabilities and authentication flows' : 'code quality and architecture';
  
  return `Analyze the following code repository context with focus on ${focus}.

Repository Context:
${context}

User Query: ${query}

Please provide a detailed analysis including:
1. Security vulnerabilities (if security focus)
2. Code quality issues
3. Architecture patterns
4. Specific findings related to the query
5. Actionable recommendations

Respond in JSON format with the following structure:
{
  "summary": "Brief summary of findings",
  "vulnerabilities": [{"type": "string", "severity": "string", "file": "string", "description": "string"}],
  "recommendations": ["string"],
  "codeQuality": {"score": number, "issues": ["string"]},
  "architecture": {"patterns": ["string"], "issues": ["string"]},
  "queryResponse": "Direct answer to user query"
}`;
}

function parseAnalysisResult(result: string): any {
  try {
    return JSON.parse(result);
  } catch (error) {
    // Fallback parsing
    return {
      summary: result.substring(0, 200),
      vulnerabilities: [],
      recommendations: [],
      codeQuality: { score: 70, issues: [] },
      architecture: { patterns: [], issues: [] },
      queryResponse: result
    };
  }
}

function estimateTokens(files: CodeFile[]): number {
  return Math.ceil(files.reduce((total, file) => total + file.content.length, 0) / 4);
}

function calculateGeminiCost(tokens: number): number {
  // Gemini 2.5 Flash pricing: $0.075 per 1M input tokens
  return (tokens / 1000000) * 0.075;
}

function detectLanguage(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'ts': return 'typescript';
    case 'js': return 'javascript';
    case 'py': return 'python';
    case 'java': return 'java';
    case 'go': return 'go';
    case 'php': return 'php';
    default: return 'unknown';
  }
}

function calculateSecurityScore(path: string, content: string): number {
  let score = 50; // Base score

  // Increase score for security-critical paths
  if (path.includes('auth') || path.includes('login') || path.includes('security')) score += 30;
  if (path.includes('api') || path.includes('server')) score += 20;
  if (path.includes('upload') || path.includes('file')) score += 15;

  // Decrease score for risky patterns
  if (content.includes('eval(') || content.includes('innerHTML')) score -= 20;
  if (content.includes('password') || content.includes('secret')) score -= 10;

  return Math.max(0, Math.min(100, score));
}

function detectFramework(repoData: any): string {
  const languages = repoData.language || '';
  if (languages.includes('TypeScript') || languages.includes('JavaScript')) {
    return 'node';
  } else if (languages.includes('Python')) {
    return 'python';
  } else if (languages.includes('Java')) {
    return 'java';
  }
  return 'unknown';
}

function buildSecurityRelevanceMap(files: CodeFile[]): any {
  const highRiskFiles = new Set<string>();
  const authFlows = new Set<string>();
  const dataHandling = new Set<string>();
  const networkEndpoints = new Set<string>();
  const configFiles = new Set<string>();

  files.forEach(file => {
    const path = file.path.toLowerCase();
    
    if (path.includes('auth') || path.includes('login') || path.includes('security')) {
      highRiskFiles.add(file.path);
      authFlows.add(file.path);
    }
    
    if (path.includes('api') || path.includes('server') || path.includes('routes')) {
      networkEndpoints.add(file.path);
    }
    
    if (path.includes('upload') || path.includes('file') || path.includes('data')) {
      dataHandling.add(file.path);
    }
    
    if (path.includes('config') || path.includes('.env') || path.includes('settings')) {
      configFiles.add(file.path);
    }
  });

  return {
    highRiskFiles,
    authenticationFlows: authFlows,
    dataHandling,
    networkEndpoints,
    configurationFiles: configFiles
  };
}

function generateLocalAnalysis(context: CodeContext, query: string): any {
  // Simple local analysis fallback
  const vulnerabilities = context.files
    .filter(file => file.content.includes('eval(') || file.content.includes('innerHTML'))
    .map(file => ({
      type: 'Code Injection Risk',
      severity: 'High',
      file: file.path,
      description: 'Potentially unsafe code execution detected'
    }));

  return {
    summary: 'Local analysis completed due to API limitations',
    vulnerabilities,
    recommendations: ['Review code injection risks', 'Implement input validation'],
    codeQuality: { score: 75, issues: ['Potential security risks'] },
    architecture: { patterns: [], issues: [] },
    queryResponse: `Analysis of ${context.files.length} files completed. Found ${vulnerabilities.length} potential issues.`
  };
}

// Keep existing CLI integration
async function callGeminiCli(systemPrompt: string, userPrompt: string, jsonMode: boolean = false) {
  const prompt = `${systemPrompt}\n\n${userPrompt}`;
  const finalPrompt = jsonMode ? `${prompt}\n\nIMPORTANT: Respond with ONLY valid JSON. No additional text or markdown.` : prompt;
  const payload = JSON.stringify({ instances: [{ content: finalPrompt }] });

  const candidates = [
    [`gcloud`, `ai`, `models`, `predict`, `--model=gemini-2.5-flash`, `--region=${GCLOUD_LOCATION}`, GCLOUD_PROJECT ? `--project=${GCLOUD_PROJECT}` : '', `--json-request=${payload}`, `--format=json`],
    [`gcloud`, `alpha`, `ai`, `models`, `predict`, `--model=gemini-2.5-flash`, `--region=${GCLOUD_LOCATION}`, GCLOUD_PROJECT ? `--project=${GCLOUD_PROJECT}` : '', `--json-request=${payload}`, `--format=json`],
    [`gcloud`, `ai`, `generate-text`, `--model=gemini-2.5-flash`, `--location=${GCLOUD_LOCATION}`, GCLOUD_PROJECT ? `--project=${GCLOUD_PROJECT}` : '', `--input=${JSON.stringify(finalPrompt)}`, `--format=json`]
  ];

  for (const parts of candidates) {
    const cmd = parts.filter(Boolean).join(' ');
    try {
      const { stdout, stderr } = await exec(cmd, { timeout: 20000, maxBuffer: 10 * 1024 * 1024 });
      if (!stdout || stdout.trim().length === 0) continue;
      
      const out = stdout.trim();
      try {
        const parsed = JSON.parse(out);
        let text = '';
        if (parsed.predictions && Array.isArray(parsed.predictions) && parsed.predictions[0]) {
          text = parsed.predictions[0].content || parsed.predictions[0].text || JSON.stringify(parsed.predictions[0]);
        } else if (parsed[0] && parsed[0].content) {
          text = parsed[0].content;
        } else if (parsed.text) {
          text = parsed.text;
        } else {
          text = out;
        }
        console.log('Gemini CLI: command succeeded, using CLI output.');
        return String(text || out);
      } catch (e) {
        console.log('Gemini CLI: command succeeded, raw output used.');
        return out;
      }
    } catch (e: any) {
      console.warn('gcloud candidate failed:', { cmd, reason: e?.message || e });
      continue;
    }
  }
  throw new Error('GCloudCLIUnavailable');
}

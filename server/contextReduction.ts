/**
 * Context Reduction Engine for Large Codebase Analysis
 * Implements domain-specific context reduction mechanics for Rocket.Chat style monorepos
 * Optimizes token usage while maintaining analysis quality
 */

export interface CodeContext {
  files: CodeFile[];
  dependencies: DependencyGraph;
  securityRelevance: SecurityRelevanceMap;
  metadata: RepositoryMetadata;
}

export interface CodeFile {
  path: string;
  content: string;
  language: string;
  size: number;
  lastModified: string;
  securityScore: number;
  relevanceScore: number;
}

export interface DependencyGraph {
  nodes: Map<string, DependencyNode>;
  edges: Map<string, string[]>;
}

export interface DependencyNode {
  path: string;
  type: 'component' | 'utility' | 'config' | 'test' | 'docs';
  centrality: number;
  securityCritical: boolean;
}

export interface SecurityRelevanceMap {
  highRiskFiles: Set<string>;
  authenticationFlows: Set<string>;
  dataHandling: Set<string>;
  networkEndpoints: Set<string>;
  configurationFiles: Set<string>;
}

export interface RepositoryMetadata {
  totalFiles: number;
  languages: string[];
  framework: string;
  architecture: 'monorepo' | 'microservices' | 'monolith';
  securityPosture: 'high' | 'medium' | 'low';
}

export interface ContextReductionConfig {
  maxTokens: number;
  relevanceThreshold: number;
  securityWeight: number;
  dependencyWeight: number;
  languagePriority: string[];
  excludePatterns: string[];
}

export class ContextReductionEngine {
  private config: ContextReductionConfig;
  private tokenEstimator: TokenEstimator;
  private semanticAnalyzer: SemanticAnalyzer;
  private cache: Map<string, ReducedContext> = new Map();

  constructor(config: Partial<ContextReductionConfig> = {}) {
    this.config = {
      maxTokens: 100000, // Free tier limit
      relevanceThreshold: 0.3,
      securityWeight: 0.4,
      dependencyWeight: 0.3,
      languagePriority: ['typescript', 'javascript', 'python', 'java'],
      excludePatterns: ['*.test.*', '*.spec.*', 'node_modules/**', 'dist/**', 'coverage/**'],
      ...config
    };
    
    this.tokenEstimator = new TokenEstimator();
    this.semanticAnalyzer = new SemanticAnalyzer();
  }

  /**
   * Main context reduction pipeline
   */
  async reduceContext(fullContext: CodeContext, query: string): Promise<ReducedContext> {
    const cacheKey = this.generateCacheKey(fullContext.metadata, query);
    
    if (this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey)!;
    }

    // Step 1: Security-First Filtering
    const securityFiltered = await this.securityFirstFilter(fullContext);
    
    // Step 2: Query-Relevance Analysis
    const relevantFiles = await this.analyzeRelevance(securityFiltered, query);
    
    // Step 3: Dependency-Centric Scoping
    const scopedContext = await this.applyDependencyScoping(relevantFiles, query);
    
    // Step 4: Intelligent Chunking
    const chunkedContext = await this.intelligentChunking(scopedContext);
    
    // Step 5: Token Optimization
    const optimizedContext = await this.optimizeTokens(chunkedContext);
    
    const reducedContext: ReducedContext = {
      files: optimizedContext,
      originalSize: this.estimateTokens(fullContext.files),
      reducedSize: this.estimateTokens(optimizedContext),
      reductionRatio: this.calculateReductionRatio(fullContext.files, optimizedContext),
      strategy: this.getAppliedStrategy(fullContext.files, optimizedContext),
      metadata: fullContext.metadata
    };

    this.cache.set(cacheKey, reducedContext);
    return reducedContext;
  }

  /**
   * Security-First Filtering - Prioritize security-critical files
   */
  private async securityFirstFilter(context: CodeContext): Promise<CodeFile[]> {
    const { files, securityRelevance } = context;
    
    // High-priority security files always included
    const highPriorityFiles = files.filter(file => 
      securityRelevance.highRiskFiles.has(file.path) ||
      securityRelevance.authenticationFlows.has(file.path) ||
      securityRelevance.dataHandling.has(file.path) ||
      securityRelevance.networkEndpoints.has(file.path)
    );

    // Medium priority: config and framework files
    const mediumPriorityFiles = files.filter(file =>
      securityRelevance.configurationFiles.has(file.path) ||
      this.isFrameworkFile(file.path)
    );

    // Low priority: other files (will be further filtered)
    const lowPriorityFiles = files.filter(file =>
      !highPriorityFiles.includes(file) &&
      !mediumPriorityFiles.includes(file)
    );

    // Sort by security score within each priority
    highPriorityFiles.sort((a, b) => b.securityScore - a.securityScore);
    mediumPriorityFiles.sort((a, b) => b.securityScore - a.securityScore);
    lowPriorityFiles.sort((a, b) => b.securityScore - a.securityScore);

    return [...highPriorityFiles, ...mediumPriorityFiles, ...lowPriorityFiles];
  }

  /**
   * Query-Relevance Analysis using semantic similarity
   */
  private async analyzeRelevance(files: CodeFile[], query: string): Promise<CodeFile[]> {
    const queryEmbedding = await this.semanticAnalyzer.getEmbedding(query);
    
    const filesWithRelevance = await Promise.all(
      files.map(async (file) => {
        const contentEmbedding = await this.semanticAnalyzer.getEmbedding(file.content);
        const semanticSimilarity = this.cosineSimilarity(queryEmbedding, contentEmbedding);
        
        // Combine semantic similarity with other relevance factors
        const relevanceScore = this.calculateRelevanceScore(file, query, semanticSimilarity);
        
        return { ...file, relevanceScore };
      })
    );

    // Filter by relevance threshold and sort
    return filesWithRelevance
      .filter(file => file.relevanceScore >= this.config.relevanceThreshold)
      .sort((a, b) => b.relevanceScore - a.relevanceScore);
  }

  /**
   * Dependency-Centric Scoping for monorepo analysis
   */
  private async applyDependencyScoping(files: CodeFile[], query: string): Promise<CodeFile[]> {
    // Build dependency subgraph for relevant files
    const relevantPaths = new Set(files.map(f => f.path));
    const dependencyPaths = new Set<string>();

    // Include direct dependencies
    for (const file of files) {
      const deps = this.getDirectDependencies(file);
      deps.forEach(dep => {
        if (this.shouldIncludeDependency(dep, relevantPaths)) {
          dependencyPaths.add(dep);
        }
      });
    }

    // Include files that depend on our relevant files
    for (const file of files) {
      const dependents = this.getDependents(file.path);
      dependents.forEach(dep => {
        if (this.shouldIncludeDependent(dep, relevantPaths)) {
          dependencyPaths.add(dep);
        }
      });
    }

    // Combine and return scoped files
    const scopedPaths = new Set([...relevantPaths, ...dependencyPaths]);
    return files.filter(file => scopedPaths.has(file.path));
  }

  /**
   * Intelligent Chunking for optimal token usage
   */
  private async intelligentChunking(files: CodeFile[]): Promise<CodeFile[]> {
    const chunks: CodeFile[] = [];
    let currentTokens = 0;

    for (const file of files) {
      const fileTokens = this.tokenEstimator.estimate(file.content);
      
      if (currentTokens + fileTokens > this.config.maxTokens) {
        // Try to truncate the file if it's too large
        if (fileTokens > this.config.maxTokens * 0.3) {
          const truncatedFile = await this.intelligentTruncate(file, this.config.maxTokens - currentTokens);
          if (truncatedFile) {
            chunks.push(truncatedFile);
            currentTokens += this.tokenEstimator.estimate(truncatedFile.content);
          }
        }
        break; // Stop if we can't fit more
      }

      chunks.push(file);
      currentTokens += fileTokens;
    }

    return chunks;
  }

  /**
   * Token Optimization - remove redundancy and compress
   */
  private async optimizeTokens(files: CodeFile[]): Promise<CodeFile[]> {
    const optimized: CodeFile[] = [];
    const seenPatterns = new Set<string>();

    for (const file of files) {
      // Remove duplicate imports and boilerplate
      const compressedContent = this.compressCode(file.content, seenPatterns);
      
      optimized.push({
        ...file,
        content: compressedContent
      });
    }

    return optimized;
  }

  /**
   * Helper methods
   */
  private calculateRelevanceScore(file: CodeFile, query: string, semanticSimilarity: number): number {
    const keywordScore = this.calculateKeywordScore(file, query);
    const pathScore = this.calculatePathScore(file.path, query);
    const securityScore = file.securityScore / 100;
    
    return (
      semanticSimilarity * 0.4 +
      keywordScore * 0.3 +
      pathScore * 0.2 +
      securityScore * this.config.securityWeight
    );
  }

  private calculateKeywordScore(file: CodeFile, query: string): number {
    const keywords = query.toLowerCase().split(/\s+/);
    const content = file.content.toLowerCase();
    
    let matches = 0;
    for (const keyword of keywords) {
      if (content.includes(keyword)) matches++;
    }
    
    return matches / keywords.length;
  }

  private calculatePathScore(path: string, query: string): number {
    const keywords = query.toLowerCase().split(/\s+/);
    const pathLower = path.toLowerCase();
    
    let matches = 0;
    for (const keyword of keywords) {
      if (pathLower.includes(keyword)) matches++;
    }
    
    return matches / keywords.length;
  }

  private isFrameworkFile(path: string): boolean {
    const frameworkPatterns = [
      /package\.json/,
      /tsconfig\.json/,
      /webpack\.config/,
      /vite\.config/,
      /\.env/,
      /docker/i
    ];
    
    return frameworkPatterns.some(pattern => pattern.test(path));
  }

  private getDirectDependencies(file: CodeFile): string[] {
    // Extract import/require statements
    const deps: string[] = [];
    const importPatterns = [
      /import.*from\s+['"]([^'"]+)['"]/g,
      /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
      /import\s*['"]([^'"]+)['"]/g
    ];

    for (const pattern of importPatterns) {
      let match;
      while ((match = pattern.exec(file.content)) !== null) {
        deps.push(match[1]);
      }
    }

    return deps;
  }

  private shouldIncludeDependency(dep: string, relevantPaths: Set<string>): boolean {
    // Include if it's a local dependency
    if (dep.startsWith('./') || dep.startsWith('../')) {
      return true;
    }
    
    // Include if it's a security-relevant external dependency
    const securityRelevantDeps = [
      'jsonwebtoken', 'bcrypt', 'crypto', 'passport', 'helmet',
      'express', 'cors', 'mongoose', 'sequelize'
    ];
    
    return securityRelevantDeps.some(secDep => dep.includes(secDep));
  }

  private getDependents(path: string): string[] {
    // This would require building a reverse dependency index
    // For now, return empty array
    return [];
  }

  private shouldIncludeDependent(dep: string, relevantPaths: Set<string>): boolean {
    return relevantPaths.has(dep);
  }

  private async intelligentTruncate(file: CodeFile, maxTokens: number): Promise<CodeFile | null> {
    const lines = file.content.split('\n');
    const targetLines = Math.floor(lines.length * (maxTokens / this.tokenEstimator.estimate(file.content)));
    
    if (targetLines < 10) return null; // Too small to be useful
    
    // Keep function signatures, class definitions, and security-critical parts
    const truncatedLines = this.selectImportantLines(lines, targetLines);
    
    return {
      ...file,
      content: truncatedLines.join('\n'),
      size: truncatedLines.join('\n').length
    };
  }

  private selectImportantLines(lines: string[], targetCount: number): string[] {
    const important: string[] = [];
    const securityPatterns = [
      /password|token|secret|auth|login|jwt/i,
      /function|class|export|import/i,
      /req\.|res\.|request|response/i,
      /crypto|hash|encrypt|decrypt/i
    ];

    // First pass: collect security and structural lines
    for (const line of lines) {
      if (important.length >= targetCount) break;
      
      if (securityPatterns.some(pattern => pattern.test(line))) {
        important.push(line);
      }
    }

    // Second pass: fill remaining with context
    if (important.length < targetCount) {
      for (const line of lines) {
        if (important.length >= targetCount) break;
        if (!important.includes(line)) {
          important.push(line);
        }
      }
    }

    return important;
  }

  private compressCode(content: string, seenPatterns: Set<string>): string {
    // Remove duplicate imports
    const imports = content.match(/^import\s+.*$/gm) || [];
    const uniqueImports = [...new Set(imports)];
    
    // Remove excessive whitespace and comments
    let compressed = content
      .replace(/\n\s*\n\s*\n/g, '\n\n') // Remove excessive blank lines
      .replace(/\/\*[\s\S]*?\*\//g, '') // Remove block comments
      .replace(/\/\/.*$/gm, '') // Remove line comments
      .trim();

    // Restore unique imports
    if (uniqueImports.length > 0) {
      compressed = uniqueImports.join('\n') + '\n\n' + compressed;
    }

    return compressed;
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    const dotProduct = a.reduce((sum, val, i) => sum + val * b[i], 0);
    const magnitudeA = Math.sqrt(a.reduce((sum, val) => sum + val * val, 0));
    const magnitudeB = Math.sqrt(b.reduce((sum, val) => sum + val * val, 0));
    
    return dotProduct / (magnitudeA * magnitudeB);
  }

  private estimateTokens(files: CodeFile[]): number {
    return files.reduce((total, file) => total + this.tokenEstimator.estimate(file.content), 0);
  }

  private calculateReductionRatio(original: CodeFile[], reduced: CodeFile[]): number {
    const originalTokens = this.estimateTokens(original);
    const reducedTokens = this.estimateTokens(reduced);
    return ((originalTokens - reducedTokens) / originalTokens) * 100;
  }

  private getAppliedStrategy(original: CodeFile[], reduced: CodeFile[]): string[] {
    const strategies = [];
    
    if (reduced.length < original.length * 0.5) {
      strategies.push('aggressive-filtering');
    }
    
    if (reduced.some(f => f.content.length < 1000)) {
      strategies.push('intelligent-truncation');
    }
    
    strategies.push('security-first');
    strategies.push('semantic-scoping');
    
    return strategies;
  }

  private generateCacheKey(metadata: RepositoryMetadata, query: string): string {
    return `${metadata.framework}-${metadata.totalFiles}-${query.hashCode()}`;
  }
}

/**
 * Supporting classes
 */
class TokenEstimator {
  estimate(text: string): number {
    // Rough estimation: ~4 characters per token
    return Math.ceil(text.length / 4);
  }
}

class SemanticAnalyzer {
  private cache: Map<string, number[]> = new Map();

  async getEmbedding(text: string): Promise<number[]> {
    if (this.cache.has(text)) {
      return this.cache.get(text)!;
    }

    // Simplified embedding generation (in production, use actual embedding model)
    const embedding = this.generateSimpleEmbedding(text);
    this.cache.set(text, embedding);
    
    return embedding;
  }

  private generateSimpleEmbedding(text: string): number[] {
    // Very basic embedding based on character n-grams
    const embedding = new Array(128).fill(0);
    const words = text.toLowerCase().split(/\s+/);
    
    for (const word of words) {
      for (let i = 0; i < word.length; i++) {
        const char = word.charCodeAt(i);
        embedding[char % 128] += 1;
      }
    }
    
    // Normalize
    const magnitude = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0));
    return embedding.map(val => val / magnitude);
  }
}

export interface ReducedContext {
  files: CodeFile[];
  originalSize: number;
  reducedSize: number;
  reductionRatio: number;
  strategy: string[];
  metadata: RepositoryMetadata;
}

// Extension for String.hashCode
declare global {
  interface String {
    hashCode(): number;
  }
}

String.prototype.hashCode = function() {
  let hash = 0;
  for (let i = 0; i < this.length; i++) {
    const char = this.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return hash;
};

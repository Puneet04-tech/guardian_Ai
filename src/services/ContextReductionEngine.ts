/**
 * Rocket.Chat Code Analyzer - Agentic Inference Context Reduction Engine
 * 
 * Implements domain-specific context reduction mechanisms for large code repositories
 * Optimizes AI inference costs while maintaining analysis quality
 */

export interface ContextReductionConfig {
  maxTokens: number;
  domain: 'security' | 'performance' | 'architecture' | 'dependencies';
  priorityFiles: string[];
  excludePatterns: string[];
  compressionLevel: 'low' | 'medium' | 'high';
}

export interface AnalysisScope {
  files: ReducedFile[];
  dependencies: DependencyMap;
  context: ReducedContext;
  metadata: ScopeMetadata;
}

export interface ReducedFile {
  path: string;
  content: string;
  size: number;
  relevance: number;
  domain: string[];
  hash: string;
}

export interface ReducedContext {
  summary: string;
  keyPatterns: string[];
  criticalSections: CriticalSection[];
  tokenCount: number;
  compressionRatio: number;
}

export interface CriticalSection {
  type: 'security' | 'performance' | 'architecture' | 'api';
  content: string;
  relevance: number;
  location: string;
}

export interface DependencyMap {
  direct: string[];
  transitive: string[];
  circular: string[][];
  hotspots: string[];
}

export interface ScopeMetadata {
  totalFiles: number;
  analyzedFiles: number;
  excludedFiles: number;
  compressionRatio: number;
  estimatedTokens: number;
  domains: string[];
}

export class ContextReductionEngine {
  private config: ContextReductionConfig;
  private fileCache = new Map<string, ReducedFile>();
  private patternCache = new Map<string, string[]>();

  constructor(config: ContextReductionConfig) {
    this.config = config;
  }

  /**
   * Main entry point for context reduction
   */
  async reduceContext(repositoryPath: string, analysisType: string): Promise<AnalysisScope> {
    console.log(`🔍 Starting context reduction for ${analysisType} analysis...`);
    
    // Phase 1: File Discovery and Prioritization
    const files = await this.discoverAndPrioritizeFiles(repositoryPath, analysisType);
    
    // Phase 2: Domain-Specific Content Reduction
    const reducedFiles = await this.applyDomainSpecificReduction(files, analysisType);
    
    // Phase 3: Dependency Mapping
    const dependencies = await this.buildDependencyMap(reducedFiles);
    
    // Phase 4: Context Summarization
    const context = await this.generateReducedContext(reducedFiles, analysisType);
    
    // Phase 5: Metadata Generation
    const metadata = this.generateScopeMetadata(files, reducedFiles);
    
    return {
      files: reducedFiles,
      dependencies,
      context,
      metadata
    };
  }

  /**
   * Phase 1: Discover files and prioritize based on domain relevance
   */
  private async discoverAndPrioritizeFiles(repoPath: string, analysisType: string): Promise<string[]> {
    // Implementation for file discovery with domain-specific prioritization
    const priorityPatterns = this.getDomainPatterns(analysisType);
    
    // For Rocket.Chat monorepo structure
    const rocketChatPatterns = [
      'apps/meteor/**/*.{js,ts,jsx,tsx}',
      'packages/**/*.{js,ts,jsx,tsx}',
      'server/**/*.{js,ts}',
      'client/**/*.{js,ts,jsx,tsx}',
      '**/package.json',
      '**/README.md'
    ];

    return [...priorityPatterns, ...rocketChatPatterns];
  }

  /**
   * Phase 2: Apply domain-specific content reduction
   */
  private async applyDomainSpecificReduction(files: string[], domain: string): Promise<ReducedFile[]> {
    const reducedFiles: ReducedFile[] = [];

    for (const filePath of files) {
      const fileContent = await this.readFileContent(filePath);
      if (!fileContent) continue;

      const reducedFile = await this.reduceFileContent(filePath, fileContent, domain);
      if (reducedFile) {
        reducedFiles.push(reducedFile);
        this.fileCache.set(filePath, reducedFile);
      }
    }

    // Sort by relevance score
    return reducedFiles.sort((a, b) => b.relevance - a.relevance);
  }

  /**
   * Domain-specific file content reduction
   */
  private async reduceFileContent(
    filePath: string, 
    content: string, 
    domain: string
  ): Promise<ReducedFile | null> {
    const fileExt = filePath.split('.').pop();
    
    // Skip non-relevant files
    if (this.shouldExcludeFile(filePath, content)) {
      return null;
    }

    let reducedContent = content;
    let relevance = this.calculateRelevance(filePath, domain);

    // Apply domain-specific reduction strategies
    switch (domain) {
      case 'security':
        reducedContent = this.applySecurityReduction(content, filePath);
        break;
      case 'performance':
        reducedContent = this.applyPerformanceReduction(content, filePath);
        break;
      case 'architecture':
        reducedContent = this.applyArchitectureReduction(content, filePath);
        break;
      case 'dependencies':
        reducedContent = this.applyDependencyReduction(content, filePath);
        break;
    }

    // Apply compression based on level
    reducedContent = this.applyCompression(reducedContent, this.config.compressionLevel);

    return {
      path: filePath,
      content: reducedContent,
      size: reducedContent.length,
      relevance,
      domain: [domain],
      hash: this.generateHash(reducedContent)
    };
  }

  /**
   * Security-focused content reduction
   */
  private applySecurityReduction(content: string, filePath: string): string {
    // Focus on security-relevant patterns
    const securityPatterns = [
      /(?:password|secret|token|key|auth)/gi,
      /(?:sql|query|database)/gi,
      /(?:input|validation|sanitize)/gi,
      /(?:crypto|encrypt|hash)/gi,
      /(?:express|router|middleware)/gi
    ];

    // Extract security-relevant sections
    const lines = content.split('\n');
    const securityLines = lines.filter(line => 
      securityPatterns.some(pattern => pattern.test(line)) ||
      line.includes('require') || 
      line.includes('import') ||
      line.includes('export')
    );

    // Preserve context around security patterns
    const contextLines: string[] = [];
    securityLines.forEach((line, index) => {
      const originalIndex = lines.indexOf(line);
      if (originalIndex !== -1) {
        // Add context lines before and after
        for (let i = Math.max(0, originalIndex - 2); i <= Math.min(lines.length - 1, originalIndex + 2); i++) {
          if (!contextLines.includes(lines[i])) {
            contextLines.push(lines[i]);
          }
        }
      }
    });

    return contextLines.join('\n');
  }

  /**
   * Performance-focused content reduction
   */
  private applyPerformanceReduction(content: string, filePath: string): string {
    const performancePatterns = [
      /(?:loop|forEach|map|filter|reduce)/gi,
      /(?:async|await|promise|callback)/gi,
      /(?:cache|memory|performance)/gi,
      /(?:timeout|interval|debounce)/gi
    ];

    const lines = content.split('\n');
    const performanceLines = lines.filter(line => 
      performancePatterns.some(pattern => pattern.test(line)) ||
      line.includes('function') ||
      line.includes('class') ||
      line.includes('const') && line.includes('=')
    );

    return this.extractContextualLines(lines, performanceLines);
  }

  /**
   * Architecture-focused content reduction
   */
  private applyArchitectureReduction(content: string, filePath: string): string {
    const architecturePatterns = [
      /(?:import|require|export)/gi,
      /(?:class|interface|type)/gi,
      /(?:extends|implements|extends)/gi,
      /(?:module|package|namespace)/gi
    ];

    const lines = content.split('\n');
    const architectureLines = lines.filter(line => 
      architecturePatterns.some(pattern => pattern.test(line)) ||
      line.includes('dependencies') ||
      line.includes('packages')
    );

    return this.extractContextualLines(lines, architectureLines);
  }

  /**
   * Dependency-focused content reduction
   */
  private applyDependencyReduction(content: string, filePath: string): string {
    // For package.json and dependency files
    if (filePath.includes('package.json')) {
      return content; // Keep full package.json content
    }

    // For source files, focus on import/require statements
    const dependencyPatterns = [
      /import.*from/gi,
      /require\(/gi,
      /export/gi
    ];

    const lines = content.split('\n');
    const dependencyLines = lines.filter(line => 
      dependencyPatterns.some(pattern => pattern.test(line))
    );

    return this.extractContextualLines(lines, dependencyLines);
  }

  /**
   * Helper to extract contextual lines around relevant patterns
   */
  private extractContextualLines(allLines: string[], relevantLines: string[]): string {
    const contextLines: string[] = [];
    
    relevantLines.forEach((line) => {
      const index = allLines.indexOf(line);
      if (index !== -1) {
        // Add 2 lines before and after for context
        for (let i = Math.max(0, index - 2); i <= Math.min(allLines.length - 1, index + 2); i++) {
          if (!contextLines.includes(allLines[i])) {
            contextLines.push(allLines[i]);
          }
        }
      }
    });

    return contextLines.join('\n');
  }

  /**
   * Apply compression based on level
   */
  private applyCompression(content: string, level: string): string {
    switch (level) {
      case 'high':
        // Remove comments, empty lines, and extra whitespace
        return content
          .split('\n')
          .filter(line => !line.trim().startsWith('//') && line.trim() !== '')
          .map(line => line.trim())
          .join('\n');
      
      case 'medium':
        // Remove empty lines and extra whitespace
        return content
          .split('\n')
          .filter(line => line.trim() !== '')
          .map(line => line.trimEnd())
          .join('\n');
      
      case 'low':
      default:
        // Minimal compression - just extra whitespace
        return content.replace(/\s+/g, ' ').trim();
    }
  }

  /**
   * Build dependency map for reduced scope
   */
  private async buildDependencyMap(files: ReducedFile[]): Promise<DependencyMap> {
    const direct: string[] = [];
    const circular: string[][] = [];
    const hotspots: string[] = [];

    files.forEach(file => {
      // Extract imports/requires
      const imports = this.extractDependencies(file.content);
      direct.push(...imports);
      
      // Identify hotspots (frequently changed files)
      if (file.relevance > 0.8) {
        hotspots.push(file.path);
      }
    });

    // Detect circular dependencies
    circular.push(...this.detectCircularDependencies(files));

    return {
      direct: [...new Set(direct)],
      transitive: [], // Would need more complex analysis
      circular,
      hotspots
    };
  }

  /**
   * Generate reduced context summary
   */
  private async generateReducedContext(files: ReducedFile[], domain: string): Promise<ReducedContext> {
    const totalTokens = files.reduce((sum, file) => sum + this.estimateTokens(file.content), 0);
    const originalSize = files.reduce((sum, file) => sum + file.size, 0);
    
    const keyPatterns = this.extractKeyPatterns(files, domain);
    const criticalSections = this.identifyCriticalSections(files, domain);
    
    const summary = this.generateDomainSummary(files, domain, keyPatterns);

    return {
      summary,
      keyPatterns,
      criticalSections,
      tokenCount: totalTokens,
      compressionRatio: totalTokens / originalSize
    };
  }

  /**
   * Helper methods
   */
  private getDomainPatterns(domain: string): string[] {
    const patterns = {
      security: ['**/*.{js,ts,jsx,tsx}', '**/auth/**', '**/security/**', '**/crypto/**'],
      performance: ['**/*.{js,ts}', '**/perf/**', '**/benchmark/**'],
      architecture: ['**/*.{js,ts,jsx,tsx}', '**/components/**', '**/modules/**'],
      dependencies: ['**/package.json', '**/yarn.lock', '**/pnpm-lock.yaml']
    };
    
    return patterns[domain as keyof typeof patterns] || [];
  }

  private shouldExcludeFile(filePath: string, content: string): boolean {
    const excludePatterns = [
      /node_modules/,
      /dist/,
      /build/,
      /coverage/,
      /\.min\.js$/,
      /\.map$/,
      /\.test\./,
      /\.spec\./
    ];

    return excludePatterns.some(pattern => pattern.test(filePath));
  }

  private calculateRelevance(filePath: string, domain: string): number {
    let relevance = 0.5; // Base relevance

    // Boost relevance for domain-specific files
    if (filePath.includes('auth') && domain === 'security') relevance += 0.3;
    if (filePath.includes('perf') && domain === 'performance') relevance += 0.3;
    if (filePath.includes('component') && domain === 'architecture') relevance += 0.3;
    if (filePath.includes('package.json') && domain === 'dependencies') relevance += 0.3;

    return Math.min(1.0, relevance);
  }

  private extractDependencies(content: string): string[] {
    const dependencies: string[] = [];
    const importRegex = /import.*from\s+['"]([^'"]+)['"]/g;
    const requireRegex = /require\(['"]([^'"]+)['"]\)/g;
    
    let match;
    while ((match = importRegex.exec(content)) !== null) {
      dependencies.push(match[1]);
    }
    while ((match = requireRegex.exec(content)) !== null) {
      dependencies.push(match[1]);
    }
    
    return dependencies;
  }

  private detectCircularDependencies(files: ReducedFile[]): string[][] {
    // Simplified circular dependency detection
    const circular: string[][] = [];
    // Implementation would need more complex graph analysis
    return circular;
  }

  private extractKeyPatterns(files: ReducedFile[], domain: string): string[] {
    // Extract domain-specific key patterns from files
    const patterns = new Set<string>();
    
    files.forEach(file => {
      const content = file.content;
      
      switch (domain) {
        case 'security':
          const securityPatterns = ['password', 'token', 'auth', 'crypto', 'encrypt'];
          securityPatterns.forEach(pattern => {
            if (content.toLowerCase().includes(pattern)) {
              patterns.add(pattern);
            }
          });
          break;
        // Add other domains...
      }
    });
    
    return Array.from(patterns);
  }

  private identifyCriticalSections(files: ReducedFile[], domain: string): CriticalSection[] {
    const sections: CriticalSection[] = [];
    
    files.forEach(file => {
      const lines = file.content.split('\n');
      lines.forEach((line, index) => {
        if (this.isCriticalLine(line, domain)) {
          sections.push({
            type: domain as any,
            content: line.trim(),
            relevance: 0.9,
            location: `${file.path}:${index + 1}`
          });
        }
      });
    });
    
    return sections.slice(0, 50); // Limit to top 50 critical sections
  }

  private isCriticalLine(line: string, domain: string): boolean {
    const criticalPatterns = {
      security: ['password', 'secret', 'token', 'auth'],
      performance: ['loop', 'async', 'await', 'cache'],
      architecture: ['class', 'interface', 'export', 'import'],
      dependencies: ['require', 'import', 'dependencies']
    };
    
    const patterns = criticalPatterns[domain as keyof typeof criticalPatterns] || [];
    return patterns.some(pattern => line.toLowerCase().includes(pattern));
  }

  private generateDomainSummary(files: ReducedFile[], domain: string, patterns: string[]): string {
    const fileCount = files.length;
    const totalSize = files.reduce((sum, file) => sum + file.size, 0);
    
    return `📊 ${domain.toUpperCase()} Analysis Summary:
- Files analyzed: ${fileCount}
- Total size: ${totalSize} characters
- Key patterns: ${patterns.join(', ')}
- Domain focus: ${domain}
- Compression: Applied for optimal token usage`;
  }

  private generateScopeMetadata(allFiles: string[], reducedFiles: ReducedFile[]): ScopeMetadata {
    return {
      totalFiles: allFiles.length,
      analyzedFiles: reducedFiles.length,
      excludedFiles: allFiles.length - reducedFiles.length,
      compressionRatio: reducedFiles.reduce((sum, file) => sum + file.size, 0) / 
                     allFiles.length * 100, // Average compression
      estimatedTokens: reducedFiles.reduce((sum, file) => sum + this.estimateTokens(file.content), 0),
      domains: [this.config.domain]
    };
  }

  private estimateTokens(content: string): number {
    // Rough token estimation (1 token ≈ 4 characters)
    return Math.ceil(content.length / 4);
  }

  private generateHash(content: string): string {
    // Simple hash for caching
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
      const char = content.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash.toString(36);
  }

  private readFileContent(filePath: string): Promise<string> {
    // Implementation would depend on environment (browser vs Node.js)
    return Promise.resolve(''); // Placeholder
  }
}

/**
 * Factory function to create context reduction engine for different domains
 */
export function createContextReducer(domain: 'security' | 'performance' | 'architecture' | 'dependencies'): ContextReductionEngine {
  const configs: Record<string, ContextReductionConfig> = {
    security: {
      maxTokens: 8000,
      domain: 'security',
      priorityFiles: ['**/auth/**', '**/security/**', '**/crypto/**'],
      excludePatterns: ['**/test/**', '**/node_modules/**'],
      compressionLevel: 'medium' as const
    },
    performance: {
      maxTokens: 6000,
      domain: 'performance',
      priorityFiles: ['**/perf/**', '**/benchmark/**'],
      excludePatterns: ['**/test/**', '**/docs/**'],
      compressionLevel: 'high' as const
    },
    architecture: {
      maxTokens: 10000,
      domain: 'architecture',
      priorityFiles: ['**/components/**', '**/modules/**'],
      excludePatterns: ['**/dist/**', '**/build/**'],
      compressionLevel: 'low' as const
    },
    dependencies: {
      maxTokens: 4000,
      domain: 'dependencies',
      priorityFiles: ['**/package.json', '**/yarn.lock'],
      excludePatterns: ['**/test/**'],
      compressionLevel: 'medium' as const
    }
  };

  return new ContextReductionEngine(configs[domain]);
}

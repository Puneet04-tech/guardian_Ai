/**
 * Intelligent Code Chunking and Semantic Analysis System
 * Advanced context reduction with semantic understanding and intelligent chunking
 */

export interface CodeChunk {
  id: string;
  content: string;
  type: 'function' | 'class' | 'module' | 'config' | 'test' | 'documentation';
  language: string;
  semanticHash: string;
  importance: number;
  dependencies: string[];
  securityRelevance: number;
  size: number;
  tokens: number;
}

export interface SemanticCluster {
  id: string;
  theme: string;
  chunks: CodeChunk[];
  centrality: number;
  securityScore: number;
  relevanceScore: number;
}

export interface ChunkingStrategy {
  type: 'semantic' | 'syntactic' | 'hybrid' | 'security-focused';
  chunkSize: number;
  overlap: number;
  preserveContext: boolean;
  prioritizeSecurity: boolean;
}

export class IntelligentChunkingSystem {
  private semanticAnalyzer: SemanticAnalyzer;
  private codeParser: CodeParser;
  private securityAnalyzer: SecurityAnalyzer;
  private cache: Map<string, CodeChunk[]> = new Map();

  constructor() {
    this.semanticAnalyzer = new SemanticAnalyzer();
    this.codeParser = new CodeParser();
    this.securityAnalyzer = new SecurityAnalyzer();
  }

  /**
   * Intelligent chunking with semantic understanding
   */
  async chunkCodeIntelligently(
    files: any[], 
    strategy: ChunkingStrategy,
    query: string
  ): Promise<CodeChunk[]> {
    console.log(`🧠 Starting intelligent chunking with ${strategy.type} strategy...`);
    
    const allChunks: CodeChunk[] = [];
    
    for (const file of files) {
      const fileChunks = await this.chunkFile(file, strategy, query);
      allChunks.push(...fileChunks);
    }

    // Apply semantic clustering
    const clusters = await this.semanticCluster(allChunks, query);
    
    // Rank chunks by importance and relevance
    const rankedChunks = this.rankChunks(allChunks, clusters, query);
    
    return rankedChunks;
  }

  /**
   * Chunk a single file using intelligent parsing
   */
  private async chunkFile(file: any, strategy: ChunkingStrategy, query: string): Promise<CodeChunk[]> {
    const cacheKey = `${file.path}-${strategy.type}-${query}`;
    
    if (this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey)!;
    }

    const chunks: CodeChunk[] = [];
    
    switch (strategy.type) {
      case 'semantic':
        chunks.push(...await this.semanticChunking(file, query));
        break;
      case 'syntactic':
        chunks.push(...await this.syntacticChunking(file, strategy));
        break;
      case 'hybrid':
        chunks.push(...await this.hybridChunking(file, strategy, query));
        break;
      case 'security-focused':
        chunks.push(...await this.securityFocusedChunking(file, query));
        break;
    }

    this.cache.set(cacheKey, chunks);
    return chunks;
  }

  /**
   * Semantic chunking based on code meaning and context
   */
  private async semanticChunking(file: any, query: string): Promise<CodeChunk[]> {
    const chunks: CodeChunk[] = [];
    const content = file.content;
    const language = file.language || this.detectLanguage(file.path);

    // Parse code structure
    const structure = await this.codeParser.parseStructure(content, language);
    
    // Create chunks for semantic units
    for (const unit of structure.units) {
      const chunk: CodeChunk = {
        id: `${file.path}-${unit.type}-${unit.name}`,
        content: unit.content,
        type: unit.type,
        language,
        semanticHash: await this.semanticAnalyzer.generateHash(unit.content),
        importance: await this.calculateImportance(unit, query),
        dependencies: unit.dependencies,
        securityRelevance: await this.securityAnalyzer.analyzeRelevance(unit.content),
        size: unit.content.length,
        tokens: this.estimateTokens(unit.content)
      };

      chunks.push(chunk);
    }

    return chunks;
  }

  /**
   * Syntactic chunking based on code structure
   */
  private async syntacticChunking(file: any, strategy: ChunkingStrategy): Promise<CodeChunk[]> {
    const chunks: CodeChunk[] = [];
    const content = file.content;
    const language = file.language || this.detectLanguage(file.path);

    // Split by syntactic boundaries
    const boundaries = this.identifySyntacticBoundaries(content, language);
    
    for (let i = 0; i < boundaries.length - 1; i++) {
      const start = boundaries[i];
      const end = boundaries[i + 1];
      const chunkContent = content.substring(start, end);

      if (chunkContent.trim().length > strategy.chunkSize * 0.1) { // Minimum size threshold
        const chunk: CodeChunk = {
          id: `${file.path}-syntactic-${i}`,
          content: chunkContent,
          type: this.inferChunkType(chunkContent),
          language,
          semanticHash: await this.semanticAnalyzer.generateHash(chunkContent),
          importance: this.calculateSyntacticImportance(chunkContent),
          dependencies: this.extractDependencies(chunkContent),
          securityRelevance: await this.securityAnalyzer.analyzeRelevance(chunkContent),
          size: chunkContent.length,
          tokens: this.estimateTokens(chunkContent)
        };

        chunks.push(chunk);
      }
    }

    return chunks;
  }

  /**
   * Hybrid chunking combining semantic and syntactic approaches
   */
  private async hybridChunking(file: any, strategy: ChunkingStrategy, query: string): Promise<CodeChunk[]> {
    const semanticChunks = await this.semanticChunking(file, query);
    const syntacticChunks = await this.syntacticChunking(file, strategy);

    // Merge and deduplicate
    const mergedChunks = this.mergeChunks(semanticChunks, syntacticChunks);
    
    // Apply size constraints
    return this.applySizeConstraints(mergedChunks, strategy);
  }

  /**
   * Security-focused chunking prioritizing security-relevant code
   */
  private async securityFocusedChunking(file: any, query: string): Promise<CodeChunk[]> {
    const chunks: CodeChunk[] = [];
    const content = file.content;
    const language = file.language || this.detectLanguage(file.path);

    // Identify security-relevant sections
    const securitySections = await this.securityAnalyzer.identifySecuritySections(content);

    for (const section of securitySections) {
      const chunk: CodeChunk = {
        id: `${file.path}-security-${section.type}-${section.start}`,
        content: section.content,
        type: section.type,
        language,
        semanticHash: await this.semanticAnalyzer.generateHash(section.content),
        importance: section.importance,
        dependencies: this.extractDependencies(section.content),
        securityRelevance: section.securityScore,
        size: section.content.length,
        tokens: this.estimateTokens(section.content)
      };

      chunks.push(chunk);
    }

    // Add remaining non-security chunks if space allows
    const remainingChunks = await this.semanticChunking(file, query);
    const filteredChunks = remainingChunks.filter(chunk => chunk.securityRelevance < 50);
    chunks.push(...filteredChunks.slice(0, 5)); // Limit non-security chunks

    return chunks;
  }

  /**
   * Semantic clustering of similar chunks
   */
  private async semanticCluster(chunks: CodeChunk[], query: string): Promise<SemanticCluster[]> {
    const clusters: SemanticCluster[] = [];
    const processed = new Set<string>();

    // Generate embeddings for all chunks
    const embeddings = await Promise.all(
      chunks.map(async chunk => ({
        chunk,
        embedding: await this.semanticAnalyzer.getEmbedding(chunk.content)
      }))
    );

    // Cluster by similarity
    for (const { chunk, embedding } of embeddings) {
      if (processed.has(chunk.id)) continue;

      const similarChunks = embeddings
        .filter(({ chunk: otherChunk }) => 
          otherChunk.id !== chunk.id && 
          !processed.has(otherChunk.id)
        )
        .filter(({ embedding: otherEmbedding }) =>
          this.cosineSimilarity(embedding, otherEmbedding) > 0.7
        )
        .map(({ chunk: similarChunk }) => similarChunk);

      if (similarChunks.length > 0) {
        const cluster: SemanticCluster = {
          id: `cluster-${clusters.length}`,
          theme: await this.identifyClusterTheme([chunk, ...similarChunks]),
          chunks: [chunk, ...similarChunks],
          centrality: this.calculateCentrality([chunk, ...similarChunks]),
          securityScore: this.calculateClusterSecurityScore([chunk, ...similarChunks]),
          relevanceScore: this.calculateClusterRelevanceScore([chunk, ...similarChunks], query)
        };

        clusters.push(cluster);
        processed.add(chunk.id);
        similarChunks.forEach(similarChunk => processed.add(similarChunk.id));
      }
    }

    return clusters;
  }

  /**
   * Rank chunks by importance and relevance
   */
  private rankChunks(chunks: CodeChunk[], clusters: SemanticCluster[], query: string): CodeChunk[] {
    return chunks
      .map(chunk => {
        const cluster = clusters.find(c => c.chunks.includes(chunk));
        
        // Calculate final score
        const semanticScore = chunk.importance;
        const securityScore = chunk.securityRelevance * 0.3;
        const clusterScore = cluster ? cluster.centrality * 0.2 : 0;
        const relevanceScore = this.calculateQueryRelevance(chunk, query);
        
        const finalScore = semanticScore + securityScore + clusterScore + relevanceScore;
        
        return { ...chunk, finalScore };
      })
      .sort((a, b) => (b as any).finalScore - (a as any).finalScore);
  }

  /**
   * Helper methods
   */
  private async calculateImportance(unit: any, query: string): Promise<number> {
    let importance = 50; // Base importance

    // Increase importance based on type
    if (unit.type === 'class' || unit.type === 'function') importance += 20;
    if (unit.type === 'module') importance += 15;

    // Check for query relevance
    if (unit.name.toLowerCase().includes(query.toLowerCase())) importance += 25;
    if (unit.content.toLowerCase().includes(query.toLowerCase())) importance += 15;

    // Check for security relevance
    const securityKeywords = ['auth', 'login', 'password', 'token', 'security', 'encrypt'];
    if (securityKeywords.some(keyword => 
      unit.name.toLowerCase().includes(keyword) || 
      unit.content.toLowerCase().includes(keyword)
    )) importance += 30;

    return Math.min(100, importance);
  }

  private calculateSyntacticImportance(content: string): number {
    let importance = 50;

    // Check for important keywords
    const importantPatterns = [
      /function\s+\w+/,
      /class\s+\w+/,
      /export\s+/,
      /import\s+/,
      /const\s+\w+\s*=/,
      /let\s+\w+\s*=/
    ];

    importantPatterns.forEach(pattern => {
      if (pattern.test(content)) importance += 10;
    });

    // Check for security patterns
    const securityPatterns = [
      /password|token|secret|auth/i,
      /crypto|encrypt|decrypt|hash/i,
      /req\.|res\.|request|response/i
    ];

    securityPatterns.forEach(pattern => {
      if (pattern.test(content)) importance += 15;
    });

    return Math.min(100, importance);
  }

  private inferChunkType(content: string): CodeChunk['type'] {
    if (content.includes('function') || content.includes('=>')) return 'function';
    if (content.includes('class')) return 'class';
    if (content.includes('export') || content.includes('module')) return 'module';
    if (content.includes('config') || content.includes('setting')) return 'config';
    if (content.includes('test') || content.includes('spec')) return 'test';
    if (content.includes('/**') || content.includes('*')) return 'documentation';
    return 'module';
  }

  private identifySyntacticBoundaries(content: string, language: string): number[] {
    const boundaries = [0];
    
    // Language-specific boundary detection
    if (language === 'javascript' || language === 'typescript') {
      // Function boundaries
      const functionMatches = content.matchAll(/function\s+\w+|class\s+\w+|const\s+\w+\s*=/g);
      for (const match of functionMatches) {
        if (match.index) boundaries.push(match.index);
      }
    } else if (language === 'python') {
      // Function and class boundaries
      const pythonMatches = content.matchAll(/def\s+\w+|class\s+\w+/g);
      for (const match of pythonMatches) {
        if (match.index) boundaries.push(match.index);
      }
    }

    boundaries.push(content.length);
    return boundaries.sort((a, b) => a - b);
  }

  private extractDependencies(content: string): string[] {
    const deps: string[] = [];
    
    // Import patterns
    const importPatterns = [
      /import.*from\s+['"]([^'"]+)['"]/g,
      /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
      /import\s+['"]([^'"]+)['"]/g
    ];

    for (const pattern of importPatterns) {
      let match;
      while ((match = pattern.exec(content)) !== null) {
        deps.push(match[1]);
      }
    }

    return deps;
  }

  private mergeChunks(semanticChunks: CodeChunk[], syntacticChunks: CodeChunk[]): CodeChunk[] {
    const merged = new Map<string, CodeChunk>();
    
    // Add semantic chunks
    semanticChunks.forEach(chunk => merged.set(chunk.id, chunk));
    
    // Add syntactic chunks that don't overlap
    syntacticChunks.forEach(synChunk => {
      const overlapping = semanticChunks.find(semChunk => 
        this.chunksOverlap(synChunk, semChunk)
      );
      
      if (!overlapping) {
        merged.set(synChunk.id, synChunk);
      }
    });

    return Array.from(merged.values());
  }

  private chunksOverlap(chunk1: CodeChunk, chunk2: CodeChunk): boolean {
    // Simple overlap detection based on content similarity
    return chunk1.content.includes(chunk2.content.substring(0, 50)) ||
           chunk2.content.includes(chunk1.content.substring(0, 50));
  }

  private applySizeConstraints(chunks: CodeChunk[], strategy: ChunkingStrategy): CodeChunk[] {
    return chunks
      .filter(chunk => chunk.tokens <= strategy.chunkSize)
      .slice(0, 50); // Limit total chunks
  }

  private async identifyClusterTheme(chunks: CodeChunk[]): Promise<string> {
    const allContent = chunks.map(c => c.content).join(' ');
    const keywords = await this.semanticAnalyzer.extractKeywords(allContent);
    return keywords.slice(0, 3).join(' ');
  }

  private calculateCentrality(chunks: CodeChunk[]): number {
    const totalDeps = chunks.reduce((sum, chunk) => sum + chunk.dependencies.length, 0);
    return Math.min(100, (totalDeps / chunks.length) * 10);
  }

  private calculateClusterSecurityScore(chunks: CodeChunk[]): number {
    const totalSecurity = chunks.reduce((sum, chunk) => sum + chunk.securityRelevance, 0);
    return totalSecurity / chunks.length;
  }

  private calculateClusterRelevanceScore(chunks: CodeChunk[], query: string): number {
    const relevanceScores = chunks.map(chunk => this.calculateQueryRelevance(chunk, query));
    return relevanceScores.reduce((sum, score) => sum + score, 0) / chunks.length;
  }

  private calculateQueryRelevance(chunk: CodeChunk, query: string): number {
    const queryLower = query.toLowerCase();
    const contentLower = chunk.content.toLowerCase();
    const pathLower = chunk.id.toLowerCase();
    
    let score = 0;
    
    // Exact matches
    if (contentLower.includes(queryLower)) score += 30;
    if (pathLower.includes(queryLower)) score += 20;
    
    // Partial matches
    const queryWords = queryLower.split(/\s+/);
    queryWords.forEach(word => {
      if (contentLower.includes(word)) score += 10;
      if (pathLower.includes(word)) score += 5;
    });
    
    return Math.min(100, score);
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    const dotProduct = a.reduce((sum, val, i) => sum + val * b[i], 0);
    const magnitudeA = Math.sqrt(a.reduce((sum, val) => sum + val * val, 0));
    const magnitudeB = Math.sqrt(b.reduce((sum, val) => sum + val * val, 0));
    
    return dotProduct / (magnitudeA * magnitudeB);
  }

  private detectLanguage(path: string): string {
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

  private estimateTokens(text: string): number {
    return Math.ceil(text.length / 4);
  }
}

/**
 * Supporting classes
 */
class SemanticAnalyzer {
  private cache: Map<string, number[]> = new Map();

  async getEmbedding(text: string): Promise<number[]> {
    if (this.cache.has(text)) {
      return this.cache.get(text)!;
    }

    const embedding = this.generateSimpleEmbedding(text);
    this.cache.set(text, embedding);
    return embedding;
  }

  async generateHash(text: string): Promise<string> {
    const embedding = await this.getEmbedding(text);
    return embedding.slice(0, 8).map(n => n.toString(16)).join('');
  }

  async extractKeywords(text: string): Promise<string[]> {
    // Simple keyword extraction
    const words = text.toLowerCase()
      .split(/\s+/)
      .filter(word => word.length > 3)
      .filter(word => !/^(the|and|or|but|in|on|at|to|for|of|with|by)$/.test(word));
    
    const frequency = new Map<string, number>();
    words.forEach(word => {
      frequency.set(word, (frequency.get(word) || 0) + 1);
    });
    
    return Array.from(frequency.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([word]) => word);
  }

  private generateSimpleEmbedding(text: string): number[] {
    const embedding = new Array(128).fill(0);
    const words = text.toLowerCase().split(/\s+/);
    
    for (const word of words) {
      for (let i = 0; i < word.length; i++) {
        const char = word.charCodeAt(i);
        embedding[char % 128] += 1;
      }
    }
    
    const magnitude = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0));
    return embedding.map(val => val / magnitude);
  }
}

class CodeParser {
  async parseStructure(content: string, language: string): Promise<any> {
    const units: any[] = [];
    
    if (language === 'javascript' || language === 'typescript') {
      // Parse JS/TS structure
      const functionMatches = content.matchAll(/function\s+(\w+)|const\s+(\w+)\s*=\s*(\([^)]*\)\s*=>|function)/g);
      const classMatches = content.matchAll(/class\s+(\w+)/g);
      
      for (const match of functionMatches) {
        const name = match[1] || match[2];
        if (name) {
          units.push({
            type: 'function',
            name,
            content: this.extractFunctionContent(content, match.index || 0),
            dependencies: this.extractDependencies(content.substring(match.index || 0))
          });
        }
      }
      
      for (const match of classMatches) {
        units.push({
          type: 'class',
          name: match[1],
          content: this.extractClassContent(content, match.index || 0),
          dependencies: this.extractDependencies(content.substring(match.index || 0))
        });
      }
    }
    
    return { units };
  }

  private extractFunctionContent(content: string, startIndex: number): string {
    const lines = content.substring(startIndex).split('\n');
    let braceCount = 0;
    let endIndex = 0;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const char of line) {
        if (char === '{') braceCount++;
        if (char === '}') braceCount--;
        if (braceCount === 0 && char === '}') {
          endIndex = i;
          break;
        }
      }
      if (endIndex > 0) break;
    }
    
    return lines.slice(0, endIndex + 1).join('\n');
  }

  private extractClassContent(content: string, startIndex: number): string {
    // Similar to function extraction
    return this.extractFunctionContent(content, startIndex);
  }

  private extractDependencies(content: string): string[] {
    const deps: string[] = [];
    const importPatterns = [
      /import.*from\s+['"]([^'"]+)['"]/g,
      /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g
    ];

    for (const pattern of importPatterns) {
      let match;
      while ((match = pattern.exec(content)) !== null) {
        deps.push(match[1]);
      }
    }

    return deps;
  }
}

class SecurityAnalyzer {
  async analyzeRelevance(content: string): Promise<number> {
    let score = 0;
    
    const securityPatterns = [
      { pattern: /password|secret|token|key/i, weight: 30 },
      { pattern: /auth|login|logout|session/i, weight: 25 },
      { pattern: /crypto|encrypt|decrypt|hash/i, weight: 20 },
      { pattern: /req\.|res\.|request|response/i, weight: 15 },
      { pattern: /user|admin|permission|role/i, weight: 10 },
      { pattern: /sql|database|query|execute/i, weight: 15 },
      { pattern: /file|upload|download|path/i, weight: 10 }
    ];

    for (const { pattern, weight } of securityPatterns) {
      if (pattern.test(content)) {
        score += weight;
      }
    }

    return Math.min(100, score);
  }

  async identifySecuritySections(content: string): Promise<any[]> {
    const sections: any[] = [];
    
    // Split content into lines and analyze
    const lines = content.split('\n');
    let currentSection = '';
    let sectionStart = 0;
    let securityScore = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineSecurityScore = await this.analyzeRelevance(line);
      
      if (lineSecurityScore > 20) {
        if (currentSection === '') {
          sectionStart = i;
        }
        currentSection += line + '\n';
        securityScore = Math.max(securityScore, lineSecurityScore);
      } else if (currentSection !== '') {
        // End of security section
        sections.push({
          type: this.inferSecurityType(currentSection),
          content: currentSection,
          start: sectionStart,
          end: i,
          importance: securityScore,
          securityScore
        });
        currentSection = '';
        securityScore = 0;
      }
    }

    // Add final section if needed
    if (currentSection !== '') {
      sections.push({
        type: this.inferSecurityType(currentSection),
        content: currentSection,
        start: sectionStart,
        end: lines.length,
        importance: securityScore,
        securityScore
      });
    }

    return sections;
  }

  private inferSecurityType(content: string): string {
    if (/password|secret|token/i.test(content)) return 'authentication';
    if (/crypto|encrypt|decrypt/i.test(content)) return 'cryptography';
    if (/req\.|res\.|api/i.test(content)) return 'api-endpoint';
    if (/sql|database|query/i.test(content)) return 'database';
    if (/file|upload|download/i.test(content)) return 'file-handling';
    return 'security';
  }
}

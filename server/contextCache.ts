/**
 * Context Caching and Reuse Mechanisms
 * Advanced caching system for context reduction results and semantic analysis
 */

export interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
  hits: number;
  size: number;
  metadata: CacheMetadata;
}

export interface CacheMetadata {
  repository: string;
  query: string;
  strategy: string;
  tokenCount: number;
  securityFocus: boolean;
  relevanceScore: number;
}

export interface CacheStats {
  totalEntries: number;
  totalSize: number;
  hitRate: number;
  missRate: number;
  averageRetrievalTime: number;
  oldestEntry: number;
  newestEntry: number;
  topQueries: Array<{ query: string; hits: number }>;
}

export interface CacheConfig {
  maxSize: number; // Maximum cache size in bytes
  maxEntries: number; // Maximum number of entries
  defaultTTL: number; // Default TTL in milliseconds
  cleanupInterval: number; // Cleanup interval in milliseconds
  compressionEnabled: boolean;
  persistenceEnabled: boolean;
}

export class ContextCache {
  private cache: Map<string, CacheEntry<any>> = new Map();
  private stats: CacheStats;
  private config: CacheConfig;
  private cleanupTimer: NodeJS.Timeout;
  private persistenceLayer: PersistenceLayer;

  constructor(config: Partial<CacheConfig> = {}) {
    this.config = {
      maxSize: 100 * 1024 * 1024, // 100MB
      maxEntries: 1000,
      defaultTTL: 30 * 60 * 1000, // 30 minutes
      cleanupInterval: 5 * 60 * 1000, // 5 minutes
      compressionEnabled: true,
      persistenceEnabled: true,
      ...config
    };

    this.stats = {
      totalEntries: 0,
      totalSize: 0,
      hitRate: 0,
      missRate: 0,
      averageRetrievalTime: 0,
      oldestEntry: Date.now(),
      newestEntry: Date.now(),
      topQueries: []
    };

    this.persistenceLayer = new PersistenceLayer(this.config.persistenceEnabled);
    this.initializeCleanupTimer();
    this.loadPersistedCache();
  }

  /**
   * Get cached context analysis
   */
  async get<T>(key: string): Promise<T | null> {
    const startTime = Date.now();
    
    try {
      const entry = this.cache.get(key);
      
      if (!entry) {
        this.updateMissStats();
        return null;
      }

      // Check TTL
      if (Date.now() - entry.timestamp > entry.ttl) {
        this.cache.delete(key);
        this.updateMissStats();
        return null;
      }

      // Update hit stats
      entry.hits++;
      this.updateHitStats(Date.now() - startTime);
      
      console.log(`🎯 Cache HIT for key: ${key} (${entry.hits} hits)`);
      return entry.data;

    } catch (error) {
      console.error('Cache retrieval error:', error);
      this.updateMissStats();
      return null;
    }
  }

  /**
   * Set cached context analysis
   */
  async set<T>(
    key: string, 
    data: T, 
    metadata: CacheMetadata,
    ttl?: number
  ): Promise<void> {
    try {
      const serializedData = JSON.stringify(data);
      const compressedData = this.config.compressionEnabled 
        ? await this.compress(serializedData) 
        : serializedData;

      const entry: CacheEntry<T> = {
        data,
        timestamp: Date.now(),
        ttl: ttl || this.config.defaultTTL,
        hits: 0,
        size: compressedData.length,
        metadata
      };

      // Check cache size limits
      await this.ensureCapacity(entry.size);

      // Store entry
      this.cache.set(key, entry);
      this.updateSetStats(entry);

      console.log(`💾 Cache SET for key: ${key} (${entry.size} bytes)`);

      // Persist if enabled
      if (this.config.persistenceEnabled) {
        await this.persistenceLayer.save(key, entry);
      }

    } catch (error) {
      console.error('Cache storage error:', error);
    }
  }

  /**
   * Get or set with factory function
   */
  async getOrSet<T>(
    key: string,
    factory: () => Promise<T>,
    metadata: CacheMetadata,
    ttl?: number
  ): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached) return cached;

    const data = await factory();
    await this.set(key, data, metadata, ttl);
    return data;
  }

  /**
   * Generate cache key with intelligent hashing
   */
  generateKey(repository: string, query: string, strategy: string, options: any = {}): string {
    const keyComponents = [
      repository,
      query.toLowerCase(),
      strategy,
      JSON.stringify(options).replace(/\s+/g, '')
    ];

    const keyString = keyComponents.join('|');
    return this.hash(keyString);
  }

  /**
   * Invalidate cache entries
   */
  async invalidate(pattern?: string): Promise<void> {
    if (pattern) {
      // Pattern-based invalidation
      const regex = new RegExp(pattern, 'i');
      for (const key of this.cache.keys()) {
        if (regex.test(key)) {
          this.cache.delete(key);
        }
      }
    } else {
      // Clear all cache
      this.cache.clear();
    }

    console.log(`🗑️  Cache invalidated ${pattern ? `with pattern: ${pattern}` : 'completely'}`);
  }

  /**
   * Get cache statistics
   */
  getStats(): CacheStats {
    return { ...this.stats };
  }

  /**
   * Optimize cache performance
   */
  async optimize(): Promise<void> {
    console.log('🔧 Optimizing cache...');

    // Remove expired entries
    await this.removeExpiredEntries();

    // Remove least recently used entries if over capacity
    await this.evictLRU();

    // Compress large entries
    if (this.config.compressionEnabled) {
      await this.compressLargeEntries();
    }

    console.log('✅ Cache optimization completed');
  }

  /**
   * Preload cache with common queries
   */
  async preloadCommonQueries(repositories: string[]): Promise<void> {
    console.log('🚀 Preloading common queries...');

    const commonQueries = [
      'security vulnerabilities',
      'authentication flows',
      'api endpoints',
      'file upload security',
      'input validation',
      'sql injection risks',
      'xss vulnerabilities',
      'authorization checks'
    ];

    for (const repo of repositories) {
      for (const query of commonQueries) {
        const key = this.generateKey(repo, query, 'semantic');
        // Preload with empty data to reserve cache space
        await this.set(key, { preloaded: true }, {
          repository: repo,
          query,
          strategy: 'semantic',
          tokenCount: 0,
          securityFocus: true,
          relevanceScore: 0.8
        });
      }
    }

    console.log('✅ Common queries preloaded');
  }

  /**
   * Private helper methods
   */
  private async ensureCapacity(requiredSize: number): Promise<void> {
    const currentSize = Array.from(this.cache.values())
      .reduce((total, entry) => total + entry.size, 0);

    if (currentSize + requiredSize <= this.config.maxSize && 
        this.cache.size < this.config.maxEntries) {
      return;
    }

    // Evict entries until we have enough space
    const entries = Array.from(this.cache.entries())
      .sort((a, b) => {
        // Sort by: (hits * age) - least valuable first
        const scoreA = a[1].hits * (Date.now() - a[1].timestamp);
        const scoreB = b[1].hits * (Date.now() - b[1].timestamp);
        return scoreA - scoreB;
      });

    let freedSpace = 0;
    let freedEntries = 0;

    for (const [key, entry] of entries) {
      if (currentSize - freedSpace + requiredSize <= this.config.maxSize &&
          this.cache.size - freedEntries < this.config.maxEntries) {
        break;
      }

      this.cache.delete(key);
      freedSpace += entry.size;
      freedEntries++;
    }

    console.log(`🗑️  Evicted ${freedEntries} entries, freed ${freedSpace} bytes`);
  }

  private async removeExpiredEntries(): Promise<void> {
    const now = Date.now();
    const expired: string[] = [];

    for (const [key, entry] of this.cache.entries()) {
      if (now - entry.timestamp > entry.ttl) {
        expired.push(key);
      }
    }

    expired.forEach(key => this.cache.delete(key));
    
    if (expired.length > 0) {
      console.log(`🕐 Removed ${expired.length} expired entries`);
    }
  }

  private async evictLRU(): Promise<void> {
    if (this.cache.size <= this.config.maxEntries) return;

    const entries = Array.from(this.cache.entries())
      .sort((a, b) => a[1].timestamp - b[1].timestamp);

    const toEvict = entries.slice(0, this.cache.size - this.config.maxEntries);
    
    toEvict.forEach(([key]) => this.cache.delete(key));
    
    console.log(`🔄 Evicted ${toEvict.length} LRU entries`);
  }

  private async compressLargeEntries(): Promise<void> {
    const largeEntries: Array<[string, CacheEntry<any>]> = [];

    for (const [key, entry] of this.cache.entries()) {
      if (entry.size > 1024 * 1024) { // > 1MB
        largeEntries.push([key, entry]);
      }
    }

    for (const [key, entry] of largeEntries) {
      const compressed = await this.compress(JSON.stringify(entry.data));
      entry.size = compressed.length;
      console.log(`📦 Compressed entry ${key}: ${entry.size} bytes`);
    }
  }

  private async compress(data: string): Promise<string> {
    // Simple compression - in production use proper compression library
    return data.replace(/\s+/g, ' ').trim();
  }

  private hash(input: string): string {
    let hash = 0;
    for (let i = 0; i < input.length; i++) {
      const char = input.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash.toString(36);
  }

  private updateHitStats(retrievalTime: number): void {
    this.stats.hitRate = (this.stats.hitRate * 0.9) + (1 * 0.1);
    this.stats.averageRetrievalTime = 
      (this.stats.averageRetrievalTime * 0.9) + (retrievalTime * 0.1);
  }

  private updateMissStats(): void {
    this.stats.missRate = (this.stats.missRate * 0.9) + (1 * 0.1);
  }

  private updateSetStats(entry: CacheEntry<any>): void {
    this.stats.totalEntries = this.cache.size;
    this.stats.totalSize = Array.from(this.cache.values())
      .reduce((total, e) => total + e.size, 0);
    this.stats.newestEntry = Math.max(this.stats.newestEntry, entry.timestamp);
    this.stats.oldestEntry = Math.min(this.stats.oldestEntry, entry.timestamp);

    // Update top queries
    const existingQuery = this.stats.topQueries.find(q => q.query === entry.metadata.query);
    if (existingQuery) {
      existingQuery.hits++;
    } else {
      this.stats.topQueries.push({ query: entry.metadata.query, hits: 1 });
    }

    this.stats.topQueries.sort((a, b) => b.hits - a.hits);
    this.stats.topQueries = this.stats.topQueries.slice(0, 10);
  }

  private initializeCleanupTimer(): void {
    this.cleanupTimer = setInterval(() => {
      this.optimize();
    }, this.config.cleanupInterval);
  }

  private async loadPersistedCache(): Promise<void> {
    if (!this.config.persistenceEnabled) return;

    try {
      const persisted = await this.persistenceLayer.loadAll();
      
      for (const [key, entry] of persisted) {
        // Check if entry is still valid
        if (Date.now() - entry.timestamp <= entry.ttl) {
          this.cache.set(key, entry);
        }
      }

      console.log(`📂 Loaded ${persisted.length} entries from persistence`);
    } catch (error) {
      console.warn('Failed to load persisted cache:', error);
    }
  }

  /**
   * Cleanup method
   */
  destroy(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
    }
    
    this.cache.clear();
    console.log('🧹 Context cache destroyed');
  }
}

/**
 * Persistence layer for cache
 */
class PersistenceLayer {
  private enabled: boolean;
  private storagePath: string;

  constructor(enabled: boolean) {
    this.enabled = enabled;
    this.storagePath = './cache/context-cache.json';
  }

  async save(key: string, entry: CacheEntry<any>): Promise<void> {
    if (!this.enabled) return;

    try {
      // In production, use proper database or file system
      // For now, this is a placeholder
      console.log(`💾 Persisting cache entry: ${key}`);
    } catch (error) {
      console.warn('Failed to persist cache entry:', error);
    }
  }

  async loadAll(): Promise<Array<[string, CacheEntry<any>]>> {
    if (!this.enabled) return [];

    try {
      // In production, load from actual storage
      console.log('📂 Loading persisted cache entries');
      return [];
    } catch (error) {
      console.warn('Failed to load persisted cache:', error);
      return [];
    }
  }
}

/**
 * Cache manager for context reduction operations
 */
export class ContextCacheManager {
  private cache: ContextCache;
  private hitCounters: Map<string, number> = new Map();

  constructor(config?: Partial<CacheConfig>) {
    this.cache = new ContextCache(config);
  }

  /**
   * Cache context reduction results
   */
  async cacheContextReduction(
    repository: string,
    query: string,
    strategy: string,
    result: any,
    tokenCount: number,
    securityFocus: boolean = false
  ): Promise<void> {
    const key = this.cache.generateKey(repository, query, strategy);
    
    await this.cache.set(key, result, {
      repository,
      query,
      strategy,
      tokenCount,
      securityFocus,
      relevanceScore: this.calculateRelevanceScore(result)
    });

    // Update hit counter
    const counter = this.hitCounters.get(key) || 0;
    this.hitCounters.set(key, counter + 1);
  }

  /**
   * Get cached context reduction
   */
  async getCachedContextReduction(
    repository: string,
    query: string,
    strategy: string
  ): Promise<any | null> {
    const key = this.cache.generateKey(repository, query, strategy);
    return await this.cache.get(key);
  }

  /**
   * Get cache performance metrics
   */
  getPerformanceMetrics(): any {
    const stats = this.cache.getStats();
    
    return {
      ...stats,
      efficiency: this.calculateEfficiency(stats),
      recommendations: this.generateRecommendations(stats)
    };
  }

  private calculateRelevanceScore(result: any): number {
    // Simple relevance calculation based on result quality
    if (!result) return 0;
    
    let score = 50; // Base score
    
    if (result.vulnerabilities?.length > 0) score += 20;
    if (result.recommendations?.length > 0) score += 15;
    if (result.codeQuality?.score > 70) score += 10;
    if (result.analysis?.summary) score += 5;
    
    return Math.min(100, score);
  }

  private calculateEfficiency(stats: CacheStats): number {
    if (stats.totalEntries === 0) return 0;
    
    const hitRateWeight = 0.6;
    const sizeEfficiency = 1 - (stats.totalSize / (100 * 1024 * 1024)); // 100MB max
    const entryEfficiency = stats.totalEntries / 1000; // 1000 max entries
    
    return (stats.hitRate * hitRateWeight) + 
           (sizeEfficiency * 0.2) + 
           (entryEfficiency * 0.2);
  }

  private generateRecommendations(stats: CacheStats): string[] {
    const recommendations: string[] = [];
    
    if (stats.hitRate < 0.5) {
      recommendations.push('Consider increasing cache TTL for better hit rates');
    }
    
    if (stats.totalSize > 80 * 1024 * 1024) { // > 80MB
      recommendations.push('Cache size is high, consider enabling compression');
    }
    
    if (stats.averageRetrievalTime > 100) {
      recommendations.push('Cache retrieval is slow, consider optimizing storage');
    }
    
    if (stats.topQueries.length > 0) {
      const topQuery = stats.topQueries[0];
      recommendations.push(`Most common query: "${topQuery.query}" (${topQuery.hits} hits)`);
    }
    
    return recommendations;
  }
}

/**
 * Performance Metrics and Token Usage Tracking
 * Comprehensive monitoring system for context reduction performance
 */

export interface PerformanceMetrics {
  timestamp: number;
  operation: string;
  repository: string;
  query: string;
  strategy: string;
  
  // Token metrics
  originalTokens: number;
  reducedTokens: number;
  reductionPercentage: number;
  
  // Time metrics
  totalTime: number;
  contextFetchTime: number;
  reductionTime: number;
  analysisTime: number;
  
  // Quality metrics
  analysisQuality: number;
  securityCoverage: number;
  relevanceScore: number;
  
  // Cost metrics
  estimatedCost: number;
  estimatedSavings: number;
  
  // Cache metrics
  cacheHit: boolean;
  cacheRetrievalTime: number;
  
  // System metrics
  memoryUsage: number;
  cpuUsage: number;
}

export interface TokenUsageReport {
  totalTokens: number;
  totalCost: number;
  totalSavings: number;
  averageReduction: number;
  operationsCount: number;
  
  // By strategy
  strategyBreakdown: Record<string, {
    tokens: number;
    cost: number;
    savings: number;
    operations: number;
    avgReduction: number;
  }>;
  
  // By repository
  repositoryBreakdown: Record<string, {
    tokens: number;
    cost: number;
    savings: number;
    operations: number;
  }>;
  
  // Time series data
  timeSeriesData: Array<{
    timestamp: number;
    tokens: number;
    reduction: number;
    cost: number;
  }>;
  
  // Trends
  trends: {
    tokenTrend: 'increasing' | 'decreasing' | 'stable';
    costTrend: 'increasing' | 'decreasing' | 'stable';
    efficiencyTrend: 'improving' | 'declining' | 'stable';
  };
}

export interface PerformanceAlert {
  type: 'high_cost' | 'low_efficiency' | 'slow_performance' | 'cache_miss';
  severity: 'low' | 'medium' | 'high' | 'critical';
  message: string;
  timestamp: number;
  metrics: Partial<PerformanceMetrics>;
  recommendations: string[];
}

export class PerformanceTracker {
  private metrics: PerformanceMetrics[] = [];
  private alerts: PerformanceAlert[] = [];
  private maxMetrics: number = 1000;
  private alertThresholds = {
    maxCostPerOperation: 0.05, // $0.05 per operation
    maxTimePerOperation: 30000, // 30 seconds
    minReductionPercentage: 30, // 30% minimum reduction
    maxCacheMissRate: 0.5 // 50% max cache miss rate
  };

  /**
   * Record performance metrics for an operation
   */
  recordMetrics(metrics: PerformanceMetrics): void {
    this.metrics.push(metrics);
    
    // Keep only recent metrics
    if (this.metrics.length > this.maxMetrics) {
      this.metrics = this.metrics.slice(-this.maxMetrics);
    }

    // Check for alerts
    this.checkAlerts(metrics);
    
    console.log(`📊 Performance recorded: ${metrics.operation} - ${metrics.reductionPercentage.toFixed(1)}% reduction, $${metrics.estimatedCost.toFixed(4)} cost`);
  }

  /**
   * Generate comprehensive token usage report
   */
  generateTokenUsageReport(): TokenUsageReport {
    const recentMetrics = this.metrics.slice(-100); // Last 100 operations
    
    const totalTokens = recentMetrics.reduce((sum, m) => sum + m.reducedTokens, 0);
    const totalCost = recentMetrics.reduce((sum, m) => sum + m.estimatedCost, 0);
    const totalSavings = recentMetrics.reduce((sum, m) => sum + m.estimatedSavings, 0);
    const averageReduction = recentMetrics.reduce((sum, m) => sum + m.reductionPercentage, 0) / recentMetrics.length;

    // Strategy breakdown
    const strategyBreakdown: Record<string, any> = {};
    recentMetrics.forEach(metric => {
      if (!strategyBreakdown[metric.strategy]) {
        strategyBreakdown[metric.strategy] = {
          tokens: 0,
          cost: 0,
          savings: 0,
          operations: 0,
          avgReduction: 0
        };
      }
      
      const breakdown = strategyBreakdown[metric.strategy];
      breakdown.tokens += metric.reducedTokens;
      breakdown.cost += metric.estimatedCost;
      breakdown.savings += metric.estimatedSavings;
      breakdown.operations++;
      breakdown.avgReduction += metric.reductionPercentage;
    });

    // Calculate averages for strategies
    Object.keys(strategyBreakdown).forEach(strategy => {
      const breakdown = strategyBreakdown[strategy];
      breakdown.avgReduction = breakdown.avgReduction / breakdown.operations;
    });

    // Repository breakdown
    const repositoryBreakdown: Record<string, any> = {};
    recentMetrics.forEach(metric => {
      if (!repositoryBreakdown[metric.repository]) {
        repositoryBreakdown[metric.repository] = {
          tokens: 0,
          cost: 0,
          savings: 0,
          operations: 0
        };
      }
      
      const breakdown = repositoryBreakdown[metric.repository];
      breakdown.tokens += metric.reducedTokens;
      breakdown.cost += metric.estimatedCost;
      breakdown.savings += metric.estimatedSavings;
      breakdown.operations++;
    });

    // Time series data
    const timeSeriesData = recentMetrics.map(metric => ({
      timestamp: metric.timestamp,
      tokens: metric.reducedTokens,
      reduction: metric.reductionPercentage,
      cost: metric.estimatedCost
    }));

    // Trends
    const trends = this.calculateTrends(recentMetrics);

    return {
      totalTokens,
      totalCost,
      totalSavings,
      averageReduction,
      operationsCount: recentMetrics.length,
      strategyBreakdown,
      repositoryBreakdown,
      timeSeriesData,
      trends
    };
  }

  /**
   * Get current performance alerts
   */
  getAlerts(): PerformanceAlert[] {
    return this.alerts.filter(alert => 
      Date.now() - alert.timestamp < 24 * 60 * 60 * 1000 // Last 24 hours
    );
  }

  /**
   * Get performance summary
   */
  getPerformanceSummary(): any {
    const recentMetrics = this.metrics.slice(-50);
    
    if (recentMetrics.length === 0) {
      return {
        status: 'no_data',
        message: 'No performance data available'
      };
    }

    const avgReduction = recentMetrics.reduce((sum, m) => sum + m.reductionPercentage, 0) / recentMetrics.length;
    const avgCost = recentMetrics.reduce((sum, m) => sum + m.estimatedCost, 0) / recentMetrics.length;
    const avgTime = recentMetrics.reduce((sum, m) => sum + m.totalTime, 0) / recentMetrics.length;
    const cacheHitRate = recentMetrics.filter(m => m.cacheHit).length / recentMetrics.length;

    let status = 'good';
    if (avgReduction < 30 || avgCost > 0.03 || avgTime > 20000 || cacheHitRate < 0.5) {
      status = 'warning';
    }
    if (avgReduction < 20 || avgCost > 0.05 || avgTime > 30000 || cacheHitRate < 0.3) {
      status = 'critical';
    }

    return {
      status,
      metrics: {
        averageReduction: Math.round(avgReduction),
        averageCost: parseFloat(avgCost.toFixed(4)),
        averageTime: Math.round(avgTime),
        cacheHitRate: Math.round(cacheHitRate * 100),
        totalOperations: recentMetrics.length
      },
      alerts: this.getAlerts().length,
      recommendations: this.generateRecommendations(recentMetrics)
    };
  }

  /**
   * Export metrics for analysis
   */
  exportMetrics(): string {
    return JSON.stringify({
      timestamp: Date.now(),
      metrics: this.metrics,
      alerts: this.getAlerts(),
      summary: this.getPerformanceSummary()
    }, null, 2);
  }

  /**
   * Private helper methods
   */
  private checkAlerts(metrics: PerformanceMetrics): void {
    const alerts: PerformanceAlert[] = [];

    // High cost alert
    if (metrics.estimatedCost > this.alertThresholds.maxCostPerOperation) {
      alerts.push({
        type: 'high_cost',
        severity: metrics.estimatedCost > 0.1 ? 'critical' : 'high',
        message: `High cost operation: $${metrics.estimatedCost.toFixed(4)}`,
        timestamp: Date.now(),
        metrics,
        recommendations: [
          'Consider increasing context reduction threshold',
          'Use more aggressive filtering strategies',
          'Enable caching for similar queries'
        ]
      });
    }

    // Low efficiency alert
    if (metrics.reductionPercentage < this.alertThresholds.minReductionPercentage) {
      alerts.push({
        type: 'low_efficiency',
        severity: metrics.reductionPercentage < 20 ? 'critical' : 'medium',
        message: `Low token reduction: ${metrics.reductionPercentage.toFixed(1)}%`,
        timestamp: Date.now(),
        metrics,
        recommendations: [
          'Review relevance threshold settings',
          'Consider using domain-specific analyzers',
          'Optimize chunking strategy'
        ]
      });
    }

    // Slow performance alert
    if (metrics.totalTime > this.alertThresholds.maxTimePerOperation) {
      alerts.push({
        type: 'slow_performance',
        severity: metrics.totalTime > 60000 ? 'critical' : 'medium',
        message: `Slow operation: ${(metrics.totalTime / 1000).toFixed(1)}s`,
        timestamp: Date.now(),
        metrics,
        recommendations: [
          'Optimize context fetching',
          'Enable more aggressive caching',
          'Consider parallel processing'
        ]
      });
    }

    // Cache miss alert
    const recentCacheHitRate = this.calculateRecentCacheHitRate();
    if (recentCacheHitRate < this.alertThresholds.maxCacheMissRate) {
      alerts.push({
        type: 'cache_miss',
        severity: recentCacheHitRate < 0.3 ? 'high' : 'medium',
        message: `Low cache hit rate: ${(recentCacheHitRate * 100).toFixed(1)}%`,
        timestamp: Date.now(),
        metrics,
        recommendations: [
          'Increase cache TTL',
          'Preload common queries',
          'Review cache key generation'
        ]
      });
    }

    this.alerts.push(...alerts);
    
    // Keep only recent alerts
    this.alerts = this.alerts.filter(alert => 
      Date.now() - alert.timestamp < 7 * 24 * 60 * 60 * 1000 // Last 7 days
    );
  }

  private calculateRecentCacheHitRate(): number {
    const recentMetrics = this.metrics.slice(-20);
    if (recentMetrics.length === 0) return 0;
    
    return recentMetrics.filter(m => m.cacheHit).length / recentMetrics.length;
  }

  private calculateTrends(metrics: PerformanceMetrics[]): TokenUsageReport['trends'] {
    if (metrics.length < 10) {
      return {
        tokenTrend: 'stable',
        costTrend: 'stable',
        efficiencyTrend: 'stable'
      };
    }

    const recent = metrics.slice(-5);
    const previous = metrics.slice(-10, -5);

    const recentAvgTokens = recent.reduce((sum, m) => sum + m.reducedTokens, 0) / recent.length;
    const previousAvgTokens = previous.reduce((sum, m) => sum + m.reducedTokens, 0) / previous.length;

    const recentAvgCost = recent.reduce((sum, m) => sum + m.estimatedCost, 0) / recent.length;
    const previousAvgCost = previous.reduce((sum, m) => sum + m.estimatedCost, 0) / previous.length;

    const recentAvgReduction = recent.reduce((sum, m) => sum + m.reductionPercentage, 0) / recent.length;
    const previousAvgReduction = previous.reduce((sum, m) => sum + m.reductionPercentage, 0) / previous.length;

    const tokenTrend = recentAvgTokens > previousAvgTokens * 1.1 ? 'increasing' : 
                      recentAvgTokens < previousAvgTokens * 0.9 ? 'decreasing' : 'stable';

    const costTrend = recentAvgCost > previousAvgCost * 1.1 ? 'increasing' : 
                     recentAvgCost < previousAvgCost * 0.9 ? 'decreasing' : 'stable';

    const efficiencyTrend = recentAvgReduction > previousAvgReduction * 1.1 ? 'improving' : 
                           recentAvgReduction < previousAvgReduction * 0.9 ? 'declining' : 'stable';

    return { tokenTrend, costTrend, efficiencyTrend };
  }

  private generateRecommendations(metrics: PerformanceMetrics[]): string[] {
    const recommendations: string[] = [];
    
    const avgReduction = metrics.reduce((sum, m) => sum + m.reductionPercentage, 0) / metrics.length;
    const avgCost = metrics.reduce((sum, m) => sum + m.estimatedCost, 0) / metrics.length;
    const cacheHitRate = metrics.filter(m => m.cacheHit).length / metrics.length;

    if (avgReduction < 40) {
      recommendations.push('Consider more aggressive context reduction strategies');
      recommendations.push('Review relevance threshold settings');
    }

    if (avgCost > 0.03) {
      recommendations.push('Optimize token usage to reduce costs');
      recommendations.push('Consider using smaller context windows');
    }

    if (cacheHitRate < 0.6) {
      recommendations.push('Improve cache hit rate by preloading common queries');
      recommendations.push('Increase cache TTL for frequently accessed data');
    }

    const slowOperations = metrics.filter(m => m.totalTime > 20000);
    if (slowOperations.length > metrics.length * 0.2) {
      recommendations.push('Optimize performance for slow operations');
      recommendations.push('Consider parallel processing for large repositories');
    }

    return recommendations;
  }
}

/**
 * Performance monitoring middleware
 */
export class PerformanceMonitor {
  private tracker: PerformanceTracker;
  private activeOperations: Map<string, number> = new Map();

  constructor(tracker: PerformanceTracker) {
    this.tracker = tracker;
  }

  /**
   * Start monitoring an operation
   */
  startOperation(operationId: string, operation: string, repository: string, query: string, strategy: string): string {
    const startTime = Date.now();
    this.activeOperations.set(operationId, startTime);
    
    console.log(`⏱️  Started monitoring: ${operation} for ${repository}`);
    
    return operationId;
  }

  /**
   * End monitoring and record metrics
   */
  endOperation(
    operationId: string,
    originalTokens: number,
    reducedTokens: number,
    analysisQuality: number,
    securityCoverage: number,
    relevanceScore: number,
    cacheHit: boolean = false,
    contextFetchTime: number = 0,
    reductionTime: number = 0,
    analysisTime: number = 0
  ): void {
    const startTime = this.activeOperations.get(operationId);
    if (!startTime) return;

    const totalTime = Date.now() - startTime;
    const reductionPercentage = ((originalTokens - reducedTokens) / originalTokens) * 100;
    const estimatedCost = this.calculateCost(reducedTokens);
    const estimatedSavings = this.calculateCost(originalTokens - reducedTokens);

    const metrics: PerformanceMetrics = {
      timestamp: Date.now(),
      operation: operationId.split('-')[0],
      repository: operationId.split('-')[1] || 'unknown',
      query: operationId.split('-')[2] || 'unknown',
      strategy: operationId.split('-')[3] || 'unknown',
      originalTokens,
      reducedTokens,
      reductionPercentage,
      totalTime,
      contextFetchTime,
      reductionTime,
      analysisTime,
      analysisQuality,
      securityCoverage,
      relevanceScore,
      estimatedCost,
      estimatedSavings,
      cacheHit,
      cacheRetrievalTime: cacheHit ? totalTime * 0.1 : 0,
      memoryUsage: process.memoryUsage().heapUsed,
      cpuUsage: process.cpuUsage().user
    };

    this.tracker.recordMetrics(metrics);
    this.activeOperations.delete(operationId);
    
    console.log(`✅ Completed monitoring: ${metrics.operation} - ${metrics.reductionPercentage.toFixed(1)}% reduction in ${metrics.totalTime}ms`);
  }

  private calculateCost(tokens: number): number {
    // Gemini 2.5 Flash pricing: $0.075 per 1M input tokens
    return (tokens / 1000000) * 0.075;
  }

  /**
   * Get active operations count
   */
  getActiveOperationsCount(): number {
    return this.activeOperations.size;
  }
}

/**
 * Singleton instance for global monitoring
 */
export const performanceTracker = new PerformanceTracker();
export const performanceMonitor = new PerformanceMonitor(performanceTracker);

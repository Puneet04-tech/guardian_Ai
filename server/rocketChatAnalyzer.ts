/**
 * Rocket.Chat Specific Context Analyzer
 * Specialized context reduction mechanics for Rocket.Chat monorepo
 * Implements domain-specific optimizations for chat/communication platforms
 */

import { ContextReductionEngine, CodeContext, CodeFile, SecurityRelevanceMap, RepositoryMetadata } from './contextReduction.ts';

export interface RocketChatContext {
  coreModules: Map<string, CoreModule>;
  apiEndpoints: Map<string, ApiEndpoint>;
  realtimeComponents: Map<string, RealtimeComponent>;
  plugins: Map<string, Plugin>;
  themes: Map<string, Theme>;
}

export interface CoreModule {
  name: string;
  path: string;
  type: 'message-handling' | 'user-management' | 'channel-management' | 'file-uploads' | 'permissions' | 'notifications';
  securityCritical: boolean;
  dependencies: string[];
  apiExposure: number; // 0-1 scale
}

export interface ApiEndpoint {
  path: string;
  method: string;
  handler: string;
  authentication: boolean;
  rateLimit: boolean;
  validation: boolean;
  securityLevel: 'public' | 'user' | 'admin' | 'system';
}

export interface RealtimeComponent {
  name: string;
  type: 'websocket' | 'ddp' | 'socket.io';
  events: string[];
  authentication: boolean;
  rateLimit: boolean;
  securityControls: string[];
}

export interface Plugin {
  name: string;
  type: 'ui' | 'api' | 'integration' | 'theme';
  securityBoundary: boolean;
  permissions: string[];
  dependencies: string[];
}

export interface Theme {
  name: string;
  engine: 'blaze' | 'react';
  components: string[];
  securityImplications: boolean;
}

export class RocketChatAnalyzer {
  private contextEngine: ContextReductionEngine;
  private rocketChatContext: RocketChatContext;

  constructor() {
    this.contextEngine = new ContextReductionEngine({
      maxTokens: 80000, // Conservative for free tier
      relevanceThreshold: 0.25,
      securityWeight: 0.5, // Higher security weight for chat platforms
      dependencyWeight: 0.25,
      languagePriority: ['typescript', 'javascript', 'python', 'java'],
      excludePatterns: [
        '*.test.*', '*.spec.*', 'node_modules/**', 'dist/**', 
        'packages/*/public/**', 'packages/*/client/**', // Client-side less critical
        'coverage/**', 'docs/**', '*.md'
      ]
    });
    
    this.rocketChatContext = {
      coreModules: new Map(),
      apiEndpoints: new Map(),
      realtimeComponents: new Map(),
      plugins: new Map(),
      themes: new Map()
    };
  }

  /**
   * Analyze Rocket.Chat repository with domain-specific context reduction
   */
  async analyzeRocketChatRepo(repoUrl: string, query: string): Promise<RocketChatAnalysisResult> {
    console.log('🚀 Starting Rocket.Chat-specific analysis...');
    
    // Step 1: Fetch and parse Rocket.Chat structure
    const rocketChatStructure = await this.parseRocketChatStructure(repoUrl);
    
    // Step 2: Identify security-critical components
    const securityMap = await this.buildSecurityRelevanceMap(rocketChatStructure);
    
    // Step 3: Apply Rocket.Chat-specific context reduction
    const reducedContext = await this.applyRocketChatReduction(rocketChatStructure, query, securityMap);
    
    // Step 4: Generate analysis report
    const analysis = await this.generateRocketChatAnalysis(reducedContext, query);
    
    return {
      context: reducedContext,
      analysis,
      securityMap,
      rocketChatInsights: this.getRocketChatInsights(reducedContext),
      tokenOptimization: this.getTokenOptimizationReport(reducedContext)
    };
  }

  /**
   * Parse Rocket.Chat monorepo structure
   */
  private async parseRocketChatStructure(repoUrl: string): Promise<CodeContext> {
    // This would integrate with existing GitHub fetching logic
    // For now, simulate the structure
    
    const coreModules = this.identifyCoreModules();
    const apiEndpoints = this.identifyApiEndpoints();
    const realtimeComponents = this.identifyRealtimeComponents();
    
    return {
      files: await this.buildCodeFiles(coreModules, apiEndpoints, realtimeComponents),
      dependencies: this.buildDependencyGraph(coreModules),
      securityRelevance: await this.buildInitialSecurityMap(),
      metadata: {
        totalFiles: 5000, // Rocket.Chat has ~5000+ files
        languages: ['typescript', 'javascript', 'python', 'java'],
        framework: 'meteor',
        architecture: 'monorepo',
        securityPosture: 'medium'
      }
    };
  }

  /**
   * Identify Rocket.Chat core modules
   */
  private identifyCoreModules(): Map<string, CoreModule> {
    const modules = new Map<string, CoreModule>();
    
    // Message handling - Most security critical
    modules.set('message-handling', {
      name: 'message-handling',
      path: 'packages/rocketchat-message-ui/',
      type: 'message-handling',
      securityCritical: true,
      dependencies: ['user-management', 'channel-management'],
      apiExposure: 0.8
    });
    
    // User management & authentication
    modules.set('user-management', {
      name: 'user-management',
      path: 'packages/rocketchat-authorization/',
      type: 'user-management',
      securityCritical: true,
      dependencies: ['permissions'],
      apiExposure: 0.9
    });
    
    // Channel management
    modules.set('channel-management', {
      name: 'channel-management',
      path: 'packages/rocketchat-channel/',
      type: 'channel-management',
      securityCritical: true,
      dependencies: ['permissions', 'user-management'],
      apiExposure: 0.7
    });
    
    // File uploads - High security risk
    modules.set('file-uploads', {
      name: 'file-uploads',
      path: 'packages/rocketchat-file-upload/',
      type: 'file-uploads',
      securityCritical: true,
      dependencies: ['user-management'],
      apiExposure: 0.6
    });
    
    // Permissions system
    modules.set('permissions', {
      name: 'permissions',
      path: 'packages/rocketchat-authorization/',
      type: 'permissions',
      securityCritical: true,
      dependencies: [],
      apiExposure: 0.5
    });
    
    // Notifications
    modules.set('notifications', {
      name: 'notifications',
      path: 'packages/rocketchat-notifications/',
      type: 'notifications',
      securityCritical: false,
      dependencies: ['user-management'],
      apiExposure: 0.4
    });
    
    return modules;
  }

  /**
   * Identify API endpoints
   */
  private identifyApiEndpoints(): Map<string, ApiEndpoint> {
    const endpoints = new Map<string, ApiEndpoint>();
    
    // Authentication endpoints
    endpoints.set('/api/v1/login', {
      path: '/api/v1/login',
      method: 'POST',
      handler: 'packages/rocketchat-api/server/rest/login.js',
      authentication: false,
      rateLimit: true,
      validation: true,
      securityLevel: 'public'
    });
    
    endpoints.set('/api/v1/logout', {
      path: '/api/v1/logout',
      method: 'POST',
      handler: 'packages/rocketchat-api/server/rest/logout.js',
      authentication: true,
      rateLimit: true,
      validation: true,
      securityLevel: 'user'
    });
    
    // Message endpoints
    endpoints.set('/api/v1/chat.postMessage', {
      path: '/api/v1/chat.postMessage',
      method: 'POST',
      handler: 'packages/rocketchat-api/server/rest/chat.postMessage.js',
      authentication: true,
      rateLimit: true,
      validation: true,
      securityLevel: 'user'
    });
    
    endpoints.set('/api/v1/channels.info', {
      path: '/api/v1/channels.info',
      method: 'GET',
      handler: 'packages/rocketchat-api/server/rest/channels.info.js',
      authentication: true,
      rateLimit: false,
      validation: true,
      securityLevel: 'user'
    });
    
    // File upload endpoints
    endpoints.set('/api/v1/rooms.upload', {
      path: '/api/v1/rooms.upload',
      method: 'POST',
      handler: 'packages/rocketchat-api/server/rest/rooms.upload.js',
      authentication: true,
      rateLimit: true,
      validation: true,
      securityLevel: 'user'
    });
    
    // Admin endpoints
    endpoints.set('/api/v1/users.create', {
      path: '/api/v1/users.create',
      method: 'POST',
      handler: 'packages/rocketchat-api/server/rest/users.create.js',
      authentication: true,
      rateLimit: true,
      validation: true,
      securityLevel: 'admin'
    });
    
    return endpoints;
  }

  /**
   * Identify real-time components
   */
  private identifyRealtimeComponents(): Map<string, RealtimeComponent> {
    const components = new Map<string, RealtimeComponent>();
    
    components.set('websocket-handler', {
      name: 'websocket-handler',
      type: 'websocket',
      events: ['message', 'typing', 'user-status', 'room-changed'],
      authentication: true,
      rateLimit: true,
      securityControls: ['rate-limiting', 'message-validation', 'permission-check']
    });
    
    components.set('ddp-streamer', {
      name: 'ddp-streamer',
      type: 'ddp',
      events: ['stream-room-messages', 'stream-notify-room', 'stream-notify-user'],
      authentication: true,
      rateLimit: false,
      securityControls: ['subscription-validation', 'field-filtering']
    });
    
    return components;
  }

  /**
   * Build security relevance map for Rocket.Chat
   */
  private async buildSecurityRelevanceMap(context: CodeContext): Promise<SecurityRelevanceMap> {
    return {
      highRiskFiles: new Set([
        'packages/rocketchat-authorization/',
        'packages/rocketchat-api/server/rest/login.js',
        'packages/rocketchat-api/server/rest/users.create.js',
        'packages/rocketchat-file-upload/',
        'packages/rocketchat-message-ui/server/methods/'
      ]),
      authenticationFlows: new Set([
        'packages/rocketchat-authorization/',
        'packages/rocketchat-api/server/rest/login.js',
        'packages/rocketchat-api/server/rest/logout.js',
        'packages/rocketchat-api/server/rest/me.js'
      ]),
      dataHandling: new Set([
        'packages/rocketchat-message-ui/',
        'packages/rocketchat-file-upload/',
        'packages/rocketchat-channel/',
        'packages/rocketchat-authorization/models/'
      ]),
      networkEndpoints: new Set([
        'packages/rocketchat-api/',
        'packages/rocketchat-realtime/'
      ]),
      configurationFiles: new Set([
        'settings.json',
        'docker-compose.yml',
        'packages/rocketchat-livechat/server/settings/'
      ])
    };
  }

  /**
   * Apply Rocket.Chat-specific context reduction
   */
  private async applyRocketChatReduction(
    context: CodeContext, 
    query: string, 
    securityMap: SecurityRelevanceMap
  ): Promise<CodeContext> {
    console.log('🔍 Applying Rocket.Chat-specific context reduction...');
    
    // Rocket.Chat specific filtering
    const rocketChatFiltered = this.applyRocketChatFilters(context.files, query);
    
    // Apply general context reduction
    const reducedContext = await this.contextEngine.reduceContext({
      ...context,
      files: rocketChatFiltered,
      securityRelevance: securityMap
    }, query);
    
    return {
      ...context,
      files: reducedContext.files,
      securityRelevance: securityMap
    };
  }

  /**
   * Rocket.Chat specific filtering logic
   */
  private applyRocketChatFilters(files: CodeFile[], query: string): CodeFile[] {
    const queryLower = query.toLowerCase();
    
    return files.filter(file => {
      const pathLower = file.path.toLowerCase();
      
      // Always include security-critical files
      if (pathLower.includes('authorization') || 
          pathLower.includes('login') || 
          pathLower.includes('auth') ||
          pathLower.includes('upload') ||
          pathLower.includes('message')) {
        return true;
      }
      
      // Include files matching query
      if (pathLower.includes(queryLower) || 
          file.content.toLowerCase().includes(queryLower)) {
        return true;
      }
      
      // Include core API files
      if (pathLower.includes('/api/') || 
          pathLower.includes('/rest/') ||
          pathLower.includes('/methods/')) {
        return true;
      }
      
      // Exclude client-side UI files unless specifically requested
      if (pathLower.includes('/client/') || 
          pathLower.includes('/ui/') ||
          pathLower.includes('/theme/')) {
        return queryLower.includes('ui') || queryLower.includes('client');
      }
      
      return false;
    });
  }

  /**
   * Generate Rocket.Chat specific analysis
   */
  private async generateRocketChatAnalysis(context: CodeContext, query: string): Promise<any> {
    return {
      securityFindings: await this.analyzeRocketChatSecurity(context),
      performanceInsights: await this.analyzeRocketChatPerformance(context),
      architectureReview: await this.analyzeRocketChatArchitecture(context),
      recommendations: await this.generateRocketChatRecommendations(context, query)
    };
  }

  /**
   * Get Rocket.Chat specific insights
   */
  private getRocketChatInsights(context: CodeContext): any {
    return {
      coreModulesAnalyzed: this.rocketChatContext.coreModules.size,
      apiEndpointsIdentified: this.rocketChatContext.apiEndpoints.size,
      realtimeComponentsFound: this.rocketChatContext.realtimeComponents.size,
      securityCriticalFiles: Array.from(context.securityRelevance.highRiskFiles).length,
      architectureComplexity: this.calculateArchitectureComplexity(context)
    };
  }

  /**
   * Get token optimization report
   */
  private getTokenOptimizationReport(context: CodeContext): any {
    const originalSize = context.files.reduce((sum, file) => sum + file.content.length, 0);
    
    return {
      originalCharacters: originalSize,
      estimatedOriginalTokens: Math.ceil(originalSize / 4),
      reducedCharacters: context.files.reduce((sum, file) => sum + file.content.length, 0),
      estimatedReducedTokens: Math.ceil(context.files.reduce((sum, file) => sum + file.content.length, 0) / 4),
      reductionPercentage: this.calculateReductionPercentage(originalSize, context.files),
      optimizationStrategy: 'rocket-chat-domain-specific'
    };
  }

  // Helper methods
  private async buildCodeFiles(
    coreModules: Map<string, CoreModule>,
    apiEndpoints: Map<string, ApiEndpoint>,
    realtimeComponents: Map<string, RealtimeComponent>
  ): Promise<CodeFile[]> {
    const files: CodeFile[] = [];
    
    // Convert core modules to files
    for (const module of coreModules.values()) {
      files.push({
        path: module.path,
        content: `// ${module.name} module content`,
        language: 'typescript',
        size: 1000,
        lastModified: new Date().toISOString(),
        securityScore: module.securityCritical ? 90 : 50,
        relevanceScore: 0.8
      });
    }
    
    // Convert API endpoints to files
    for (const endpoint of apiEndpoints.values()) {
      files.push({
        path: endpoint.handler,
        content: `// ${endpoint.method} ${endpoint.path} handler`,
        language: 'javascript',
        size: 500,
        lastModified: new Date().toISOString(),
        securityScore: endpoint.securityLevel === 'admin' ? 95 : 70,
        relevanceScore: 0.9
      });
    }
    
    return files;
  }

  private buildDependencyGraph(coreModules: Map<string, CoreModule>): any {
    const nodes = new Map();
    const edges = new Map();
    
    for (const [name, module] of coreModules) {
      nodes.set(name, {
        path: module.path,
        type: 'component',
        centrality: module.apiExposure,
        securityCritical: module.securityCritical
      });
      
      edges.set(name, module.dependencies);
    }
    
    return { nodes, edges };
  }

  private async buildInitialSecurityMap(): Promise<SecurityRelevanceMap> {
    return {
      highRiskFiles: new Set(),
      authenticationFlows: new Set(),
      dataHandling: new Set(),
      networkEndpoints: new Set(),
      configurationFiles: new Set()
    };
  }

  private async analyzeRocketChatSecurity(context: CodeContext): Promise<any> {
    // Implement Rocket.Chat specific security analysis
    return {
      vulnerabilities: [],
      riskScore: 0,
      recommendations: []
    };
  }

  private async analyzeRocketChatPerformance(context: CodeContext): Promise<any> {
    return {
      bottlenecks: [],
      optimizationOpportunities: [],
      score: 0
    };
  }

  private async analyzeRocketChatArchitecture(context: CodeContext): Promise<any> {
    return {
      patterns: [],
      violations: [],
      score: 0
    };
  }

  private async generateRocketChatRecommendations(context: CodeContext, query: string): Promise<string[]> {
    return [
      'Implement rate limiting on message endpoints',
      'Add input validation for file uploads',
      'Review authentication flow for security gaps',
      'Optimize real-time message broadcasting'
    ];
  }

  private calculateArchitectureComplexity(context: CodeContext): number {
    // Simple complexity calculation based on file count and dependencies
    return Math.min(100, context.files.length * 0.02);
  }

  private calculateReductionPercentage(originalSize: number, files: CodeFile[]): number {
    const reducedSize = files.reduce((sum, file) => sum + file.content.length, 0);
    return ((originalSize - reducedSize) / originalSize) * 100;
  }
}

export interface RocketChatAnalysisResult {
  context: CodeContext;
  analysis: any;
  securityMap: SecurityRelevanceMap;
  rocketChatInsights: any;
  tokenOptimization: any;
}

/**
 * Test Suite for Context Reduction System
 * Comprehensive testing with Rocket.Chat monorepo validation
 */

import { callGeminiWithContextReduction, EnhancedAnalysisRequest } from './enhancedGeminiServer';
import { performanceTracker, performanceMonitor } from './performanceTracker';
import { ContextCacheManager } from './contextCache';

interface TestResult {
  testName: string;
  passed: boolean;
  duration: number;
  tokenReduction: number;
  costSavings: number;
  error?: string;
  details: any;
}

export class ContextReductionTestSuite {
  private testResults: TestResult[] = [];
  private cacheManager: ContextCacheManager;

  constructor() {
    this.cacheManager = new ContextCacheManager();
  }

  /**
   * Run comprehensive test suite
   */
  async runFullTestSuite(): Promise<void> {
    console.log('🧪 Starting Context Reduction Test Suite...\n');

    // Clear previous results
    this.testResults = [];
    performanceTracker.getAlerts(); // Clear alerts

    // Test 1: Basic context reduction functionality
    await this.testBasicContextReduction();

    // Test 2: Rocket.Chat specific analysis
    await this.testRocketChatAnalysis();

    // Test 3: Token reduction validation
    await this.testTokenReductionEffectiveness();

    // Test 4: Cache performance
    await this.testCachePerformance();

    // Test 5: Performance under load
    await this.testPerformanceUnderLoad();

    // Test 6: Comparison with and without reduction
    await this.testComparisonAnalysis();

    // Generate final report
    this.generateTestReport();
  }

  /**
   * Test basic context reduction functionality
   */
  private async testBasicContextReduction(): Promise<void> {
    console.log('📋 Test 1: Basic Context Reduction Functionality');
    
    const startTime = Date.now();
    
    try {
      const request: EnhancedAnalysisRequest = {
        repoUrl: 'https://github.com/microsoft/vscode',
        query: 'security vulnerabilities in authentication',
        useContextReduction: true,
        targetRepo: 'general',
        maxTokens: 50000,
        securityFocus: true
      };

      const result = await callGeminiWithContextReduction(request);
      
      const testResult: TestResult = {
        testName: 'Basic Context Reduction',
        passed: !!result && result.tokenMetrics.reductionPercentage > 20,
        duration: Date.now() - startTime,
        tokenReduction: result.tokenMetrics.reductionPercentage,
        costSavings: result.tokenMetrics.estimatedSavings,
        details: {
          originalTokens: result.tokenMetrics.originalTokens,
          reducedTokens: result.tokenMetrics.reducedTokens,
          strategy: result.contextReductionReport?.strategy,
          filesFiltered: result.contextReductionReport?.filesFiltered,
          filesRetained: result.contextReductionReport?.filesRetained
        }
      };

      this.testResults.push(testResult);
      console.log(`✅ ${testResult.passed ? 'PASSED' : 'FAILED'} - ${testResult.tokenReduction.toFixed(1)}% reduction\n`);

    } catch (error: any) {
      this.testResults.push({
        testName: 'Basic Context Reduction',
        passed: false,
        duration: Date.now() - startTime,
        tokenReduction: 0,
        costSavings: 0,
        error: error.message,
        details: { error: error.message }
      });
      
      console.log(`❌ FAILED - ${error.message}\n`);
    }
  }

  /**
   * Test Rocket.Chat specific analysis
   */
  private async testRocketChatAnalysis(): Promise<void> {
    console.log('🚀 Test 2: Rocket.Chat Specific Analysis');
    
    const startTime = Date.now();
    
    try {
      const request: EnhancedAnalysisRequest = {
        repoUrl: 'https://github.com/RocketChat/Rocket.Chat',
        query: 'authentication flows and security vulnerabilities',
        useContextReduction: true,
        targetRepo: 'rocketchat',
        maxTokens: 80000,
        securityFocus: true
      };

      const result = await callGeminiWithContextReduction(request);
      
      const testResult: TestResult = {
        testName: 'Rocket.Chat Analysis',
        passed: !!result && result.rocketChatInsights && result.tokenMetrics.reductionPercentage > 40,
        duration: Date.now() - startTime,
        tokenReduction: result.tokenMetrics.reductionPercentage,
        costSavings: result.tokenMetrics.estimatedSavings,
        details: {
          rocketChatInsights: result.rocketChatInsights,
          securityFilesIncluded: result.contextReductionReport?.securityFilesIncluded,
          coreModulesAnalyzed: result.rocketChatInsights?.coreModulesAnalyzed,
          apiEndpointsIdentified: result.rocketChatInsights?.apiEndpointsIdentified
        }
      };

      this.testResults.push(testResult);
      console.log(`✅ ${testResult.passed ? 'PASSED' : 'FAILED'} - ${testResult.tokenReduction.toFixed(1)}% reduction\n`);

    } catch (error: any) {
      this.testResults.push({
        testName: 'Rocket.Chat Analysis',
        passed: false,
        duration: Date.now() - startTime,
        tokenReduction: 0,
        costSavings: 0,
        error: error.message,
        details: { error: error.message }
      });
      
      console.log(`❌ FAILED - ${error.message}\n`);
    }
  }

  /**
   * Test token reduction effectiveness
   */
  private async testTokenReductionEffectiveness(): Promise<void> {
    console.log('💰 Test 3: Token Reduction Effectiveness');
    
    const startTime = Date.now();
    
    try {
      // Test with different repository sizes
      const repositories = [
        'https://github.com/lodash/lodash',
        'https://github.com/facebook/react',
        'https://github.com/nodejs/node'
      ];

      let totalReduction = 0;
      let totalTests = 0;

      for (const repo of repositories) {
        try {
          const request: EnhancedAnalysisRequest = {
            repoUrl: repo,
            query: 'security analysis',
            useContextReduction: true,
            targetRepo: 'general',
            maxTokens: 60000
          };

          const result = await callGeminiWithContextReduction(request);
          totalReduction += result.tokenMetrics.reductionPercentage;
          totalTests++;
        } catch (error) {
          console.warn(`Failed to analyze ${repo}:`, error);
        }
      }

      const averageReduction = totalTests > 0 ? totalReduction / totalTests : 0;
      
      const testResult: TestResult = {
        testName: 'Token Reduction Effectiveness',
        passed: averageReduction > 30 && totalTests >= 2,
        duration: Date.now() - startTime,
        tokenReduction: averageReduction,
        costSavings: averageReduction * 0.0001, // Rough estimate
        details: {
          repositoriesTested: totalTests,
          averageReduction: averageReduction,
          totalReduction: totalReduction
        }
      };

      this.testResults.push(testResult);
      console.log(`✅ ${testResult.passed ? 'PASSED' : 'FAILED'} - ${averageReduction.toFixed(1)}% average reduction\n`);

    } catch (error: any) {
      this.testResults.push({
        testName: 'Token Reduction Effectiveness',
        passed: false,
        duration: Date.now() - startTime,
        tokenReduction: 0,
        costSavings: 0,
        error: error.message,
        details: { error: error.message }
      });
      
      console.log(`❌ FAILED - ${error.message}\n`);
    }
  }

  /**
   * Test cache performance
   */
  private async testCachePerformance(): Promise<void> {
    console.log('🗄️ Test 4: Cache Performance');
    
    const startTime = Date.now();
    
    try {
      const request: EnhancedAnalysisRequest = {
        repoUrl: 'https://github.com/microsoft/vscode',
        query: 'authentication security',
        useContextReduction: true,
        targetRepo: 'general',
        maxTokens: 50000
      };

      // First request - should be cache miss
      const start1 = Date.now();
      await callGeminiWithContextReduction(request);
      const firstRequestTime = Date.now() - start1;

      // Second request - should be cache hit
      const start2 = Date.now();
      await callGeminiWithContextReduction(request);
      const secondRequestTime = Date.now() - start2;

      const speedImprovement = ((firstRequestTime - secondRequestTime) / firstRequestTime) * 100;
      
      const testResult: TestResult = {
        testName: 'Cache Performance',
        passed: speedImprovement > 20, // At least 20% improvement
        duration: Date.now() - startTime,
        tokenReduction: speedImprovement,
        costSavings: speedImprovement * 0.0001,
        details: {
          firstRequestTime,
          secondRequestTime,
          speedImprovement,
          cacheWorking: secondRequestTime < firstRequestTime
        }
      };

      this.testResults.push(testResult);
      console.log(`✅ ${testResult.passed ? 'PASSED' : 'FAILED'} - ${speedImprovement.toFixed(1)}% speed improvement\n`);

    } catch (error: any) {
      this.testResults.push({
        testName: 'Cache Performance',
        passed: false,
        duration: Date.now() - startTime,
        tokenReduction: 0,
        costSavings: 0,
        error: error.message,
        details: { error: error.message }
      });
      
      console.log(`❌ FAILED - ${error.message}\n`);
    }
  }

  /**
   * Test performance under load
   */
  private async testPerformanceUnderLoad(): Promise<void> {
    console.log('⚡ Test 5: Performance Under Load');
    
    const startTime = Date.now();
    
    try {
      // Simulate concurrent requests
      const requests = Array(5).fill(null).map((_, index) => ({
        repoUrl: 'https://github.com/lodash/lodash',
        query: `security analysis ${index}`,
        useContextReduction: true,
        targetRepo: 'general' as const,
        maxTokens: 40000
      }));

      const startConcurrent = Date.now();
      const results = await Promise.all(
        requests.map(request => callGeminiWithContextReduction(request))
      );
      const concurrentTime = Date.now() - startConcurrent;

      const averageReduction = results.reduce((sum, result) => sum + result.tokenMetrics.reductionPercentage, 0) / results.length;
      const allSuccessful = results.every(result => result && result.tokenMetrics.reductionPercentage > 20);
      
      const testResult: TestResult = {
        testName: 'Performance Under Load',
        passed: allSuccessful && concurrentTime < 60000, // All successful within 60 seconds
        duration: Date.now() - startTime,
        tokenReduction: averageReduction,
        costSavings: results.reduce((sum, result) => sum + result.tokenMetrics.estimatedSavings, 0),
        details: {
          concurrentRequests: requests.length,
          concurrentTime,
          averageReduction,
          allSuccessful,
          resultsCount: results.length
        }
      };

      this.testResults.push(testResult);
      console.log(`✅ ${testResult.passed ? 'PASSED' : 'FAILED'} - ${concurrentTime}ms for ${requests.length} requests\n`);

    } catch (error: any) {
      this.testResults.push({
        testName: 'Performance Under Load',
        passed: false,
        duration: Date.now() - startTime,
        tokenReduction: 0,
        costSavings: 0,
        error: error.message,
        details: { error: error.message }
      });
      
      console.log(`❌ FAILED - ${error.message}\n`);
    }
  }

  /**
   * Test comparison with and without reduction
   */
  private async testComparisonAnalysis(): Promise<void> {
    console.log('📊 Test 6: Comparison Analysis');
    
    const startTime = Date.now();
    
    try {
      const repoUrl = 'https://github.com/facebook/react';
      const query = 'security vulnerabilities';

      // Analysis without context reduction
      const startWithout = Date.now();
      const withoutReduction = await callGeminiWithContextReduction({
        repoUrl,
        query,
        useContextReduction: false,
        targetRepo: 'general'
      });
      const timeWithout = Date.now() - startWithout;

      // Analysis with context reduction
      const startWith = Date.now();
      const withReduction = await callGeminiWithContextReduction({
        repoUrl,
        query,
        useContextReduction: true,
        targetRepo: 'general',
        maxTokens: 50000
      });
      const timeWith = Date.now() - startWith;

      const tokenReduction = withReduction.tokenMetrics.reductionPercentage;
      const costSavings = withReduction.tokenMetrics.estimatedSavings;
      const timeSavings = ((timeWithout - timeWith) / timeWithout) * 100;
      
      const testResult: TestResult = {
        testName: 'Comparison Analysis',
        passed: tokenReduction > 30 && costSavings > 0,
        duration: Date.now() - startTime,
        tokenReduction,
        costSavings,
        details: {
          timeWithout,
          timeWith,
          timeSavings,
          tokensWithout: withoutReduction.tokenMetrics.originalTokens,
          tokensWith: withReduction.tokenMetrics.reducedTokens,
          costWithout: withoutReduction.tokenMetrics.estimatedCost,
          costWith: withReduction.tokenMetrics.estimatedCost
        }
      };

      this.testResults.push(testResult);
      console.log(`✅ ${testResult.passed ? 'PASSED' : 'FAILED'} - ${tokenReduction.toFixed(1)}% token reduction, ${timeSavings.toFixed(1)}% time savings\n`);

    } catch (error: any) {
      this.testResults.push({
        testName: 'Comparison Analysis',
        passed: false,
        duration: Date.now() - startTime,
        tokenReduction: 0,
        costSavings: 0,
        error: error.message,
        details: { error: error.message }
      });
      
      console.log(`❌ FAILED - ${error.message}\n`);
    }
  }

  /**
   * Generate comprehensive test report
   */
  private generateTestReport(): void {
    console.log('\n' + '='.repeat(60));
    console.log('📋 CONTEXT REDUCTION TEST REPORT');
    console.log('='.repeat(60));

    const passedTests = this.testResults.filter(test => test.passed).length;
    const totalTests = this.testResults.length;
    const successRate = (passedTests / totalTests) * 100;

    console.log(`\n📊 Overall Results: ${passedTests}/${totalTests} tests passed (${successRate.toFixed(1)}%)`);

    if (passedTests === totalTests) {
      console.log('🎉 All tests PASSED! Context reduction system is working correctly.');
    } else {
      console.log('⚠️  Some tests FAILED. Review the details below.');
    }

    // Performance summary
    const avgTokenReduction = this.testResults.reduce((sum, test) => sum + test.tokenReduction, 0) / totalTests;
    const totalCostSavings = this.testResults.reduce((sum, test) => sum + test.costSavings, 0);
    const avgDuration = this.testResults.reduce((sum, test) => sum + test.duration, 0) / totalTests;

    console.log(`\n💰 Performance Metrics:`);
    console.log(`   Average Token Reduction: ${avgTokenReduction.toFixed(1)}%`);
    console.log(`   Total Cost Savings: $${totalCostSavings.toFixed(4)}`);
    console.log(`   Average Test Duration: ${avgDuration.toFixed(0)}ms`);

    // Individual test results
    console.log(`\n📋 Individual Test Results:`);
    this.testResults.forEach((test, index) => {
      const status = test.passed ? '✅ PASS' : '❌ FAIL';
      console.log(`   ${index + 1}. ${status} - ${test.testName}`);
      console.log(`      Token Reduction: ${test.tokenReduction.toFixed(1)}%`);
      console.log(`      Duration: ${test.duration}ms`);
      if (test.error) {
        console.log(`      Error: ${test.error}`);
      }
    });

    // Performance alerts
    const alerts = performanceTracker.getAlerts();
    if (alerts.length > 0) {
      console.log(`\n⚠️  Performance Alerts (${alerts.length}):`);
      alerts.forEach(alert => {
        console.log(`   ${alert.severity.toUpperCase()}: ${alert.message}`);
      });
    } else {
      console.log(`\n✅ No performance alerts detected.`);
    }

    // Recommendations
    console.log(`\n💡 Recommendations:`);
    if (avgTokenReduction < 40) {
      console.log(`   - Consider more aggressive context reduction thresholds`);
    }
    if (totalCostSavings < 0.01) {
      console.log(`   - Optimize token usage for better cost savings`);
    }
    if (avgDuration > 30000) {
      console.log(`   - Improve performance with better caching strategies`);
    }
    console.log(`   - Monitor performance metrics regularly`);
    console.log(`   - Test with larger repositories for scalability validation`);

    console.log('\n' + '='.repeat(60));
    console.log('🏁 TEST SUITE COMPLETED');
    console.log('='.repeat(60));
  }

  /**
   * Export test results
   */
  exportResults(): string {
    return JSON.stringify({
      timestamp: Date.now(),
      summary: {
        totalTests: this.testResults.length,
        passedTests: this.testResults.filter(t => t.passed).length,
        successRate: (this.testResults.filter(t => t.passed).length / this.testResults.length) * 100
      },
      results: this.testResults,
      performanceMetrics: performanceTracker.getPerformanceSummary(),
      alerts: performanceTracker.getAlerts()
    }, null, 2);
  }
}

/**
 * Quick validation test for Rocket.Chat monorepo
 */
export async function quickRocketChatValidation(): Promise<void> {
  console.log('🚀 Quick Rocket.Chat Monorepo Validation');
  
  try {
    const startTime = Date.now();
    
    const request: EnhancedAnalysisRequest = {
      repoUrl: 'https://github.com/RocketChat/Rocket.Chat',
      query: 'authentication and authorization security',
      useContextReduction: true,
      targetRepo: 'rocketchat',
      maxTokens: 80000,
      securityFocus: true
    };

    const result = await callGeminiWithContextReduction(request);
    
    console.log(`\n📊 Rocket.Chat Analysis Results:`);
    console.log(`   Token Reduction: ${result.tokenMetrics.reductionPercentage.toFixed(1)}%`);
    console.log(`   Cost Savings: $${result.tokenMetrics.estimatedSavings.toFixed(4)}`);
    console.log(`   Processing Time: ${Date.now() - startTime}ms`);
    console.log(`   Files Analyzed: ${result.reducedContext?.files.length || 0}`);
    console.log(`   Security Files: ${result.contextReductionReport?.securityFilesIncluded || 0}`);
    
    if (result.rocketChatInsights) {
      console.log(`   Core Modules: ${result.rocketChatInsights.coreModulesAnalyzed || 0}`);
      console.log(`   API Endpoints: ${result.rocketChatInsights.apiEndpointsIdentified || 0}`);
      console.log(`   Realtime Components: ${result.rocketChatInsights.realtimeComponentsFound || 0}`);
    }

    console.log(`\n✅ Rocket.Chat validation completed successfully!`);

  } catch (error: any) {
    console.error(`❌ Rocket.Chat validation failed: ${error.message}`);
  }
}

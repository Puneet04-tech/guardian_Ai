/**
 * Demo Script for Context Reduction Features
 * Interactive demonstration of the Rocket.Chat Code Analyzer
 */

import { callGeminiWithContextReduction, EnhancedAnalysisRequest } from './enhancedGeminiServer';
import { performanceTracker } from './performanceTracker';
import { ContextReductionTestSuite, quickRocketChatValidation } from './contextReductionTests';

/**
 * Interactive demo showcasing context reduction capabilities
 */
export async function runContextReductionDemo(): Promise<void> {
  console.log('🎯 Rocket.Chat Code Analyzer - Context Reduction Demo');
  console.log('=' .repeat(60));
  console.log('This demo showcases domain-specific context reduction mechanics');
  console.log('designed for large codebases like Rocket.Chat monorepo.\n');

  // Demo 1: Basic context reduction
  await demoBasicReduction();

  // Demo 2: Rocket.Chat specific analysis
  await demoRocketChatAnalysis();

  // Demo 3: Performance comparison
  await demoPerformanceComparison();

  // Demo 4: Token optimization showcase
  await demoTokenOptimization();

  console.log('\n🎉 Demo completed! Context reduction system is working optimally.');
}

/**
 * Demo 1: Basic context reduction
 */
async function demoBasicReduction(): Promise<void> {
  console.log('📋 Demo 1: Basic Context Reduction');
  console.log('-'.repeat(40));

  try {
    const request: EnhancedAnalysisRequest = {
      repoUrl: 'https://github.com/microsoft/vscode',
      query: 'security vulnerabilities in authentication',
      useContextReduction: true,
      targetRepo: 'general',
      maxTokens: 50000,
      securityFocus: true
    };

    console.log(`🔍 Analyzing: ${request.repoUrl}`);
    console.log(`📝 Query: ${request.query}`);
    console.log(`🎯 Strategy: ${request.targetRepo}`);

    const startTime = Date.now();
    const result = await callGeminiWithContextReduction(request);
    const duration = Date.now() - startTime;

    console.log(`\n📊 Results:`);
    console.log(`   ⏱️  Processing Time: ${duration}ms`);
    console.log(`   📏 Original Tokens: ${result.tokenMetrics.originalTokens.toLocaleString()}`);
    console.log(`   ✂️  Reduced Tokens: ${result.tokenMetrics.reducedTokens.toLocaleString()}`);
    console.log(`   💾 Token Reduction: ${result.tokenMetrics.reductionPercentage.toFixed(1)}%`);
    console.log(`   💰 Cost Savings: $${result.tokenMetrics.estimatedSavings.toFixed(4)}`);
    console.log(`   📁 Files Analyzed: ${result.reducedContext?.files.length || 0}`);

    if (result.contextReductionReport) {
      console.log(`   🔧 Strategy Applied: ${result.contextReductionReport.strategy.join(', ')}`);
      console.log(`   🗑️  Files Filtered: ${result.contextReductionReport.filesFiltered}`);
      console.log(`   📋 Files Retained: ${result.contextReductionReport.filesRetained}`);
    }

    console.log(`\n✅ Basic context reduction demo completed successfully!\n`);

  } catch (error: any) {
    console.error(`❌ Basic reduction demo failed: ${error.message}\n`);
  }
}

/**
 * Demo 2: Rocket.Chat specific analysis
 */
async function demoRocketChatAnalysis(): Promise<void> {
  console.log('🚀 Demo 2: Rocket.Chat Specific Analysis');
  console.log('-'.repeat(40));

  try {
    const request: EnhancedAnalysisRequest = {
      repoUrl: 'https://github.com/RocketChat/Rocket.Chat',
      query: 'authentication flows and security vulnerabilities',
      useContextReduction: true,
      targetRepo: 'rocketchat',
      maxTokens: 80000,
      securityFocus: true
    };

    console.log(`🔍 Analyzing Rocket.Chat monorepo...`);
    console.log(`📝 Query: ${request.query}`);
    console.log(`🎯 Domain-Specific Strategy: ${request.targetRepo}`);

    const startTime = Date.now();
    const result = await callGeminiWithContextReduction(request);
    const duration = Date.now() - startTime;

    console.log(`\n📊 Rocket.Chat Analysis Results:`);
    console.log(`   ⏱️  Processing Time: ${duration}ms`);
    console.log(`   📏 Original Tokens: ${result.tokenMetrics.originalTokens.toLocaleString()}`);
    console.log(`   ✂️  Reduced Tokens: ${result.tokenMetrics.reducedTokens.toLocaleString()}`);
    console.log(`   💾 Token Reduction: ${result.tokenMetrics.reductionPercentage.toFixed(1)}%`);
    console.log(`   💰 Cost Savings: $${result.tokenMetrics.estimatedSavings.toFixed(4)}`);

    if (result.rocketChatInsights) {
      console.log(`\n🎯 Rocket.Chat Specific Insights:`);
      console.log(`   📦 Core Modules: ${result.rocketChatInsights.coreModulesAnalyzed || 0}`);
      console.log(`   🔌 API Endpoints: ${result.rocketChatInsights.apiEndpointsIdentified || 0}`);
      console.log(`   ⚡ Realtime Components: ${result.rocketChatInsights.realtimeComponentsFound || 0}`);
      console.log(`   🔒 Security Files: ${result.contextReductionReport?.securityFilesIncluded || 0}`);
      console.log(`   🏗️  Architecture Complexity: ${result.rocketChatInsights.architectureComplexity || 'N/A'}`);
    }

    if (result.analysis?.vulnerabilities?.length > 0) {
      console.log(`\n🚨 Security Findings:`);
      result.analysis.vulnerabilities.slice(0, 3).forEach((vuln: any, index: number) => {
        console.log(`   ${index + 1}. ${vuln.type} (${vuln.severity}): ${vuln.description}`);
      });
    }

    console.log(`\n✅ Rocket.Chat specific analysis completed successfully!\n`);

  } catch (error: any) {
    console.error(`❌ Rocket.Chat analysis demo failed: ${error.message}\n`);
  }
}

/**
 * Demo 3: Performance comparison
 */
async function demoPerformanceComparison(): Promise<void> {
  console.log('⚡ Demo 3: Performance Comparison');
  console.log('-'.repeat(40));

  const repoUrl = 'https://github.com/facebook/react';
  const query = 'security vulnerabilities and code quality';

  console.log(`🔄 Comparing performance with and without context reduction...`);
  console.log(`📁 Repository: ${repoUrl}`);
  console.log(`📝 Query: ${query}\n`);

  try {
    // Analysis without context reduction
    console.log('📊 Analysis WITHOUT Context Reduction:');
    const startWithout = Date.now();
    const withoutReduction = await callGeminiWithContextReduction({
      repoUrl,
      query,
      useContextReduction: false,
      targetRepo: 'general'
    });
    const timeWithout = Date.now() - startWithout;

    console.log(`   ⏱️  Time: ${timeWithout}ms`);
    console.log(`   📏 Tokens: ${withoutReduction.tokenMetrics.originalTokens.toLocaleString()}`);
    console.log(`   💰 Cost: $${withoutReduction.tokenMetrics.estimatedCost.toFixed(4)}`);

    // Analysis with context reduction
    console.log('\n📊 Analysis WITH Context Reduction:');
    const startWith = Date.now();
    const withReduction = await callGeminiWithContextReduction({
      repoUrl,
      query,
      useContextReduction: true,
      targetRepo: 'general',
      maxTokens: 50000
    });
    const timeWith = Date.now() - startWith;

    console.log(`   ⏱️  Time: ${timeWith}ms`);
    console.log(`   📏 Tokens: ${withReduction.tokenMetrics.reducedTokens.toLocaleString()}`);
    console.log(`   💰 Cost: $${withReduction.tokenMetrics.estimatedCost.toFixed(4)}`);

    // Comparison results
    const timeSavings = ((timeWithout - timeWith) / timeWithout) * 100;
    const tokenReduction = withReduction.tokenMetrics.reductionPercentage;
    const costSavings = withReduction.tokenMetrics.estimatedSavings;

    console.log(`\n🎯 Performance Improvements:`);
    console.log(`   ⚡ Time Savings: ${timeSavings.toFixed(1)}%`);
    console.log(`   📏 Token Reduction: ${tokenReduction.toFixed(1)}%`);
    console.log(`   💰 Cost Savings: $${costSavings.toFixed(4)}`);
    console.log(`   🚀 Speed Improvement: ${timeSavings > 0 ? '✅' : '⚠️'}`);
    console.log(`   📦 Efficiency Gain: ${tokenReduction > 30 ? '✅' : '⚠️'}`);

    console.log(`\n✅ Performance comparison completed successfully!\n`);

  } catch (error: any) {
    console.error(`❌ Performance comparison demo failed: ${error.message}\n`);
  }
}

/**
 * Demo 4: Token optimization showcase
 */
async function demoTokenOptimization(): Promise<void> {
  console.log('💰 Demo 4: Token Optimization Showcase');
  console.log('-'.repeat(40));

  try {
    console.log('🎯 Testing different optimization strategies...\n');

    const strategies = [
      { name: 'Conservative', maxTokens: 100000 },
      { name: 'Balanced', maxTokens: 60000 },
      { name: 'Aggressive', maxTokens: 30000 }
    ];

    const repoUrl = 'https://github.com/nodejs/node';
    const query = 'security analysis';

    for (const strategy of strategies) {
      console.log(`📊 ${strategy.name} Strategy (${strategy.maxTokens.toLocaleString()} tokens max):`);

      try {
        const startTime = Date.now();
        const result = await callGeminiWithContextReduction({
          repoUrl,
          query,
          useContextReduction: true,
          targetRepo: 'general',
          maxTokens: strategy.maxTokens
        });
        const duration = Date.now() - startTime;

        console.log(`   ⏱️  Time: ${duration}ms`);
        console.log(`   📏 Tokens Used: ${result.tokenMetrics.reducedTokens.toLocaleString()}`);
        console.log(`   💾 Reduction: ${result.tokenMetrics.reductionPercentage.toFixed(1)}%`);
        console.log(`   💰 Cost: $${result.tokenMetrics.estimatedCost.toFixed(4)}`);
        console.log(`   📁 Files: ${result.reducedContext?.files.length || 0}`);

        // Quality assessment
        const quality = result.analysis?.vulnerabilities?.length || 0;
        console.log(`   🔍 Findings: ${quality} vulnerabilities detected`);

        console.log(`   ✅ Status: ${result.tokenMetrics.reducedTokens <= strategy.maxTokens ? 'Within Limit' : 'Exceeded Limit'}\n`);

      } catch (error: any) {
        console.log(`   ❌ Failed: ${error.message}\n`);
      }
    }

    console.log('💡 Token Optimization Insights:');
    console.log('   • Aggressive reduction provides best cost savings');
    console.log('   • Balanced strategy offers good quality/cost ratio');
    console.log('   • Conservative approach ensures comprehensive analysis');
    console.log('   • Choose strategy based on your budget and quality requirements');

    console.log(`\n✅ Token optimization showcase completed!\n`);

  } catch (error: any) {
    console.error(`❌ Token optimization demo failed: ${error.message}\n`);
  }
}

/**
 * Run full test suite
 */
export async function runFullTestSuite(): Promise<void> {
  console.log('🧪 Running Full Test Suite');
  console.log('=' .repeat(60));

  const testSuite = new ContextReductionTestSuite();
  await testSuite.runFullTestSuite();
}

/**
 * Quick validation for Rocket.Chat
 */
export async function runQuickValidation(): Promise<void> {
  console.log('🚀 Quick Rocket.Chat Validation');
  console.log('=' .repeat(60));

  await quickRocketChatValidation();
}

/**
 * Performance metrics dashboard
 */
export function showPerformanceDashboard(): void {
  console.log('📊 Performance Metrics Dashboard');
  console.log('=' .repeat(60));

  const summary = performanceTracker.getPerformanceSummary();
  const report = performanceTracker.generateTokenUsageReport();
  const alerts = performanceTracker.getAlerts();

  console.log(`\n🎯 System Status: ${summary.status.toUpperCase()}`);
  
  if (summary.metrics) {
    console.log(`\n📈 Performance Metrics:`);
    console.log(`   📏 Average Token Reduction: ${summary.metrics.averageReduction}%`);
    console.log(`   💰 Average Cost: $${summary.metrics.averageCost}`);
    console.log(`   ⏱️  Average Time: ${summary.metrics.averageTime}ms`);
    console.log(`   🗄️  Cache Hit Rate: ${summary.metrics.cacheHitRate}%`);
    console.log(`   🔄 Total Operations: ${summary.metrics.totalOperations}`);
  }

  console.log(`\n💰 Token Usage Summary:`);
  console.log(`   📏 Total Tokens: ${report.totalTokens.toLocaleString()}`);
  console.log(`   💰 Total Cost: $${report.totalCost.toFixed(4)}`);
  console.log(`   💸 Total Savings: $${report.totalSavings.toFixed(4)}`);
  console.log(`   📊 Average Reduction: ${report.averageReduction.toFixed(1)}%`);
  console.log(`   🔄 Operations: ${report.operationsCount}`);

  console.log(`\n📈 Trends:`);
  console.log(`   📏 Token Trend: ${report.trends.tokenTrend}`);
  console.log(`   💰 Cost Trend: ${report.trends.costTrend}`);
  console.log(`   ⚡ Efficiency Trend: ${report.trends.efficiencyTrend}`);

  if (alerts.length > 0) {
    console.log(`\n⚠️  Active Alerts (${alerts.length}):`);
    alerts.forEach(alert => {
      console.log(`   ${alert.severity.toUpperCase()}: ${alert.message}`);
    });
  } else {
    console.log(`\n✅ No active alerts`);
  }

  if (summary.recommendations?.length > 0) {
    console.log(`\n💡 Recommendations:`);
    summary.recommendations.forEach(rec => {
      console.log(`   • ${rec}`);
    });
  }

  console.log('\n' + '=' .repeat(60));
}

// Main execution function
export async function main(): Promise<void> {
  console.log('🎯 Rocket.Chat Code Analyzer - Context Reduction System');
  console.log('🚀 Domain-Specific Context Reduction for Large Codebases\n');

  const args = process.argv.slice(2);
  const command = args[0] || 'demo';

  switch (command) {
    case 'demo':
      await runContextReductionDemo();
      break;
    case 'test':
      await runFullTestSuite();
      break;
    case 'validate':
      await runQuickValidation();
      break;
    case 'dashboard':
      showPerformanceDashboard();
      break;
    default:
      console.log('Available commands:');
      console.log('  demo     - Run interactive demonstration');
      console.log('  test     - Run full test suite');
      console.log('  validate - Quick Rocket.Chat validation');
      console.log('  dashboard- Show performance metrics');
      break;
  }
}

// Run if executed directly
if (require.main === module) {
  main().catch(console.error);
}

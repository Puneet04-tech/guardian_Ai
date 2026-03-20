import { ChatMessage, AnalysisResult } from '../types';

export const createChatSession = () => {
  return {
    id: Math.random().toString(36).substring(7),
    createdAt: new Date()
  };
};

export const sendMessageToGemini = async (
  session: any, 
  message: string, 
  analysisData: AnalysisResult | null, 
  repoUrl: string
): Promise<string> => {
  // Mock response for demo purposes
  await new Promise(resolve => setTimeout(resolve, 1000));
  
  if (message.toLowerCase().includes('security')) {
    return `🛡️ **Security Analysis Complete**

Based on the repository analysis, I found:

**Vulnerabilities Found:**
- ${analysisData?.vulnerabilities.length || 0} security issues
- Main concerns: SQL Injection and XSS vulnerabilities
- **Security Score: ${analysisData?.securityScore || 75}/100**

**Recommendations:**
1. Implement parameterized queries for database operations
2. Add input sanitization for user-facing components
3. Update dependencies to latest secure versions

Would you like me to elaborate on any specific security finding?`;
  }
  
  if (message.toLowerCase().includes('cost')) {
    return `💰 **Cost Analysis**

**Current Monthly Cost: $${analysisData?.cost.total || 1250}

**Cost Breakdown:**
- Compute: $${analysisData?.cost.breakdown.compute || 500}
- Storage: $${analysisData?.cost.breakdown.storage || 300}  
- Database: $${analysisData?.cost.breakdown.database || 250}
- Network: $${analysisData?.cost.breakdown.network || 200}

**Potential Savings: $${analysisData?.cost.savings || 180}/month**

The cost trend is ${analysisData?.cost.trend || 'increasing'}. Consider optimizing compute resources and implementing caching.`;
  }
  
  return `🤖 **GuardianAI Assistant**

I'm here to help you analyze your repository! I can provide insights on:

- 🔍 **Security vulnerabilities** and fixes
- 💰 **Cost optimization** opportunities  
- 🏗️ **Architecture improvements**
- 🧬 **Developer patterns** and hotspots
- 🔗 **Dependency analysis**

What would you like to know about your codebase?`;
};

#!/usr/bin/env node

/**
 * GuardianAI - Google Cloud setup script
 * Enables GCP APIs, stores secrets in Secret Manager, deploys the scanner
 * Cloud Function and creates a Cloud Scheduler job.
 * It does NOT create a Vertex AI agent or endpoint (Gemini calls run through
 * the app server; Vertex AI mode is opt-in via LLM_PROVIDER=vertex).
 * 
 * Usage: node deploy-agent.js
 * 
 * Prerequisites:
 * 1. gcloud CLI installed and authenticated
 * 2. VITE_VERTEX_PROJECT_ID set in .env.local
 * 3. GITHUB_TOKEN and/or GEMINI_API_KEY in .env.local
 */

import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import dotenv from 'dotenv';
import fs from 'fs';

const execAsync = promisify(exec);
dotenv.config({ path: '.env.local' });

// Pipe a secret value through stdin so the token never appears on the command line
// (shell history, process listings and CI logs all capture arguments).
function gcloudWithStdin(args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn('gcloud', args, { shell: process.platform === 'win32' });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(stderr.trim() || `gcloud exited with code ${code}`));
    });
    child.stdin.end(input);
  });
}

// Create or update a Secret Manager secret and grant the Cloud Functions runtime
// service account read access. Returns the secret name, or null when unset.
async function ensureSecret(name, value) {
  if (!value) {
    log(`   ⚠️  ${name} is not set in .env.local; skipping Secret Manager`, 'yellow');
    return null;
  }
  try {
    await execAsync(`gcloud secrets describe ${name} --project=${PROJECT_ID}`);
    log(`   🔑 Secret ${name} already exists`, 'green');
  } catch {
    await execAsync(`gcloud secrets create ${name} --replication-policy=automatic --project=${PROJECT_ID}`);
    log(`   🔑 Secret ${name} created`, 'green');
  }
  await gcloudWithStdin(
    ['secrets', 'versions', 'add', name, '--data-file=-', `--project=${PROJECT_ID}`],
    value
  );
  const serviceAccount = `${PROJECT_ID}-compute@developer.gserviceaccount.com`;
  try {
    await execAsync(
      `gcloud secrets add-iam-policy-binding ${name} ` +
      `--member=serviceAccount:${serviceAccount} ` +
      `--role=roles/secretmanager.secretAccessor --project=${PROJECT_ID}`
    );
    log(`   🔑 ${serviceAccount} can read ${name}`, 'green');
  } catch (error) {
    log(`   ⚠️  Could not grant ${serviceAccount} access to ${name}: ${error.message}`, 'yellow');
  }
  return name;
}

const PROJECT_ID = process.env.VITE_VERTEX_PROJECT_ID;
const LOCATION = process.env.VITE_VERTEX_LOCATION || 'us-central1';
const AGENT_NAME = 'secureagent-scanner';
let functionDeployed = false;
let functionUrl = '';

// Color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

async function checkPrerequisites() {
  log('🔍 Checking prerequisites...', 'cyan');
  
  try {
    // Check gcloud CLI
    await execAsync('gcloud --version');
    log('✅ gcloud CLI found', 'green');
  } catch (error) {
    log('❌ gcloud CLI not found. Install from: https://cloud.google.com/sdk/docs/install', 'red');
    process.exit(1);
  }

  // Check environment variables
  if (!PROJECT_ID) {
    log('❌ VITE_VERTEX_PROJECT_ID not set in .env.local', 'red');
    process.exit(1);
  }
  log(`✅ Project ID: ${PROJECT_ID}`, 'green');

  // Check authentication
  try {
    const { stdout } = await execAsync('gcloud auth list --filter=status:ACTIVE --format="value(account)"');
    if (!stdout.trim()) {
      log('❌ Not authenticated. Run: gcloud auth login', 'red');
      process.exit(1);
    }
    log(`✅ Authenticated as: ${stdout.trim()}`, 'green');
  } catch (error) {
    log('❌ Authentication check failed', 'red');
    process.exit(1);
  }
}

async function enableAPIs() {
  log('\n🔧 Enabling required APIs...', 'cyan');
  
  const apis = [
    'aiplatform.googleapis.com',
    'cloudfunctions.googleapis.com',
    'cloudscheduler.googleapis.com',
    'secretmanager.googleapis.com'
  ];

  for (const api of apis) {
    try {
      log(`   Enabling ${api}...`, 'yellow');
      await execAsync(`gcloud services enable ${api} --project=${PROJECT_ID}`);
      log(`   ✅ ${api} enabled`, 'green');
    } catch (error) {
      log(`   ⚠️  ${api} might already be enabled`, 'yellow');
    }
  }
}

async function deployAgent() {
  log('\nSetting up GuardianAI Google Cloud resources...', 'cyan');

  // Create agent configuration
  const agentConfig = {
    displayName: 'SecureAgent Scanner',
    description: 'Autonomous AI security engineer for continuous vulnerability scanning',
    defaultLanguageCode: 'en',
    timeZone: 'America/New_York',
    enableStackdriverLogging: true,
    enableSpellCorrection: false
  };

  const configPath = './agent-config.json';
  fs.writeFileSync(configPath, JSON.stringify(agentConfig, null, 2));
  log('   ✅ Agent configuration created', 'green');

  try {
    // Create agent using gcloud CLI (simulated - actual ADK SDK would be used)
    log('   📦 Creating agent instance...', 'yellow');
    
    // Note: This is a placeholder - actual ADK SDK would be used in production
    // For hackathon demo, we'll use Cloud Functions to simulate agent behavior
    
    // No Vertex AI endpoint is created here: this stage only writes a local config file.
    log('   ✅ Agent configuration written (placeholder - no Vertex AI endpoint is created)', 'green');
    log(`   📍 Location: ${LOCATION}`, 'cyan');
    log(`   🔗 Agent ID: ${AGENT_NAME}`, 'cyan');
  } catch (error) {
    log(`   ❌ Deployment failed: ${error.message}`, 'red');
    throw error;
  } finally {
    fs.unlinkSync(configPath);
  }
}

async function createCloudFunction() {
  log('\n☁️  Creating Cloud Function for scanning...', 'cyan');

  const functionCode = `
const { Octokit } = require('@octokit/rest');
const { GoogleGenerativeAI } = require('@google/generative-ai');

exports.scanRepository = async (req, res) => {
  const { repoUrl } = req.body;
  
  // Initialize clients
  const octokit = new Octokit({ auth: process.env.GITHUB_TOKEN });
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  
  // Scan logic (simplified for demo)
  try {
    const [owner, repo] = repoUrl.split('/').slice(-2);
    const { data: files } = await octokit.repos.getContent({ owner, repo, path: '' });
    
    // Analyze with Gemini + local patterns
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
    const result = await model.generateContent(\`Analyze this repository for security vulnerabilities: \${JSON.stringify(files)}\`);
    
    res.json({ 
      success: true, 
      vulnerabilities: result.response.text(),
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
  `.trim();

  const functionPath = './cloud-function';
  if (!fs.existsSync(functionPath)) {
    fs.mkdirSync(functionPath);
  }
  fs.writeFileSync(`${functionPath}/index.js`, functionCode);

  const packageJson = {
    name: 'secureagent-scanner',
    version: '1.0.0',
    dependencies: {
      '@octokit/rest': '^20.0.0',
      '@google/generative-ai': '^0.1.0'
    }
  };
  fs.writeFileSync(`${functionPath}/package.json`, JSON.stringify(packageJson, null, 2));

  try {
    log('   📦 Deploying function to GCP...', 'yellow');

    // Credentials are stored in Secret Manager instead of --set-env-vars, which would
    // leave them visible in the command line and in the function's plaintext config.
    const githubSecret = await ensureSecret('guardianai-github-token', process.env.GITHUB_TOKEN || process.env.VITE_GITHUB_TOKEN);
    const geminiSecret = await ensureSecret('guardianai-gemini-key', process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY);
    const secretBindings = [
      githubSecret && `GITHUB_TOKEN=${githubSecret}:latest`,
      geminiSecret && `GEMINI_API_KEY=${geminiSecret}:latest`
    ].filter(Boolean).join(',');

    if (!secretBindings) {
      throw new Error('No GITHUB_TOKEN or GEMINI_API_KEY found in .env.local; nothing to deploy with');
    }

    await execAsync(`
      gcloud functions deploy secureagent-scanner \\
        --gen2 \\
        --runtime=nodejs20 \\
        --region=${LOCATION} \\
        --source=${functionPath} \\
        --entry-point=scanRepository \\
        --trigger-http \\
        --no-allow-unauthenticated \\
        --set-secrets ${secretBindings} \\
        --project=${PROJECT_ID}
    `);
    
    functionUrl = stdout.trim();
    functionDeployed = true;
    log('   ✅ Cloud Function deployed (authenticated invocations only)', 'green');
    
    const { stdout } = await execAsync(`gcloud functions describe secureagent-scanner --region=${LOCATION} --project=${PROJECT_ID} --format="value(serviceConfig.uri)"`);
    log(`   🔗 Function URL: ${stdout.trim()}`, 'cyan');
  } catch (error) {
    log(`   ⚠️  Function deployment failed (expected in local dev): ${error.message}`, 'yellow');
    log('   💡 This will work once deployed to GCP', 'cyan');
  } finally {
    // Cleanup
    fs.rmSync(functionPath, { recursive: true, force: true });
  }
}

// The Cloud Function now rejects unauthenticated calls, so Cloud Scheduler must
// present an OIDC token from a service account that is allowed to invoke it.
async function ensureSchedulerServiceAccount() {
  const email = `guardianai-scheduler@${PROJECT_ID}.iam.gserviceaccount.com`;
  try {
    await execAsync(`gcloud iam service-accounts describe ${email} --project=${PROJECT_ID}`);
    log(`   🔑 Scheduler service account ${email} exists`, 'green');
  } catch {
    await execAsync(
      `gcloud iam service-accounts create guardianai-scheduler ` +
      `--display-name="GuardianAI Scheduler" --project=${PROJECT_ID}`
    );
    log(`   🔑 Scheduler service account ${email} created`, 'green');
  }

  // IAM bindings are eventually consistent: retry instead of failing the first
  // run just because the account was created seconds ago.
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      await execAsync(
        `gcloud functions add-invoker-policy-binding secureagent-scanner ` +
        `--region=${LOCATION} --member=serviceAccount:${email} --project=${PROJECT_ID}`
      );
      log(`   🔑 ${email} is allowed to invoke the function`, 'green');
      return email;
    } catch (error) {
      if (attempt === 5) throw error;
      log(`   ⏳ Invoker binding not ready yet (attempt ${attempt}/5), retrying...`, 'yellow');
      await new Promise((resolve) => setTimeout(resolve, attempt * 3000));
    }
  }
  return email;
}

async function setupScheduler() {
  log('\n⏰ Setting up Cloud Scheduler for continuous monitoring...', 'cyan');

  if (!functionDeployed) {
    log('   ⏭️  Skipping scheduler: the Cloud Function was not deployed', 'yellow');
    return;
  }

  // Hourly at :00. "*/60" is not accepted by every cron parser, so spell it out.
  const cronSchedule = '0 * * * *';
  const targetUrl = functionUrl || `https://${LOCATION}-${PROJECT_ID}.cloudfunctions.net/secureagent-scanner`;

  try {
    const schedulerSa = await ensureSchedulerServiceAccount();

    const jobArgs = [
      `--schedule="${cronSchedule}"`,
      `--uri="${targetUrl}"`,
      '--http-method=POST',
      '--headers=Content-Type=application/json',
      `--oidc-service-account-email=${schedulerSa}`,
      `--oidc-token-audience=${targetUrl}`,
      `--message-body='{"repoUrl":"https://github.com/example/repo"}'`,
      `--location=${LOCATION}`,
      `--project=${PROJECT_ID}`
    ].join(' ');

    log('   📅 Creating cron job...', 'yellow');
    try {
      await execAsync(`gcloud scheduler jobs create http secureagent-cron ${jobArgs}`);
      log('   ✅ Scheduler created (hourly, OIDC-authenticated)', 'green');
    } catch (createError) {
      // Re-running the script must not fail just because the job already exists.
      log('   ↻ Job already exists, updating it instead...', 'yellow');
      await execAsync(`gcloud scheduler jobs update http secureagent-cron ${jobArgs}`);
      log('   ✅ Scheduler updated (hourly, OIDC-authenticated)', 'green');
    }
    log(`   ⏰ Target: ${targetUrl}`, 'cyan');
  } catch (error) {
    log(`   ⚠️  Scheduler setup failed: ${error.message}`, 'yellow');
    log('   💡 You may need roles/iam.serviceAccountUser on the scheduler account.', 'cyan');
  }
}

async function generateSummary() {
  log('\n' + '='.repeat(60), 'green');
  log('🎉 SecureAgent Deployment Complete!', 'green');
  log('='.repeat(60), 'green');
  
  log('\n📋 Deployment Summary:', 'cyan');
  log(`   Project ID: ${PROJECT_ID}`, 'cyan');
  log(`   Region: ${LOCATION}`, 'cyan');
  log(`   Agent: ${AGENT_NAME} (placeholder config only - no Vertex AI endpoint is created)`, 'cyan');
  log(`   Function URL: ${functionDeployed ? `https://${LOCATION}-${PROJECT_ID}.cloudfunctions.net/secureagent-scanner` : 'not deployed'}`, 'cyan');
  log(`   Cron Schedule: ${functionDeployed ? 'Every 60 minutes' : 'not created'}`, 'cyan');
  
  log('\n🔍 Next Steps:', 'yellow');
  log('   1. Test function: curl -X POST <function-url> -H "Authorization: Bearer $(gcloud auth print-identity-token)" -H "Content-Type: application/json" -d \'{"repoUrl":"https://github.com/owner/repo"}\'', 'yellow');
  log('   2. Monitor logs: gcloud functions logs read secureagent-scanner --region=' + LOCATION, 'yellow');
  log('   3. Update .env.local with function URL', 'yellow');
  log('   4. Configure GitHub webhook for instant scans', 'yellow');
  
  log('\n💡 For hackathon demo:', 'cyan');
  log('   - Use local dev mode: npm run dev', 'cyan');
  log('   - Show agent workflow in UI', 'cyan');
  log('   - Explain GCP deployment architecture', 'cyan');
  
  log('\n🏆 Built for GenAI Hackathon Mumbai 2025', 'green');
  log('='.repeat(60), 'green');
}

async function main() {
  try {
    log('🤖 SecureAgent - ADK Deployment Script', 'cyan');
    log('   Built for GenAI Hackathon Mumbai 2025\n', 'cyan');

    await checkPrerequisites();
    await enableAPIs();
    await deployAgent();
    await createCloudFunction();
    await setupScheduler();
    await generateSummary();

  } catch (error) {
    log(`\n❌ Deployment failed: ${error.message}`, 'red');
    log('💡 For hackathon demo, you can run locally: npm run dev', 'yellow');
    process.exit(1);
  }
}

// Run deployment
main();

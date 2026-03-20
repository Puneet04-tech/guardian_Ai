import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 4002;

// Middleware
app.use(cors());
app.use(express.json());

// In-memory storage for demo purposes
let repos = [];
let proposals = [];

// API Routes
app.get('/api/autoscan/repos', (req, res) => {
  res.json({ repos });
});

app.post('/api/autoscan/repos', (req, res) => {
  const { repos: newRepos } = req.body;
  repos = newRepos || [];
  res.json({ success: true, repos });
});

app.get('/api/proposals', (req, res) => {
  res.json({ proposals });
});

app.post('/api/proposals/:id/approve', async (req, res) => {
  try {
    const { id } = req.params;
    const proposal = proposals.find(p => p.id === id);
    
    if (!proposal) {
      return res.status(404).json({ error: 'Proposal not found' });
    }

    // Simulate PR creation
    proposal.status = 'approved';
    proposal.prUrl = `https://github.com/example/pull/${Math.floor(Math.random() * 1000)}`;
    
    res.json({ success: true, proposal });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/autofix', async (req, res) => {
  try {
    const { repoUrl, dryRun = true } = req.body;
    
    if (!repoUrl) {
      return res.status(400).json({ error: 'Repository URL is required' });
    }

    // Simulate security analysis and fixes
    const mockEdits = [
      {
        path: 'src/auth.js',
        updatedContent: `// Updated with SQL injection protection
const query = 'SELECT * FROM users WHERE email = ?';
db.query(query, [email], (err, results) => {
  // Safe parameterized query
});`,
        summary: 'Fixed SQL injection vulnerability in authentication'
      },
      {
        path: 'package.json',
        updatedContent: `{
  "name": "example-app",
  "version": "1.0.0",
  "dependencies": {
    "express": "^4.18.2",
    "helmet": "^7.1.0",
    "cors": "^2.8.5"
  }
}`,
        summary: 'Updated dependencies to secure versions'
      }
    ];

    res.json({ 
      success: true, 
      edits: mockEdits,
      message: dryRun ? 'Dry run completed - no actual changes made' : 'Changes applied successfully'
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Add a sample proposal for testing
app.post('/api/proposals/sample', (req, res) => {
  const sampleProposal = {
    id: Date.now().toString(),
    repo: 'example/repo',
    title: 'Fix security vulnerability in authentication',
    description: 'Found potential SQL injection in login function',
    status: 'pending',
    createdAt: new Date().toISOString()
  };
  
  proposals.push(sampleProposal);
  res.json({ success: true, proposal: sampleProposal });
});

// Serve static files from the frontend
app.use(express.static(__dirname));

// Catch-all handler for SPA
app.get('*', (req, res) => {
  res.sendFile(join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`🚀 GuardianAI Server running on http://localhost:${PORT}`);
  console.log(`📡 API endpoints available at http://localhost:${PORT}/api`);
});

import { generateFixPatchServer } from '../server/geminiServer.ts';
import fs from 'fs';
import path from 'path';

// Load local .env.local if present (simple loader like server)
(function loadLocalEnv() {
  const candidates = [path.join(process.cwd(), '.env.local'), path.join(process.cwd(), '.env')];
  for (const file of candidates) {
    try {
      if (!fs.existsSync(file)) continue;
      const raw = fs.readFileSync(file, 'utf8');
      const lines = raw.split(/\r?\n/);
      for (let line of lines) {
        line = line.trim();
        if (!line || line.startsWith('#')) continue;
        const idx = line.indexOf('=');
        if (idx === -1) continue;
        const key = line.slice(0, idx).trim();
        let val = line.slice(idx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (!process.env[key]) process.env[key] = val;
      }
      console.log(`Loaded env from ${path.basename(file)}`);
      break;
    } catch (e) { }
  }
})();

(async () => {
  const repo = process.argv[2] || 'https://github.com/githubtraining/hellogitworld';
  console.log('Testing generateFixPatchServer for', repo);
  try {
    const edits = await generateFixPatchServer(repo, [], process.env.GITHUB_TOKEN);
    console.log('Edits:', JSON.stringify(edits, null, 2));
  } catch (e) {
    console.error('Test failed:', e?.message || e);
    process.exit(1);
  }
})();
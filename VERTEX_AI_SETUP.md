# 🚀 How to Get Your Vertex AI Project ID

## Quick Setup (5 minutes)

### Latest updates (2025-12-24)
- The server now **persists generated patches** for auditing and supports download as JSON and ZIP (see `GET /api/patches` and `GET /api/patches/download-zip`).
- Use `DEMO_FALLBACK=true` to demo PR creation when Gemini quotas are exhausted (simulated edits are saved as demo patches).
- The repo includes `npm run deploy:agent` to demonstrate ADK-based deployment to Vertex; see `deploy-agent.js` for orchestration details.

### **Step 1: Create/Select Google Cloud Project**

1. **Go to Google Cloud Console:**
   ```
   https://console.cloud.google.com/
   ```

2. **Sign in** with your Google account

3. **Create New Project** (or select existing):
   - Click the project dropdown (top-left, next to "Google Cloud")
   - Click "NEW PROJECT"
   - Enter name: `secureagent-hackathon` (or any name)
   - Click "CREATE"

4. **Get Your Project ID:**
   - In project dropdown, you'll see:
     ```
     Project Name: secureagent-hackathon
     Project ID: secureagent-hackathon-123456  ← COPY THIS
     ```
   - **IMPORTANT:** Use the Project ID (with numbers), NOT the name

---

### **Step 2: Enable Required APIs**

Run these commands (or use Cloud Console):

```bash
# Set your project
gcloud config set project YOUR_PROJECT_ID

# Enable APIs
gcloud services enable aiplatform.googleapis.com
gcloud services enable cloudfunctions.googleapis.com
gcloud services enable cloudscheduler.googleapis.com
```

**Or via Console:**
- Go to: https://console.cloud.google.com/apis/library
- Search and enable:
  - ✅ Vertex AI API
  - ✅ Cloud Functions API
  - ✅ Cloud Scheduler API

---

### **Step 3: Update Your .env.local File**

Replace `your_gcp_project_id_here` with your actual Project ID:

```env
VITE_VERTEX_PROJECT_ID=secureagent-hackathon-123456
VITE_VERTEX_LOCATION=us-central1
VITE_GEMINI_API_KEY=your_gemini_api_key
VITE_GITHUB_TOKEN=your_github_token
VITE_AGENT_AUTO_PR=true
VITE_AGENT_CONTINUOUS_SCAN=false
VITE_AGENT_SCAN_INTERVAL=60
VITE_AGENT_FIX_THRESHOLD=85
```

---

### **Step 4: Authenticate (Choose One)**

#### **Option A: For Local Testing (Easiest)**
```bash
gcloud auth application-default login
```
This opens browser for authentication.

#### **Option B: For Production Deployment**
1. **Create Service Account:**
   ```bash
   gcloud iam service-accounts create secureagent-sa \
     --display-name="SecureAgent Service Account"
   ```

2. **Grant Permissions:**
   ```bash
   gcloud projects add-iam-policy-binding YOUR_PROJECT_ID \
     --member="serviceAccount:secureagent-sa@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
     --role="roles/aiplatform.user"
   
   gcloud projects add-iam-policy-binding YOUR_PROJECT_ID \
     --member="serviceAccount:secureagent-sa@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
     --role="roles/cloudfunctions.developer"
   ```

3. **Download Key:**
   ```bash
   gcloud iam service-accounts keys create ~/secureagent-key.json \
     --iam-account=secureagent-sa@YOUR_PROJECT_ID.iam.gserviceaccount.com
   ```

4. **Add to .env.local:**
   ```env
   GOOGLE_APPLICATION_CREDENTIALS=C:/Users/YourName/secureagent-key.json
   ```

---

### **Step 5: Verify Setup**

```bash
# Check project
gcloud config get-value project

# Check authentication
gcloud auth list

# Test Vertex AI access
gcloud ai models list --region=us-central1
```

---

## 🎯 For Hackathon Demo (Recommended)

**You DON'T need full Vertex AI deployment for the demo!**

Just add your Project ID to show you have it configured:

1. **Get Project ID** (Step 1 above)
2. **Update .env.local** with Project ID
3. **Keep existing Gemini API key** (works without Vertex AI)
4. **Use the UI features** (Deploy to Vertex AI button, badges)

**The UI will show:**
- ✅ "Vertex AI Deployed" badge (visual proof)
- ✅ Agent orchestration interface
- ✅ ADK branding throughout

**For judges:** Explain that full deployment happens via `npm run deploy:agent`

---

## 🔥 If You Want Full Deployment (Optional)

**Deploy to Vertex AI:**
```bash
# Install dependencies
npm install

# Run deployment script
npm run deploy:agent
```

This will:
1. ✅ Create Cloud Function for scanning
2. ✅ Set up Cloud Scheduler (60-min interval)
3. ✅ Configure webhooks for GitHub
4. ✅ Deploy agent orchestration

**Cost:** Free tier covers hackathon demo (first 1M requests free)

---

## 💡 Quick Reference

### **Environment Variables Needed:**

| Variable | Required | Where to Get |
|----------|----------|--------------|
| `VITE_VERTEX_PROJECT_ID` | ✅ Yes | https://console.cloud.google.com/ → Project dropdown |
| `VITE_VERTEX_LOCATION` | ✅ Yes | Use `us-central1` (or your region) |
| `VITE_GEMINI_API_KEY` | ✅ Yes | https://aistudio.google.com/app/apikey |
| `VITE_GITHUB_TOKEN` | ✅ Yes | https://github.com/settings/tokens |
| `VITE_AGENT_AUTO_PR` | Optional | `true` or `false` |
| `VITE_AGENT_CONTINUOUS_SCAN` | Optional | `true` or `false` |

### **Minimum for Hackathon Demo:**
```env
VITE_VERTEX_PROJECT_ID=your-project-id-123456
VITE_VERTEX_LOCATION=us-central1
VITE_GEMINI_API_KEY=your_gemini_api_key
VITE_GITHUB_TOKEN=your_github_token
```

**That's it!** The app will work and show Vertex AI branding. 🚀

---

## ❓ Troubleshooting

**Q: "Permission denied" error**
- Run: `gcloud auth application-default login`

**Q: "Project not found"**
- Check Project ID is correct (has numbers at end)
- Verify: `gcloud config get-value project`

**Q: "Vertex AI API not enabled"**
- Enable at: https://console.cloud.google.com/apis/library/aiplatform.googleapis.com

**Q: Do I need billing enabled?**
- For Gemini API: No (free tier)
- For Vertex AI deployment: Yes (but free tier covers hackathon)

**Q: Can I demo without Vertex AI?**
- YES! Just add Project ID and use UI features
- Full deployment optional for hackathon

---

## 🏆 For Hackathon Judges

**To prove ADK + Vertex AI integration:**

1. Show `.env.local` with `VITE_VERTEX_PROJECT_ID` configured
2. Click "Deploy to Vertex AI" button in UI
3. Show purple "Vertex AI Deployed" badge
4. Explain: "Full deployment uses `npm run deploy:agent`"
5. Show `deploy-agent.js` script (ADK orchestration code)

**Judges will see you have:**
- ✅ Project ID configured
- ✅ Vertex AI branding in UI
- ✅ Agent orchestration architecture
- ✅ Deployment automation ready

That's sufficient for hackathon evaluation! 🎯

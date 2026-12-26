# 🚀 GuardianAI - Deployment Guide

### Latest updates (2025-12-24)
- Use `npm run deploy:agent` to deploy the ADK agent to Vertex (creates Cloud Functions + Scheduler).  
- Make sure `GEMINI_API_KEY` and `GITHUB_TOKEN` are configured in `.env.local` (server-side usage).  
- The server persists generated patches for auditing and supports JSON and ZIP downloads (`/api/patches` endpoints).

## Quick Deployment Options

### **Option 1: Vercel (Recommended - 2 minutes)** ⭐
Best for: Hackathon demo, instant live URL

### **Option 2: Netlify (Alternative - 2 minutes)**
Best for: Another free option with great CI/CD

### **Option 3: GitHub Pages (Free)**
Best for: Static hosting, no backend needed

### **Option 4: Vertex AI (Production)**
Best for: Full autonomous agent deployment

---

## 🎯 **Option 1: Deploy to Vercel (FASTEST)**

### **Step 1: Install Vercel CLI**
```bash
npm install -g vercel
```

### **Step 2: Login to Vercel**
```bash
vercel login
```
(Opens browser for authentication)

### **Step 3: Deploy**
```bash
# From your project directory
vercel

# Follow prompts:
# - Set up and deploy? Yes
# - Which scope? Your account
# - Link to existing project? No
# - Project name? guardianai
# - Directory? ./
# - Override settings? No
```

### **Step 4: Set Environment Variables**
```bash
vercel env add VITE_GEMINI_API_KEY
# Paste: your_gemini_api_key

vercel env add VITE_GITHUB_TOKEN
# Paste: your_github_token

vercel env add VITE_VERTEX_PROJECT_ID
# Paste: your-project-id

vercel env add VITE_VERTEX_LOCATION
# Paste: us-central1
```

### **Step 5: Deploy Production**
```bash
vercel --prod
```

**Result:** You'll get a URL like:
```
https://guardianai-xyz123.vercel.app
```

---

## 🎯 **Option 2: Deploy to Netlify**

### **Step 1: Install Netlify CLI**
```bash
npm install -g netlify-cli
```

### **Step 2: Login**
```bash
netlify login
```

### **Step 3: Build Your App**
```bash
npm run build
```

### **Step 4: Deploy**
```bash
netlify deploy --prod

# When prompted:
# - Deploy path: ./dist
# - Site name: guardianai
```

### **Step 5: Set Environment Variables**
Go to: Netlify Dashboard → Site Settings → Environment Variables

Add:
```
VITE_GEMINI_API_KEY=your_gemini_api_key
VITE_GITHUB_TOKEN=your_github_token
VITE_VERTEX_PROJECT_ID=your-project-id
VITE_VERTEX_LOCATION=us-central1
```

**Result:** https://guardianai.netlify.app

---

## 🎯 **Option 3: GitHub Pages (Free)**

### **Step 1: Install gh-pages**
```bash
npm install --save-dev gh-pages
```

### **Step 2: Update package.json**
Add these scripts:
```json
{
  "scripts": {
    "predeploy": "npm run build",
    "deploy": "gh-pages -d dist"
  },
  "homepage": "https://yourusername.github.io/guardianai"
}
```

### **Step 3: Update vite.config.ts**
Add base path:
```typescript
export default defineConfig({
  base: '/guardianai/',
  plugins: [react()],
})
```

### **Step 4: Deploy**
```bash
npm run deploy
```

**Result:** https://yourusername.github.io/guardianai

---

## 🎯 **Option 4: Vertex AI Production (Full Agent)**

### **Prerequisites:**
1. Google Cloud account
2. gcloud CLI installed
3. Project ID configured

### **Step 1: Authenticate**
```bash
gcloud auth login
gcloud config set project YOUR_PROJECT_ID
```

### **Step 2: Enable APIs**
```bash
gcloud services enable aiplatform.googleapis.com
gcloud services enable cloudfunctions.googleapis.com
gcloud services enable cloudscheduler.googleapis.com
```

### **Step 3: Deploy Agent**
```bash
npm run deploy:agent
```

This will:
- ✅ Deploy Cloud Function for scanning
- ✅ Set up Cloud Scheduler (60-min intervals)
- ✅ Configure GitHub webhooks
- ✅ Initialize agent orchestration

### **Step 4: Verify Deployment**
```bash
gcloud functions list --region=us-central1
gcloud scheduler jobs list --location=us-central1
```

---

## 🎬 **For Hackathon Demo (Choose One)**

### **Fastest: Vercel (Recommended)**
```bash
vercel login
vercel
vercel env add VITE_GEMINI_API_KEY
vercel env add VITE_GITHUB_TOKEN
vercel --prod
```
⏱️ **Time:** 2 minutes  
💰 **Cost:** Free  
🔗 **Result:** Live URL instantly

---

### **Best for Presentation: Vercel + Custom Domain**
1. Deploy to Vercel (above)
2. Go to: Vercel Dashboard → Settings → Domains
3. Add: guardianai.dev or guardianai.tech
4. Update DNS (takes 1 hour)

---

## 🔧 **Environment Variables (All Platforms)**

**Required:**
```env
VITE_GEMINI_API_KEY=your_gemini_api_key
VITE_GITHUB_TOKEN=your_github_token
```

**Optional (for Vertex AI features):**
```env
VITE_VERTEX_PROJECT_ID=your-project-id
VITE_VERTEX_LOCATION=us-central1
VITE_AGENT_AUTO_PR=true
VITE_AGENT_CONTINUOUS_SCAN=false
```

---

## 📊 **Deployment Comparison**

| Platform | Speed | Cost | Custom Domain | CI/CD | Best For |
|----------|-------|------|---------------|-------|----------|
| **Vercel** | ⚡⚡⚡ | Free | ✅ | ✅ | Hackathon demo |
| **Netlify** | ⚡⚡⚡ | Free | ✅ | ✅ | Alternative to Vercel |
| **GitHub Pages** | ⚡⚡ | Free | ✅ | ✅ | Simple hosting |
| **Vertex AI** | ⚡ | $5-20/mo | ✅ | ✅ | Production agent |

---

## 🎯 **Recommended for Hackathon**

### **Phase 1: Quick Demo (Now - Dec 17)**
```bash
# Deploy to Vercel for instant URL
vercel login
vercel --prod
```
**Why:** 
- ✅ Live URL in 2 minutes
- ✅ Show judges working demo
- ✅ No server management

### **Phase 2: If You Win (Dec 26+)**
```bash
# Deploy full agent to Vertex AI
npm run deploy:agent
```
**Why:**
- ✅ Full autonomous operation
- ✅ Cloud Scheduler integration
- ✅ Production-ready

---

## 🚨 **Important: Secure Your Keys**

### **Before deploying:**

1. **Create .env.production (DO NOT commit)**
```bash
# .env.production
VITE_GEMINI_API_KEY=your_real_key
VITE_GITHUB_TOKEN=your_real_token
VITE_VERTEX_PROJECT_ID=your_project_id
```

2. **Add to .gitignore**
```bash
echo ".env.production" >> .gitignore
echo ".env.local" >> .gitignore
```

3. **Use platform environment variables**
- Vercel: Dashboard → Settings → Environment Variables
- Netlify: Site Settings → Build & Deploy → Environment
- GitHub: Repo → Settings → Secrets → Actions

---

## 🧪 **Test Before Demo**

### **1. Local Test**
```bash
npm run dev
# Open: http://localhost:3002
```

### **2. Production Build Test**
```bash
npm run build
npm run preview
# Open: http://localhost:4173
```

### **3. Deployment Test**
```bash
# After deploying
curl https://your-url.vercel.app
```

---

## 💡 **Quick Deploy Script**

Save as `deploy-hackathon.sh`:
```bash
#!/bin/bash
echo "🚀 Deploying GuardianAI..."

# Build
npm run build

# Deploy to Vercel
vercel --prod

echo "✅ Deployed!"
echo "🔗 Check your Vercel dashboard for URL"
```

Run:
```bash
chmod +x deploy-hackathon.sh
./deploy-hackathon.sh
```

---

## ❓ **Troubleshooting**

### **"Command not found: vercel"**
```bash
npm install -g vercel
```

### **"Environment variable not set"**
```bash
# Check if variables are loaded
vercel env ls

# Add missing ones
vercel env add VITE_GEMINI_API_KEY
```

### **"Build failed"**
```bash
# Clear cache and rebuild
rm -rf node_modules dist
npm install
npm run build
```

### **"API key not working in production"**
Make sure you set environment variables in your hosting platform dashboard, not just locally.

---

## 🏆 **For Judges' Demo**

**Show this flow:**

1. **Live URL:** "Visit guardianai-demo.vercel.app"
2. **Paste WebGoat repo:** Show real-time scanning
3. **Click "Deploy to Vertex AI":** Visual proof of deployment
4. **Show GitHub:** (Optional) Pre-created PR from agent

**Script:**
> "GuardianAI is already deployed on Vercel using Google's infrastructure. In production, it runs on Vertex AI with Cloud Scheduler for 24/7 monitoring. Let me show you it catching vulnerabilities live..."

---

## 🎯 **Next Steps**

**Right now (for hackathon submission):**
```bash
vercel login
vercel --prod
```

**Copy your deployment URL to:**
- [ ] Hackathon submission form
- [ ] ABSTRACT.md (add at bottom)
- [ ] README.md (add at top)
- [ ] Pitch deck (Slide 10)

**Your URL:** `https://guardianai-xyz.vercel.app` ✨

---

## 📞 **Need Help?**

**Vercel Support:** https://vercel.com/support  
**Netlify Support:** https://www.netlify.com/support/  
**Google Cloud Support:** https://cloud.google.com/support

**For hackathon:** Use Vercel (fastest, most reliable)

---

**Built by AI Security Force | Powered by Google ADK + Vertex AI + Gemini 2.5 Flash** 🚀

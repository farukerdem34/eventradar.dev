# Vercel Frontend Deployment

1. In the Vercel project settings, set **Root Directory** to `frontend` (Framework Preset: **Vite**).
2. Replace every `https://YOUR-RENDER-BACKEND.onrender.com` placeholder in [`frontend/vercel.json`](../../frontend/vercel.json) with your deployed Render backend origin before deploying.
3. Nginx SSI directives (`<!--# include ... -->`) in `frontend/index.html` are plain HTML comments when served statically on Vercel, so the fallback `seo_default` meta tags and `#root` mount work without modification.

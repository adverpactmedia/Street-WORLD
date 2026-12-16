# Put Streetworld in GitHub and deploy a test instance

## 1. Create the GitHub repository

Create an empty repository named `streetworld` on GitHub. Do not add a README or license there because they are already included in this project.

## 2. Push the source

From the extracted project directory:

```bash
git init
git add .
git commit -m "Streetworld 0.5.0 playable prototype"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/streetworld.git
git push -u origin main
```

Replace `YOUR-USERNAME` with your GitHub username. Do not add `.env`, `node_modules/` or `data/`; `.gitignore` excludes them.

## 3. Deploy a test server on Render

- Open Render and select **New + → Blueprint**.
- Connect the GitHub repository.
- Render reads `render.yaml` and creates the web service.
- Optionally add `MAPILLARY_TOKEN` as a secret to enable Mapillary photo references. The 3D world works without it.
- Deploy and open the service URL.

No Anthropic key is required. NPCs use fallback dialogue unless you separately add `ANTHROPIC_API_KEY` to the service environment.

## 4. Test

After deployment, open `/health` on the Render URL. It should return JSON with `ok: true` and version `0.5.0`. Then open the root URL, enter a player name and select PLAY.

The Render free service is for disposable testing. It may sleep, and its filesystem is ephemeral. This build uses one server process and in-memory multiplayer presence. Do not use it for permanent player accounts or progression.

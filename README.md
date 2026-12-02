# Salarite Virtual HR

A working HR operations dashboard for task assignment, live task progress, and interview scheduling with Voice, Video, and Chat placeholders. The API uses FastAPI and SQLite; the dashboard uses React and refreshes task and interview data every 10 seconds.

## Run locally

Requirements: Python 3.10+ and Node.js 20+.

```bash
python -m venv .venv
# Windows: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
npm install
```

Start the API and UI in separate terminals:

```bash
uvicorn server.main:app --reload --port 8000
npm run dev
```

Open the Vite URL (normally http://localhost:5173). The API is available at http://localhost:8000/docs. SQLite data is stored in `salarite.sqlite3` in the project folder. Set `DATABASE_PATH` to use another writable location.

## Demo credentials

No sign-in is enabled in this assignment demo. Open the dashboard directly; sample tasks and one interview are seeded automatically on first run.

## Deploy the frontend to Vercel

Import this GitHub repository into Vercel. The included `vercel.json` builds the Vite app into `dist`. Set `VITE_API_BASE` to the Render backend URL, such as `https://your-service.onrender.com` without a trailing slash, then redeploy the frontend.

## Deploy the backend to Render

Create a Render Web Service from this GitHub repository using `render.yaml`. It installs the Python requirements and starts FastAPI. The API currently allows cross-origin requests for this unauthenticated demo. SQLite data is local to the Render instance; attach persistent storage and set `DATABASE_PATH` if data must survive restarts and redeployments.

## Workflow

- Employer: create a task with candidate/role, assignee, due date, and priority.
- Virtual HR: change task status through To do, In progress, Review, and Done.
- Employer visibility: task changes and scheduled interviews refresh automatically.
- Interviews: schedule Voice, Video, or Chat sessions. The mode is recorded as a calling placeholder; no external calling provider is connected.

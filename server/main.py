from __future__ import annotations

import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Iterator
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = Path(os.getenv("DATABASE_PATH", ROOT / "salarite.sqlite3"))
STATUSES = {"To do", "In progress", "Review", "Done"}
MODES = {"Voice", "Video", "Chat"}

app = FastAPI(title="Salarite Virtual HR API", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


@contextmanager
def connection() -> Iterator[sqlite3.Connection]:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=15)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def init_db() -> None:
    with connection() as db:
        db.execute("PRAGMA journal_mode=WAL")
        db.executescript("""
          CREATE TABLE IF NOT EXISTS tasks (
            id TEXT PRIMARY KEY, title TEXT NOT NULL, candidate TEXT NOT NULL,
            priority TEXT NOT NULL, due_date TEXT NOT NULL, status TEXT NOT NULL,
            owner TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
          );
          CREATE TABLE IF NOT EXISTS interviews (
            id TEXT PRIMARY KEY, candidate TEXT NOT NULL, role TEXT NOT NULL,
            mode TEXT NOT NULL, scheduled_at TEXT NOT NULL, duration INTEGER NOT NULL,
            interviewer TEXT NOT NULL, notes TEXT NOT NULL, created_at TEXT NOT NULL
          );
        """)
        count = db.execute("SELECT COUNT(*) AS n FROM tasks").fetchone()["n"]
        if count == 0:
            stamp = now()
            examples = [
                ("Review product designer applicants", "Product Designer", "High", "Today", "In progress", "Sarah Chen"),
                ("Schedule engineering screens", "Senior Engineer", "High", "Today", "To do", "Sarah Chen"),
                ("Send feedback to shortlisted candidates", "Growth Lead", "Normal", "Tomorrow", "Review", "Alex Morgan"),
                ("Prepare interview scorecards", "Product Designer", "Normal", "Dec 5", "Done", "Alex Morgan"),
            ]
            db.executemany("INSERT INTO tasks VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", [
                (uuid4().hex[:10], *item, stamp, stamp) for item in examples
            ])
        interview_count = db.execute("SELECT COUNT(*) AS n FROM interviews").fetchone()["n"]
        if interview_count == 0:
            db.execute("INSERT INTO interviews VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", (
                uuid4().hex[:10], "Jordan Lee", "Product Designer", "Video",
                (datetime.now(timezone.utc) + timedelta(days=1)).replace(hour=10, minute=30, second=0, microsecond=0).isoformat(),
                45, "Sarah Chen", "Portfolio review and collaboration", now()
            ))


@app.on_event("startup")
def startup() -> None:
    init_db()


class TaskCreate(BaseModel):
    title: str = Field(min_length=2, max_length=140)
    candidate: str = Field(min_length=2, max_length=100)
    priority: str = "Normal"
    due_date: str = "Today"
    owner: str = "Sarah Chen"


class TaskUpdate(BaseModel):
    status: str


class InterviewCreate(BaseModel):
    candidate: str = Field(min_length=2, max_length=100)
    role: str = Field(min_length=2, max_length=100)
    mode: str
    scheduled_at: str
    duration: int = 30
    interviewer: str = "Sarah Chen"
    notes: str = ""


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/tasks")
def list_tasks() -> list[dict]:
    with connection() as db:
        rows = db.execute("SELECT * FROM tasks ORDER BY CASE priority WHEN 'Urgent' THEN 0 WHEN 'High' THEN 1 ELSE 2 END, created_at DESC").fetchall()
        return [dict(row) for row in rows]


@app.post("/api/tasks", status_code=201)
def create_task(task: TaskCreate) -> dict:
    if task.priority not in {"Low", "Normal", "High", "Urgent"}:
        raise HTTPException(400, "Choose a valid priority")
    stamp, task_id = now(), uuid4().hex[:10]
    with connection() as db:
        db.execute("INSERT INTO tasks VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", (
            task_id, task.title.strip(), task.candidate.strip(), task.priority,
            task.due_date, "To do", task.owner, stamp, stamp
        ))
        return dict(db.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone())


@app.patch("/api/tasks/{task_id}")
def update_task(task_id: str, update: TaskUpdate) -> dict:
    if update.status not in STATUSES:
        raise HTTPException(400, "Choose a valid status")
    with connection() as db:
        result = db.execute("UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?", (update.status, now(), task_id))
        if not result.rowcount:
            raise HTTPException(404, "Task not found")
        return dict(db.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone())


@app.delete("/api/tasks/{task_id}", status_code=204)
def delete_task(task_id: str) -> None:
    with connection() as db:
        result = db.execute("DELETE FROM tasks WHERE id = ?", (task_id,))
        if not result.rowcount:
            raise HTTPException(404, "Task not found")


@app.get("/api/interviews")
def list_interviews() -> list[dict]:
    with connection() as db:
        rows = db.execute("SELECT * FROM interviews ORDER BY scheduled_at").fetchall()
        return [dict(row) for row in rows]


@app.post("/api/interviews", status_code=201)
def create_interview(interview: InterviewCreate) -> dict:
    if interview.mode not in MODES:
        raise HTTPException(400, "Choose Voice, Video, or Chat")
    if interview.duration not in {15, 30, 45, 60}:
        raise HTTPException(400, "Choose a valid interview duration")
    try:
        datetime.fromisoformat(interview.scheduled_at.replace("Z", "+00:00"))
    except ValueError as exc:
        raise HTTPException(400, "Enter a valid interview date and time") from exc
    interview_id = uuid4().hex[:10]
    with connection() as db:
        db.execute("INSERT INTO interviews VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", (
            interview_id, interview.candidate.strip(), interview.role.strip(), interview.mode,
            interview.scheduled_at, interview.duration, interview.interviewer, interview.notes.strip(), now()
        ))
        return dict(db.execute("SELECT * FROM interviews WHERE id = ?", (interview_id,)).fetchone())


@app.delete("/api/interviews/{interview_id}", status_code=204)
def delete_interview(interview_id: str) -> None:
    with connection() as db:
        result = db.execute("DELETE FROM interviews WHERE id = ?", (interview_id,))
        if not result.rowcount:
            raise HTTPException(404, "Interview not found")


if (ROOT / "dist").exists():
    app.mount("/", StaticFiles(directory=ROOT / "dist", html=True), name="dashboard")

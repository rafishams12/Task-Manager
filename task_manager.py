#!/usr/bin/env python3
"""
Task Management System - Python Backend (Flask API)
- Defines Task and TaskManager classes
- Persists data to tasks.json
- Exposes CRUD REST API for frontend
"""
from __future__ import annotations

import json
import uuid
from dataclasses import dataclass, asdict, field
from datetime import datetime, date
from pathlib import Path
from typing import List, Dict, Optional, Any

from flask import Flask, jsonify, request, send_from_directory, abort
from flask_cors import CORS

DATA_FILE = Path(__file__).parent / "tasks.json"
STATIC_DIR = Path(__file__).parent

PRIORITIES = ["Low", "Medium", "High", "Urgent"]
STATUSES = ["To Do", "In Progress", "Completed"]

def _parse_iso(d: Optional[str]) -> Optional[str]:
    """Normalize date string to ISO YYYY-MM-DD or return None."""
    if not d:
        return None
    try:
        # accept both dates and datetimes
        try:
            dt = datetime.fromisoformat(d)
            return dt.date().isoformat()
        except ValueError:
            return date.fromisoformat(d).isoformat()
    except Exception:
        return None

def now_iso():
    return datetime.utcnow().isoformat(timespec="seconds") + "Z"


@dataclass
class Task:
    title: str
    description: str
    priority: str = "Medium"
    due_date: Optional[str] = None  # ISO date string (YYYY-MM-DD)
    category: str = "General"
    status: str = "To Do"
    created_at: str = field(default_factory=now_iso)
    updated_at: str = field(default_factory=now_iso)
    id: str = field(default_factory=lambda: str(uuid.uuid4()))
    order: int = 0  # for drag-and-drop ordering

    def __post_init__(self):
        # normalize and validate
        self.priority = self.priority if self.priority in PRIORITIES else "Medium"
        self.status = self.status if self.status in STATUSES else "To Do"
        self.due_date = _parse_iso(self.due_date)
        # created_at/updated_at normalization
        if not self.created_at:
            self.created_at = now_iso()
        if not self.updated_at:
            self.updated_at = self.created_at


class TaskManager:
    def __init__(self, filename: Path = DATA_FILE):
        self.filename = Path(filename)
        self.tasks: List[Task] = []
        self.load_tasks()

    # ---------- Persistence ----------
    def save_tasks(self) -> None:
        data = [asdict(t) for t in sorted(self.tasks, key=lambda x: (x.order, x.created_at))]
        self.filename.write_text(json.dumps(data, indent=2), encoding="utf-8")

    def load_tasks(self) -> None:
        if self.filename.exists():
            try:
                raw = json.loads(self.filename.read_text(encoding="utf-8"))
                self.tasks = [Task(**t) for t in raw]
                # repair order if missing
                for i, t in enumerate(self.tasks):
                    if t.order is None:
                        t.order = i
            except Exception:
                self.tasks = []
        else:
            self.tasks = []
            self.save_tasks()

    # ---------- CRUD ----------
    def add_task(self, task: Task) -> Task:
        task.order = len(self.tasks)
        self.tasks.append(task)
        self.save_tasks()
        return task

    def get_task(self, task_id: str) -> Optional[Task]:
        return next((t for t in self.tasks if t.id == task_id), None)

    def update_task(self, task_id: str, **kwargs) -> Optional[Task]:
        t = self.get_task(task_id)
        if not t:
            return None
        for key, val in kwargs.items():
            if key == "priority" and val not in PRIORITIES:
                continue
            if key == "status" and val not in STATUSES:
                continue
            if key == "due_date":
                val = _parse_iso(val)
            if hasattr(t, key) and key not in {"id", "created_at"}:
                setattr(t, key, val)
        t.updated_at = now_iso()
        self.save_tasks()
        return t

    def delete_task(self, task_id: str) -> bool:
        before = len(self.tasks)
        self.tasks = [t for t in self.tasks if t.id != task_id]
        # fix order
        for i, t in enumerate(self.tasks):
            t.order = i
        changed = len(self.tasks) != before
        if changed:
            self.save_tasks()
        return changed

    def reorder(self, ordered_ids: List[str]) -> None:
        id_to_task = {t.id: t for t in self.tasks}
        new_list: List[Task] = []
        for i, tid in enumerate(ordered_ids):
            if tid in id_to_task:
                task = id_to_task[tid]
                task.order = i
                new_list.append(task)
        # append any missing (shouldn't happen)
        remaining = [t for t in self.tasks if t.id not in ordered_ids]
        for t in remaining:
            t.order = len(new_list)
            new_list.append(t)
        self.tasks = new_list
        self.save_tasks()

    # ---------- Query ----------
    def get_tasks(self, filter_by: Optional[Dict[str, Any]] = None) -> List[Task]:
        tasks = list(self.tasks)
        if filter_by:
            status = filter_by.get("status")
            priority = filter_by.get("priority")
            category = filter_by.get("category")
            overdue = filter_by.get("overdue")
            search = (filter_by.get("q") or "").strip().lower()

            if status:
                tasks = [t for t in tasks if t.status == status]
            if priority:
                tasks = [t for t in tasks if t.priority == priority]
            if category:
                tasks = [t for t in tasks if t.category.lower() == category.lower()]
            if overdue:
                today = date.today().isoformat()
                tasks = [t for t in tasks if t.due_date and t.due_date < today and t.status != "Completed"]
            if search:
                tasks = [t for t in tasks if search in t.title.lower() or search in t.description.lower()]

        return sorted(tasks, key=lambda x: (x.order, x.created_at))


# -----------------------------
# Flask app
# -----------------------------
app = Flask(__name__, static_folder=str(STATIC_DIR), static_url_path="")
CORS(app)
manager = TaskManager(DATA_FILE)

@app.get("/")
def root_index():
    return send_from_directory(str(STATIC_DIR), "index.html")

# ---- REST API ----
@app.get("/api/tasks")
def api_get_tasks():
    args = {
        "status": request.args.get("status"),
        "priority": request.args.get("priority"),
        "category": request.args.get("category"),
        "overdue": request.args.get("overdue") == "true",
        "q": request.args.get("q"),
    }
    tasks = [asdict(t) for t in manager.get_tasks(args)]
    return jsonify(tasks)

@app.post("/api/tasks")
def api_create_task():
    data = request.json or {}
    if not data.get("title"):
        abort(400, "Title is required")
    task = Task(
        title=data["title"],
        description=data.get("description", ""),
        priority=data.get("priority", "Medium"),
        due_date=data.get("due_date"),
        category=data.get("category", "General"),
        status=data.get("status", "To Do"),
    )
    manager.add_task(task)
    return jsonify(asdict(task)), 201

@app.put("/api/tasks/<task_id>")
def api_update_task(task_id):
    t = manager.update_task(task_id, **(request.json or {}))
    if not t:
        abort(404, "Task not found")
    return jsonify(asdict(t))

@app.delete("/api/tasks/<task_id>")
def api_delete_task(task_id):
    ok = manager.delete_task(task_id)
    if not ok:
        abort(404, "Task not found")
    return jsonify({"ok": True})

@app.post("/api/tasks/reorder")
def api_reorder():
    data = request.json or {}
    ordered_ids = data.get("ordered_ids") or []
    if not isinstance(ordered_ids, list):
        abort(400, "ordered_ids must be a list")
    manager.reorder(ordered_ids)
    return jsonify({"ok": True})

# serve static files (index.html, styles.css, app.js)
@app.get("/<path:path>")
def static_proxy(path):
    return send_from_directory(str(STATIC_DIR), path)

if __name__ == "__main__":
    # Simple dev server
    app.run(host="0.0.0.0", port=5000, debug=True)

# Day 5 Final Project — Task Management System (Option A)

A polished full‑stack task manager with a Python (Flask) backend and a modern HTML/CSS/JS frontend. It supports complete CRUD, filtering/search, drag‑and‑drop reordering, and JSON persistence.

## ✨ Features

- **CRUD:** Create, view, update, and delete tasks
- **Task model:** `id, title, description, status, priority, due_date, created_at, updated_at, category, order`
- **Statuses:** To Do, In Progress, Completed
- **Priorities:** Low, Medium, High, Urgent (color‑coded)
- **Organization:** Categories (tags) + due dates
- **Indicators:** Overdue = red chip, due today = yellow chip
- **Filtering & Search:** status, priority, category, free‑text search; show only overdue
- **Reordering:** Drag tasks to reorder (stored in backend)
- **Stats:** Total / Completed / Pending counters
- **Persistence:** JSON file (`tasks.json`) auto‑saved on changes
- **Responsive UI:** Looks great on mobile, tablet, and desktop

## 🗂 Project Structure

```
day-05/task-manager/
├── README.md
├── task_manager.py          # Backend (Flask) + Task/TaskManager classes
├── index.html               # Frontend (semantic HTML5)
├── styles.css               # Styling (responsive, modern)
├── app.js                   # Frontend logic (ES6+)
├── tasks.json               # JSON data (auto-created)
└── screenshots/
    ├── main-view.png
    └── mobile-view.png
```

## 🚀 Getting Started

### 1) Install deps
```bash
python -m venv .venv && source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install flask flask-cors
```

### 2) Run the dev server
```bash
python task_manager.py
```
This serves the frontend and the API at `http://localhost:5000`.

### 3) Use the app
- Create tasks in the **Create Task** form
- Filter/search in the **Filter & Search** panel
- Drag items in the list to reorder; order is saved
- Click **Edit** to modify; **Delete** to remove

## 🧪 Testing Guide

- **CRUD:** Add a task, refresh page → it persists. Edit text/priority/status/due date; delete a task.
- **Filters:** Try combinations (e.g., `status=In Progress`, `priority=High`).
- **Search:** Type in the query box → matches title & description.
- **Overdue:** Set due date to a past date while not completed → red chip.
- **Due today:** Set due date to today → yellow chip.
- **Responsive:** Resize viewport or test on mobile devtools.

## 📦 API Quick Reference

- `GET /api/tasks` — list tasks; supports `status, priority, category, overdue=true, q`
- `POST /api/tasks` — create task, JSON body: `{title, description, priority, due_date, category, status}`
- `PUT /api/tasks/<id>` — update fields (same keys as above)
- `DELETE /api/tasks/<id>` — remove task
- `POST /api/tasks/reorder` — body: `{ ordered_ids: [id1, id2, ...] }`

## 📝 Implementation Notes

- **Auto‑save:** Every mutation calls `save_tasks()`, writing the full list to `tasks.json`.
- **Date handling:** Backend accepts both `YYYY-MM-DD` and ISO datetimes; stores `YYYY-MM-DD` for `due_date`.
- **Ordering:** Maintained with an `order` integer; backend normalizes after deletions.
- **Security:** This is a simple educational app; for production, add auth and validation.
- **CORS:** Enabled for convenience while developing with other tools.

## ✅ Submission Checklist

- [x] All core features work
- [x] No console errors
- [x] Code is commented & readable
- [x] README includes description, features, install, usage, screenshots, tech
- [x] Folder is `day-05/task-manager/`
- [x] All files committed

## 🧠 Stretch Ideas

- Charts for completion stats
- Calendar view integration
- Browser notifications for overdue
- Multi-user auth (Flask-Login) & DB (SQLite/SQLAlchemy)
- PWA install with offline cache

Happy shipping!

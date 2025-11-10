const API_BASE = (typeof location !== 'undefined' && location.protocol === 'file:')
  ? 'http://127.0.0.1:5000'
  : '';

const API = {
  list: params => request(`${API_BASE}/api/tasks?${new URLSearchParams(params || {})}`),
  create: data => request(`${API_BASE}/api/tasks`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
  update: (id, data) => request(`${API_BASE}/api/tasks/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
  remove: id => request(`${API_BASE}/api/tasks/${id}`, { method: 'DELETE' }),
  reorder: ordered_ids => request(`${API_BASE}/api/tasks/reorder`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ordered_ids }) }),
};

const el = sel => document.querySelector(sel);
const els = sel => Array.from(document.querySelectorAll(sel));

const form = el('#new-task-form');
const statusEl = el('#form-status');
const taskList = el('#task-list');
const tmpl = el('#task-item-template');
const modal = el('#modal');
const errorBanner = el('#global-error');

const filters = {
  status: el('#filter-status'),
  priority: el('#filter-priority'),
  category: el('#filter-category'),
  q: el('#filter-q'),
  overdue: el('#filter-overdue'),
};

async function request(url, options) {
  try {
    const res = await fetch(url, options);
    if (!res.ok) {
      let detail;
      const contentType = res.headers.get('Content-Type') || '';
      if (contentType.includes('application/json')) {
        try {
          detail = await res.json();
        } catch (err) {
          detail = null;
        }
      } else {
        detail = await res.text();
      }
      const message =
        (detail && typeof detail === 'object' && (detail.message || detail.error)) ||
        (typeof detail === 'string' && detail.trim()) ||
        `Request failed with status ${res.status}`;
      const error = new Error(message);
      error.status = res.status;
      throw error;
    }
    return await res.json();
  } catch (err) {
    if (err.name === 'TypeError') {
      err = new Error('Unable to reach the server.');
    }
    throw err;
  }
}

function showError(message) {
  if (!errorBanner) return;
  errorBanner.textContent = message;
  errorBanner.classList.remove('hidden');
}

function clearError() {
  if (!errorBanner) return;
  errorBanner.textContent = '';
  if (!errorBanner.classList.contains('hidden')) {
    errorBanner.classList.add('hidden');
  }
}

function friendlyError(err, fallback) {
  if (!err) return fallback;
  if (err.message && err.message.trim()) return err.message.trim();
  return fallback;
}

const FILTER_STORAGE_KEY = 'task-manager:filters';

function readFilterState() {
  try {
    return JSON.parse(localStorage.getItem(FILTER_STORAGE_KEY)) || {};
  } catch (err) {
    console.warn('Failed to read saved filters', err);
    return {};
  }
}

function writeFilterState(state) {
  try {
    localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Failed to save filters', err);
  }
}

function collectFilterState() {
  return {
    status: filters.status.value || '',
    priority: filters.priority.value || '',
    category: filters.category.value || '',
    q: filters.q.value || '',
    overdue: !!filters.overdue.checked,
  };
}

function applyFilterState(state) {
  if (!state) return;
  if (typeof state.status === 'string') filters.status.value = state.status;
  if (typeof state.priority === 'string') filters.priority.value = state.priority;
  if (typeof state.category === 'string') filters.category.value = state.category;
  if (typeof state.q === 'string') filters.q.value = state.q;
  if (typeof state.overdue === 'boolean') filters.overdue.checked = state.overdue;
}

function persistFilters() {
  writeFilterState(collectFilterState());
}

function todayISO() {
  const d = new Date(); d.setHours(0,0,0,0);
  return d.toISOString().slice(0,10);
}

function dueLabel(task) {
  if (!task.due_date) return '';
  const today = todayISO();
  if (task.due_date < today && task.status !== 'Completed') return 'Overdue';
  if (task.due_date === today) return 'Due Today';
  return `Due ${task.due_date}`;
}

function updateStats(tasks) {
  el('#count-total').textContent = tasks.length;
  const completed = tasks.filter(t => t.status === 'Completed').length;
  el('#count-completed').textContent = completed;
  el('#count-pending').textContent = tasks.length - completed;
}

async function render() {
  const params = {
    status: filters.status.value || '',
    priority: filters.priority.value || '',
    category: filters.category.value || '',
    q: filters.q.value || '',
    overdue: filters.overdue.checked ? 'true' : 'false',
  };
  let tasks = [];
  try {
    tasks = await API.list(params);
    clearError();
  } catch (err) {
    console.error(err);
    showError(friendlyError(err, 'Unable to load tasks. Make sure the backend server is running (`python task_manager.py`).'));
    updateStats([]);
    taskList.innerHTML = '';
    return;
  }
  updateStats(tasks);
  taskList.innerHTML = '';
  for (const t of tasks) {
    const li = tmpl.content.cloneNode(true);
    const root = li.querySelector('.task');
    root.dataset.id = t.id;
    root.dataset.priority = t.priority;

    li.querySelector('.title').textContent = t.title;
    li.querySelector('.desc').textContent = t.description || '';
    const statusChip = li.querySelector('.chip.status');
    statusChip.textContent = t.status;
    if (t.status === 'Completed') statusChip.classList.add('completed');
    li.querySelector('.chip.category').textContent = t.category || 'General';

    const dueTxt = dueLabel(t);
    const dueChip = li.querySelector('.chip.due');
    dueChip.classList.add('due');
    if (dueTxt) {
      dueChip.textContent = dueTxt;
      const today = todayISO();
      if (t.due_date && t.due_date < today && t.status !== 'Completed') dueChip.classList.add('overdue');
      if (t.due_date && t.due_date === today) dueChip.classList.add('today');
    } else {
      dueChip.textContent = 'No due date';
    }

    // status dropdown
    const statusSel = li.querySelector('.status-select');
    statusSel.value = t.status;
    statusSel.addEventListener('change', async (e) => {
      const newStatus = e.target.value;
      try {
        await API.update(t.id, { status: newStatus });
        clearError();
      } catch (err) {
        console.error(err);
        showError(friendlyError(err, 'Failed to update task. Make sure the backend server is running.'));
        e.target.value = t.status;
        return;
      }
      render();
    });

    // edit + delete
    li.querySelector('.edit').addEventListener('click', () => openEdit(t));
    li.querySelector('.delete').addEventListener('click', async () => {
      if (!confirm('Delete this task?')) return;
      try {
        await API.remove(t.id);
        clearError();
      } catch (err) {
        console.error(err);
        showError(friendlyError(err, 'Failed to delete task. Make sure the backend server is running.'));
        return;
      }
      render();
    });

    taskList.appendChild(li);
  }

  enableDragAndDrop();
}

function openEdit(task) {
  modal.classList.remove('hidden');
  el('#edit-id').value = task.id;
  el('#edit-title').value = task.title;
  el('#edit-description').value = task.description || '';
  el('#edit-priority').value = task.priority;
  el('#edit-status').value = task.status;
  el('#edit-due').value = task.due_date || '';
  el('#edit-category').value = task.category || '';
}

el('#edit-cancel').addEventListener('click', () => modal.classList.add('hidden'));
el('#edit-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = {
    title: el('#edit-title').value.trim(),
    description: el('#edit-description').value.trim(),
    priority: el('#edit-priority').value,
    status: el('#edit-status').value,
    due_date: el('#edit-due').value || null,
    category: el('#edit-category').value.trim() || 'General',
  };
  const id = el('#edit-id').value;
  try {
    await API.update(id, data);
    clearError();
  } catch (err) {
    console.error(err);
    showError(friendlyError(err, 'Failed to save changes. Make sure the backend server is running.'));
    return;
  }
  modal.classList.add('hidden');
  render();
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = {
    title: el('#title').value.trim(),
    description: el('#description').value.trim(),
    priority: el('#priority').value,
    due_date: el('#due_date').value || null,
    category: el('#category').value.trim() || 'General',
    status: 'To Do'
  };
  if (!data.title) return;
  statusEl.textContent = 'Saving...';
  try {
    await API.create(data);
    clearError();
  } catch (err) {
    console.error(err);
    statusEl.textContent = 'Failed to save task.';
    showError(friendlyError(err, 'Failed to save task. Make sure the backend server is running (`python task_manager.py`).'));
    return;
  }
  form.reset();
  el('#category').value = 'General';
  el('#priority').value = 'Medium';
  statusEl.textContent = 'Saved!';
  setTimeout(() => statusEl.textContent = '', 1200);
  render();
});

// Filters
for (const k of Object.keys(filters)) {
  const node = filters[k];
  const eventName = node.type === 'checkbox' ? 'change' : 'input';
  node.addEventListener(eventName, () => {
    persistFilters();
    render();
  });
}
el('#btn-clear').addEventListener('click', () => {
  filters.status.value = '';
  filters.priority.value = '';
  filters.category.value = '';
  filters.q.value = '';
  filters.overdue.checked = false;
  persistFilters();
  render();
});

// Drag & drop ordering
function enableDragAndDrop() {
  const items = els('#task-list .task');
  let dragSrc = null;
  items.forEach(it => {
    it.addEventListener('dragstart', (e) => {
      dragSrc = it;
      it.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    it.addEventListener('dragend', () => it.classList.remove('dragging'));
    it.addEventListener('dragover', (e) => {
      e.preventDefault();
      const after = getDragAfter(taskList, e.clientY);
      const dragging = el('.dragging');
      if (!dragging) return;
      if (after == null) {
        taskList.appendChild(dragging);
      } else {
        taskList.insertBefore(dragging, after);
      }
    });
    it.addEventListener('drop', async () => {
      // after drop, capture the new order and send to API
      const ordered_ids = els('#task-list .task').map(x => x.dataset.id);
      try {
        await API.reorder(ordered_ids);
        clearError();
      } catch (err) {
        console.error(err);
        showError(friendlyError(err, 'Failed to reorder tasks. Make sure the backend server is running.'));
        return;
      }
      render();
    });
  });
}

function getDragAfter(container, y) {
  const elsNotDragging = [...container.querySelectorAll('.task:not(.dragging)')];
  return elsNotDragging.reduce((closest, child) => {
    const box = child.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    if (offset < 0 && offset > closest.offset) {
      return { offset, element: child };
    } else {
      return closest;
    }
  }, { offset: Number.NEGATIVE_INFINITY }).element;
}

applyFilterState(readFilterState());
render();

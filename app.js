'use strict';

const STORAGE_KEY = 'todo-app-v1';

const state = {
  todos: [],
  filter: {
    status: 'all',
    category: 'all',
    priority: 'all',
    sort: 'createdAt',
  },
};

// ── Persistence ───────────────────────────────────────────────

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      state.todos = JSON.parse(raw) ?? [];
    }
  } catch (_) {
    state.todos = [];
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.todos));
}

// ── ID ────────────────────────────────────────────────────────

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// ── Mutations ─────────────────────────────────────────────────

function addTodo({ title, category, dueDate, priority }) {
  state.todos.unshift({
    id: uid(),
    title: title.trim(),
    category: category.trim(),
    dueDate: dueDate || null,
    priority,
    completed: false,
    createdAt: new Date().toISOString(),
  });
  saveState();
  render();
}

function deleteTodo(id) {
  state.todos = state.todos.filter((t) => t.id !== id);
  saveState();
  render();
}

function toggleTodo(id) {
  const todo = state.todos.find((t) => t.id === id);
  if (todo) {
    todo.completed = !todo.completed;
    saveState();
    render();
  }
}

// ── Filtering & Sorting ───────────────────────────────────────

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };

function getFilteredTodos() {
  let todos = state.todos.slice();

  if (state.filter.status === 'active') {
    todos = todos.filter((t) => !t.completed);
  } else if (state.filter.status === 'completed') {
    todos = todos.filter((t) => t.completed);
  }

  if (state.filter.category !== 'all') {
    todos = todos.filter((t) => t.category === state.filter.category);
  }

  if (state.filter.priority !== 'all') {
    todos = todos.filter((t) => t.priority === state.filter.priority);
  }

  if (state.filter.sort === 'priority') {
    todos.sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
  } else if (state.filter.sort === 'dueDate') {
    todos.sort((a, b) => {
      if (!a.dueDate && !b.dueDate) return 0;
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate.localeCompare(b.dueDate);
    });
  }
  // 'createdAt': already in insertion order (unshift keeps newest first)

  return todos;
}

function getCategories() {
  return [...new Set(state.todos.map((t) => t.category).filter(Boolean))].sort();
}

// ── Date Formatting ───────────────────────────────────────────

function formatDueDate(dateStr) {
  if (!dateStr) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const due = new Date(dateStr + 'T00:00:00');
  const diff = Math.round((due - today) / 86400000);

  if (diff < 0)  return { text: `${Math.abs(diff)}日超過`, cls: 'overdue' };
  if (diff === 0) return { text: '今日が期限', cls: 'today' };
  if (diff === 1) return { text: '明日が期限', cls: 'soon' };

  const m = due.getMonth() + 1;
  const d = due.getDate();
  return { text: `${m}/${d}`, cls: '' };
}

// ── HTML Escape ───────────────────────────────────────────────

function esc(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ── Render ────────────────────────────────────────────────────

const PRIORITY_LABEL = { high: '高', medium: '中', low: '低' };

function buildTodoItem(todo) {
  const el = document.createElement('div');
  el.className = `todo-item todo-item--${todo.priority}${todo.completed ? ' todo-item--completed' : ''}`;
  el.dataset.id = todo.id;

  const dateInfo = formatDueDate(todo.dueDate);
  const dueDateHTML = dateInfo
    ? `<span class="due-date due-date--${dateInfo.cls}">📅 ${dateInfo.text}</span>`
    : '';
  const categoryHTML = todo.category
    ? `<span class="tag tag--category">${esc(todo.category)}</span>`
    : '';

  el.innerHTML = `
    <input type="checkbox" class="todo-item__check"${todo.completed ? ' checked' : ''} aria-label="完了にする">
    <div class="todo-item__body">
      <div class="todo-item__title">${esc(todo.title)}</div>
      <div class="todo-item__meta">
        ${categoryHTML}
        <span class="tag tag--${todo.priority}">${PRIORITY_LABEL[todo.priority]}</span>
        ${dueDateHTML}
      </div>
    </div>
    <button class="todo-item__delete" title="削除" aria-label="削除">✕</button>
  `;

  el.querySelector('.todo-item__check').addEventListener('change', () => toggleTodo(todo.id));
  el.querySelector('.todo-item__delete').addEventListener('click', () => deleteTodo(todo.id));

  return el;
}

function render() {
  const todos = getFilteredTodos();
  const list  = document.getElementById('todo-list');
  const empty = document.getElementById('empty-state');

  // Diff-less rerender: clear and rebuild
  list.innerHTML = '';
  if (todos.length === 0) {
    empty.hidden = false;
  } else {
    empty.hidden = true;
    const frag = document.createDocumentFragment();
    todos.forEach((t) => frag.appendChild(buildTodoItem(t)));
    list.appendChild(frag);
  }

  // Stats
  const total     = state.todos.length;
  const completed = state.todos.filter((t) => t.completed).length;
  const active    = total - completed;
  document.getElementById('stat-total').textContent  = `全 ${total} 件`;
  document.getElementById('stat-active').textContent = `未完了 ${active}`;
  document.getElementById('stat-done').textContent   = `完了 ${completed}`;

  // Sync category filter dropdown options
  const catSelect  = document.getElementById('filter-category');
  const currentCat = catSelect.value;
  catSelect.innerHTML = '<option value="all">全カテゴリ</option>';
  getCategories().forEach((cat) => {
    const opt = document.createElement('option');
    opt.value = cat;
    opt.textContent = cat;
    if (cat === currentCat) opt.selected = true;
    catSelect.appendChild(opt);
  });

  // Sync form datalist with known categories
  const datalist  = document.getElementById('category-list');
  const existing  = new Set(Array.from(datalist.options).map((o) => o.value));
  getCategories().forEach((cat) => {
    if (!existing.has(cat)) {
      const opt = document.createElement('option');
      opt.value = cat;
      datalist.appendChild(opt);
    }
  });
}

// ── Init ──────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  loadState();

  const toggleBtn = document.getElementById('toggle-form');
  const form      = document.getElementById('todo-form');
  const cancelBtn = document.getElementById('cancel-form');

  function openForm() {
    form.hidden = false;
    toggleBtn.style.display = 'none';
    document.getElementById('input-title').focus();
  }

  function closeForm() {
    form.hidden = true;
    toggleBtn.style.display = '';
    form.reset();
  }

  toggleBtn.addEventListener('click', openForm);
  cancelBtn.addEventListener('click', closeForm);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = document.getElementById('input-title').value;
    if (!title.trim()) return;

    addTodo({
      title,
      category: document.getElementById('input-category').value,
      dueDate:  document.getElementById('input-due').value,
      priority: document.getElementById('input-priority').value,
    });

    closeForm();
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    const inInput = e.target.matches('input, select, textarea');

    if (e.key === 'n' && !inInput) {
      e.preventDefault();
      openForm();
    }

    if (e.key === 'Escape' && !form.hidden) {
      closeForm();
    }
  });

  // Status filter buttons
  document.querySelectorAll('.filter-btn[data-filter="status"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn[data-filter="status"]').forEach((b) =>
        b.classList.remove('active')
      );
      btn.classList.add('active');
      state.filter.status = btn.dataset.value;
      render();
    });
  });

  document.getElementById('filter-category').addEventListener('change', (e) => {
    state.filter.category = e.target.value;
    render();
  });

  document.getElementById('filter-priority').addEventListener('change', (e) => {
    state.filter.priority = e.target.value;
    render();
  });

  document.getElementById('sort-by').addEventListener('change', (e) => {
    state.filter.sort = e.target.value;
    render();
  });

  render();
});

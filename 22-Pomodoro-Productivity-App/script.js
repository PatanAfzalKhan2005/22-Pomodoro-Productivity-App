class StorageManager {
	static get(key, fallback) {
		const stored = localStorage.getItem(key);
		if (!stored) return fallback;
		try {
			return JSON.parse(stored);
		} catch (error) {
			return fallback;
		}
	}

	static set(key, value) {
		localStorage.setItem(key, JSON.stringify(value));
	}
}

class ToastManager {
	constructor() {
		this.container = document.getElementById('toastContainer');
	}

	show(message, type = 'info') {
		const toast = document.createElement('div');
		toast.className = `toast${type === 'error' ? ' error' : ''}`;
		toast.textContent = message;
		toast.setAttribute('role', 'status');
		toast.setAttribute('aria-live', 'polite');
		
		this.container.appendChild(toast);
		
		setTimeout(() => {
			toast.style.animation = 'toastIn 0.3s ease reverse';
			setTimeout(() => toast.remove(), 300);
		}, 3500);
	}
}

class TaskManager {
	constructor() {
		this.tasks = StorageManager.get('pomodoro.tasks', []);
	}

	addTask(text) {
		const task = {
			id: crypto.randomUUID(),
			text,
			completed: false,
			active: false,
			createdAt: Date.now()
		};
		this.tasks.unshift(task);
		this.save();
		return task;
	}

	toggleTask(id) {
		this.tasks = this.tasks.map(task =>
			task.id === id ? { ...task, completed: !task.completed } : task
		);
		this.save();
	}

	deleteTask(id) {
		this.tasks = this.tasks.filter(task => task.id !== id);
		this.save();
	}

	setActive(id) {
		this.tasks = this.tasks.map(task => ({
			...task,
			active: task.id === id
		}));
		this.save();
	}

	getCompletedCount() {
		return this.tasks.filter(task => task.completed).length;
	}

	save() {
		StorageManager.set('pomodoro.tasks', this.tasks);
	}
}

class Timer {
	constructor({ onTick, onComplete }) {
		this.modes = {
			pomodoro: 25 * 60,
			short: 5 * 60,
			long: 15 * 60
		};
		this.currentMode = 'pomodoro';
		this.remaining = this.modes[this.currentMode];
		this.intervalId = null;
		this.isRunning = false;
		this.onTick = onTick;
		this.onComplete = onComplete;
	}

	start() {
		if (this.isRunning) return;
		this.isRunning = true;
		this.intervalId = setInterval(() => this.tick(), 1000);
	}

	pause() {
		this.isRunning = false;
		clearInterval(this.intervalId);
		this.intervalId = null;
	}

	reset() {
		this.pause();
		this.remaining = this.modes[this.currentMode];
		this.onTick(this.remaining, this.modes[this.currentMode]);
	}

	switchMode(mode) {
		this.currentMode = mode;
		this.reset();
	}

	tick() {
		if (this.remaining <= 0) {
			this.pause();
			this.onComplete(this.currentMode);
			return;
		}
		this.remaining -= 1;
		this.onTick(this.remaining, this.modes[this.currentMode]);
	}
}

class UIController {
	constructor() {
		this.initElements();
		this.sessionTotal = StorageManager.get('pomodoro.sessions', 0);
		this.taskManager = new TaskManager();
		this.toastManager = new ToastManager();
		
		this.timer = new Timer({
			onTick: (remaining, total) => this.updateTimer(remaining, total),
			onComplete: (mode) => this.handleComplete(mode)
		});

		this.circumference = 2 * Math.PI * 100;
		this.ring.style.strokeDasharray = `${this.circumference}`;
		this.ring.style.strokeDashoffset = '0';

		this.initTheme();
		this.bindEvents();
		this.updateTimer(this.timer.remaining, this.timer.modes[this.timer.currentMode]);
		this.updateSessions();
		this.updateStats();
		this.renderTasks();
		
		setTimeout(() => {
			this.toastManager.show('Welcome to FocusFlow! 🎯');
		}, 500);
	}

	initElements() {
		this.timerDisplay = document.getElementById('timerDisplay');
		this.modeButtons = document.querySelectorAll('.mode-button');
		this.startButton = document.getElementById('startButton');
		this.pauseButton = document.getElementById('pauseButton');
		this.resetButton = document.getElementById('resetButton');
		this.sessionCount = document.getElementById('sessionCount');
		this.resetSessions = document.getElementById('resetSessions');
		this.taskForm = document.getElementById('taskForm');
		this.taskInput = document.getElementById('taskInput');
		this.taskList = document.getElementById('taskList');
		this.completedCount = document.getElementById('completedCount');
		this.themeToggle = document.getElementById('themeToggle');
		this.ring = document.querySelector('.ring-progress');
		this.navButtons = document.querySelectorAll('.nav-btn');
		this.views = document.querySelectorAll('.view');
		this.loadingOverlay = document.getElementById('loadingOverlay');
		this.totalSessions = document.getElementById('totalSessions');
		this.totalTasks = document.getElementById('totalTasks');
		this.totalTime = document.getElementById('totalTime');
	}

	initTheme() {
		const saved = StorageManager.get('pomodoro.theme', 'dark');
		this.applyTheme(saved);
	}

	applyTheme(theme) {
		document.body.setAttribute('data-theme', theme);
		const icon = this.themeToggle.querySelector('.theme-icon');
		const label = this.themeToggle.querySelector('.theme-label');
		
		if (theme === 'dark') {
			icon.textContent = '🌙';
			label.textContent = 'Dark Mode';
		} else {
			icon.textContent = '☀️';
			label.textContent = 'Light Mode';
		}
		
		StorageManager.set('pomodoro.theme', theme);
	}

	bindEvents() {
		this.modeButtons.forEach(button =>
			button.addEventListener('click', () => this.handleModeChange(button))
		);
		this.startButton.addEventListener('click', () => this.startTimer());
		this.pauseButton.addEventListener('click', () => this.pauseTimer());
		this.resetButton.addEventListener('click', () => this.resetTimer());
		this.resetSessions.addEventListener('click', () => this.resetSessionCount());
		this.taskForm.addEventListener('submit', (e) => this.handleTaskSubmit(e));
		this.taskList.addEventListener('click', (e) => this.handleTaskAction(e));
		this.themeToggle.addEventListener('click', () => this.toggleTheme());
		this.navButtons.forEach(btn =>
			btn.addEventListener('click', () => this.switchView(btn.dataset.view))
		);
		document.addEventListener('keydown', (e) => this.handleShortcut(e));
	}

	switchView(viewName) {
		this.views.forEach(view => {
			const isActive = view.dataset.view === viewName;
			view.classList.toggle('active', isActive);
		});
		
		this.navButtons.forEach(btn => {
			const isActive = btn.dataset.view === viewName;
			btn.classList.toggle('active', isActive);
			btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
		});
		
		if (viewName === 'stats') {
			this.updateStats();
		}
	}

	handleModeChange(button) {
		if (this.timer.isRunning) {
			this.pauseTimer();
		}
		this.modeButtons.forEach(btn => btn.classList.remove('active'));
		button.classList.add('active');
		this.timer.switchMode(button.dataset.mode);
		this.updateButtons();
	}

	startTimer() {
		this.requestNotification();
		this.timer.start();
		this.updateButtons();
		this.toastManager.show('Timer started! Stay focused 🎯');
	}

	pauseTimer() {
		this.timer.pause();
		this.updateButtons();
		this.toastManager.show('Timer paused');
	}

	resetTimer() {
		this.timer.reset();
		this.updateButtons();
		this.toastManager.show('Timer reset');
	}

	updateTimer(remaining, total) {
		this.timerDisplay.textContent = this.formatTime(remaining);
		const progress = remaining / total;
		const offset = this.circumference * (1 - progress);
		this.ring.style.strokeDashoffset = `${offset}`;
		
		if (remaining <= 0) {
			document.title = 'FocusFlow - Session Complete!';
		} else {
			document.title = `${this.formatTime(remaining)} - FocusFlow`;
		}
	}

	updateButtons() {
		this.startButton.disabled = this.timer.isRunning;
		this.pauseButton.disabled = !this.timer.isRunning;
	}

	handleComplete(mode) {
		if (mode === 'pomodoro') {
			this.sessionTotal += 1;
			StorageManager.set('pomodoro.sessions', this.sessionTotal);
			this.updateSessions();
			this.updateStats();
		}
		this.playSound();
		this.showNotification(mode);
		this.updateButtons();
		this.toastManager.show('Session complete! Great work! 🎉');
	}

	updateSessions() {
		this.sessionCount.textContent = this.sessionTotal;
	}

	updateStats() {
		this.totalSessions.textContent = this.sessionTotal;
		this.totalTasks.textContent = this.taskManager.getCompletedCount();
		const hours = Math.floor((this.sessionTotal * 25) / 60);
		this.totalTime.textContent = `${hours}h`;
	}

	resetSessionCount() {
		if (!confirm('Reset all session data?')) return;
		this.sessionTotal = 0;
		StorageManager.set('pomodoro.sessions', 0);
		this.updateSessions();
		this.updateStats();
		this.toastManager.show('Sessions reset');
	}

	handleTaskSubmit(e) {
		e.preventDefault();
		const text = this.taskInput.value.trim();
		if (!text) return;
		
		if (text.length < 3) {
			this.toastManager.show('Task must be at least 3 characters', 'error');
			return;
		}
		
		this.showLoading();
		setTimeout(() => {
			this.taskManager.addTask(text);
			this.taskInput.value = '';
			this.renderTasks();
			this.updateStats();
			this.hideLoading();
			this.toastManager.show('Task added successfully! ✓');
		}, 300);
	}

	handleTaskAction(e) {
		const taskItem = e.target.closest('.task-item');
		if (!taskItem) return;
		const taskId = taskItem.dataset.id;
		const action = e.target.dataset.action;

		if (action === 'toggle') {
			this.taskManager.toggleTask(taskId);
			this.toastManager.show('Task updated');
		} else if (action === 'delete') {
			if (!confirm('Delete this task?')) return;
			this.taskManager.deleteTask(taskId);
			this.toastManager.show('Task deleted');
		} else if (action === 'active') {
			this.taskManager.setActive(taskId);
			this.toastManager.show('Task set as active');
		}

		this.renderTasks();
		this.updateStats();
	}

	renderTasks() {
		this.taskList.innerHTML = '';
		this.taskManager.tasks.forEach(task => {
			const item = document.createElement('li');
			item.className = `task-item${task.completed ? ' completed' : ''}${task.active ? ' active' : ''}`;
			item.dataset.id = task.id;
			item.innerHTML = `
				<input type="checkbox" data-action="toggle" ${task.completed ? 'checked' : ''} />
				<div class="task-name" data-action="active">${this.escapeHtml(task.text)}</div>
				<div class="task-actions">
					<button class="task-button" data-action="active">Focus</button>
					<button class="task-button delete" data-action="delete">Delete</button>
				</div>
			`;
			this.taskList.appendChild(item);
		});
		this.completedCount.textContent = this.taskManager.getCompletedCount();
	}

	escapeHtml(text) {
		const div = document.createElement('div');
		div.textContent = text;
		return div.innerHTML;
	}

	showLoading() {
		this.loadingOverlay.classList.add('active');
		this.loadingOverlay.setAttribute('aria-hidden', 'false');
	}

	hideLoading() {
		this.loadingOverlay.classList.remove('active');
		this.loadingOverlay.setAttribute('aria-hidden', 'true');
	}

	requestNotification() {
		if (!('Notification' in window)) return;
		if (Notification.permission === 'default') {
			Notification.requestPermission();
		}
	}

	showNotification(mode) {
		if (!('Notification' in window)) return;
		if (Notification.permission !== 'granted') return;
		const modeLabel = mode === 'pomodoro' ? 'Pomodoro' : mode === 'short' ? 'Short break' : 'Long break';
		new Notification('Session complete', {
			body: `${modeLabel} finished. Time to switch!`,
			icon: '⏱️'
		});
	}

	playSound() {
		try {
			const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
			const oscillator = audioCtx.createOscillator();
			const gain = audioCtx.createGain();
			oscillator.type = 'sine';
			oscillator.frequency.value = 660;
			gain.gain.value = 0.12;
			oscillator.connect(gain);
			gain.connect(audioCtx.destination);
			oscillator.start();
			oscillator.stop(audioCtx.currentTime + 0.6);
		} catch (e) {
			console.log('Audio not supported');
		}
	}

	toggleTheme() {
		const current = document.body.getAttribute('data-theme') || 'dark';
		const next = current === 'dark' ? 'light' : 'dark';
		this.applyTheme(next);
		this.toastManager.show(`Switched to ${next} mode`);
	}

	handleShortcut(e) {
		if (e.code === 'Space' && document.activeElement !== this.taskInput) {
			e.preventDefault();
			if (this.timer.isRunning) {
				this.pauseTimer();
			} else {
				this.startTimer();
			}
		}
		
		if (e.altKey && e.key === 't') {
			e.preventDefault();
			this.toggleTheme();
		}
		
		if (e.altKey && ['1', '2', '3'].includes(e.key)) {
			e.preventDefault();
			const views = ['timer', 'tasks', 'stats'];
			this.switchView(views[parseInt(e.key) - 1]);
		}
	}

	formatTime(seconds) {
		const mins = Math.floor(seconds / 60);
		const secs = seconds % 60;
		return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
	}
}

document.addEventListener('DOMContentLoaded', () => {
	new UIController();
});

(() => {
	'use strict';

	const DEFAULT_WIDTH = 4;
	const DEFAULT_HEIGHT = 4;
	const MIN_SIZE = 3;
	const MAX_SIZE = 12;

	const KNIGHT_DELTAS = [
		[-2, -1],
		[-2, 1],
		[-1, 2],
		[1, 2],
		[2, 1],
		[2, -1],
		[1, -2],
		[-1, -2],
	];

	const state = {
		rows: DEFAULT_HEIGHT,
		cols: DEFAULT_WIDTH,
		tiles: [],
		emptyIndex: 0,
		undoStack: [],
		redoStack: [],
		hasScrambled: false,
		isWon: false,
		tileEls: [],
	};

	const els = {
		board: document.getElementById('board'),
		moveCount: document.getElementById('move-count'),
		solvedStatus: document.getElementById('solved-status'),
		scrambleBtn: document.getElementById('scramble-btn'),
		undoBtn: document.getElementById('undo-btn'),
		redoBtn: document.getElementById('redo-btn'),
		resetBtn: document.getElementById('reset-btn'),
		sizeForm: document.getElementById('size-form'),
		widthInput: document.getElementById('width-input'),
		heightInput: document.getElementById('height-input'),
		helpDialog: document.getElementById('help-dialog'),
		helpOpen: document.getElementById('help-open'),
		helpClose: document.getElementById('help-close'),
	};

	function clampSize(value, fallback) {
		const parsed = Number.parseInt(value, 10);
		if (!Number.isFinite(parsed)) {
			return fallback;
		}
		return Math.min(MAX_SIZE, Math.max(MIN_SIZE, parsed));
	}

	function getLegalMoves(fromIndex) {
		const row = Math.floor(fromIndex / state.cols);
		const col = fromIndex % state.cols;
		const moves = [];

		for (let i = 0; i < KNIGHT_DELTAS.length; i++) {
			const nextRow = row + KNIGHT_DELTAS[i][0];
			const nextCol = col + KNIGHT_DELTAS[i][1];
			if (nextRow >= 0 && nextRow < state.rows && nextCol >= 0 && nextCol < state.cols) {
				moves.push(nextRow * state.cols + nextCol);
			}
		}

		return moves;
	}

	function isLegalMove(tileIndex) {
		const r1 = Math.floor(tileIndex / state.cols);
		const c1 = tileIndex % state.cols;
		const r2 = Math.floor(state.emptyIndex / state.cols);
		const c2 = state.emptyIndex % state.cols;
		const dr = Math.abs(r1 - r2);
		const dc = Math.abs(c1 - c2);
		return (dr === 1 && dc === 2) || (dr === 2 && dc === 1);
	}

	function isSolved() {
		const total = state.tiles.length;
		if (state.tiles[total - 1] !== 0) {
			return false;
		}
		for (let i = 0; i < total - 1; i++) {
			if (state.tiles[i] !== i + 1) {
				return false;
			}
		}
		return true;
	}

	function swapWithEmpty(tileIndex) {
		state.tiles[state.emptyIndex] = state.tiles[tileIndex];
		state.tiles[tileIndex] = 0;
		state.emptyIndex = tileIndex;
	}

	function resetBoardState() {
		const total = state.rows * state.cols;
		state.tiles = new Array(total);
		for (let i = 0; i < total - 1; i++) {
			state.tiles[i] = i + 1;
		}
		state.tiles[total - 1] = 0;
		state.emptyIndex = total - 1;
		state.undoStack = [];
		state.redoStack = [];
		state.hasScrambled = false;
		state.isWon = false;
	}

	function syncUrlParams() {
		const url = new URL(window.location.href);
		if (state.cols === DEFAULT_WIDTH && state.rows === DEFAULT_HEIGHT) {
			url.searchParams.delete('width');
			url.searchParams.delete('height');
		} else {
			url.searchParams.set('width', String(state.cols));
			url.searchParams.set('height', String(state.rows));
		}
		window.history.replaceState(null, '', url);
	}

	function syncSizeControls() {
		els.widthInput.value = String(state.cols);
		els.heightInput.value = String(state.rows);
	}

	function buildBoardDom() {
		els.board.style.setProperty('--cols', String(state.cols));
		els.board.style.setProperty('--rows', String(state.rows));

		const fragment = document.createDocumentFragment();
		const total = state.rows * state.cols;
		state.tileEls = new Array(total);

		for (let i = 0; i < total; i++) {
			const tileEl = document.createElement('button');
			tileEl.type = 'button';
			tileEl.className = 'tile';
			tileEl.dataset.index = String(i);
			fragment.appendChild(tileEl);
			state.tileEls[i] = tileEl;
		}

		els.board.replaceChildren(fragment);
	}

	function render() {
		const legalSet = new Set(getLegalMoves(state.emptyIndex));

		for (let i = 0; i < state.tiles.length; i++) {
			const val = state.tiles[i];
			const tileEl = state.tileEls[i];
			const isEmpty = val === 0;
			const isMovable = !isEmpty && legalSet.has(i);
			const isHome = !isEmpty && val === i + 1;

			tileEl.textContent = isEmpty ? '' : String(val);
			tileEl.classList.toggle('tile--empty', isEmpty);
			tileEl.classList.toggle('tile--movable', isMovable);
			tileEl.classList.toggle('tile--home', isHome);
			tileEl.tabIndex = isMovable ? 0 : -1;
			tileEl.setAttribute('aria-disabled', String(!isMovable));

			if (isEmpty) {
				tileEl.setAttribute('aria-label', 'Empty space');
			} else if (isMovable) {
				tileEl.setAttribute('aria-label', `Tile ${val}, legal move`);
			} else {
				tileEl.setAttribute('aria-label', `Tile ${val}`);
			}
		}

		const moveCount = state.undoStack.length;
		els.moveCount.textContent = String(moveCount);
		els.undoBtn.disabled = state.undoStack.length === 0;
		els.redoBtn.disabled = state.redoStack.length === 0;

		els.board.classList.toggle('board--solved', state.isWon);
		els.solvedStatus.hidden = !state.isWon;
		if (state.isWon) {
			const label = moveCount === 1 ? '1 move' : `${moveCount} moves`;
			els.solvedStatus.textContent = `Solved in ${label}!`;
		}
	}

	function initGame(rows, cols, updateUrl = false) {
		state.rows = clampSize(rows, DEFAULT_HEIGHT);
		state.cols = clampSize(cols, DEFAULT_WIDTH);

		resetBoardState();
		buildBoardDom();
		syncSizeControls();
		if (updateUrl) {
			syncUrlParams();
		}
		render();
	}

	function performPlayerMove(tileIndex) {
		if (!isLegalMove(tileIndex)) {
			return;
		}
		const prevEmpty = state.emptyIndex;
		swapWithEmpty(tileIndex);
		state.undoStack.push(prevEmpty);
		state.redoStack = [];
		state.isWon = state.hasScrambled && isSolved();
		render();
	}

	function undo() {
		if (state.undoStack.length === 0) {
			return;
		}
		const targetIndex = state.undoStack.pop();
		state.redoStack.push(state.emptyIndex);
		swapWithEmpty(targetIndex);
		state.isWon = state.hasScrambled && isSolved();
		render();
	}

	function redo() {
		if (state.redoStack.length === 0) {
			return;
		}
		const targetIndex = state.redoStack.pop();
		state.undoStack.push(state.emptyIndex);
		swapWithEmpty(targetIndex);
		state.isWon = state.hasScrambled && isSolved();
		render();
	}

	function scramble() {
		const steps = Math.max(400, state.rows * state.cols * 40);
		let prevEmpty = -1;

		function stepRandom() {
			const moves = getLegalMoves(state.emptyIndex);
			if (moves.length === 0) {
				return;
			}
			const candidates =
				moves.length > 1 ? moves.filter((m) => m !== prevEmpty) : moves;
			const next = candidates[Math.floor(Math.random() * candidates.length)];
			prevEmpty = state.emptyIndex;
			swapWithEmpty(next);
		}

		for (let i = 0; i < steps; i++) {
			stepRandom();
		}

		// Ensure a scramble doesn't accidentally finish on the solved board.
		for (let attempt = 0; attempt < 10 && isSolved(); attempt++) {
			stepRandom();
		}

		state.undoStack = [];
		state.redoStack = [];
		state.hasScrambled = !isSolved();
		state.isWon = false;
		render();
	}

	function reset() {
		resetBoardState();
		render();
	}

	function handleBoardClick(event) {
		const tileEl = event.target.closest('.tile');
		if (!tileEl || !els.board.contains(tileEl)) {
			return;
		}
		const tileIndex = Number(tileEl.dataset.index);
		performPlayerMove(tileIndex);
	}

	function applySizeInputs() {
		const nextCols = clampSize(els.widthInput.value, state.cols);
		const nextRows = clampSize(els.heightInput.value, state.rows);
		if (nextCols !== state.cols || nextRows !== state.rows) {
			initGame(nextRows, nextCols, true);
		} else {
			syncSizeControls();
		}
	}

	function handleKeydown(event) {
		if (els.helpDialog.open) {
			return;
		}
		const tag = event.target.tagName;
		if (tag === 'INPUT' || tag === 'TEXTAREA') {
			return;
		}

		const mod = event.metaKey || event.ctrlKey;
		if (mod && !event.altKey) {
			const key = event.key.toLowerCase();
			if (key === 'z' && !event.shiftKey) {
				event.preventDefault();
				undo();
			} else if ((key === 'z' && event.shiftKey) || key === 'y') {
				event.preventDefault();
				redo();
			}
		} else if (!mod && !event.altKey && event.key === '?') {
			event.preventDefault();
			els.helpDialog.showModal();
		}
	}

	function bindEvents() {
		els.board.addEventListener('click', handleBoardClick);
		els.scrambleBtn.addEventListener('click', scramble);
		els.undoBtn.addEventListener('click', undo);
		els.redoBtn.addEventListener('click', redo);
		els.resetBtn.addEventListener('click', reset);

		els.sizeForm.addEventListener('submit', (event) => {
			event.preventDefault();
			applySizeInputs();
		});
		els.widthInput.addEventListener('change', applySizeInputs);
		els.heightInput.addEventListener('change', applySizeInputs);

		els.helpOpen.addEventListener('click', () => els.helpDialog.showModal());
		els.helpClose.addEventListener('click', () => els.helpDialog.close());
		els.helpDialog.addEventListener('click', (event) => {
			if (event.target === els.helpDialog) {
				els.helpDialog.close();
			}
		});

		document.addEventListener('keydown', handleKeydown);
	}

	const urlParams = new URLSearchParams(window.location.search);
	const initialCols = clampSize(urlParams.get('width'), DEFAULT_WIDTH);
	const initialRows = clampSize(urlParams.get('height'), DEFAULT_HEIGHT);

	bindEvents();
	initGame(initialRows, initialCols, false);
})();

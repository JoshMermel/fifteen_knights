(() => {
	'use strict';

	const {
		DEFAULT_WIDTH,
		DEFAULT_HEIGHT,
		clampSize,
		createSolvedTiles,
		getLegalMoves,
		isLegalMove,
		isSolved,
		swapWithEmpty,
		scrambleBoard,
		validateSavedState,
	} = window.FifteenKnightsPuzzle;

	const STORAGE_KEY = 'fifteen-knights-state-v1';

	const state = {
		rows: DEFAULT_HEIGHT,
		cols: DEFAULT_WIDTH,
		tiles: [],
		initialTiles: [],
		emptyIndex: 0,
		undoStack: [],
		redoStack: [],
		hasScrambled: false,
		isWon: false,
		lastMovedIndex: -1,
		focusIndex: 0,
		tileEls: [],
	};

	const els = {
		board: document.getElementById('board'),
		moveCount: document.getElementById('move-count'),
		solvedStatus: document.getElementById('solved-status'),
		scrambleBtn: document.getElementById('scramble-btn'),
		undoBtn: document.getElementById('undo-btn'),
		redoBtn: document.getElementById('redo-btn'),
		restartBtn: document.getElementById('restart-btn'),
		resetBtn: document.getElementById('reset-btn'),
		sizeForm: document.getElementById('size-form'),
		widthInput: document.getElementById('width-input'),
		heightInput: document.getElementById('height-input'),
		helpDialog: document.getElementById('help-dialog'),
		helpOpen: document.getElementById('help-open'),
		helpClose: document.getElementById('help-close'),
	};

	function getDefaultFocusIndex() {
		const moves = getLegalMoves(state.emptyIndex, state.rows, state.cols);
		return moves.length > 0 ? moves[0] : 0;
	}

	function isGameInProgress() {
		return state.hasScrambled && !state.isWon && state.undoStack.length > 0;
	}

	function canRestart() {
		return (
			state.hasScrambled &&
			(state.undoStack.length > 0 || state.redoStack.length > 0)
		);
	}

	function saveState() {
		try {
			const payload = {
				rows: state.rows,
				cols: state.cols,
				tiles: state.tiles,
				initialTiles: state.initialTiles,
				emptyIndex: state.emptyIndex,
				undoStack: state.undoStack,
				redoStack: state.redoStack,
				hasScrambled: state.hasScrambled,
				isWon: state.isWon,
				lastMovedIndex: state.lastMovedIndex,
			};
			window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
		} catch {
			// Ignore storage failures (e.g., private browsing or quota exceeded).
		}
	}

	function loadSavedState() {
		try {
			const raw = window.localStorage.getItem(STORAGE_KEY);
			if (!raw) {
				return null;
			}
			return validateSavedState(JSON.parse(raw));
		} catch {
			return null;
		}
	}

	function resetBoardState() {
		const solved = createSolvedTiles(state.rows, state.cols);
		state.tiles = solved;
		state.initialTiles = solved.slice();
		state.emptyIndex = solved.length - 1;
		state.undoStack = [];
		state.redoStack = [];
		state.hasScrambled = false;
		state.isWon = false;
		state.lastMovedIndex = -1;
		state.focusIndex = getDefaultFocusIndex();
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

	function updateRovingTabIndex(nextIndex) {
		const total = state.tileEls.length;
		if (total === 0) {
			return;
		}
		const clamped = Math.min(total - 1, Math.max(0, nextIndex));
		const prevEl = state.tileEls[state.focusIndex];
		if (prevEl) {
			prevEl.tabIndex = -1;
		}
		state.focusIndex = clamped;
		const nextEl = state.tileEls[state.focusIndex];
		if (nextEl) {
			nextEl.tabIndex = 0;
		}
	}

	function render() {
		const legalSet = new Set(
			getLegalMoves(state.emptyIndex, state.rows, state.cols),
		);
		const total = state.tiles.length;
		if (state.focusIndex < 0 || state.focusIndex >= total) {
			state.focusIndex = getDefaultFocusIndex();
		}

		for (let i = 0; i < total; i++) {
			const val = state.tiles[i];
			const tileEl = state.tileEls[i];
			const isEmpty = val === 0;
			const isMovable = !isEmpty && legalSet.has(i);
			const isHome = !isEmpty && val === i + 1;
			const isLastMoved = !isEmpty && i === state.lastMovedIndex;

			tileEl.textContent = isEmpty ? '' : String(val);
			tileEl.classList.toggle('tile--empty', isEmpty);
			tileEl.classList.toggle('tile--movable', isMovable);
			tileEl.classList.toggle('tile--home', isHome);
			tileEl.classList.toggle('tile--last-moved', isLastMoved);
			tileEl.tabIndex = i === state.focusIndex ? 0 : -1;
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
		els.restartBtn.disabled = !canRestart();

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
		saveState();
	}

	function restoreSavedGame(saved, updateUrl) {
		state.rows = saved.rows;
		state.cols = saved.cols;
		state.tiles = saved.tiles;
		state.initialTiles = saved.initialTiles;
		state.emptyIndex = saved.emptyIndex;
		state.undoStack = saved.undoStack;
		state.redoStack = saved.redoStack;
		state.hasScrambled = saved.hasScrambled;
		state.isWon = saved.isWon;
		state.lastMovedIndex = saved.lastMovedIndex;
		state.focusIndex = getDefaultFocusIndex();

		buildBoardDom();
		syncSizeControls();
		if (updateUrl) {
			syncUrlParams();
		}
		render();
	}

	function performPlayerMove(tileIndex, preserveKeyboardFocus = false) {
		if (!isLegalMove(tileIndex, state.emptyIndex, state.rows, state.cols)) {
			return;
		}
		const prevEmpty = state.emptyIndex;
		state.emptyIndex = swapWithEmpty(state.tiles, state.emptyIndex, tileIndex);
		state.undoStack.push(prevEmpty);
		state.redoStack = [];
		state.isWon = state.hasScrambled && isSolved(state.tiles);
		state.lastMovedIndex = prevEmpty;
		state.focusIndex = prevEmpty;
		render();
		if (preserveKeyboardFocus && state.tileEls[state.focusIndex]) {
			state.tileEls[state.focusIndex].focus({ preventScroll: true });
		}
		saveState();
	}

	function undo() {
		if (state.undoStack.length === 0) {
			return;
		}
		const prevEmpty = state.emptyIndex;
		const targetIndex = state.undoStack.pop();
		state.redoStack.push(prevEmpty);
		state.emptyIndex = swapWithEmpty(
			state.tiles,
			state.emptyIndex,
			targetIndex,
		);
		state.isWon = state.hasScrambled && isSolved(state.tiles);
		state.lastMovedIndex = prevEmpty;
		render();
		saveState();
	}

	function redo() {
		if (state.redoStack.length === 0) {
			return;
		}
		const prevEmpty = state.emptyIndex;
		const targetIndex = state.redoStack.pop();
		state.undoStack.push(prevEmpty);
		state.emptyIndex = swapWithEmpty(
			state.tiles,
			state.emptyIndex,
			targetIndex,
		);
		state.isWon = state.hasScrambled && isSolved(state.tiles);
		state.lastMovedIndex = prevEmpty;
		render();
		saveState();
	}

	function scramble() {
		if (
			isGameInProgress() &&
			!window.confirm('Discard your current game and start a new scramble?')
		) {
			return;
		}
		const { tiles, emptyIndex } = scrambleBoard(state.rows, state.cols);
		state.tiles = tiles;
		state.initialTiles = tiles.slice();
		state.emptyIndex = emptyIndex;
		state.undoStack = [];
		state.redoStack = [];
		state.hasScrambled = !isSolved(state.tiles);
		state.isWon = false;
		state.lastMovedIndex = -1;
		state.focusIndex = getDefaultFocusIndex();
		render();
		saveState();
	}

	function restart() {
		if (!canRestart()) {
			return;
		}
		if (
			isGameInProgress() &&
			!window.confirm('Restart this scramble from the beginning?')
		) {
			return;
		}
		state.tiles = state.initialTiles.slice();
		state.emptyIndex = state.tiles.indexOf(0);
		state.undoStack = [];
		state.redoStack = [];
		state.isWon = false;
		state.lastMovedIndex = -1;
		state.focusIndex = getDefaultFocusIndex();
		render();
		saveState();
	}

	function reset() {
		if (
			isGameInProgress() &&
			!window.confirm('Discard your current game and return to the solved board?')
		) {
			return;
		}
		resetBoardState();
		render();
		saveState();
	}

	function handleBoardClick(event) {
		const tileEl = event.target.closest('.tile');
		if (!tileEl || !els.board.contains(tileEl)) {
			return;
		}
		const tileIndex = Number(tileEl.dataset.index);
		// event.detail === 0 indicates keyboard activation (Enter/Space).
		performPlayerMove(tileIndex, event.detail === 0);
	}

	function handleBoardFocusIn(event) {
		const tileEl = event.target.closest('.tile');
		if (!tileEl || !els.board.contains(tileEl)) {
			return;
		}
		updateRovingTabIndex(Number(tileEl.dataset.index));
	}

	function handleBoardKeydown(event) {
		const tileEl = event.target.closest('.tile');
		if (!tileEl || !els.board.contains(tileEl)) {
			return;
		}

		const index = Number(tileEl.dataset.index);
		const row = Math.floor(index / state.cols);
		const col = index % state.cols;
		let nextIndex = null;

		switch (event.key) {
			case 'ArrowUp':
				if (row > 0) nextIndex = (row - 1) * state.cols + col;
				else nextIndex = index;
				break;
			case 'ArrowDown':
				if (row < state.rows - 1) nextIndex = (row + 1) * state.cols + col;
				else nextIndex = index;
				break;
			case 'ArrowLeft':
				if (col > 0) nextIndex = row * state.cols + (col - 1);
				else nextIndex = index;
				break;
			case 'ArrowRight':
				if (col < state.cols - 1) nextIndex = row * state.cols + (col + 1);
				else nextIndex = index;
				break;
			case 'Home':
				nextIndex = row * state.cols;
				break;
			case 'End':
				nextIndex = row * state.cols + (state.cols - 1);
				break;
			default:
				return;
		}

		event.preventDefault();
		updateRovingTabIndex(nextIndex);
		state.tileEls[state.focusIndex].focus({ preventScroll: true });
	}

	function applySizeInputs() {
		const nextCols = clampSize(els.widthInput.value, state.cols);
		const nextRows = clampSize(els.heightInput.value, state.rows);
		if (nextCols !== state.cols || nextRows !== state.rows) {
			if (
				isGameInProgress() &&
				!window.confirm('Change board size and discard your current game?')
			) {
				syncSizeControls();
				return;
			}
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
		els.board.addEventListener('focusin', handleBoardFocusIn);
		els.board.addEventListener('keydown', handleBoardKeydown);
		els.scrambleBtn.addEventListener('click', scramble);
		els.undoBtn.addEventListener('click', undo);
		els.redoBtn.addEventListener('click', redo);
		els.restartBtn.addEventListener('click', restart);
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
	const hasUrlSize = urlParams.has('width') || urlParams.has('height');
	const initialCols = clampSize(urlParams.get('width'), DEFAULT_WIDTH);
	const initialRows = clampSize(urlParams.get('height'), DEFAULT_HEIGHT);

	bindEvents();

	const saved = loadSavedState();
	if (
		saved &&
		(!hasUrlSize || (saved.rows === initialRows && saved.cols === initialCols))
	) {
		restoreSavedGame(saved, !hasUrlSize);
	} else {
		initGame(initialRows, initialCols, false);
	}
})();

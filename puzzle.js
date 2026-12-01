((root, factory) => {
	const api = factory();
	if (typeof module === 'object' && module.exports) {
		module.exports = api;
	} else {
		root.FifteenKnightsPuzzle = api;
	}
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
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

	function clampSize(value, fallback) {
		const parsed = Number.parseInt(value, 10);
		if (!Number.isFinite(parsed)) {
			return fallback;
		}
		return Math.min(MAX_SIZE, Math.max(MIN_SIZE, parsed));
	}

	function createSolvedTiles(rows, cols) {
		const total = rows * cols;
		const tiles = new Array(total);
		for (let i = 0; i < total - 1; i++) {
			tiles[i] = i + 1;
		}
		tiles[total - 1] = 0;
		return tiles;
	}

	function getLegalMoves(fromIndex, rows, cols) {
		const total = rows * cols;
		if (!Number.isInteger(fromIndex) || fromIndex < 0 || fromIndex >= total) {
			return [];
		}
		const row = Math.floor(fromIndex / cols);
		const col = fromIndex % cols;
		const moves = [];

		for (let i = 0; i < KNIGHT_DELTAS.length; i++) {
			const nextRow = row + KNIGHT_DELTAS[i][0];
			const nextCol = col + KNIGHT_DELTAS[i][1];
			if (nextRow >= 0 && nextRow < rows && nextCol >= 0 && nextCol < cols) {
				moves.push(nextRow * cols + nextCol);
			}
		}

		return moves;
	}

	function isLegalMove(tileIndex, emptyIndex, rows, cols) {
		const total = rows * cols;
		if (
			!Number.isInteger(tileIndex) ||
			!Number.isInteger(emptyIndex) ||
			tileIndex < 0 ||
			tileIndex >= total ||
			emptyIndex < 0 ||
			emptyIndex >= total
		) {
			return false;
		}
		const r1 = Math.floor(tileIndex / cols);
		const c1 = tileIndex % cols;
		const r2 = Math.floor(emptyIndex / cols);
		const c2 = emptyIndex % cols;
		const dr = Math.abs(r1 - r2);
		const dc = Math.abs(c1 - c2);
		return (dr === 1 && dc === 2) || (dr === 2 && dc === 1);
	}

	function isSolved(tiles) {
		const total = tiles.length;
		if (total === 0 || tiles[total - 1] !== 0) {
			return false;
		}
		for (let i = 0; i < total - 1; i++) {
			if (tiles[i] !== i + 1) {
				return false;
			}
		}
		return true;
	}

	function swapWithEmpty(tiles, emptyIndex, tileIndex) {
		tiles[emptyIndex] = tiles[tileIndex];
		tiles[tileIndex] = 0;
		return tileIndex;
	}

	function scrambleBoard(rows, cols, rng = Math.random) {
		const baseSteps = Math.max(400, rows * cols * 40);

		function runWalk() {
			const tiles = createSolvedTiles(rows, cols);
			let emptyIndex = tiles.length - 1;
			let prevEmpty = -1;
			// Adding a random offset in [0, 56) gives 50/50 step parity on all sizes
			// and uniformly covers all 56 reachable cycle states on 3x3.
			const steps = baseSteps + Math.floor(rng() * 56);

			for (let i = 0; i < steps; i++) {
				const moves = getLegalMoves(emptyIndex, rows, cols);
				if (moves.length === 0) {
					break;
				}
				const candidates =
					moves.length > 1 ? moves.filter((m) => m !== prevEmpty) : moves;
				const next = candidates[Math.floor(rng() * candidates.length)];
				prevEmpty = emptyIndex;
				emptyIndex = swapWithEmpty(tiles, emptyIndex, next);
			}

			return { tiles, emptyIndex };
		}

		let result = runWalk();
		for (let attempt = 0; attempt < 20 && isSolved(result.tiles); attempt++) {
			result = runWalk();
		}

		// Guaranteed fallback if a deterministic/mock RNG repeatedly lands on solved.
		if (isSolved(result.tiles)) {
			const moves = getLegalMoves(result.emptyIndex, rows, cols);
			if (moves.length > 0) {
				const next = moves[Math.floor(rng() * moves.length)];
				result.emptyIndex = swapWithEmpty(result.tiles, result.emptyIndex, next);
			}
		}

		return result;
	}

	function isValidTiles(tiles, rows, cols) {
		const total = rows * cols;
		if (!Array.isArray(tiles) || tiles.length !== total) {
			return false;
		}
		const seen = new Uint8Array(total);
		for (let i = 0; i < total; i++) {
			const val = tiles[i];
			if (!Number.isInteger(val) || val < 0 || val >= total || seen[val]) {
				return false;
			}
			seen[val] = 1;
		}
		return true;
	}

	function isValidMoveStack(stack, startEmpty, rows, cols) {
		if (!Array.isArray(stack)) {
			return false;
		}
		let currentEmpty = startEmpty;
		for (let i = stack.length - 1; i >= 0; i--) {
			const target = stack[i];
			if (!isLegalMove(target, currentEmpty, rows, cols)) {
				return false;
			}
			currentEmpty = target;
		}
		return true;
	}

	function validateSavedState(raw) {
		if (!raw || typeof raw !== 'object') {
			return null;
		}
		const { rows, cols } = raw;
		if (
			!Number.isInteger(rows) ||
			!Number.isInteger(cols) ||
			rows < MIN_SIZE ||
			rows > MAX_SIZE ||
			cols < MIN_SIZE ||
			cols > MAX_SIZE
		) {
			return null;
		}
		if (!isValidTiles(raw.tiles, rows, cols)) {
			return null;
		}

		const tiles = raw.tiles.slice();
		const emptyIndex = tiles.indexOf(0);
		const hasScrambled = Boolean(raw.hasScrambled);
		const initialTiles = isValidTiles(raw.initialTiles, rows, cols)
			? raw.initialTiles.slice()
			: hasScrambled
				? tiles.slice()
				: createSolvedTiles(rows, cols);

		const undoStack = isValidMoveStack(raw.undoStack, emptyIndex, rows, cols)
			? raw.undoStack.slice()
			: [];
		const redoStack = isValidMoveStack(raw.redoStack, emptyIndex, rows, cols)
			? raw.redoStack.slice()
			: [];

		const lastMovedIndex =
			Number.isInteger(raw.lastMovedIndex) &&
			raw.lastMovedIndex >= 0 &&
			raw.lastMovedIndex < tiles.length &&
			tiles[raw.lastMovedIndex] !== 0
				? raw.lastMovedIndex
				: -1;

		return {
			rows,
			cols,
			tiles,
			initialTiles,
			emptyIndex,
			undoStack,
			redoStack,
			hasScrambled,
			isWon: hasScrambled && isSolved(tiles),
			lastMovedIndex,
		};
	}

	return {
		DEFAULT_WIDTH,
		DEFAULT_HEIGHT,
		MIN_SIZE,
		MAX_SIZE,
		KNIGHT_DELTAS,
		clampSize,
		createSolvedTiles,
		getLegalMoves,
		isLegalMove,
		isSolved,
		swapWithEmpty,
		scrambleBoard,
		isValidTiles,
		validateSavedState,
	};
});

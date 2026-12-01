'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
	MIN_SIZE,
	MAX_SIZE,
	clampSize,
	createSolvedTiles,
	getLegalMoves,
	isLegalMove,
	isSolved,
	swapWithEmpty,
	scrambleBoard,
	isValidTiles,
	validateSavedState,
} = require('./puzzle.js');

// Deterministic PRNG (Mulberry32) so statistical tests are reproducible.
function makeRng(seed) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

describe('clampSize', () => {
	it('clamps to [MIN_SIZE, MAX_SIZE] and uses fallback on invalid input', () => {
		assert.equal(clampSize('5', 4), 5);
		assert.equal(clampSize('1', 4), MIN_SIZE);
		assert.equal(clampSize('99', 4), MAX_SIZE);
		assert.equal(clampSize(null, 4), 4);
		assert.equal(clampSize('abc', 4), 4);
	});
});

describe('board creation and solved detection', () => {
	it('creates solved tiles with 0 in bottom-right', () => {
		const tiles = createSolvedTiles(3, 4);
		assert.deepEqual(tiles, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0]);
		assert.equal(isSolved(tiles), true);
	});

	it('detects unsolved boards', () => {
		const tiles = createSolvedTiles(4, 4);
		swapWithEmpty(tiles, 15, 9);
		assert.equal(isSolved(tiles), false);
		assert.equal(isSolved([]), false);
	});
});

describe('knight move generation and validation', () => {
	it('finds 2 moves from a corner on 4x4', () => {
		const moves = getLegalMoves(15, 4, 4).sort((a, b) => a - b);
		assert.deepEqual(moves, [6, 9]);
		for (const m of moves) {
			assert.equal(isLegalMove(m, 15, 4, 4), true);
		}
		assert.equal(isLegalMove(14, 15, 4, 4), false);
		assert.equal(isLegalMove(15, 15, 4, 4), false);
	});

	it('returns no moves from the center of a 3x3 board', () => {
		assert.deepEqual(getLegalMoves(4, 3, 3), []);
		assert.equal(isLegalMove(0, 4, 3, 3), false);
	});

	it('rejects out-of-bounds indices', () => {
		assert.deepEqual(getLegalMoves(-1, 4, 4), []);
		assert.deepEqual(getLegalMoves(16, 4, 4), []);
		assert.equal(isLegalMove(-1, 15, 4, 4), false);
		assert.equal(isLegalMove(16, 15, 4, 4), false);
	});
});

describe('scrambleBoard', () => {
	it('reaches both empty-square checkerboard parities across board sizes', () => {
		const rng = makeRng(42);
		for (const [rows, cols] of [
			[3, 4],
			[4, 4],
			[5, 5],
		]) {
			let evenCount = 0;
			let oddCount = 0;
			const samples = 600;

			for (let i = 0; i < samples; i++) {
				const { tiles, emptyIndex } = scrambleBoard(rows, cols, rng);
				assert.equal(isValidTiles(tiles, rows, cols), true);
				assert.equal(tiles[emptyIndex], 0);
				assert.equal(isSolved(tiles), false);

				const r = Math.floor(emptyIndex / cols);
				const c = emptyIndex % cols;
				if ((r + c) % 2 === 0) {
					evenCount++;
				} else {
					oddCount++;
				}
			}

			assert.ok(
				evenCount > samples * 0.35 && oddCount > samples * 0.35,
				`${rows}x${cols} parity skewed: even=${evenCount}, odd=${oddCount}`,
			);
		}
	});

	it('covers all 55 non-solved reachable states on 3x3 while keeping center fixed', () => {
		const rng = makeRng(1337);
		const seen = new Set();

		for (let i = 0; i < 2000; i++) {
			const { tiles, emptyIndex } = scrambleBoard(3, 3, rng);
			assert.equal(isValidTiles(tiles, 3, 3), true);
			assert.equal(tiles[emptyIndex], 0);
			assert.equal(isSolved(tiles), false);
			assert.equal(tiles[4], 5, 'center tile on 3x3 can never move');
			seen.add(tiles.join(','));
		}

		assert.equal(seen.size, 55);
	});
});

describe('validateSavedState', () => {
	it('accepts valid state and derives emptyIndex and isWon', () => {
		const tiles = createSolvedTiles(4, 4);
		const emptyAfter1 = swapWithEmpty(tiles, 15, 9);
		const saved = validateSavedState({
			rows: 4,
			cols: 4,
			tiles,
			initialTiles: tiles.slice(),
			emptyIndex: 999, // should be recomputed from tiles
			undoStack: [15],
			redoStack: [],
			hasScrambled: true,
			isWon: true, // should be recomputed as false
			lastMovedIndex: 15,
		});

		assert.ok(saved);
		assert.equal(saved.emptyIndex, emptyAfter1);
		assert.equal(saved.isWon, false);
		assert.deepEqual(saved.undoStack, [15]);
		assert.equal(saved.lastMovedIndex, 15);
	});

	it('rejects corrupt boards and sanitizes illegal move stacks', () => {
		assert.equal(validateSavedState(null), null);
		assert.equal(validateSavedState({ rows: 2, cols: 4, tiles: [] }), null);
		assert.equal(
			validateSavedState({ rows: 3, cols: 3, tiles: [1, 1, 2, 3, 4, 5, 6, 7, 0] }),
			null,
		);

		const tiles = createSolvedTiles(4, 4);
		const saved = validateSavedState({
			rows: 4,
			cols: 4,
			tiles,
			undoStack: [14], // illegal move from 15
			redoStack: [0], // illegal move from 15
			hasScrambled: false,
			lastMovedIndex: 15, // points at empty square -> cleared to -1
		});

		assert.ok(saved);
		assert.deepEqual(saved.undoStack, []);
		assert.deepEqual(saved.redoStack, []);
		assert.equal(saved.lastMovedIndex, -1);
	});
});

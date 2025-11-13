(function() {
  'use strict';

  // Game constants
  const COLS = 10;
  const ROWS = 20;
  const BLOCK = 30; // px per cell

  const COLORS = {
    I: '#00FFFF', // Cyan
    J: '#1E90FF', // DodgerBlue
    L: '#FFA500', // Orange
    O: '#FFD500', // Golden
    S: '#00FA9A', // MediumSpringGreen
    T: '#BA55D3', // MediumOrchid
    Z: '#FF3B30', // Red
    G: 'rgba(255,255,255,0.15)' // Ghost
  };

  const TETROMINOES = {
    I: [
      [0,0,0,0],
      [1,1,1,1],
      [0,0,0,0],
      [0,0,0,0]
    ],
    J: [
      [1,0,0],
      [1,1,1],
      [0,0,0]
    ],
    L: [
      [0,0,1],
      [1,1,1],
      [0,0,0]
    ],
    O: [
      [1,1],
      [1,1]
    ],
    S: [
      [0,1,1],
      [1,1,0],
      [0,0,0]
    ],
    T: [
      [0,1,0],
      [1,1,1],
      [0,0,0]
    ],
    Z: [
      [1,1,0],
      [0,1,1],
      [0,0,0]
    ]
  };

  // Score rules
  const LINE_SCORES = [0, 100, 300, 500, 800];

  // DOM elements
  const boardCanvas = document.getElementById('board');
  const nextCanvas = document.getElementById('next');
  const holdCanvas = document.getElementById('hold');
  const scoreEl = document.getElementById('score');
  const levelEl = document.getElementById('level');
  const linesEl = document.getElementById('lines');
  const startBtn = document.getElementById('startBtn');
  const pauseBtn = document.getElementById('pauseBtn');
  const resetBtn = document.getElementById('resetBtn');

  const ctx = boardCanvas.getContext('2d');
  const nextCtx = nextCanvas.getContext('2d');
  const holdCtx = holdCanvas.getContext('2d');

  // Scale canvas for crisp lines on high DPI screens
  function setupHiDPI(canvas, ctx) {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
  }

  // Initialize board canvas size to match constants
  function setupBoardCanvas() {
    // Fix width/height according to BLOCK size for exact grid
    boardCanvas.style.width = (COLS * BLOCK) + 'px';
    boardCanvas.style.height = (ROWS * BLOCK) + 'px';
    setupHiDPI(boardCanvas, ctx);
  }

  function setupMiniCanvas(canvas, ctx) {
    // Ensure a square area and scale
    const size = Math.min(canvas.width, canvas.height);
    canvas.style.width = canvas.width + 'px';
    canvas.style.height = canvas.height + 'px';
    // Rescale for HiDPI
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    // Also clear initially
    ctx.clearRect(0, 0, rect.width, rect.height);
  }

  // Game state
  const state = {
    grid: createMatrix(ROWS, COLS),
    piece: null,
    nextQueue: [],
    bag: [],
    hold: null,
    canHold: true,
    score: 0,
    level: 1,
    lines: 0,
    dropInterval: 1000,
    dropAccumulator: 0,
    lastTime: 0,
    running: false,
    gameOver: false
  };

  function createMatrix(rows, cols, fill = 0) {
    return Array.from({ length: rows }, () => Array(cols).fill(fill));
  }

  function cloneMatrix(m) {
    return m.map(row => row.slice());
  }

  function rotateMatrixCW(m) {
    const N = m.length;
    const result = Array.from({ length: N }, () => Array(N).fill(0));
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        result[x][N - 1 - y] = m[y][x];
      }
    }
    return result;
  }

  function rotateMatrixCCW(m) {
    const N = m.length;
    const result = Array.from({ length: N }, () => Array(N).fill(0));
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        result[N - 1 - x][y] = m[y][x];
      }
    }
    return result;
  }

  function createPiece(type) {
    // Normalize shapes to square matrices (2,3,4)
    const base = TETROMINOES[type];
    const size = base.length;
    let matrix;
    if (size === 4) {
      matrix = cloneMatrix(base);
    } else if (size === 3) {
      matrix = Array.from({ length: 3 }, (_, r) => Array.from({ length: 3 }, (_, c) => base[r][c] || 0));
    } else if (size === 2) {
      matrix = Array.from({ length: 2 }, (_, r) => Array.from({ length: 2 }, (_, c) => base[r][c] || 0));
    }
    return {
      type,
      x: type === 'I' ? 3 : 3,
      y: -2, // spawn slightly above the board
      matrix,
    };
  }

  function newBag() {
    const pieces = Object.keys(TETROMINOES);
    // Fisher-Yates shuffle
    for (let i = pieces.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
    }
    return pieces;
  }

  function ensureNextQueue() {
    while (state.nextQueue.length < 5) {
      if (state.bag.length === 0) state.bag = newBag();
      state.nextQueue.push(state.bag.pop());
    }
  }

  function spawnPiece() {
    ensureNextQueue();
    const type = state.nextQueue.shift();
    const piece = createPiece(type);
    // Center spawn for different sizes
    const size = piece.matrix.length;
    piece.x = Math.floor((COLS - size) / 2);
    piece.y = -getTopPadding(piece.matrix);
    state.piece = piece;
    state.canHold = true;
    if (!isValidPosition(piece.matrix, piece.x, piece.y)) {
      state.gameOver = true;
      state.running = false;
    }
  }

  function getTopPadding(matrix) {
    for (let y = 0; y < matrix.length; y++) {
      if (matrix[y].some(v => v)) return y;
    }
    return 0;
  }

  function isValidPosition(matrix, offX, offY) {
    const N = matrix.length;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (!matrix[y][x]) continue;
        const px = offX + x;
        const py = offY + y;
        if (px < 0 || px >= COLS || py >= ROWS) return false;
        if (py >= 0 && state.grid[py][px]) return false;
      }
    }
    return true;
  }

  function mergePiece() {
    const { matrix, x: offX, y: offY, type } = state.piece;
    const N = matrix.length;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (!matrix[y][x]) continue;
        const px = offX + x;
        const py = offY + y;
        if (py >= 0) {
          state.grid[py][px] = type; // store type for color
        }
      }
    }
  }

  function clearLines() {
    let linesCleared = 0;
    outer: for (let y = ROWS - 1; y >= 0; y--) {
      if (state.grid[y].every(v => v)) {
        // Remove this row
        state.grid.splice(y, 1);
        // Add empty row on top
        state.grid.unshift(Array(COLS).fill(0));
        linesCleared++;
        y++; // recheck the same index after shifting
      }
    }
    if (linesCleared > 0) {
      state.lines += linesCleared;
      const add = LINE_SCORES[linesCleared] * state.level;
      state.score += add;
      // Level up every 10 lines
      const newLevel = Math.floor(state.lines / 10) + 1;
      if (newLevel !== state.level) {
        state.level = newLevel;
        // speed up - reduce interval (min 80ms)
        state.dropInterval = Math.max(80, 1000 - (state.level - 1) * 80);
      }
      updateUI();
    }
  }

  function hardDrop() {
    let drop = 0;
    while (move(0, 1)) {
      drop++;
    }
    state.score += drop * 2; // bonus
    lockPiece();
  }

  function lockPiece() {
    mergePiece();
    clearLines();
    spawnPiece();
  }

  function move(dx, dy) {
    const { piece } = state;
    if (!piece) return false;
    const nx = piece.x + dx;
    const ny = piece.y + dy;
    if (isValidPosition(piece.matrix, nx, ny)) {
      piece.x = nx;
      piece.y = ny;
      return true;
    }
    return false;
  }

  function tryRotate(dir) {
    const { piece } = state;
    if (!piece) return;
    // O piece doesn't need rotation
    if (piece.matrix.length === 2) return;

    const rotate = dir === 'cw' ? rotateMatrixCW : rotateMatrixCCW;
    const rotated = rotate(piece.matrix);

    const kicks = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: -1, y: 0 },
      { x: 2, y: 0 },
      { x: -2, y: 0 },
      { x: 0, y: 1 }, // simple floor kick
    ];

    for (const k of kicks) {
      if (isValidPosition(rotated, piece.x + k.x, piece.y + k.y)) {
        piece.matrix = rotated;
        piece.x += k.x;
        piece.y += k.y;
        return;
      }
    }
  }

  function holdPiece() {
    if (!state.canHold || !state.piece) return;
    const currentType = state.piece.type;
    if (state.hold == null) {
      state.hold = currentType;
      spawnPiece();
    } else {
      const swap = state.hold;
      state.hold = currentType;
      state.piece = createPiece(swap);
      const size = state.piece.matrix.length;
      state.piece.x = Math.floor((COLS - size) / 2);
      state.piece.y = -getTopPadding(state.piece.matrix);
      if (!isValidPosition(state.piece.matrix, state.piece.x, state.piece.y)) {
        state.gameOver = true;
        state.running = false;
      }
    }
    state.canHold = false;
  }

  function softDrop() {
    if (!move(0, 1)) {
      lockPiece();
      return false;
    } else {
      state.score += 1; // soft drop bonus
      return true;
    }
  }

  // Rendering
  function drawCell(x, y, color, alpha = 1) {
    const px = x * BLOCK;
    const py = y * BLOCK;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(px, py, BLOCK, BLOCK);
    // 3D-ish shading
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(px, py, BLOCK, 4);
    ctx.fillRect(px, py, 4, BLOCK);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(px, py + BLOCK - 4, BLOCK, 4);
    ctx.fillRect(px + BLOCK - 4, py, 4, BLOCK);
    ctx.globalAlpha = 1;
  }

  function drawGrid() {
    // Background
    ctx.clearRect(0, 0, COLS * BLOCK, ROWS * BLOCK);
    ctx.fillStyle = '#0b0f14';
    ctx.fillRect(0, 0, COLS * BLOCK, ROWS * BLOCK);

    // Grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * BLOCK + 0.5, 0);
      ctx.lineTo(x * BLOCK + 0.5, ROWS * BLOCK);
      ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * BLOCK + 0.5);
      ctx.lineTo(COLS * BLOCK, y * BLOCK + 0.5);
      ctx.stroke();
    }

    // Settled blocks
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const cell = state.grid[y][x];
        if (cell) {
          drawCell(x, y, COLORS[cell]);
        }
      }
    }
  }

  function getGhostY() {
    const { piece } = state;
    if (!piece) return 0;
    let gy = piece.y;
    while (isValidPosition(piece.matrix, piece.x, gy + 1)) {
      gy++;
    }
    return gy;
  }

  function drawPiece() {
    const { piece } = state;
    if (!piece) return;

    // Ghost
    const gy = getGhostY();
    const N = piece.matrix.length;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (!piece.matrix[y][x]) continue;
        const px = piece.x + x;
        const py = gy + y;
        if (py >= 0) {
          drawCell(px, py, COLORS.G, 1);
        }
      }
    }

    // Current piece
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (!piece.matrix[y][x]) continue;
        const px = piece.x + x;
        const py = piece.y + y;
        if (py >= 0) drawCell(px, py, COLORS[piece.type]);
      }
    }
  }

  function drawMini(ctx, type) {
    const size = 4; // draw in 4x4 box for alignment
    const block = 24;
    const padding = 8;
    const width = size * block + padding * 2;
    const height = size * block + padding * 2;

    // Clear area
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#0b0f14';
    ctx.fillRect(0, 0, width, height);

    if (!type) return;

    // Prepare matrix centered inside 4x4
    let base = TETROMINOES[type];
    // Convert to square matrix
    let matrix;
    if (base.length === 2) {
      matrix = [
        [0,0,0,0],
        [0, base[0][0], base[0][1], 0],
        [0, base[1][0], base[1][1], 0],
        [0,0,0,0],
      ];
    } else if (base.length === 3) {
      matrix = [
        [0, ...base[0], 0],
        [0, ...base[1], 0],
        [0, ...base[2], 0],
        [0,0,0,0],
      ];
    } else {
      matrix = base.map(r => r.slice());
    }

    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        if (!matrix[y][x]) continue;
        const px = padding + x * block;
        const py = padding + y * block;
        // cell
        ctx.fillStyle = COLORS[type];
        ctx.fillRect(px, py, block, block);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(px, py, block, 3);
        ctx.fillRect(px, py, 3, block);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(px, py + block - 3, block, 3);
        ctx.fillRect(px + block - 3, py, 3, block);
      }
    }
  }

  function updateMiniPreviews() {
    drawMini(nextCtx, state.nextQueue[0]);
    drawMini(holdCtx, state.hold);
  }

  function updateUI() {
    scoreEl.textContent = state.score.toString();
    levelEl.textContent = state.level.toString();
    linesEl.textContent = state.lines.toString();
    updateMiniPreviews();
  }

  // Game loop
  function update(time = 0) {
    if (!state.running) {
      state.lastTime = time;
      render();
      return;
    }
    const delta = time - state.lastTime;
    state.lastTime = time;
    state.dropAccumulator += delta;

    if (state.dropAccumulator >= state.dropInterval) {
      if (!move(0, 1)) {
        lockPiece();
      }
      state.dropAccumulator = 0;
    }

    render();
    requestAnimationFrame(update);
  }

  function render() {
    drawGrid();
    drawPiece();
  }

  // Input handling
  function onKeyDown(e) {
    if (state.gameOver && e.code !== 'Enter') return;
    switch (e.code) {
      case 'ArrowLeft':
        e.preventDefault();
        move(-1, 0);
        break;
      case 'ArrowRight':
        e.preventDefault();
        move(1, 0);
        break;
      case 'ArrowDown':
        e.preventDefault();
        softDrop();
        break;
      case 'ArrowUp':
      case 'KeyX':
        e.preventDefault();
        tryRotate('cw');
        break;
      case 'KeyZ':
        e.preventDefault();
        tryRotate('ccw');
        break;
      case 'Space':
        e.preventDefault();
        hardDrop();
        break;
      case 'KeyC':
        e.preventDefault();
        holdPiece();
        break;
      case 'KeyP':
        e.preventDefault();
        togglePause();
        break;
      case 'Enter':
        e.preventDefault();
        if (!state.running) startGame();
        break;
    }
  }

  function bindMobileControls() {
    document.querySelectorAll('.control').forEach(btn => {
      const action = btn.getAttribute('data-action');
      const handler = () => {
        if (!state.running) return;
        switch (action) {
          case 'left': move(-1, 0); break;
          case 'right': move(1, 0); break;
          case 'down': softDrop(); break;
          case 'rotate-cw': tryRotate('cw'); break;
          case 'rotate-ccw': tryRotate('ccw'); break;
          case 'hard-drop': hardDrop(); break;
          case 'hold': holdPiece(); break;
        }
      };
      // Support touch and click
      btn.addEventListener('touchstart', (e) => { e.preventDefault(); handler(); }, { passive: false });
      btn.addEventListener('click', handler);
    });
  }

  function resetState() {
    state.grid = createMatrix(ROWS, COLS);
    state.piece = null;
    state.nextQueue = [];
    state.bag = [];
    state.hold = null;
    state.canHold = true;
    state.score = 0;
    state.level = 1;
    state.lines = 0;
    state.dropInterval = 1000;
    state.dropAccumulator = 0;
    state.lastTime = 0;
    state.gameOver = false;
    updateUI();
  }

  function startGame() {
    resetState();
    spawnPiece();
    state.running = true;
    state.lastTime = performance.now();
    update(state.lastTime);
  }

  function togglePause() {
    if (state.gameOver) return;
    state.running = !state.running;
    if (state.running) {
      state.lastTime = performance.now();
      requestAnimationFrame(update);
    }
  }

  function resetGame() {
    state.running = false;
    startGame();
  }

  // Wire up buttons
  startBtn.addEventListener('click', () => {
    if (!state.running) startGame();
  });
  pauseBtn.addEventListener('click', togglePause);
  resetBtn.addEventListener('click', resetGame);

  // Keyboard
  window.addEventListener('keydown', onKeyDown);

  // Initial setup
  setupBoardCanvas();
  setupMiniCanvas(nextCanvas, nextCtx);
  setupMiniCanvas(holdCanvas, holdCtx);
  bindMobileControls();
  render();
})();

/**
 * Neon Tic Tac Toe — game engine, AI, animations, persistence
 */

(function () {
  "use strict";

  const PLAYERS = { X: "X", O: "O" };
  const EMPTY = "";
  const BOARD_SIZE = 9;
  const STORAGE_KEY = "neonxo-ttt-v1";

  const WIN_LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
  ];

  const dom = {
    loader: document.getElementById("loader"),
    page: document.querySelector(".page"),
    board: document.getElementById("board"),
    boardWrap: document.querySelector(".board-wrap"),
    winLine: document.getElementById("win-line"),
    winLineStroke: document.getElementById("win-line-stroke"),
    turnPlayer: document.getElementById("turn-player"),
    turnIcon: document.getElementById("turn-icon"),
    turnLabel: document.getElementById("turn-label"),
    turnIndicator: document.getElementById("turn-indicator"),
    gameSubtitle: document.getElementById("game-subtitle"),
    scoreX: document.getElementById("score-x"),
    scoreO: document.getElementById("score-o"),
    drawCount: document.getElementById("draw-count"),
    scoreXWrap: document.getElementById("score-x-wrap"),
    scoreOWrap: document.getElementById("score-o-wrap"),
    labelX: document.getElementById("label-x"),
    labelO: document.getElementById("label-o"),
    statRound: document.getElementById("stat-round"),
    statMoves: document.getElementById("stat-moves"),
    statStreak: document.getElementById("stat-streak"),
    streakChip: document.getElementById("streak-chip"),
    aiThinking: document.getElementById("ai-thinking"),
    resultModal: document.getElementById("result-modal"),
    modalTitle: document.getElementById("modal-title"),
    modalMessage: document.getElementById("modal-message"),
    modalIcon: document.getElementById("modal-icon"),
    modalStats: document.getElementById("modal-stats"),
    confirmModal: document.getElementById("confirm-modal"),
    toastRoot: document.getElementById("toast-root"),
    btnRestart: document.getElementById("btn-restart"),
    btnResetScores: document.getElementById("btn-reset-scores"),
    btnPlayAgain: document.getElementById("btn-play-again"),
    btnConfirmYes: document.getElementById("btn-confirm-yes"),
    btnConfirmNo: document.getElementById("btn-confirm-no"),
    btnSound: document.getElementById("btn-sound"),
    btnUndo: document.getElementById("btn-undo"),
    btnSwap: document.getElementById("btn-swap"),
    modeTwo: document.getElementById("mode-two"),
    modeCpu: document.getElementById("mode-cpu"),
  };

  const state = {
    board: Array(BOARD_SIZE).fill(EMPTY),
    currentPlayer: PLAYERS.X,
    gameOver: false,
    locked: false,
    winningLine: null,
    moveCount: 0,
    round: 1,
    streak: { player: null, count: 0 },
    scores: { X: 0, O: 0, draws: 0 },
    mode: "twoPlayer",
    humanPlayer: PLAYERS.X,
    soundEnabled: true,
    history: [],
    startPlayer: PLAYERS.X,
  };

  // --- Persistence ---
  const Storage = {
    load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const data = JSON.parse(raw);
        if (data.scores) state.scores = { ...state.scores, ...data.scores };
        if (typeof data.soundEnabled === "boolean") state.soundEnabled = data.soundEnabled;
        if (data.mode === "twoPlayer" || data.mode === "vsCpu") state.mode = data.mode;
        if (data.round) state.round = data.round;
      } catch (_) { /* ignore */ }
    },
    save() {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            scores: state.scores,
            soundEnabled: state.soundEnabled,
            mode: state.mode,
            round: state.round,
          })
        );
      } catch (_) { /* ignore */ }
    },
  };

  // --- Sound ---
  const Sound = {
    ctx: null,
    init() {
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    },
    play(freq, duration = 0.08, type = "sine", volume = 0.08) {
      if (!state.soundEnabled) return;
      try {
        this.init();
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        gain.gain.value = volume;
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
        osc.stop(this.ctx.currentTime + duration);
      } catch (_) { /* noop */ }
    },
    click() { this.play(520, 0.06); },
    placeX() { this.play(440, 0.1, "triangle"); },
    placeO() { this.play(330, 0.1, "triangle"); },
    win() {
      [523, 659, 784, 988].forEach((f, i) => setTimeout(() => this.play(f, 0.15, "sine", 0.1), i * 100));
    },
    draw() { this.play(220, 0.2, "sawtooth", 0.05); },
    reset() { this.play(280, 0.05); },
    invalid() { this.play(150, 0.12, "square", 0.06); },
    undo() { this.play(360, 0.06); },
  };

  // --- Toast ---
  function toast(message, type = "info") {
    const el = document.createElement("div");
    el.className = `toast toast--${type}`;
    el.textContent = message;
    dom.toastRoot.appendChild(el);
    requestAnimationFrame(() => el.classList.add("toast--show"));
    setTimeout(() => {
      el.classList.remove("toast--show");
      setTimeout(() => el.remove(), 400);
    }, 2800);
  }

  // --- AI (minimax) ---
  const AI = {
    getBestMove(board, aiPlayer) {
      const human = aiPlayer === PLAYERS.X ? PLAYERS.O : PLAYERS.X;
      let best = -Infinity;
      let move = -1;
      for (let i = 0; i < BOARD_SIZE; i++) {
        if (board[i] !== EMPTY) continue;
        board[i] = aiPlayer;
        const score = this.minimax(board, 0, false, aiPlayer, human);
        board[i] = EMPTY;
        if (score > best) {
          best = score;
          move = i;
        }
      }
      return move;
    },

    minimax(board, depth, isMax, ai, human) {
      const w = checkWinnerBoard(board);
      if (w === ai) return 10 - depth;
      if (w === human) return depth - 10;
      if (board.every((c) => c !== EMPTY)) return 0;

      if (isMax) {
        let best = -Infinity;
        for (let i = 0; i < BOARD_SIZE; i++) {
          if (board[i] !== EMPTY) continue;
          board[i] = ai;
          best = Math.max(best, this.minimax(board, depth + 1, false, ai, human));
          board[i] = EMPTY;
        }
        return best;
      }
      let best = Infinity;
      for (let i = 0; i < BOARD_SIZE; i++) {
        if (board[i] !== EMPTY) continue;
        board[i] = human;
        best = Math.min(best, this.minimax(board, depth + 1, true, ai, human));
        board[i] = EMPTY;
      }
      return best;
    },

    pickMove() {
      const ai = PLAYERS.O;
      const board = [...state.board];
      const empties = board.map((c, i) => (c === EMPTY ? i : -1)).filter((i) => i >= 0);
      if (empties.length === 0) return -1;
      if (Math.random() < 0.15 && empties.length > 2) {
        return empties[Math.floor(Math.random() * empties.length)];
      }
      return this.getBestMove(board, ai);
    },
  };

  function checkWinnerBoard(board) {
    for (const [a, b, c] of WIN_LINES) {
      if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
    }
    return null;
  }

  // --- Board UI ---
  function buildBoard() {
    dom.board.innerHTML = "";
    for (let i = 0; i < BOARD_SIZE; i++) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "cell";
      cell.dataset.index = String(i);
      cell.style.animationDelay = `${i * 0.05}s`;
      cell.setAttribute("role", "gridcell");
      cell.setAttribute("aria-label", `Cell ${i + 1}, empty`);
      cell.addEventListener("click", onCellClick);
      const ripple = document.createElement("span");
      ripple.className = "cell__ripple";
      cell.appendChild(ripple);
      const mark = document.createElement("span");
      mark.className = "cell__mark";
      cell.appendChild(mark);
      dom.board.appendChild(cell);
    }
  }

  function getCells() {
    return dom.board.querySelectorAll(".cell");
  }

  function rippleAt(cell, e) {
    const ripple = cell.querySelector(".cell__ripple");
    if (!ripple) return;
    const rect = cell.getBoundingClientRect();
    const x = (e?.clientX ?? rect.left + rect.width / 2) - rect.left;
    const y = (e?.clientY ?? rect.top + rect.height / 2) - rect.top;
    ripple.style.left = `${x}px`;
    ripple.style.top = `${y}px`;
    ripple.classList.remove("cell__ripple--active");
    void ripple.offsetWidth;
    ripple.classList.add("cell__ripple--active");
  }

  function updateCellUI(index, animate = false) {
    const cell = getCells()[index];
    const value = state.board[index];
    const mark = cell.querySelector(".cell__mark");
    mark.textContent = value === PLAYERS.X ? "✕" : value === PLAYERS.O ? "○" : "";
    cell.classList.remove("cell--x", "cell--o", "cell--win", "cell--draw", "cell--pop", "cell--shake");
    cell.disabled = state.gameOver || state.locked || value !== EMPTY;

    if (value === PLAYERS.X) {
      cell.classList.add("cell--x");
      cell.setAttribute("aria-label", `Cell ${index + 1}, X`);
    } else if (value === PLAYERS.O) {
      cell.classList.add("cell--o");
      cell.setAttribute("aria-label", `Cell ${index + 1}, O`);
    } else {
      cell.setAttribute("aria-label", `Cell ${index + 1}, empty`);
    }

    if (animate) {
      cell.classList.add("cell--pop");
      cell.addEventListener("animationend", () => cell.classList.remove("cell--pop"), { once: true });
    }
  }

  function shakeCell(index) {
    const cell = getCells()[index];
    cell.classList.add("cell--shake");
    Sound.invalid();
    cell.addEventListener("animationend", () => cell.classList.remove("cell--shake"), { once: true });
  }

  function highlightWinningCells() {
    if (!state.winningLine) return;
    getCells().forEach((cell, i) => {
      if (state.winningLine.includes(i)) cell.classList.add("cell--win");
    });
    drawWinLine(state.winningLine);
  }

  function highlightDrawCells() {
    getCells().forEach((cell) => cell.classList.add("cell--draw"));
  }

  function drawWinLine(indices) {
    const cells = getCells();
    const boardRect = dom.board.getBoundingClientRect();
    const r1 = cells[indices[0]].getBoundingClientRect();
    const r2 = cells[indices[2]].getBoundingClientRect();
    const x1 = r1.left + r1.width / 2 - boardRect.left;
    const y1 = r1.top + r1.height / 2 - boardRect.top;
    const x2 = r2.left + r2.width / 2 - boardRect.left;
    const y2 = r2.top + r2.height / 2 - boardRect.top;

    dom.winLine.setAttribute("viewBox", `0 0 ${boardRect.width} ${boardRect.height}`);
    dom.winLineStroke.setAttribute("x1", x1);
    dom.winLineStroke.setAttribute("y1", y1);
    dom.winLineStroke.setAttribute("x2", x2);
    dom.winLineStroke.setAttribute("y2", y2);
    dom.winLine.classList.add("win-line--visible");
  }

  function clearWinLine() {
    dom.winLine.classList.remove("win-line--visible");
  }

  function updateTurnUI(animate = false) {
    const p = state.currentPlayer;
    const isCpuTurn = state.mode === "vsCpu" && p === PLAYERS.O;
    dom.turnPlayer.textContent = isCpuTurn ? "CPU" : p;
    dom.turnIcon.textContent = p === PLAYERS.X ? "✕" : "○";
    dom.turnLabel.textContent = isCpuTurn ? "" : state.mode === "vsCpu" && p === PLAYERS.X ? "Your" : "Player";
    dom.turnIndicator.classList.toggle("turn-indicator--x", p === PLAYERS.X);
    dom.turnIndicator.classList.toggle("turn-indicator--o", p === PLAYERS.O);
    dom.scoreXWrap.classList.toggle("scoreboard__player--active", p === PLAYERS.X && !state.gameOver);
    dom.scoreOWrap.classList.toggle("scoreboard__player--active", p === PLAYERS.O && !state.gameOver);

    if (animate) {
      dom.turnIndicator.classList.add("turn-indicator--flip");
      dom.turnIndicator.addEventListener(
        "animationend",
        () => dom.turnIndicator.classList.remove("turn-indicator--flip"),
        { once: true }
      );
    }
  }

  function bumpScore(el) {
    el.classList.add("scoreboard__score--bump");
    el.addEventListener("animationend", () => el.classList.remove("scoreboard__score--bump"), { once: true });
  }

  function updateScoresUI(winner) {
    dom.scoreX.textContent = String(state.scores.X);
    dom.scoreO.textContent = String(state.scores.O);
    dom.drawCount.textContent = String(state.scores.draws);
    if (winner === PLAYERS.X) bumpScore(dom.scoreX);
    if (winner === PLAYERS.O) bumpScore(dom.scoreO);
    Storage.save();
  }

  function updateStatsUI() {
    dom.statRound.textContent = String(state.round);
    dom.statMoves.textContent = String(state.moveCount);
    if (state.streak.count >= 2) {
      dom.streakChip.hidden = false;
      dom.statStreak.textContent = `${state.streak.player} ×${state.streak.count}`;
    } else {
      dom.streakChip.hidden = true;
    }
  }

  function updateModeUI() {
    const cpu = state.mode === "vsCpu";
    dom.modeTwo.classList.toggle("mode-switch__btn--active", !cpu);
    dom.modeCpu.classList.toggle("mode-switch__btn--active", cpu);
    dom.labelX.textContent = cpu ? "You (X)" : "Player X";
    dom.labelO.textContent = cpu ? "CPU (O)" : "Player O";
    dom.gameSubtitle.textContent = cpu
      ? "You play as X · Smart CPU opponent"
      : "Two-player · Player X vs Player O";
    dom.btnSwap.disabled = cpu && state.moveCount > 0;
  }

  function updateUndoButton() {
    const canUndo =
      state.history.length > 0 &&
      !state.gameOver &&
      !state.locked &&
      (state.mode === "twoPlayer" ||
        (state.mode === "vsCpu" && state.history.length >= 2));
    dom.btnUndo.disabled = !canUndo;
  }

  // --- Game logic ---
  function checkWinner() {
    for (const line of WIN_LINES) {
      const [a, b, c] = line;
      if (state.board[a] && state.board[a] === state.board[b] && state.board[a] === state.board[c]) {
        return { winner: state.board[a], line };
      }
    }
    return null;
  }

  function isDraw() {
    return state.board.every((c) => c !== EMPTY);
  }

  function pushHistory() {
    state.history.push({
      board: [...state.board],
      currentPlayer: state.currentPlayer,
      moveCount: state.moveCount,
    });
    if (state.history.length > 20) state.history.shift();
    updateUndoButton();
  }

  function makeMove(index, fromAI = false) {
    if (state.gameOver || state.locked || state.board[index] !== EMPTY) return false;

    if (!fromAI) pushHistory();

    state.board[index] = state.currentPlayer;
    state.moveCount++;
    dom.statMoves.textContent = String(state.moveCount);

    if (state.currentPlayer === PLAYERS.X) Sound.placeX();
    else Sound.placeO();

    updateCellUI(index, true);

    const win = checkWinner();
    if (win) {
      endGame({ type: "win", winner: win.winner, line: win.line });
      return true;
    }
    if (isDraw()) {
      endGame({ type: "draw" });
      return true;
    }

    switchPlayer(true);
    scheduleAiMove();
    return true;
  }

  function switchPlayer(animate) {
    state.currentPlayer = state.currentPlayer === PLAYERS.X ? PLAYERS.O : PLAYERS.X;
    updateTurnUI(animate);
  }

  function scheduleAiMove() {
    if (state.mode !== "vsCpu" || state.gameOver || state.currentPlayer !== PLAYERS.O) return;

    state.locked = true;
    dom.aiThinking.hidden = false;
    dom.board.classList.add("board--thinking");

    const delay = 400 + Math.random() * 350;
    setTimeout(() => {
      if (state.gameOver) {
        finishAiTurn();
        return;
      }
      const move = AI.pickMove();
      if (move >= 0) {
        pushHistory();
        state.board[move] = PLAYERS.O;
        state.moveCount++;
        dom.statMoves.textContent = String(state.moveCount);
        Sound.placeO();
        updateCellUI(move, true);

        const win = checkWinner();
        if (win) {
          finishAiTurn();
          endGame({ type: "win", winner: win.winner, line: win.line });
          return;
        }
        if (isDraw()) {
          finishAiTurn();
          endGame({ type: "draw" });
          return;
        }
        switchPlayer(true);
      }
      finishAiTurn();
    }, delay);
  }

  function finishAiTurn() {
    state.locked = false;
    dom.aiThinking.hidden = true;
    dom.board.classList.remove("board--thinking");
    updateUndoButton();
  }

  function updateStreak(winner) {
    if (winner) {
      if (state.streak.player === winner) state.streak.count++;
      else {
        state.streak.player = winner;
        state.streak.count = 1;
      }
    } else {
      state.streak = { player: null, count: 0 };
    }
    updateStatsUI();
  }

  function endGame(result) {
    state.gameOver = true;
    state.locked = false;
    dom.aiThinking.hidden = true;
    dom.board.classList.remove("board--thinking");
    getCells().forEach((c) => (c.disabled = true));
    dom.scoreXWrap.classList.remove("scoreboard__player--active");
    dom.scoreOWrap.classList.remove("scoreboard__player--active");
    updateUndoButton();

    if (result.type === "win") {
      state.winningLine = result.line;
      highlightWinningCells();
      state.scores[result.winner]++;
      updateStreak(result.winner);
      updateScoresUI(result.winner);
      dom.board.classList.add("board--victory");
      if (window.Confetti) Confetti.burst(result.winner === PLAYERS.X ? 140 : 120);
      setTimeout(() => showResultModal("win", result.winner), 700);
    } else {
      highlightDrawCells();
      state.scores.draws++;
      updateStreak(null);
      updateScoresUI();
      setTimeout(() => showResultModal("draw"), 500);
    }
    Storage.save();
  }

  function onCellClick(e) {
    if (state.soundEnabled) Sound.init();
    const index = Number(e.currentTarget.dataset.index);

    if (state.gameOver || state.locked) return;
    if (state.mode === "vsCpu" && state.currentPlayer === PLAYERS.O) {
      shakeCell(index);
      toast("Wait for CPU's turn", "warn");
      return;
    }
    if (state.board[index] !== EMPTY) {
      shakeCell(index);
      return;
    }

    Sound.click();
    rippleAt(e.currentTarget, e);
    makeMove(index);
  }

  // --- Modals ---
  function lockBody(lock) {
    document.body.classList.toggle("body--modal-open", lock);
  }

  function openModal(modalEl) {
    modalEl.hidden = false;
    lockBody(true);
    requestAnimationFrame(() => modalEl.classList.add("modal--visible"));
  }

  function closeModal(modalEl) {
    modalEl.classList.remove("modal--visible");
    lockBody(false);
    setTimeout(() => { modalEl.hidden = true; }, 300);
  }

  function showResultModal(type, winner) {
    if (type === "win") {
      dom.modalIcon.textContent = "🏆";
      dom.modalIcon.className = "modal__icon modal__icon--win";
      const label = state.mode === "vsCpu" && winner === PLAYERS.X ? "You Win!" : `Player ${winner} Wins!`;
      dom.modalTitle.textContent = label;
      dom.modalMessage.textContent =
        state.mode === "vsCpu" && winner === PLAYERS.O
          ? "CPU wins this round. Try again!"
          : `Victory in ${state.moveCount} moves.`;
      dom.modalStats.innerHTML = `<span>Round ${state.round}</span> · <span>${state.moveCount} moves</span>`;
      Sound.win();
    } else {
      dom.modalIcon.textContent = "🤝";
      dom.modalIcon.className = "modal__icon modal__icon--draw";
      dom.modalTitle.textContent = "It's a Draw!";
      dom.modalMessage.textContent = "Board full — no winner this round.";
      dom.modalStats.innerHTML = `<span>Round ${state.round}</span>`;
      Sound.draw();
    }
    openModal(dom.resultModal);
  }

  function resetBoard(animate = true) {
    state.board = Array(BOARD_SIZE).fill(EMPTY);
    state.currentPlayer = state.startPlayer;
    state.gameOver = false;
    state.locked = false;
    state.winningLine = null;
    state.moveCount = 0;
    state.history = [];
    clearWinLine();

    dom.aiThinking.hidden = true;
    dom.board.classList.remove("board--thinking", "board--victory");

    if (animate) {
      dom.board.classList.add("board--reset");
      setTimeout(() => dom.board.classList.remove("board--reset"), 550);
    }

    getCells().forEach((cell, i) => {
      const mark = cell.querySelector(".cell__mark");
      if (mark) mark.textContent = "";
      cell.className = "cell";
      cell.style.animationDelay = `${i * 0.04}s`;
      cell.disabled = false;
      cell.setAttribute("aria-label", `Cell ${i + 1}, empty`);
    });

    updateTurnUI();
    updateStatsUI();
    updateUndoButton();
    Sound.reset();

    if (state.mode === "vsCpu" && state.startPlayer === PLAYERS.O) {
      scheduleAiMove();
    }
  }

  function newGame(skipConfirm = false) {
    if (!skipConfirm && state.moveCount > 0 && !state.gameOver) {
      openModal(dom.confirmModal);
      return;
    }
    closeModal(dom.confirmModal);
    closeModal(dom.resultModal);
    if (state.gameOver) state.round++;
    resetBoard(true);
    dom.statRound.textContent = String(state.round);
    Storage.save();
  }

  function undoMove() {
    if (dom.btnUndo.disabled) return;

    const steps = state.mode === "vsCpu" ? 2 : 1;
    for (let s = 0; s < steps && state.history.length; s++) {
      const prev = state.history.pop();
      state.board = [...prev.board];
      state.currentPlayer = prev.currentPlayer;
      state.moveCount = prev.moveCount;
    }

    state.gameOver = false;
    clearWinLine();
    dom.board.classList.remove("board--victory");

    getCells().forEach((cell, i) => updateCellUI(i));
    updateTurnUI(true);
    updateStatsUI();
    updateUndoButton();
    Sound.undo();
    toast("Move undone", "info");
  }

  function swapStartPlayer() {
    if (state.moveCount > 0 && !state.gameOver) {
      toast("Start a new game first", "warn");
      return;
    }
    state.startPlayer = state.startPlayer === PLAYERS.X ? PLAYERS.O : PLAYERS.X;
    state.currentPlayer = state.startPlayer;
    updateTurnUI(true);
    toast(`Player ${state.startPlayer} starts first`, "info");
    if (state.mode === "vsCpu") resetBoard(false);
  }

  function setMode(mode) {
    if (state.mode === mode) return;
    if (state.moveCount > 0) {
      toast("Finish or restart the current game", "warn");
      return;
    }
    state.mode = mode;
    updateModeUI();
    resetBoard(false);
    Storage.save();
    toast(mode === "vsCpu" ? "CPU mode enabled" : "2-player mode", "success");
  }

  // --- Keyboard ---
  function bindKeyboard() {
    document.addEventListener("keydown", (e) => {
      if (e.target.matches("input, textarea")) return;

      if (e.key === "Escape") {
        closeModal(dom.resultModal);
        closeModal(dom.confirmModal);
        return;
      }
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        newGame(state.gameOver);
        return;
      }
      if (e.key === "u" || e.key === "U") {
        e.preventDefault();
        undoMove();
        return;
      }
      if (e.key === "m" || e.key === "M") {
        toggleSound();
        return;
      }

      const num = parseInt(e.key, 10);
      if (num >= 1 && num <= 9) {
        const index = num - 1;
        const cell = getCells()[index];
        if (cell) cell.click();
      }
    });
  }

  function toggleSound() {
    state.soundEnabled = !state.soundEnabled;
    dom.btnSound.setAttribute("aria-pressed", String(state.soundEnabled));
    dom.btnSound.querySelector(".icon").textContent = state.soundEnabled ? "🔊" : "🔇";
    Storage.save();
    toast(state.soundEnabled ? "Sound on" : "Sound off", "info");
  }

  function bindEvents() {
    dom.btnRestart.addEventListener("click", () => newGame(false));
    dom.btnPlayAgain.addEventListener("click", () => newGame(true));
    dom.btnConfirmYes.addEventListener("click", () => newGame(true));
    dom.btnConfirmNo.addEventListener("click", () => closeModal(dom.confirmModal));
    dom.btnUndo.addEventListener("click", undoMove);
    dom.btnSwap.addEventListener("click", swapStartPlayer);

    dom.btnResetScores.addEventListener("click", () => {
      state.scores = { X: 0, O: 0, draws: 0 };
      state.streak = { player: null, count: 0 };
      state.round = 1;
      updateScoresUI();
      updateStatsUI();
      dom.scoreXWrap.classList.add("scoreboard__player--pulse");
      dom.scoreOWrap.classList.add("scoreboard__player--pulse");
      setTimeout(() => {
        dom.scoreXWrap.classList.remove("scoreboard__player--pulse");
        dom.scoreOWrap.classList.remove("scoreboard__player--pulse");
      }, 600);
      Storage.save();
      toast("Scores reset", "info");
      Sound.reset();
    });

    dom.btnSound.addEventListener("click", () => {
      if (state.soundEnabled) Sound.init();
      toggleSound();
    });

    dom.modeTwo.addEventListener("click", () => setMode("twoPlayer"));
    dom.modeCpu.addEventListener("click", () => setMode("vsCpu"));

    dom.resultModal.querySelector(".modal__backdrop").addEventListener("click", () => {
      closeModal(dom.resultModal);
      if (state.gameOver) newGame(true);
    });

    dom.confirmModal.querySelector(".modal__backdrop").addEventListener("click", () => {
      closeModal(dom.confirmModal);
    });

    window.addEventListener("resize", () => {
      if (state.winningLine) drawWinLine(state.winningLine);
    });
  }

  function hideLoader() {
    dom.loader.classList.add("loader--hide");
    dom.page.classList.add("page--visible");
    setTimeout(() => {
      dom.loader.setAttribute("aria-hidden", "true");
      dom.loader.style.display = "none";
    }, 800);
  }

  function init() {
    Storage.load();
    buildBoard();
    updateModeUI();
    updateTurnUI();
    updateScoresUI();
    updateStatsUI();
    dom.statRound.textContent = String(state.round);
    dom.btnSound.setAttribute("aria-pressed", String(state.soundEnabled));
    dom.btnSound.querySelector(".icon").textContent = state.soundEnabled ? "🔊" : "🔇";
    bindEvents();
    bindKeyboard();

    window.addEventListener("load", () => setTimeout(hideLoader, 1100));
  }

  init();
})();

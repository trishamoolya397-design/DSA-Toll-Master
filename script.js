"use strict";

/**
 * TOLL MASTER – The Smart Toll Puzzle
 * Educational DSA Game: Queue (FIFO) + Stack (Undo) + Greedy
 */

// ==================== 1. REAL QUEUE & STACK DATA STRUCTURES ====================
class VehicleQueue {
  constructor(initialItems = []) {
    this._items = initialItems.map((v) => ({ ...v }));
  }

  enqueue(vehicle) {
    this._items.push({ ...vehicle });
  }

  dequeue() {
    if (this.isEmpty()) return null;
    return this._items.shift();
  }

  peek() {
    return this._items.length > 0 ? this._items[0] : null;
  }

  peekAt(index) {
    return index >= 0 && index < this._items.length ? this._items[index] : null;
  }

  removeById(id) {
    const idx = this._items.findIndex((v) => v.id === id);
    if (idx === -1) return null;
    const [removed] = this._items.splice(idx, 1);
    return removed;
  }

  isEmpty() {
    return this._items.length === 0;
  }

  size() {
    return this._items.length;
  }

  toArray() {
    return this._items.map((v) => ({ ...v }));
  }

  replaceAll(items) {
    this._items = items.map((v) => ({ ...v }));
  }
}

class UndoStack {
  constructor() {
    this._items = [];
  }

  push(snapshot) {
    this._items.push(snapshot);
  }

  pop() {
    if (this.isEmpty()) return null;
    return this._items.pop();
  }

  peek() {
    if (this.isEmpty()) return null;
    return this._items[this._items.length - 1];
  }

  isEmpty() {
    return this._items.length === 0;
  }

  size() {
    return this._items.length;
  }

  toArray() {
    return [...this._items];
  }

  clear() {
    this._items = [];
  }
}

// ==================== 2. TRAFFIC PRESETS & LEVEL METADATA ====================
const TRAFFIC_PRESETS = {
  classic: {
    label: "Classic PDF (6 vehicles)",
    vehicles: [
      { id: "S#1", type: "S" },
      { id: "L#2", type: "L" },
      { id: "S#3", type: "S" },
      { id: "L#4", type: "L" },
      { id: "S#5", type: "S" },
      { id: "S#6", type: "S" },
    ],
  },
  rush: {
    label: "Rush Hour (8 vehicles)",
    vehicles: [
      { id: "S#1", type: "S" },
      { id: "L#2", type: "L" },
      { id: "L#3", type: "L" },
      { id: "S#4", type: "S" },
      { id: "S#5", type: "S" },
      { id: "L#6", type: "L" },
      { id: "S#7", type: "S" },
      { id: "S#8", type: "S" },
    ],
  },
};

const LEVEL_CONFIG = {
  1: {
    title: "LEVEL 1: BASIC (Free Selection)",
    short: "L1",
    strictFIFO: false,
    waitingLimit: Infinity,
  },
  2: {
    title: "LEVEL 2: STRATEGY (Greedy Goal)",
    short: "L2",
    strictFIFO: false,
    waitingLimit: Infinity,
  },
  3: {
    title: "LEVEL 3: ADVANCED (Strict FIFO + Waiting Max 2)",
    short: "L3",
    strictFIFO: true,
    waitingLimit: 2,
  },
};

const GATE_CAPACITY = 2;

function createInitialVehicles(presetKey) {
  const list = TRAFFIC_PRESETS[presetKey].vehicles;
  return list.map((item) => ({
    id: item.id,
    type: item.type,
    units: item.type === "S" ? 1 : 2,
    remainingPasses: item.type === "S" ? 1 : 2,
    status: "queue",
  }));
}

/**
 * Free-selection minimum rounds: ceil(S / 2) + 2L
 */
function computeFreeSelectionMinRounds(vehicles) {
  let sCount = 0;
  let lCount = 0;
  for (const v of vehicles) {
    if (v.type === "S") sCount++;
    else lCount++;
  }
  return Math.ceil(sCount / 2) + 2 * lCount;
}

/**
 * Exact BFS shortest-path minimum rounds under Level 3 Strict FIFO + waiting area capacity.
 */
function computeOptimalFIFORounds(vehicles, waitingLimit) {
  const n = vehicles.length;
  const startKey = `0,${0}`;
  const visited = new Set([startKey]);
  const bfsQueue = [{ qIdx: 0, wCount: 0, rounds: 0 }];

  while (bfsQueue.length > 0) {
    const { qIdx, wCount, rounds } = bfsQueue.shift();
    if (qIdx === n && wCount === 0) {
      return rounds;
    }

    const nextStates = [];

    // Option 1: Clear a waiting long vehicle (Pass 2)
    if (wCount > 0) {
      nextStates.push({ qIdx, wCount: wCount - 1 });
    }

    // Option 2: Process front of queue
    if (qIdx < n) {
      const front = vehicles[qIdx];
      if (front.type === "S") {
        // 1 small vehicle
        nextStates.push({ qIdx: qIdx + 1, wCount });
        // 2 adjacent small vehicles at front
        if (qIdx + 1 < n && vehicles[qIdx + 1].type === "S") {
          nextStates.push({ qIdx: qIdx + 2, wCount });
        }
      } else if (front.type === "L" && wCount < waitingLimit) {
        // 1 long vehicle (Pass 1 -> waiting area)
        nextStates.push({ qIdx: qIdx + 1, wCount: wCount + 1 });
      }
    }

    for (const st of nextStates) {
      const key = `${st.qIdx},${st.wCount}`;
      if (!visited.has(key)) {
        visited.add(key);
        bfsQueue.push({ qIdx: st.qIdx, wCount: st.wCount, rounds: rounds + 1 });
      }
    }
  }
  return Infinity;
}

// ==================== 3. APPLICATION STATE ====================
const state = {
  level: 1,
  presetKey: "classic",
  queue: new VehicleQueue(),
  waitingArea: [],
  exited: [],
  undoStack: new UndoStack(),
  selectedIds: [],
  round: 1,
  bestRounds: 6,
  totalVehicles: 6,
  isAnimating: false,
  won: false,
  lastStackAction: "idle", // "idle" | "push" | "pop"
  feedback: { type: "info", text: 'Select vehicle(s) up to 2 units and click GO!' },
};

// ==================== 4. DOM REFERENCES ====================
const dom = {
  homeScreen: document.getElementById("home-screen"),
  gameScreen: document.getElementById("game-screen"),
  levelCards: document.querySelectorAll(".level-card"),
  playGameBtn: document.getElementById("play-game-btn"),
  homeHowtoBtn: document.getElementById("home-howto-btn"),
  gameHowtoBtn: document.getElementById("game-howto-btn"),
  howtoModal: document.getElementById("howto-modal"),
  closeHowtoBtn: document.getElementById("close-howto-btn"),
  howtoStartBtn: document.getElementById("howto-start-btn"),

  homeBtn: document.getElementById("home-btn"),
  levelSelect: document.getElementById("level-select"),
  presetSelect: document.getElementById("preset-select"),

  levelModeBanner: document.getElementById("level-mode-banner"),
  waitingCapBadge: document.getElementById("waiting-cap-badge"),
  waitingAreaList: document.getElementById("waiting-area-list"),
  fifoHintTag: document.getElementById("fifo-hint-tag"),
  queueList: document.getElementById("queue-list"),
  gateArm: document.getElementById("gate-arm"),
  passingStage: document.getElementById("passing-stage"),
  exitList: document.getElementById("exit-list"),
  feedbackBar: document.getElementById("feedback-bar"),
  vehicleRoster: document.getElementById("vehicle-roster"),

  roundPill: document.getElementById("round-pill"),
  gateUnitsBadge: document.getElementById("gate-units-badge"),
  gatePreviewSlots: document.getElementById("gate-preview-slots"),
  gateRuleNote: document.getElementById("gate-rule-note"),
  infoLevel: document.getElementById("info-level"),
  infoRemaining: document.getElementById("info-remaining"),
  infoCompleted: document.getElementById("info-completed"),
  infoBest: document.getElementById("info-best"),

  stackPushPill: document.getElementById("stack-push-pill"),
  stackPopPill: document.getElementById("stack-pop-pill"),
  undoStackList: document.getElementById("undo-stack-list"),

  goBtn: document.getElementById("go-btn"),
  undoBtn: document.getElementById("undo-btn"),
  resetBtn: document.getElementById("reset-btn"),
  clearSelBtn: document.getElementById("clear-sel-btn"),

  winModal: document.getElementById("win-modal"),
  closeWinBtn: document.getElementById("close-win-btn"),
  winRatingBadge: document.getElementById("win-rating-badge"),
  winFeedbackText: document.getElementById("win-feedback-text"),
  winRounds: document.getElementById("win-rounds"),
  winBest: document.getElementById("win-best"),
  winDiff: document.getElementById("win-diff"),
  winCleared: document.getElementById("win-cleared"),
  winPlayAgainBtn: document.getElementById("win-play-again-btn"),
  winHomeBtn: document.getElementById("win-home-btn"),
};

let stackPillTimer = null;

// ==================== 5. SVG ILLUSTRATIONS ====================
function getSmallCarSVG() {
  return `
    <svg viewBox="0 0 76 40" width="58" height="30" aria-hidden="true">
      <rect x="6" y="16" width="64" height="15" rx="6" fill="#3b82f6" stroke="#1e293b" stroke-width="2.3"/>
      <path d="M17 16 L24 5 L52 5 L59 16 Z" fill="#60a5fa" stroke="#1e293b" stroke-width="2.3"/>
      <rect x="26" y="8" width="10" height="6" rx="1.5" fill="#e0f2fe"/>
      <rect x="40" y="8" width="10" height="6" rx="1.5" fill="#e0f2fe"/>
      <circle cx="21" cy="32" r="6" fill="#1e293b"/>
      <circle cx="21" cy="32" r="2.6" fill="#cbd5e1"/>
      <circle cx="55" cy="32" r="6" fill="#1e293b"/>
      <circle cx="55" cy="32" r="2.6" fill="#cbd5e1"/>
    </svg>
  `;
}

function getLongBusSVG() {
  return `
    <svg viewBox="0 0 116 40" width="88" height="30" aria-hidden="true">
      <rect x="4" y="5" width="108" height="25" rx="6" fill="#facc15" stroke="#1e293b" stroke-width="2.3"/>
      <rect x="11" y="10" width="15" height="9" rx="1.5" fill="#e0f2fe" stroke="#1e293b" stroke-width="1.3"/>
      <rect x="30" y="10" width="15" height="9" rx="1.5" fill="#e0f2fe" stroke="#1e293b" stroke-width="1.3"/>
      <rect x="49" y="10" width="15" height="9" rx="1.5" fill="#e0f2fe" stroke="#1e293b" stroke-width="1.3"/>
      <rect x="68" y="10" width="15" height="9" rx="1.5" fill="#e0f2fe" stroke="#1e293b" stroke-width="1.3"/>
      <rect x="88" y="10" width="16" height="11" rx="1.5" fill="#bae6fd" stroke="#1e293b" stroke-width="1.3"/>
      <circle cx="26" cy="32" r="6" fill="#1e293b"/>
      <circle cx="26" cy="32" r="2.6" fill="#cbd5e1"/>
      <circle cx="88" cy="32" r="6" fill="#1e293b"/>
      <circle cx="88" cy="32" r="2.6" fill="#cbd5e1"/>
    </svg>
  `;
}

// ==================== 6. VEHICLE LOOKUP & VALIDATION ====================
function findVehicle(id) {
  const inQueue = state.queue.toArray().find((v) => v.id === id);
  if (inQueue) return inQueue;
  return state.waitingArea.find((v) => v.id === id) || null;
}

function getSelectedVehicles() {
  return state.selectedIds.map(findVehicle).filter(Boolean);
}

function canSelectInLevel3(vehicle) {
  const q = state.queue.toArray();
  if (vehicle.status === "waiting") {
    return true;
  }

  // Must be in queue
  const idx = q.findIndex((v) => v.id === vehicle.id);
  if (idx === 0) return { ok: true };

  if (idx === 1) {
    const first = q[0];
    if (first && first.type === "S" && vehicle.type === "S") {
      if (state.selectedIds.includes(first.id)) {
        return { ok: true };
      }
      return {
        ok: false,
        reason: `Strict FIFO! Select front vehicle ${first.id} first (then you can pair adjacent ${vehicle.id}).`,
      };
    }
  }

  return {
    ok: false,
    reason: `Strict FIFO (Level 3)! Only front vehicle ${q[0] ? q[0].id : ""} (or two adjacent front Small cars) can be selected.`,
  };
}

function validateCombination(selected) {
  if (selected.length === 0) {
    return { valid: false, units: 0, msg: "Select 1 Small, 2 Small, or 1 Long vehicle." };
  }

  const units = selected.reduce((sum, v) => sum + v.units, 0);
  const sCount = selected.filter((v) => v.type === "S").length;
  const lCount = selected.filter((v) => v.type === "L").length;

  if (lCount >= 2) {
    return { valid: false, units, msg: "Invalid: Two Long vehicles (4 units) exceed the 2-unit gate!" };
  }
  if (lCount === 1 && sCount >= 1) {
    return { valid: false, units, msg: "Invalid: 1 Small + 1 Long (3 units) exceeds the 2-unit gate!" };
  }
  if (units > GATE_CAPACITY) {
    return { valid: false, units, msg: `Invalid: ${units} units exceeds gate capacity (${GATE_CAPACITY} units).` };
  }

  // Level 3 waiting area capacity enforcement for Long Pass 1
  const cfg = LEVEL_CONFIG[state.level];
  if (lCount === 1 && selected[0].status === "queue" && state.waitingArea.length >= cfg.waitingLimit) {
    return {
      valid: false,
      units,
      msg: `Waiting Area is FULL (${state.waitingArea.length}/${cfg.waitingLimit})! Clear a waiting Long vehicle (Pass 2) first.`,
    };
  }

  // Level 3 strict FIFO verification
  if (cfg.strictFIFO) {
    const q = state.queue.toArray();
    const queueSelected = selected.filter((v) => v.status === "queue");
    if (queueSelected.length === 1) {
      if (!q[0] || q[0].id !== queueSelected[0].id) {
        return { valid: false, units, msg: `Strict FIFO: Only front vehicle ${q[0]?.id} can pass!` };
      }
    } else if (queueSelected.length === 2) {
      const ids = queueSelected.map((v) => v.id);
      const validPair =
        q.length >= 2 &&
        q[0].type === "S" &&
        q[1].type === "S" &&
        ids.includes(q[0].id) &&
        ids.includes(q[1].id);
      if (!validPair) {
        return { valid: false, units, msg: "Strict FIFO: Two Small cars must be adjacent at the front!" };
      }
    }
  }

  return { valid: true, units, msg: "Ready to pass through the toll gate!" };
}

function handleVehicleClick(vehicleId) {
  if (state.isAnimating || state.won) return;

  const vehicle = findVehicle(vehicleId);
  if (!vehicle) return;

  // Toggle deselect if already selected
  if (state.selectedIds.includes(vehicleId)) {
    // In Level 3, if deselecting q[0] while q[1] is also selected, clear q[1] too so q[1] isn't orphaned
    const q = state.queue.toArray();
    if (LEVEL_CONFIG[state.level].strictFIFO && q[0] && q[0].id === vehicleId) {
      state.selectedIds = [];
    } else {
      state.selectedIds = state.selectedIds.filter((id) => id !== vehicleId);
    }
    setFeedback("info", "Updated gate selection.");
    renderAll();
    return;
  }

  // Check Level 3 FIFO rules before adding
  if (LEVEL_CONFIG[state.level].strictFIFO && vehicle.status === "queue") {
    const check = canSelectInLevel3(vehicle);
    if (!check.ok) {
      setFeedback("error", check.reason);
      return;
    }
  }

  // Check waiting area capacity immediately on click in Level 3
  const cfg = LEVEL_CONFIG[state.level];
  if (vehicle.type === "L" && vehicle.status === "queue" && state.waitingArea.length >= cfg.waitingLimit) {
    setFeedback(
      "error",
      `Waiting Area is FULL (${state.waitingArea.length}/${cfg.waitingLimit})! Pass a Long vehicle from the Waiting Area first.`
    );
    return;
  }

  const candidate = [...getSelectedVehicles(), vehicle];
  const validation = validateCombination(candidate);
  if (!validation.valid) {
    setFeedback("error", validation.msg);
    return;
  }

  state.selectedIds.push(vehicleId);

  // Level 2 Greedy Hint if selecting 1 Small while another Small is available
  if (state.level === 2 && candidate.length === 1 && vehicle.type === "S") {
    const otherSmall = state.queue.toArray().some((v) => v.type === "S" && v.id !== vehicle.id);
    if (otherSmall) {
      setFeedback(
        "warn",
        `Greedy Tip: ${vehicle.id} uses 1/2 gate units. Pair another Small vehicle to save a round!`
      );
      renderAll();
      return;
    }
  }

  setFeedback("info", `Selected ${candidate.map((v) => v.id).join(" + ")} (${validation.units}/2 units).`);
  renderAll();
}

// ==================== 7. ROUND EXECUTION, UNDO STACK & ANIMATION ====================
function createSnapshot(actionLabel) {
  return {
    round: state.round,
    actionLabel,
    queue: state.queue.toArray(),
    waitingArea: state.waitingArea.map((v) => ({ ...v })),
    exited: state.exited.map((v) => ({ ...v })),
  };
}

function executeRound() {
  if (state.isAnimating || state.won) return;

  const selected = getSelectedVehicles();
  const validation = validateCombination(selected);
  if (!validation.valid) {
    setFeedback("error", validation.msg);
    return;
  }

  state.isAnimating = true;
  dom.goBtn.disabled = true;

  // Lift toll gate arm & animate selected vehicle cards
  dom.gateArm.classList.add("open");
  for (const v of selected) {
    const card = document.querySelector(`.vehicle-card[data-id="${v.id}"]`);
    if (card) card.classList.add("passing-anim");
  }

  const flash = document.createElement("div");
  flash.className = "stage-flash";
  flash.textContent = selected.map((v) => v.id).join(" + ");
  dom.passingStage.innerHTML = "";
  dom.passingStage.appendChild(flash);

  setTimeout(() => {
    commitRound(selected);
  }, 440);
}

function commitRound(selected) {
  const actionLabel = selected
    .map((v) => (v.type === "L" ? `${v.id}(P${v.remainingPasses === 2 ? 1 : 2})` : v.id))
    .join("+");

  // PUSH previous state onto the real Undo Stack before modifying state
  state.undoStack.push(createSnapshot(`R${state.round}: ${actionLabel}`));
  state.lastStackAction = "push";

  const logs = [];
  for (const sel of selected) {
    if (sel.status === "queue") {
      const removed = state.queue.removeById(sel.id);
      if (!removed) continue;

      if (removed.type === "S") {
        removed.remainingPasses = 0;
        removed.status = "exited";
        state.exited.push(removed);
        logs.push(`${removed.id} exited`);
      } else {
        // Long vehicle Pass 1 -> moves to Waiting Area
        removed.remainingPasses = 1;
        removed.status = "waiting";
        state.waitingArea.push(removed);
        logs.push(`${removed.id} moved to Waiting Area (1 pass left)`);
      }
    } else if (sel.status === "waiting") {
      const idx = state.waitingArea.findIndex((v) => v.id === sel.id);
      if (idx !== -1) {
        const [removed] = state.waitingArea.splice(idx, 1);
        removed.remainingPasses = 0;
        removed.status = "exited";
        state.exited.push(removed);
        logs.push(`${removed.id} completed Pass 2 & exited`);
      }
    }
  }

  state.selectedIds = [];
  state.isAnimating = false;
  dom.gateArm.classList.remove("open");
  dom.passingStage.innerHTML = "";

  // Check win condition: all vehicles exited
  if (state.queue.isEmpty() && state.waitingArea.length === 0) {
    state.won = true;
    setFeedback("success", `All vehicles cleared in ${state.round} rounds! (${logs.join("; ")})`);
    renderAll();
    setTimeout(openWinModal, 260);
    return;
  }

  state.round += 1;
  setFeedback("success", `Round cleared: ${logs.join("; ")}.`);
  renderAll();
}

function handleUndo() {
  if (state.isAnimating || state.undoStack.isEmpty()) return;

  const popped = state.undoStack.pop();
  state.lastStackAction = "pop";

  state.round = popped.round;
  state.queue.replaceAll(popped.queue);
  state.waitingArea = popped.waitingArea.map((v) => ({ ...v }));
  state.exited = popped.exited.map((v) => ({ ...v }));
  state.selectedIds = [];
  state.won = false;

  closeModal(dom.winModal);
  setFeedback("warn", `UNDO POP: Restored state before ${popped.actionLabel}.`);
  renderAll(popped);
}

// ==================== 8. LEVEL MANAGEMENT & RESET ====================
function startOrResetLevel(level = state.level, presetKey = state.presetKey) {
  state.level = Number(level);
  state.presetKey = presetKey;

  const initialVehicles = createInitialVehicles(presetKey);
  state.queue = new VehicleQueue(initialVehicles);
  state.waitingArea = [];
  state.exited = [];
  state.undoStack.clear();
  state.selectedIds = [];
  state.round = 1;
  state.totalVehicles = initialVehicles.length;
  state.isAnimating = false;
  state.won = false;
  state.lastStackAction = "idle";

  const cfg = LEVEL_CONFIG[state.level];
  state.bestRounds = cfg.strictFIFO
    ? computeOptimalFIFORounds(initialVehicles, cfg.waitingLimit)
    : computeFreeSelectionMinRounds(initialVehicles);

  dom.levelSelect.value = String(state.level);
  dom.presetSelect.value = state.presetKey;
  dom.gateArm.classList.remove("open");
  dom.passingStage.innerHTML = "";
  closeModal(dom.winModal);

  setFeedback(
    "info",
    cfg.strictFIFO
      ? `Level 3 FIFO active! Select front vehicle ${initialVehicles[0].id} (or two adjacent front Small cars).`
      : "Select vehicle(s) up to 2 units and click GO!"
  );

  renderAll();
}

function setFeedback(type, text) {
  state.feedback = { type, text };
}

// ==================== 9. RENDERING ====================
function createVehicleCard(vehicle, opts = {}) {
  const { isFront = false, locked = false, selected = false } = opts;
  const card = document.createElement("button");
  card.type = "button";
  card.className = "vehicle-card";
  card.dataset.id = vehicle.id;

  if (selected) card.classList.add("selected");
  if (locked) card.classList.add("locked");
  if (isFront) card.classList.add("is-front");

  const topRow = document.createElement("div");
  topRow.className = "vehicle-top-row";

  const idSpan = document.createElement("span");
  idSpan.className = "v-id";
  idSpan.textContent = `${vehicle.id} (${vehicle.units}u)`;

  const passPill = document.createElement("span");
  passPill.className = `v-pass-pill ${vehicle.remainingPasses === 1 ? "pass-1" : "pass-2"}`;
  passPill.textContent = vehicle.remainingPasses === 1 ? "1 pass" : "2 passes";

  topRow.appendChild(idSpan);
  topRow.appendChild(passPill);

  const svgWrap = document.createElement("div");
  svgWrap.innerHTML = vehicle.type === "S" ? getSmallCarSVG() : getLongBusSVG();

  card.appendChild(topRow);
  card.appendChild(svgWrap);

  card.addEventListener("click", () => handleVehicleClick(vehicle.id));
  return card;
}

function renderPlaza() {
  const cfg = LEVEL_CONFIG[state.level];
  dom.levelModeBanner.textContent = cfg.title;
  dom.fifoHintTag.hidden = !cfg.strictFIFO;

  // Waiting Area badge
  if (cfg.waitingLimit === Infinity) {
    dom.waitingCapBadge.textContent = `${state.waitingArea.length} waiting (Pass 2)`;
    dom.waitingCapBadge.classList.remove("full");
  } else {
    dom.waitingCapBadge.textContent = `Capacity: ${state.waitingArea.length} / ${cfg.waitingLimit}`;
    dom.waitingCapBadge.classList.toggle("full", state.waitingArea.length >= cfg.waitingLimit);
  }

  // Render Waiting Area vehicles
  dom.waitingAreaList.innerHTML = "";
  if (state.waitingArea.length === 0) {
    const empty = document.createElement("div");
    empty.className = "waiting-empty";
    empty.textContent = "No long vehicles waiting";
    dom.waitingAreaList.appendChild(empty);
  } else {
    for (const v of state.waitingArea) {
      dom.waitingAreaList.appendChild(
        createVehicleCard(v, {
          selected: state.selectedIds.includes(v.id),
          locked: false,
          isFront: false,
        })
      );
    }
  }

  // Render Queue vehicles
  dom.queueList.innerHTML = "";
  const qItems = state.queue.toArray();
  if (qItems.length === 0) {
    const doneMsg = document.createElement("div");
    doneMsg.className = "waiting-empty";
    doneMsg.textContent = "Queue is empty!";
    dom.queueList.appendChild(doneMsg);
  } else {
    qItems.forEach((v, idx) => {
      let locked = false;
      if (cfg.strictFIFO) {
        if (idx === 0) {
          locked = false;
        } else if (idx === 1 && qItems[0].type === "S" && v.type === "S") {
          locked = false;
        } else {
          locked = true;
        }
      }

      dom.queueList.appendChild(
        createVehicleCard(v, {
          isFront: idx === 0,
          locked,
          selected: state.selectedIds.includes(v.id),
        })
      );
    });
  }

  // Render Exit list
  dom.exitList.innerHTML = "";
  if (state.exited.length === 0) {
    const emp = document.createElement("span");
    emp.className = "exit-empty";
    emp.textContent = "0 exited";
    dom.exitList.appendChild(emp);
  } else {
    for (const v of state.exited) {
      const chip = document.createElement("span");
      chip.className = "exit-chip";
      chip.textContent = v.id;
      dom.exitList.appendChild(chip);
    }
  }

  // Feedback bar
  dom.feedbackBar.className = `feedback-bar ${state.feedback.type}`;
  dom.feedbackBar.textContent = state.feedback.text;

  // Active Roster
  const allVehicles = [...state.queue.toArray(), ...state.waitingArea, ...state.exited];
  allVehicles.sort((a, b) => parseInt(a.id.split("#")[1], 10) - parseInt(b.id.split("#")[1], 10));
  dom.vehicleRoster.innerHTML = "";
  for (const v of allVehicles) {
    const item = document.createElement("span");
    item.className = `roster-item ${v.status}`;
    const passLabel = v.remainingPasses === 0 ? "Exited" : `${v.remainingPasses} pass${v.remainingPasses > 1 ? "es" : ""} left`;
    item.textContent = `${v.id} (${v.type === "S" ? "Small" : "Long"}): ${passLabel}`;
    dom.vehicleRoster.appendChild(item);
  }
}

function renderControlPanel(poppedSnapshot = null) {
  const cfg = LEVEL_CONFIG[state.level];
  const selected = getSelectedVehicles();
  const validation = validateCombination(selected);

  dom.roundPill.textContent = state.won ? `CLEARED IN ${state.round} ROUNDS` : `ROUND ${state.round}`;
  dom.infoLevel.textContent = cfg.short;
  dom.infoRemaining.textContent = state.queue.size() + state.waitingArea.length;
  dom.infoCompleted.textContent = state.exited.length;
  dom.infoBest.textContent = state.bestRounds;

  // Gate preview
  const units = validation.units;
  dom.gateUnitsBadge.textContent = `${units} / ${GATE_CAPACITY} units`;
  dom.gateUnitsBadge.className = "units-badge";
  if (selected.length > 0) {
    dom.gateUnitsBadge.classList.add(validation.valid ? "valid" : "invalid");
  }

  dom.gatePreviewSlots.innerHTML = "";
  if (selected.length === 0) {
    const ph = document.createElement("span");
    ph.className = "slot-placeholder";
    ph.textContent = "Click vehicle(s) to load gate";
    dom.gatePreviewSlots.appendChild(ph);
  } else {
    for (const v of selected) {
      const chip = document.createElement("span");
      chip.className = "preview-chip";
      chip.textContent = `${v.id} (${v.units}u)`;
      dom.gatePreviewSlots.appendChild(chip);
    }
  }

  dom.gateRuleNote.textContent =
    selected.length > 0 ? validation.msg : "Valid: 1 Small, 2 Small, or 1 Long pass";

  // Buttons state
  dom.goBtn.disabled = state.isAnimating || state.won || !validation.valid;
  dom.undoBtn.disabled = state.isAnimating || state.undoStack.isEmpty();
  dom.clearSelBtn.disabled = state.isAnimating || selected.length === 0;

  // Undo Stack visualization
  const stackItems = state.undoStack.toArray();
  dom.undoStackList.innerHTML = "";

  if (stackItems.length === 0 && !poppedSnapshot) {
    const emp = document.createElement("div");
    emp.className = "undo-empty";
    emp.textContent = "Stack empty (Round 1)";
    dom.undoStackList.appendChild(emp);
  } else {
    stackItems.forEach((snap, idx) => {
      const isTop = idx === stackItems.length - 1;
      const row = document.createElement("div");
      row.className = "undo-row";
      if (isTop) row.classList.add("is-top");
      if (isTop && state.lastStackAction === "push") row.classList.add("just-pushed");

      const item = document.createElement("div");
      item.className = "undo-item";
      item.innerHTML = `<span>${snap.actionLabel}</span><span>Q:${snap.queue.length} W:${snap.waitingArea.length}</span>`;

      const tag = document.createElement("span");
      tag.className = isTop ? "top-tag" : "top-gap";
      tag.textContent = isTop ? "◀ TOP" : "";

      row.appendChild(item);
      row.appendChild(tag);
      dom.undoStackList.appendChild(row);
    });

    if (poppedSnapshot) {
      const ghost = document.createElement("div");
      ghost.className = "undo-row popping-out";
      const gItem = document.createElement("div");
      gItem.className = "undo-item";
      gItem.style.background = "#fecaca";
      gItem.textContent = `POP ${poppedSnapshot.actionLabel}`;
      const gap = document.createElement("span");
      gap.className = "top-gap";
      ghost.appendChild(gItem);
      ghost.appendChild(gap);
      dom.undoStackList.appendChild(ghost);
      ghost.addEventListener("animationend", () => ghost.remove(), { once: true });
    }
  }

  // Flash PUSH / POP pill
  dom.stackPushPill.classList.remove("active");
  dom.stackPopPill.classList.remove("active");
  if (state.lastStackAction === "push") {
    dom.stackPushPill.classList.add("active");
  } else if (state.lastStackAction === "pop") {
    dom.stackPopPill.classList.add("active");
  }
  if (state.lastStackAction !== "idle") {
    clearTimeout(stackPillTimer);
    stackPillTimer = setTimeout(() => {
      dom.stackPushPill.classList.remove("active");
      dom.stackPopPill.classList.remove("active");
    }, 450);
  }
}

function renderAll(poppedSnapshot = null) {
  renderPlaza();
  renderControlPanel(poppedSnapshot);
}

// ==================== 10. MODALS, SCORING & NAVIGATION ====================
function showScreen(name) {
  if (name === "game") {
    dom.homeScreen.classList.remove("active");
    dom.gameScreen.classList.add("active");
  } else {
    dom.gameScreen.classList.remove("active");
    dom.homeScreen.classList.add("active");
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function openModal(el) {
  el.hidden = false;
}

function closeModal(el) {
  el.hidden = true;
}

function openWinModal() {
  const actual = state.round;
  const best = state.bestRounds;
  const diff = Math.max(0, actual - best);

  let rating = "Excellent! ⭐⭐⭐";
  let msg = "Perfect! You cleared the toll plaza in the minimum possible number of rounds!";

  if (diff === 1) {
    rating = "Good! ⭐⭐";
    msg =
      state.level === 3
        ? "Great job! Just 1 round above the strict FIFO optimum."
        : "Good work! Pairing one more pair of Small cars would reach the optimal greedy score.";
  } else if (diff >= 2) {
    rating = "Needs Improvement ⭐";
    msg =
      state.level === 3
        ? `You finished ${diff} rounds above the FIFO optimum (${best}). Remember to pair adjacent Small cars at the front!`
        : `You finished ${diff} rounds above the minimum (${best}). Greedy strategy: pair two Small cars whenever possible!`;
  } else if (state.level === 2) {
    msg = "Optimal Greedy Strategy! Every Small-car pairing opportunity was used effectively.";
  } else if (state.level === 3) {
    msg = "Mastered Strict FIFO! You managed the queue and limited Waiting Area optimally.";
  }

  dom.winRatingBadge.textContent = rating;
  dom.winFeedbackText.textContent = msg;
  dom.winRounds.textContent = actual;
  dom.winBest.textContent = best;
  dom.winDiff.textContent = diff === 0 ? "0 (Optimal!)" : `+${diff}`;
  dom.winCleared.textContent = state.totalVehicles;

  openModal(dom.winModal);
}

// ==================== 11. EVENT LISTENERS ====================
dom.levelCards.forEach((card) => {
  card.addEventListener("click", () => {
    dom.levelCards.forEach((c) => c.classList.remove("selected"));
    card.classList.add("selected");
    state.level = Number(card.dataset.level);
  });
});

dom.playGameBtn.addEventListener("click", () => {
  startOrResetLevel(state.level, state.presetKey);
  showScreen("game");
});

dom.homeBtn.addEventListener("click", () => showScreen("home"));

dom.homeHowtoBtn.addEventListener("click", () => openModal(dom.howtoModal));
dom.gameHowtoBtn.addEventListener("click", () => openModal(dom.howtoModal));
dom.closeHowtoBtn.addEventListener("click", () => closeModal(dom.howtoModal));
dom.howtoStartBtn.addEventListener("click", () => {
  closeModal(dom.howtoModal);
  startOrResetLevel(state.level, state.presetKey);
  showScreen("game");
});

dom.closeWinBtn.addEventListener("click", () => closeModal(dom.winModal));
dom.winPlayAgainBtn.addEventListener("click", () => startOrResetLevel(state.level, state.presetKey));
dom.winHomeBtn.addEventListener("click", () => {
  closeModal(dom.winModal);
  showScreen("home");
});

dom.howtoModal.addEventListener("click", (e) => {
  if (e.target === dom.howtoModal) closeModal(dom.howtoModal);
});
dom.winModal.addEventListener("click", (e) => {
  if (e.target === dom.winModal) closeModal(dom.winModal);
});

dom.levelSelect.addEventListener("change", (e) => {
  startOrResetLevel(Number(e.target.value), state.presetKey);
});

dom.presetSelect.addEventListener("change", (e) => {
  startOrResetLevel(state.level, e.target.value);
});

dom.goBtn.addEventListener("click", executeRound);
dom.undoBtn.addEventListener("click", handleUndo);
dom.resetBtn.addEventListener("click", () => startOrResetLevel(state.level, state.presetKey));
dom.clearSelBtn.addEventListener("click", () => {
  state.selectedIds = [];
  setFeedback("info", "Selection cleared.");
  renderAll();
});

// ==================== 12. INITIALIZE ====================
startOrResetLevel(1, "classic");

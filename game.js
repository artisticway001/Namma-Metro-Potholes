import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, onValue, runTransaction } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

// ---- Paste your Firebase web app config here ----
const firebaseConfig = {
  apiKey: "AIzaSyArcE1VctBFbAyxzkXt-9-duDQ1z6otg8Y",
  authDomain: "metropotholes.firebaseapp.com",
  databaseURL: "https://metropotholes-default-rtdb.firebaseio.com",
  projectId: "metropotholes",
  appId: "1:883106055767:web:0a0abd51742d44c80dc512",
};
// --------------------------------------------------

const db = getDatabase(initializeApp(firebaseConfig));
// --------------------------------------------------

const db = getDatabase(initializeApp(firebaseConfig));

const AUTOS = { 3: 17, 14: 28, 33: 50, 45: 65, 62: 77, 72: 87 };
const MONSTERS = { 96: 74, 92: 71, 83: 61, 64: 40, 55: 34, 31: 12 };
const POTHOLES = [20, 26, 38, 53, 81];
const COLORS = ["#d62828", "#1565c0", "#2e7d32", "#6a1b9a"];
const ICON = { auto: "🛺", monster: "🐉", pothole: "🕳️", home: "🏠" };

const $ = (id) => document.getElementById(id);
const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const me = localStorage.nmpId || (localStorage.nmpId = Math.random().toString(36).slice(2, 10));
const roomRef = () => ref(db, "rooms/" + code);

let code = null, room = null, unsub = null, lastSeq = 0, timer = null;

const show = (id) => ["landing", "lobby", "game", "win"].forEach((s) => ($(s).hidden = s !== id));
const err = (m) => ($("err").textContent = m);
const newPlayer = (name, i) => ({ id: me, name, pos: 0, skip: false, color: COLORS[i] });

// ---------- Board ----------
function buildBoard() {
  let h = "";
  for (let r = 9; r >= 0; r--) {
    for (let c = 0; c < 10; c++) {
      const n = r * 10 + (r % 2 === 0 ? c + 1 : 10 - c);
      const k = AUTOS[n] ? "auto" : MONSTERS[n] ? "monster" : POTHOLES.includes(n) ? "pothole" : n === 100 ? "home" : "";
      const to = AUTOS[n] || MONSTERS[n];
      h += `<div class="c ${k}"><b>${n}</b><i>${ICON[k] || ""}</i><small>${to ? "→" + to : ""}</small></div>`;
    }
  }
  $("board").innerHTML = h;
}

// Position 0 = off-board START, drawn just below square 1. Tokens use a 2x2 offset by player index.
function xy(pos, i) {
  const ox = (i % 2) * 4.8 + 0.2, oy = (i >> 1) * 4.8 + 0.2;
  if (!pos) return [ox, 100 + oy];
  const idx = pos - 1, r = (idx / 10) | 0, c = r % 2 ? 9 - (idx % 10) : idx % 10;
  return [c * 10 + ox, (9 - r) * 10 + oy];
}

function place(p, i, pos) {
  let t = $("t-" + p.id);
  if (!t) {
    t = document.createElement("div");
    t.id = "t-" + p.id;
    t.className = "tok";
    $("tokens").append(t);
  }
  const [x, y] = xy(pos, i);
  t.textContent = p.name.slice(0, 2);
  t.title = p.name;
  t.style.background = p.color;
  t.style.left = x + "%";
  t.style.top = y + "%";
}

// ---------- Render ----------
function render() {
  const P = room && room.players;
  if (!P || !P.some((p) => p.id === me)) return show("landing");

  if (room.status === "lobby") {
    show("lobby");
    const host = room.host === me;
    $("lobbyCode").textContent = code;
    $("lobbyList").innerHTML = P.map((p) => `<li style="border-color:${p.color}">${esc(p.name)}${p.id === room.host ? " 👑" : ""}</li>`).join("");
    $("start").hidden = !host;
    $("start").disabled = P.length < 2;
    $("lobbyMsg").textContent = P.length < 2 ? "Waiting for players (2–4)…" : host ? "Ready when you are!" : "Waiting for the host to start…";
    return;
  }

  if (room.status === "finished") {
    show("win");
    $("winText").textContent = `🏆 ${P.find((p) => p.id === room.winner).name} reached HOME!`;
    return;
  }

  show("game");
  const cur = P[room.turn], myTurn = cur.id === me;
  $("turn").textContent = `${cur.name}'s turn${myTurn ? " – roll!" : ""}`;
  $("roll").disabled = !myTurn;
  $("dice").textContent = room.lastDice ? String.fromCodePoint(0x267f + room.lastDice) : "🎲";
  $("legend").innerHTML = P.map((p) => `<span class="chip"><i style="background:${p.color}"></i>${esc(p.name)} · ${p.pos}${p.skip ? " ⏭" : ""}</span>`).join("");
  $("log").innerHTML = (room.log || []).slice().reverse().map((l) => `<li>${esc(l)}</li>`).join("");

  // New move: show the landing square first, then hop to the auto/monster end square.
  const mv = room.mv, fresh = mv && mv.seq !== lastSeq;
  lastSeq = mv ? mv.seq : 0;
  clearTimeout(timer);
  if (fresh) {
    const d = $("dice");
    d.classList.remove("roll");
    void d.offsetWidth;
    d.classList.add("roll");
  }
  P.forEach((p, i) => {
    if (fresh && p.id === mv.id && mv.mid !== mv.to) {
      place(p, i, mv.mid);
      timer = setTimeout(() => place(p, i, p.pos), 700);
    } else place(p, i, p.pos);
  });
}

// ---------- Game logic (runs inside a transaction, so only one move wins) ----------
const act = (fn) => runTransaction(roomRef(), (r) => (r ? fn(r) : r)).then(render);

function nextTurn(r, log) {
  const n = r.players.length;
  r.turn = (r.turn + 1) % n;
  for (let i = 0; i < n && r.players[r.turn].skip; i++) {
    const q = r.players[r.turn];
    q.skip = false;
    log.push(`${q.name} skips a turn 🕳️`);
    r.turn = (r.turn + 1) % n;
  }
}

function roll(r) {
  const p = r.players[r.turn];
  if (r.status !== "playing" || p.id !== me) return; // abort: not your turn
  const d = 1 + Math.floor(Math.random() * 6), log = r.log || [];
  let to = p.pos + d, mid, msg = `${p.name} rolled ${d}.`;
  if (to > 100) {
    to = mid = p.pos;
    msg += " Too far, stays put.";
  } else {
    mid = to;
    if (AUTOS[to]) { to = AUTOS[to]; msg += ` Auto! ${mid} > ${to}`; }
    else if (MONSTERS[to]) { to = MONSTERS[to]; msg += ` Metro monster! ${mid} > ${to}`; }
    else if (POTHOLES.includes(to)) { p.skip = true; msg += " Pothole! Skips next turn."; }
  }
  p.pos = to;
  r.lastDice = d;
  r.mv = { seq: (r.mv ? r.mv.seq : 0) + 1, id: p.id, mid, to };
  log.push(msg);
  if (to === 100) { r.status = "finished"; r.winner = p.id; log.push(`🏆 ${p.name} wins!`); }
  else nextTurn(r, log);
  r.log = log.slice(-5);
  return r;
}

// ---------- Lobby actions ----------
function enter(c) {
  code = c;
  sessionStorage.nmpRoom = c;
  $("tokens").innerHTML = "";
  lastSeq = 0;
  if (unsub) unsub();
  unsub = onValue(roomRef(), (s) => { room = s.val(); render(); });
}

const nick = () => {
  const n = $("nick").value.trim().slice(0, 12);
  if (!n) err("Enter a nickname first.");
  return n;
};

$("create").onclick = async () => {
  const name = nick();
  if (!name) return;
  try {
    for (let i = 0; i < 5; i++) {
      const c = Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ"[(Math.random() * 24) | 0]).join("");
      const res = await runTransaction(ref(db, "rooms/" + c), (r) =>
        r ? undefined : { status: "lobby", host: me, turn: 0, lastDice: 0, log: [], players: [newPlayer(name, 0)] });
      if (res.committed) return enter(c);
    }
    err("Could not create a room. Try again.");
  } catch (e) { err("Connection problem. Check your Firebase config."); }
};

$("join").onclick = async () => {
  const name = nick(), c = $("code").value.trim().toUpperCase();
  if (!name) return;
  if (c.length !== 4) return err("Enter the 4-letter room code.");
  try {
    const res = await runTransaction(ref(db, "rooms/" + c), (r) => {
      if (!r) return r;
      if (r.players.some((p) => p.id === me)) return; // already in: just rejoin
      if (r.status !== "lobby" || r.players.length >= 4) return;
      r.players.push(newPlayer(name, r.players.length));
      return r;
    });
    const r = res.snapshot.val();
    if (!r) return err("Room not found.");
    if (!r.players.some((p) => p.id === me)) return err("Room is full or already started.");
    enter(c);
  } catch (e) { err("Connection problem. Check your Firebase config."); }
};

$("start").onclick = () => act((r) => {
  if (r.status !== "lobby" || r.host !== me || r.players.length < 2) return;
  r.status = "playing";
  r.turn = 0;
  r.log = ["Game on! Roll maadi!"];
  return r;
});

$("roll").onclick = () => { $("roll").disabled = true; act(roll); };

$("again").onclick = () => act((r) => {
  if (r.status !== "finished") return;
  r.players.forEach((p) => { p.pos = 0; p.skip = false; });
  Object.assign(r, { status: "playing", turn: 0, lastDice: 0, winner: null, log: ["New game! Roll maadi!"] });
  return r;
});

$("copy").onclick = async () => {
  await navigator.clipboard.writeText(`${location.origin}${location.pathname}?room=${code}`);
  $("copy").textContent = "Copied!";
  setTimeout(() => ($("copy").textContent = "Copy room link"), 1500);
};

// ---------- Boot ----------
buildBoard();
const q = new URLSearchParams(location.search).get("room");
if (q) $("code").value = q.toUpperCase().slice(0, 4);
if (sessionStorage.nmpRoom) enter(sessionStorage.nmpRoom);

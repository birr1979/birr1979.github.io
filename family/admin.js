import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const $ = (id) => document.getElementById(id);
const show = (id, on) => { $(id).hidden = !on; };

if (firebaseConfig.projectId.startsWith("FIREBASE_")) {
  document.querySelector("main").innerHTML = '<section class="card center"><h1>Almost ready</h1><p>The Firebase settings haven\'t been added to this page yet.</p></section>';
  throw new Error("Firebase config missing");
}

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Same defaults as the iPhone app.
// Generic starting values only. A family's real settings come from its own phone and saved config.
const DEFAULT_LIMITS = {
  childName: "Your child", gameLabel: "Games", sessionMinutes: 30, dailyMaxMinutes: 60, breakMinutes: 60,
  bonusMinutes: 15, maxBonusPerDay: 30, paused: false,
  gameSites: ["birrprotech.com", "birr1979.github.io", "gamepix.com", "itch.io"],
  onlyAllowedSites: false, allowedSites: ["google.com", "wikipedia.org", "khanacademy.org"],
};
const DEFAULT_ACTIVITIES = [
  { name: "Homework", emoji: "📚", weekdays: [2, 3, 4, 5, 6], hour: 16, minute: 0, durationMinutes: 60, blocksGames: true },
].map((a) => ({ id: crypto.randomUUID().toUpperCase(), ...a }));
const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

let familyId = null;
let saved = null;       // last config saved from the web
let deviceConfig = null; // what the phone reported
let formLoaded = false;

$("signIn").onclick = () => signInWithPopup(auth, new GoogleAuthProvider()).catch((e) => alert(e.message));
// Signing out reloads the page so nothing from the previous account stays on screen.
$("signOut").onclick = () => signOut(auth).then(() => location.reload());

let currentUid;

onAuthStateChanged(auth, async (user) => {
  // A different account (or a sign-out) after one was loaded: start clean.
  if (currentUid !== undefined && currentUid !== (user ? user.uid : null)) { location.reload(); return; }
  currentUid = user ? user.uid : null;
  show("who", !!user); show("signedOut", !user); show("noFamily", false); show("app", false);
  if (!user) return;
  $("whoName").textContent = user.email;
  let found;
  try {
    found = await getDocs(collection(db, "families"));
  } catch (e) {
    // The database only lets the family's admin account in.
    show("noFamily", false);
    document.querySelector("main").insertAdjacentHTML("afterbegin",
      '<section class="card center"><h1>Not allowed</h1><p>This Google account can\'t use the parent admin. Sign out and use the parent account.</p></section>');
    return;
  }
  if (found.empty) { show("noFamily", true); return; }
  // Both parent accounts share one family: prefer the one this account created, else the oldest.
  const docs = [...found.docs].sort((a, b) => (a.data().createdAt || 0) - (b.data().createdAt || 0));
  const pick = docs.find((d) => d.data().owner === user.uid) || docs[0];
  openFamily(pick.id, pick.data());
});

$("createFamily").onclick = async () => {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  const id = Array.from(bytes, (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("").replace(/(.{5})(?!$)/g, "$1-");
  const data = { owner: auth.currentUser.uid, createdAt: Date.now(), config: "" };
  await setDoc(doc(db, "families", id), data);
  openFamily(id, data);
};

function openFamily(id, data) {
  familyId = id;
  show("noFamily", false); show("app", true);
  $("code").textContent = id;
  saved = data.config ? JSON.parse(data.config) : null;
  if (saved) fillForm(saved);
  onSnapshot(doc(db, "families", id, "device", "status"), (snap) => {
    if (!snap.exists()) return;
    const d = snap.data();
    const status = d.status ? JSON.parse(d.status) : null;
    deviceConfig = d.config ? JSON.parse(d.config) : null;
    if (status) renderStatus(status);
    if (!formLoaded && deviceConfig) fillForm(deviceConfig);
  });
  if (!saved) setTimeout(() => { if (!formLoaded) fillForm({}); }, 2500);
}

function renderStatus(s) {
  $("signStatus").textContent = s.agreementSigned && s.agreementSignedAt
    ? "✅ Signed " + new Date(s.agreementSignedAt).toLocaleDateString() : "Not signed yet";
  $("state").textContent = s.state;
  const pct = s.totalMinutes ? Math.min(100, (s.usedMinutes / s.totalMinutes) * 100) : 0;
  $("barFill").style.width = pct + "%";
  $("usage").textContent = `${s.usedMinutes} of ${s.totalMinutes} game minutes used today` + (s.bonusMinutes ? ` (includes ${s.bonusMinutes} bonus)` : "");
  const mins = Math.round((Date.now() - s.updatedAt) / 60000);
  $("lastSeen").textContent = mins < 1 ? "Phone seen just now" : `Phone seen ${mins < 60 ? mins + " min" : Math.round(mins / 60) + " h"} ago`;
  const w = [];
  if (!s.agreementSigned) w.push("The rules aren't signed yet, so games stay locked.");
  if (!s.gameApps) w.push("No game app chosen on the phone yet.");
  $("warnings").textContent = w.join(" ");
}

function fillForm(cfg) {
  formLoaded = true;
  const l = { ...DEFAULT_LIMITS, ...(cfg.limits || {}) };
  for (const k of ["childName", "gameLabel", "sessionMinutes", "dailyMaxMinutes", "breakMinutes", "bonusMinutes", "maxBonusPerDay"]) $(k).value = l[k];
  $("paused").checked = l.paused;
  $("onlyAllowedSites").checked = l.onlyAllowedSites;
  $("gameSites").value = l.gameSites.join("\n");
  $("allowedSites").value = l.allowedSites.join("\n");
  toggleAllowed();
  $("activities").replaceChildren();
  (cfg.activities || DEFAULT_ACTIVITIES).forEach(addActivityRow);
  const rules = cfg.rules && cfg.rules.length ? cfg.rules : defaultRules(l);
  $("rules").value = rules.join("\n");
  $("childSigLabel").textContent = `${l.childName}'s signature`;
  $("parentPromise").value = cfg.parentPromise || "I will be fair, explain any change to these rules, and give you more freedom as you show responsibility.";
}

function defaultRules(l) {
  return [
    `I can play ${l.gameLabel} and game websites for up to ${l.sessionMinutes} minutes at a time and ${l.dailyMaxMinutes} minutes a day.`,
    `After each game session I take a ${l.breakMinutes}-minute break and do something else.`,
    "Homework and my activities come first. Games stay locked during them.",
    `When I finish my homework, I can ask for ${l.bonusMinutes} bonus minutes.`,
    "I will not try to get around the limits or use someone else's phone to play.",
    "If I keep these rules, I will get more freedom over time.",
  ];
}

function toggleAllowed() { show("allowedWrap", $("onlyAllowedSites").checked); }
$("onlyAllowedSites").onchange = toggleAllowed;

function addActivityRow(a) {
  const row = $("activityTpl").content.firstElementChild.cloneNode(true);
  row.dataset.id = a.id || crypto.randomUUID().toUpperCase();
  row.querySelector(".emoji").value = a.emoji;
  row.querySelector(".name").value = a.name;
  row.querySelector(".time").value = `${String(a.hour).padStart(2, "0")}:${String(a.minute).padStart(2, "0")}`;
  row.querySelector(".dur").value = a.durationMinutes;
  row.querySelector(".blocks").checked = a.blocksGames !== false;
  const days = row.querySelector(".days");
  DAY_LETTERS.forEach((letter, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = letter; b.dataset.day = i + 1;
    b.title = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][i];
    if (a.weekdays.includes(i + 1)) b.classList.add("on");
    b.onclick = () => b.classList.toggle("on");
    days.append(b);
  });
  row.querySelector(".remove").onclick = () => row.remove();
  $("activities").append(row);
}
$("addActivity").onclick = () => addActivityRow({ name: "New activity", emoji: "⭐", weekdays: [2], hour: 16, minute: 0, durationMinutes: 60, blocksGames: true });

const lines = (id) => $(id).value.split("\n").map((s) => s.trim()).filter(Boolean);
const num = (id) => Math.max(0, parseInt($(id).value, 10) || 0);

function readForm() {
  const activities = [...document.querySelectorAll("#activities .activity")].map((row) => {
    const [hour, minute] = row.querySelector(".time").value.split(":").map(Number);
    return {
      id: row.dataset.id,
      name: row.querySelector(".name").value.trim() || "Activity",
      emoji: row.querySelector(".emoji").value.trim() || "⭐",
      weekdays: [...row.querySelectorAll(".days .on")].map((b) => Number(b.dataset.day)),
      hour: hour || 0, minute: minute || 0,
      durationMinutes: Math.max(15, parseInt(row.querySelector(".dur").value, 10) || 60),
      blocksGames: row.querySelector(".blocks").checked,
    };
  });
  return {
    limits: {
      childName: $("childName").value.trim() || "Your child", gameLabel: $("gameLabel").value.trim() || "Games",
      sessionMinutes: Math.max(5, num("sessionMinutes")), dailyMaxMinutes: Math.max(15, num("dailyMaxMinutes")),
      breakMinutes: num("breakMinutes"), bonusMinutes: num("bonusMinutes"), maxBonusPerDay: num("maxBonusPerDay"),
      paused: $("paused").checked, gameSites: lines("gameSites"),
      onlyAllowedSites: $("onlyAllowedSites").checked, allowedSites: lines("allowedSites"),
    },
    activities,
    rules: lines("rules"),
    parentPromise: $("parentPromise").value.trim(),
  };
}

async function write(cfg, message) {
  await updateDoc(doc(db, "families", familyId), { config: JSON.stringify(cfg), updatedAt: Date.now() });
  saved = cfg;
  $("saveMsg").textContent = message;
}

$("form").onsubmit = async (e) => {
  e.preventDefault();
  const cfg = { ...(saved || {}), ...readForm(), version: Date.now() };
  await write(cfg, "Saved ✅ The phone picks it up next time Nati Time is open.");
};

$("bonus").onclick = async () => {
  if (!saved) { alert("Save your settings once first."); return; }
  await write({ ...saved, bonusAt: Date.now() }, "Bonus sent ✅");
};

$("lockToday").onclick = async () => {
  if (!saved) { alert("Save your settings once first."); return; }
  if (!confirm("Lock games for the rest of today?")) return;
  await write({ ...saved, lockTodayAt: Date.now() }, "Games locked for today ✅");
};

$("copyCode").onclick = () => navigator.clipboard.writeText(familyId);

// ---- Signing pads. Points are stored 0...1, the same format the iPhone app uses. ----
const pads = {};
function makePad(id) {
  const canvas = $(id), ctx = canvas.getContext("2d");
  const pad = { strokes: [], current: null };
  const size = () => {
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    canvas.width = r.width * dpr; canvas.height = r.height * dpr; draw();
  };
  const draw = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 3 * (window.devicePixelRatio || 1); ctx.lineCap = ctx.lineJoin = "round"; ctx.strokeStyle = "#14201a";
    for (const st of [...pad.strokes, pad.current].filter((x) => x && x.length > 1)) {
      ctx.beginPath(); ctx.moveTo(st[0].x * canvas.width, st[0].y * canvas.height);
      for (const p of st.slice(1)) ctx.lineTo(p.x * canvas.width, p.y * canvas.height);
      ctx.stroke();
    }
  };
  const point = (e) => {
    const r = canvas.getBoundingClientRect();
    const c = (v) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000;
    return { x: c((e.clientX - r.left) / r.width), y: c((e.clientY - r.top) / r.height) };
  };
  canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); pad.current = [point(e)]; });
  canvas.addEventListener("pointermove", (e) => {
    if (!pad.current) return;
    const p = point(e), last = pad.current[pad.current.length - 1];
    if (Math.hypot(p.x - last.x, p.y - last.y) > 0.004) { pad.current.push(p); draw(); }
  });
  const end = () => { if (pad.current && pad.current.length > 1) pad.strokes.push(pad.current); pad.current = null; draw(); };
  canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end);
  pad.clear = () => { pad.strokes = []; draw(); };
  pad.isEmpty = () => pad.strokes.length === 0;
  new ResizeObserver(size).observe(canvas);
  pads[id] = pad;
}
makePad("childSig"); makePad("parentSig");
document.querySelectorAll("[data-clear]").forEach((b) => { b.onclick = () => pads[b.dataset.clear].clear(); });

$("agree").onclick = async () => {
  if (!saved) { alert("Save your settings once first."); return; }
  const form = readForm();
  if (JSON.stringify(form.rules) !== JSON.stringify(saved.rules || []) || form.parentPromise !== (saved.parentPromise || "")) {
    alert("The rules have unsaved changes. Tap Save changes first, then sign.");
    return;
  }
  if (pads.childSig.isEmpty() || pads.parentSig.isEmpty()) { alert("Both of you need to sign."); return; }
  const signedAgreement = {
    rules: saved.rules, parentPromise: saved.parentPromise,
    child: { strokes: pads.childSig.strokes }, parent: { strokes: pads.parentSig.strokes },
    signedAt: Date.now(),
  };
  await write({ ...saved, signedAgreement }, "Signed ✅");
  $("signMsg").textContent = "Signed ✅ The phone unlocks games the next time Nati Time is open.";
  pads.childSig.clear(); pads.parentSig.clear();
};

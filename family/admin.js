import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, setDoc, updateDoc, collection, getDocs, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const $ = (id) => document.getElementById(id);
const show = (id, on) => { $(id).hidden = !on; };

if (firebaseConfig.projectId.startsWith("FIREBASE_")) {
  document.querySelector("main").innerHTML = '<section class="panel hero"><h1>Almost ready</h1><p>The Firebase settings haven\'t been added to this page yet.</p></section>';
  throw new Error("Firebase config missing");
}

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Generic starting values only. A family's real settings come from its own phone and saved config.
const DEFAULT_LIMITS = {
  childName: "Your child", gameLabel: "Games", sessionMinutes: 60, dailyMaxMinutes: 60, breakMinutes: 60,
  bonusMinutes: 15, maxBonusPerDay: 30, paused: false,
  gameSites: ["birrprotech.com", "birr1979.github.io", "gamepix.com", "itch.io"],
  onlyAllowedSites: true, allowedSites: ["google.com", "wikipedia.org", "khanacademy.org"],
  bedtimeOn: true, bedStartHour: 21, bedStartMinute: 30, wakeHour: 7, wakeMinute: 0,
};
const hhmm = (h, m) => `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
const clock12 = (h, m) => `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
const DEFAULT_ACTIVITIES = [
  { name: "Homework", emoji: "📚", weekdays: [2, 3, 4, 5, 6], hour: 16, minute: 0, durationMinutes: 60, blocksGames: true },
].map((a) => ({ id: crypto.randomUUID().toUpperCase(), ...a }));
const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DURATIONS = [15, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

let familyId = null;
let saved = null;        // last config saved from the web
let deviceConfig = null; // what the phone reported
let formLoaded = false;
let baseline = "";       // form state when last loaded or saved, to detect unsaved changes
let lastStatus = null;

// ---------- Feedback ----------
function toast(text, kind = "") {
  const t = document.createElement("div");
  t.className = "toast " + kind; t.textContent = text;
  $("toasts").append(t);
  setTimeout(() => t.remove(), 3600);
}

function confirmBox(title, text, okLabel) {
  return new Promise((resolve) => {
    $("confirmTitle").textContent = title; $("confirmText").textContent = text; $("confirmOk").textContent = okLabel;
    const d = $("confirm");
    d.returnValue = "";
    d.addEventListener("close", () => resolve(d.returnValue === "ok"), { once: true });
    d.showModal();
  });
}

async function busy(button, fn) {
  button.disabled = true;
  try { await fn(); } catch (e) { console.error(e); toast("Couldn't save. Check your connection and try again.", "warn"); }
  finally { button.disabled = false; }
}

// ---------- Sign-in ----------
// iPhone/iPad and installed apps use a full-page redirect (popups can't report back there); computers use a popup.
const useRedirect = /iPhone|iPad|iPod|Android/.test(navigator.userAgent)
  || matchMedia("(display-mode: standalone)").matches || navigator.standalone;
$("signIn").onclick = () => {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  (useRedirect ? signInWithRedirect(auth, provider) : signInWithPopup(auth, provider)).catch((e) => {
    if (e.code === "auth/popup-blocked") return signInWithRedirect(auth, provider);
    if (e.code !== "auth/popup-closed-by-user") toast(e.message, "warn");
  });
};
getRedirectResult(auth).catch((e) => toast("Sign-in didn't finish: " + (e.code || e.message), "warn"));
// Signing out reloads the page so nothing from the previous account stays on screen.
$("signOut").onclick = () => signOut(auth).then(() => location.reload());

let currentUid;
onAuthStateChanged(auth, async (user) => {
  // A different account (or a sign-out) after one was loaded: start clean.
  if (currentUid !== undefined && currentUid !== (user ? user.uid : null)) { location.reload(); return; }
  currentUid = user ? user.uid : null;
  show("loading", false);
  show("who", !!user); show("signedOut", !user);
  if (!user) return;
  $("whoName").textContent = user.email;
  $("avatar").textContent = (user.displayName || user.email || "?").trim()[0];
  show("loading", true);
  let found;
  try {
    found = await getDocs(collection(db, "families"));
  } catch (e) {
    // The database only lets the family's admin accounts in.
    show("loading", false); show("notAllowed", true);
    return;
  }
  show("loading", false);
  if (found.empty) { show("noFamily", true); return; }
  // Both parent accounts share one family: prefer the one this account created, else the oldest.
  const docs = [...found.docs].sort((a, b) => (a.data().createdAt || 0) - (b.data().createdAt || 0));
  const pick = docs.find((d) => d.data().owner === user.uid) || docs[0];
  openFamily(pick.id, pick.data());
});

$("createFamily").onclick = (e) => busy(e.currentTarget, async () => {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  const id = Array.from(bytes, (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("").replace(/(.{5})(?!$)/g, "$1-");
  const data = { owner: auth.currentUser.uid, createdAt: Date.now(), config: "" };
  await setDoc(doc(db, "families", id), data);
  openFamily(id, data);
  toast("Link code created. Enter it on the iPhone.");
});

function openFamily(id, data) {
  familyId = id;
  show("noFamily", false); show("app", true); show("sections", true);
  $("code").textContent = id;
  saved = data.config ? JSON.parse(data.config) : null;
  if (saved) fillForm(saved);
  onSnapshot(doc(db, "families", id, "device", "status"), (snap) => {
    if (!snap.exists()) return;
    const d = snap.data();
    const status = d.status ? JSON.parse(d.status) : null;
    deviceConfig = d.config ? JSON.parse(d.config) : null;
    if (status) { lastStatus = status; renderStatus(live(status)); renderOpenSites(); renderRequest(status); renderWeek(status); }
    if (!formLoaded && deviceConfig) fillForm(deviceConfig);
  });
  if (!saved) setTimeout(() => { if (!formLoaded) fillForm({}); }, 2500);
}

// ---------- Today ----------
function stateColor(state) {
  if (/^Playing/.test(state)) return "green";
  if (/^On break/.test(state)) return "amber";
  if (/^Ready/.test(state)) return "blue";
  if (/^Done/.test(state)) return "red";
  if (/^Session paused/.test(state)) return "amber";
  if (/^Bedtime/.test(state)) return "purple";
  if (/paused/i.test(state)) return "purple";
  return "teal"; // an activity such as Homework
}

function ago(ms) {
  const mins = Math.round((Date.now() - ms) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  return h < 24 ? `${h} h ago` : new Date(ms).toLocaleDateString();
}

// The phone reports only while Nati Time is open, so carry its last report forward to now:
// a running session keeps counting, then turns into a break, and a new day starts at zero.
function live(s) {
  const now = Date.now();
  const at = (ms) => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (new Date(s.updatedAt).toDateString() !== new Date(now).toDateString()) {
    return { ...s, usedMinutes: 0, bonusMinutes: 0, totalMinutes: s.totalMinutes - (s.bonusMinutes || 0), state: "New day: phone hasn't checked in yet" };
  }
  let used = s.usedExact ?? s.usedMinutes, state = s.state;
  const full = () => used >= s.totalMinutes - 0.5;
  if (s.sessionEnd && s.sessionEnd > s.updatedAt) {
    // A session was running at the last report.
    used += Math.max(0, Math.min(now, s.sessionEnd) - s.updatedAt) / 60000;
    const breakEnd = s.sessionEnd + (s.breakMinutes || 0) * 60000;
    if (now < s.sessionEnd) state = `Playing until ${at(s.sessionEnd)}`;
    else if (full()) state = "Done for today";
    else if (now < breakEnd) state = `On break until ${at(breakEnd)}`;
    else state = "Ready (session available)";
  } else if (s.breakUntil && /^On break/.test(s.state) && now >= s.breakUntil) {
    state = full() ? "Done for today" : "Ready (session available)";
  }
  return { ...s, usedMinutes: Math.min(s.totalMinutes, Math.round(used)), state };
}

function renderStatus(s) {
  const color = stateColor(s.state);
  $("statePill").className = "pill " + color;
  $("statePillText").textContent = s.state.split(" (")[0].replace(/ until.*/, "");
  $("state").textContent = s.state;
  const left = Math.max(0, s.totalMinutes - s.usedMinutes);
  $("minsLeft").textContent = left;
  $("statUsed").textContent = s.usedMinutes + "m";
  $("statTotal").textContent = s.totalMinutes + "m";
  $("statBonus").textContent = (s.bonusMinutes || 0) + "m";
  const fraction = s.totalMinutes ? left / s.totalMinutes : 0;
  const ring = $("ringFill");
  ring.style.strokeDashoffset = String(326.7 * (1 - fraction));
  ring.style.stroke = fraction > 0.5 ? "var(--green)" : fraction > 0.2 ? "var(--amber)" : "var(--red)";
  const fresh = Date.now() - s.updatedAt < 3 * 60000;
  $("lastSeen").className = "seen" + (fresh ? " online" : "");
  $("lastSeenText").textContent = fresh ? "Phone online" : "Phone seen " + ago(s.updatedAt);
  const warnings = [];
  if (!s.agreementSigned) warnings.push(["✍️", "The rules aren't signed yet, so games stay locked. Sign below or on the phone."]);
  if (!s.gameApps) warnings.push(["🎮", "No game app chosen on the phone yet (Nati Time → ⚙️ → Apps)."]);
  if (s.screenTimeOK === false) warnings.push(["🚨", "Screen Time permission is OFF on the phone, so nothing is blocked. Open Nati Time on his phone and approve it again."]);
  if (s.limitsPaused) warnings.push(["⏸️", "All limits are paused right now. They turn back on by themselves after 2 hours or at midnight."]);
  if (s.gamesAlsoAllowed > 0) warnings.push(["🎮", `${s.gamesAlsoAllowed} game app(s) are also in "Always allowed" on the phone. They stay timed, but untick them there (Nati Time → ⚙️ → Apps) to keep the lists clean.`]);
  if (s.pinFailsToday >= 3) warnings.push(["🔑", `Someone typed a wrong parent PIN ${s.pinFailsToday} times today on the phone.`]);
  $("warnings").replaceChildren(...warnings.map(([icon, text]) => {
    const div = document.createElement("div"); div.className = "callout";
    const i = document.createElement("span"); i.textContent = icon;
    const t = document.createElement("span"); t.textContent = text;
    div.append(i, t); return div;
  }));
  const sign = $("signStatus");
  sign.className = "pill " + (s.agreementSigned ? "green" : "gray");
  sign.lastElementChild.textContent = s.agreementSigned && s.agreementSignedAt
    ? "Signed " + new Date(s.agreementSignedAt).toLocaleDateString() : "Not signed yet";
}
setInterval(() => { if (lastStatus) renderStatus(live(lastStatus)); }, 15000);

// ---------- Open a website for a while ----------
let pendingGrants = []; // sent from here, not yet confirmed by the phone
function renderOpenSites() {
  const now = Date.now();
  const confirmed = (lastStatus?.openSites || []).filter((g) => g.until > now);
  pendingGrants = pendingGrants.filter((p) => p.until > now && !confirmed.some((c) => c.domain === p.domain) && now - p.sentAt < 10 * 60000);
  const rows = [...confirmed.map((g) => ({ ...g, pending: false })), ...pendingGrants.map((g) => ({ ...g, pending: true }))];
  $("openSites").replaceChildren(...rows.map((g) => {
    const row = document.createElement("div"); row.className = "open-site" + (g.pending ? " pending" : "");
    const name = document.createElement("b"); name.textContent = "🌐 " + g.domain;
    const left = document.createElement("span"); left.className = "left";
    const s = Math.max(0, Math.round((g.until - now) / 1000));
    left.textContent = g.pending ? "waiting for the phone…" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} left`;
    const end = document.createElement("button"); end.type = "button"; end.className = "btn soft sm"; end.textContent = "End";
    end.onclick = () => sendGrant(g.domain, 0, end);
    row.append(name, left, end); return row;
  }));
}
setInterval(renderOpenSites, 1000);

async function sendGrant(domain, minutes, button) {
  if (!saved) { toast("Save your settings once first.", "warn"); return; }
  busy(button, async () => {
    const at = Date.now();
    const recent = (saved.siteGrants || []).filter((g) => at - g.at < 24 * 3600000).slice(-20);
    await write({ ...saved, siteGrants: [...recent, { domain, minutes, at }] });
    if (minutes > 0) {
      pendingGrants.push({ domain, until: at + minutes * 60000, sentAt: at });
      toast(`🌐 ${domain} opens for ${minutes} min the next time Nati Time checks in.`);
    } else {
      pendingGrants = pendingGrants.filter((p) => p.domain !== domain);
      toast(`${domain} will be blocked again.`);
    }
    renderOpenSites();
  });
}

$("grantOpen").onclick = (e) => {
  const domain = cleanDomain($("grantDomain").value);
  if (!domain) { toast("Type a website, like facebook.com.", "warn"); return; }
  sendGrant(domain, parseInt($("grantMinutes").value, 10), e.currentTarget);
  $("grantDomain").value = "";
};
$("grantDomain").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("grantOpen").click(); } });

// ---------- Steppers ----------
document.querySelectorAll(".stepper").forEach((st) => {
  const input = $(st.dataset.for), min = +st.dataset.min, max = +st.dataset.max, step = +st.dataset.step;
  st.querySelectorAll("button").forEach((b) => {
    b.onclick = () => {
      const v = (parseInt(input.value, 10) || 0) + step * +b.dataset.d;
      input.value = Math.min(max, Math.max(min, v));
      onChange();
    };
  });
  input.addEventListener("change", () => { input.value = Math.min(max, Math.max(min, parseInt(input.value, 10) || min)); onChange(); });
});

// ---------- Website chips ----------
const cleanDomain = (raw) => {
  let d = raw.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "");
  d = d.split(/[/#?:\s]/)[0];
  return d.includes(".") ? d : null;
};
const chipLists = {};
function makeChips(id) {
  const box = $(id), list = [];
  const input = document.createElement("input");
  input.placeholder = box.dataset.placeholder; input.setAttribute("aria-label", box.dataset.placeholder);
  const render = () => {
    box.replaceChildren(...list.map((d, i) => {
      const chip = document.createElement("span"); chip.className = "chip"; chip.textContent = d;
      const x = document.createElement("button"); x.type = "button"; x.textContent = "✕"; x.setAttribute("aria-label", "Remove " + d);
      x.onclick = () => { list.splice(i, 1); render(); onChange(); };
      chip.append(x); return chip;
    }), input);
  };
  const add = () => {
    const values = input.value.split(/[,\s]+/).map(cleanDomain).filter(Boolean);
    let added = false;
    for (const v of values) if (!list.includes(v)) { list.push(v); added = true; }
    input.value = ""; render(); input.focus();
    if (added) onChange();
  };
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); }
    if (e.key === "Backspace" && !input.value && list.length) { list.pop(); render(); input.focus(); onChange(); }
  });
  input.addEventListener("blur", () => { if (input.value.trim()) add(); });
  box.addEventListener("click", (e) => { if (e.target === box) input.focus(); });
  chipLists[id] = { get: () => [...list], set: (v) => { list.splice(0, list.length, ...v); render(); } };
  render();
}
makeChips("gameSites"); makeChips("allowedSites");

// Suggested websites: shown until added, one tap puts them on the list (then Save).
const SUGGESTED = [["account.premierleague.com", "Premier League sign-up and login"]];
function renderSuggest() {
  const have = chipLists.allowedSites.get();
  const todo = SUGGESTED.filter(([d]) => !have.includes(d));
  $("allowedSuggest").replaceChildren(...todo.map(([d, why]) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "btn soft sm";
    b.innerHTML = `+ <b></b> <span class="muted"></span>`;
    b.querySelector("b").textContent = d; b.querySelector("span").textContent = "· " + why;
    b.onclick = () => { chipLists.allowedSites.set([...chipLists.allowedSites.get(), d]); onChange(); toast(`Added ${d}. Tap Save to send it to the phone.`); };
    return b;
  }));
  if (todo.length) $("allowedSuggest").prepend(Object.assign(document.createElement("span"), { className: "muted small", textContent: "Suggested:" }));
}

// ---------- Rules ----------
function autoGrow(t) { t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; }
function addRuleRow(text = "", focus = false) {
  const li = document.createElement("li");
  const t = document.createElement("textarea"); t.rows = 1; t.value = text; t.setAttribute("aria-label", "Rule");
  t.addEventListener("input", () => autoGrow(t));
  const x = document.createElement("button"); x.type = "button"; x.className = "icon-btn"; x.textContent = "✕"; x.setAttribute("aria-label", "Remove rule");
  x.onclick = () => { li.remove(); onChange(); };
  li.append(t, x);
  $("rulesList").append(li);
  requestAnimationFrame(() => autoGrow(t));
  if (focus) t.focus();
}
$("addRule").onclick = () => { addRuleRow("", true); onChange(); };

// Standard rules are recognised by how they start, so the parents' own rules are kept.
const STANDARD = [/^I can play /, /^After each game session/, /^Homework and my activities/, /^When I finish my homework/,
  /^I can pause/, /^At bedtime/, /^I will not try/, /^If I keep these rules/];
const currentRules = () => [...document.querySelectorAll("#rulesList textarea")].map((t) => t.value.trim()).filter(Boolean);
function matchRules() {
  const own = currentRules().filter((r) => !STANDARD.some((re) => re.test(r)));
  const std = defaultRules(readForm().limits);
  $("rulesList").replaceChildren();
  [...std.slice(0, -1), ...own, std[std.length - 1]].forEach((r) => addRuleRow(r));
  onChange();
  toast("Rules now match the limits. Save, then sign together.");
}
$("matchRules").onclick = () => matchRules();
$("addMissing").onclick = () => matchRules();
function checkRules() {
  const rules = currentRules().join(" ");
  const missing = [];
  if (!/paus/i.test(rules)) missing.push("pausing");
  if (readForm().limits.bedtimeOn && !/bedtime/i.test(rules)) missing.push("bedtime");
  $("rulesMissing").textContent = missing.join(" and ");
  show("rulesNote", missing.length > 0);
}

function defaultRules(l) {
  return [
    `I can play ${l.gameLabel} and game websites for up to ${l.sessionMinutes} minutes at a time and ${l.dailyMaxMinutes} minutes a day.`,
    `After each game session I take a ${l.breakMinutes}-minute break and do something else.`,
    "Homework and my activities come first. Games stay locked during them.",
    `When I finish my homework, I can ask for ${l.bonusMinutes} bonus minutes.`,
    "I can pause a game session up to 2 times. When I'm done, I take my break.",
    `At bedtime (${clock12(l.bedStartHour, l.bedStartMinute)}) the phone goes to sleep until ${clock12(l.wakeHour, l.wakeMinute)}.`,
    "I will not try to get around the limits or use someone else's phone to play.",
    "If I keep these rules, I will get more freedom over time.",
  ];
}

// ---------- Schedule ----------
function fmtDuration(m) { return m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`; }
function renderEmpty() {
  const list = $("activities");
  const empty = list.querySelector(".empty");
  if (!list.querySelector(".activity") && !empty) {
    const e = document.createElement("div"); e.className = "empty"; e.textContent = "No activities yet. Add homework, classes or practice.";
    list.append(e);
  } else if (list.querySelector(".activity") && empty) empty.remove();
}
function addActivityRow(a, focus = false) {
  const row = $("activityTpl").content.firstElementChild.cloneNode(true);
  row.dataset.id = a.id || crypto.randomUUID().toUpperCase();
  row.querySelector(".emoji").value = a.emoji;
  row.querySelector(".name").value = a.name;
  row.querySelector(".time").value = `${String(a.hour).padStart(2, "0")}:${String(a.minute).padStart(2, "0")}`;
  const dur = row.querySelector(".dur");
  const options = DURATIONS.includes(a.durationMinutes) ? DURATIONS : [...DURATIONS, a.durationMinutes].sort((x, y) => x - y);
  dur.replaceChildren(...options.map((m) => new Option(fmtDuration(m), m)));
  dur.value = a.durationMinutes;
  row.querySelector(".blocks").checked = a.blocksGames !== false;
  const days = row.querySelector(".days");
  DAY_LETTERS.forEach((letter, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = letter; b.dataset.day = i + 1; b.title = DAY_NAMES[i];
    b.setAttribute("aria-pressed", a.weekdays.includes(i + 1));
    if (a.weekdays.includes(i + 1)) b.classList.add("on");
    b.onclick = () => { b.classList.toggle("on"); b.setAttribute("aria-pressed", b.classList.contains("on")); onChange(); };
    days.append(b);
  });
  row.querySelector(".remove").onclick = () => { row.remove(); renderEmpty(); onChange(); };
  $("activities").append(row);
  renderEmpty();
  if (focus) { row.querySelector(".name").select(); row.scrollIntoView({ block: "center" }); }
}
$("addActivity").onclick = () => {
  addActivityRow({ name: "New activity", emoji: "⭐", weekdays: [2], hour: 16, minute: 0, durationMinutes: 60, blocksGames: true }, true);
  onChange();
};

// ---------- Form ----------
function fillForm(cfg) {
  formLoaded = true;
  const l = { ...DEFAULT_LIMITS, ...(cfg.limits || {}) };
  for (const k of ["childName", "gameLabel", "sessionMinutes", "dailyMaxMinutes", "breakMinutes", "bonusMinutes", "maxBonusPerDay"]) $(k).value = l[k];
  $("paused").checked = l.paused;
  $("bedtimeOn").checked = l.bedtimeOn;
  $("bedStart").value = hhmm(l.bedStartHour, l.bedStartMinute);
  $("wakeAt").value = hhmm(l.wakeHour, l.wakeMinute);
  show("bedtimeTimes", l.bedtimeOn);
  $("onlyAllowedSites").checked = l.onlyAllowedSites;
  chipLists.gameSites.set(l.gameSites);
  chipLists.allowedSites.set(l.allowedSites);
  toggleAllowed();
  $("activities").replaceChildren();
  (cfg.activities || DEFAULT_ACTIVITIES).forEach((a) => addActivityRow(a));
  renderEmpty();
  $("rulesList").replaceChildren();
  (cfg.rules && cfg.rules.length ? cfg.rules : defaultRules(l)).forEach((r) => addRuleRow(r));
  $("parentPromise").value = cfg.parentPromise || "I will be fair, explain any change to these rules, and give you more freedom as you show responsibility.";
  updateLabels();
  baseline = JSON.stringify(readForm());
  onChange();
}

function toggleAllowed() { show("allowedWrap", $("onlyAllowedSites").checked); }
$("onlyAllowedSites").addEventListener("change", toggleAllowed);

function updateLabels() {
  const name = $("childName").value.trim() || "Child";
  $("childSigLabel").textContent = `${name}'s signature`;
  $("bonusLabel").textContent = `Give +${parseInt($("bonusMinutes").value, 10) || 0} min bonus`;
}

const num = (id) => Math.max(0, parseInt($(id).value, 10) || 0);
function readForm() {
  const activities = [...document.querySelectorAll("#activities .activity")].map((row) => {
    const [hour, minute] = (row.querySelector(".time").value || "0:0").split(":").map(Number);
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
      paused: $("paused").checked, gameSites: chipLists.gameSites.get(),
      bedtimeOn: $("bedtimeOn").checked,
      bedStartHour: +($("bedStart").value || "21:30").split(":")[0], bedStartMinute: +($("bedStart").value || "21:30").split(":")[1],
      wakeHour: +($("wakeAt").value || "07:00").split(":")[0], wakeMinute: +($("wakeAt").value || "07:00").split(":")[1],
      onlyAllowedSites: $("onlyAllowedSites").checked, allowedSites: chipLists.allowedSites.get(),
    },
    activities,
    rules: [...document.querySelectorAll("#rulesList textarea")].map((t) => t.value.trim()).filter(Boolean),
    parentPromise: $("parentPromise").value.trim(),
  };
}

const isDirty = () => formLoaded && JSON.stringify(readForm()) !== baseline;
function onChange() {
  updateLabels();
  checkRules();
  renderSuggest();
  $("saveBar").classList.toggle("show", isDirty());
}
$("form").addEventListener("input", onChange);
$("form").addEventListener("change", onChange);
window.addEventListener("beforeunload", (e) => { if (isDirty()) e.preventDefault(); });

$("discard").onclick = () => { fillForm(saved || deviceConfig || {}); toast("Changes discarded."); };

async function write(cfg) {
  await updateDoc(doc(db, "families", familyId), { config: JSON.stringify(cfg), updatedAt: Date.now() });
  saved = cfg;
}

$("form").onsubmit = (e) => {
  e.preventDefault();
  const button = document.querySelector('#saveBar [type="submit"]');
  busy(button, async () => {
    const form = readForm();
    if (form.activities.some((a) => !a.weekdays.length)) { toast("Each activity needs at least one day.", "warn"); return; }
    await write({ ...(saved || {}), ...form, version: Date.now() });
    baseline = JSON.stringify(form);
    onChange();
    toast("Saved ✅ The phone picks it up next time Nati Time is open.");
  });
};

$("bonus").onclick = (e) => {
  if (!saved) { toast("Save your settings once first.", "warn"); return; }
  busy(e.currentTarget, async () => {
    await write({ ...saved, bonusAt: Date.now() });
    toast(`🎁 +${saved.limits?.bonusMinutes ?? 15} min bonus sent.`);
  });
};

$("lockToday").onclick = async (e) => {
  if (!saved) { toast("Save your settings once first.", "warn"); return; }
  const button = e.currentTarget;
  if (!(await confirmBox("Lock games for today?", "Game apps and game websites stay locked until tomorrow.", "Lock games"))) return;
  busy(button, async () => {
    await write({ ...saved, lockTodayAt: Date.now() });
    toast("🔒 Games locked for today.");
  });
};

$("copyCode").onclick = async (e) => {
  await navigator.clipboard.writeText(familyId);
  e.currentTarget.textContent = "Copied ✓";
  setTimeout(() => { $("copyCode").textContent = "Copy"; }, 1800);
};

// ---------- Signing pads. Points are stored 0...1, the same format the iPhone app uses. ----------
const pads = {};
function makePad(id) {
  const canvas = $(id), ctx = canvas.getContext("2d");
  const pad = { strokes: [], current: null };
  const ink = () => getComputedStyle(document.body).color;
  const size = () => {
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    canvas.width = r.width * dpr; canvas.height = r.height * dpr; draw();
  };
  const draw = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 3 * (window.devicePixelRatio || 1); ctx.lineCap = ctx.lineJoin = "round"; ctx.strokeStyle = ink();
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

$("agree").onclick = (e) => {
  if (!saved) { toast("Save your settings once first.", "warn"); return; }
  if (isDirty()) { toast("You have unsaved changes. Save them first, then sign.", "warn"); return; }
  if (pads.childSig.isEmpty() || pads.parentSig.isEmpty()) { toast("Both of you need to sign.", "warn"); return; }
  busy(e.currentTarget, async () => {
    const signedAgreement = {
      rules: saved.rules, parentPromise: saved.parentPromise,
      child: { strokes: pads.childSig.strokes }, parent: { strokes: pads.parentSig.strokes },
      signedAt: Date.now(),
    };
    await write({ ...saved, signedAgreement });
    pads.childSig.clear(); pads.parentSig.clear();
    toast("✍️ Signed! Games unlock the next time Nati Time is open.");
  });
};

// ---------- Installable app (PWA) ----------
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js", { scope: "/family/" }).catch(() => {});
let installPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installPrompt = e; show("installBtn", true); });
$("installBtn").onclick = async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null; show("installBtn", false);
};
window.addEventListener("appinstalled", () => { show("installBtn", false); toast("Installed ✅ Open Family Time from your home screen."); });
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
if (/iPhone|iPad|iPod/.test(navigator.userAgent) && !standalone) show("iosHint", true);

// ---------- Refresh (an installed app has no browser reload button) ----------
$("refreshBtn").onclick = async () => {
  if (isDirty() && !(await confirmBox("Discard unsaved changes?", "Refreshing reloads the saved settings.", "Refresh"))) return;
  $("refreshBtn").classList.add("spin");
  formLoaded = false; // skip the unsaved-changes warning, the parent already chose
  location.reload();
};

$("bedtimeOn").addEventListener("change", () => show("bedtimeTimes", $("bedtimeOn").checked));

// ---------- "Ask for more time" from the phone ----------
let answeredIds = new Set();
function renderRequest(s) {
  const r = s.request;
  const pending = r && r.state === "pending" && !answeredIds.has(r.id)
    && new Date(r.at).toDateString() === new Date().toDateString();
  show("requestBox", !!pending);
  if (!pending) return;
  const name = (saved?.limits?.childName || deviceConfig?.limits?.childName || "Your child");
  $("requestTitle").textContent = `${name} asks for ${r.minutes} more minutes · ${new Date(r.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
  $("requestReason").textContent = r.reason ? `“${r.reason}”` : "";
  $("requestMinutes").value = String(r.minutes);
  if (![...$("requestMinutes").options].some((o) => o.value === String(r.minutes))) $("requestMinutes").add(new Option(`${r.minutes} min`, r.minutes), 0), $("requestMinutes").value = String(r.minutes);
}
async function answer(approved, button) {
  const r = lastStatus?.request;
  if (!r || !saved) { toast("Save your settings once first.", "warn"); return; }
  busy(button, async () => {
    const at = Date.now();
    const minutes = approved ? parseInt($("requestMinutes").value, 10) : 0;
    const recent = (saved.requestReplies || []).filter((x) => at - x.at < 7 * 86400000).slice(-20);
    await write({ ...saved, requestReplies: [...recent, { id: r.id, approved, minutes, at }] });
    answeredIds.add(r.id);
    show("requestBox", false);
    toast(approved ? `✅ Approved +${minutes} min. The phone gets it when Nati Time checks in.` : "Declined.");
  });
}
$("approveReq").onclick = (e) => answer(true, e.currentTarget);
$("declineReq").onclick = (e) => answer(false, e.currentTarget);

// ---------- This week chart ----------
function renderWeek(s) {
  const days = s.history || [];
  if (!days.length) return;
  const max = s.dailyMax || 60;
  const top = Math.max(max * 1.25, ...days.map((d) => d.minutes)) || 1;
  const todayKey = days[days.length - 1].day;
  const chart = $("weekChart");
  chart.replaceChildren(...days.map((d) => {
    const bar = document.createElement("div"); bar.className = "bar" + (d.day === todayKey ? " today" : "");
    const value = document.createElement("b"); value.textContent = d.minutes ? d.minutes + "m" : "–";
    const col = document.createElement("div"); col.className = "col";
    const fill = document.createElement("div"); fill.className = "fill" + (d.minutes > max ? " over" : "");
    fill.style.height = (d.minutes / top * 100) + "%";
    fill.title = `${d.day}: ${d.minutes} min`;
    col.append(fill);
    const label = document.createElement("span"); label.className = "day";
    const date = new Date(d.day + "T12:00:00");
    label.textContent = d.day === todayKey ? "Today" : date.toLocaleDateString([], { weekday: "short" });
    bar.append(value, col, label);
    return bar;
  }));
  const line = document.createElement("div"); line.className = "maxline";
  // Bars sit between the value row (~18px) and day label (~18px); place the line at the max.
  requestAnimationFrame(() => {
    const col = chart.querySelector(".col");
    if (!col) return;
    const colBox = col.getBoundingClientRect(), chartBox = chart.getBoundingClientRect();
    line.style.top = (colBox.bottom - chartBox.top - colBox.height * (max / top)) + "px";
  });
  chart.append(line);
  const total = days.reduce((a, d) => a + d.minutes, 0);
  $("weekTotal").textContent = `${total} min this week · ${Math.round(total / 7)} a day on average`;
}

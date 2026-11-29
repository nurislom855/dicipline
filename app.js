const $ = id => document.getElementById(id);
const OY = ["yanvar","fevral","mart","aprel","may","iyun","iyul","avgust","sentabr","oktabr","noyabr","dekabr"];
const HK = ["Ya","Du","Se","Cho","Pa","Ju","Sha"];
const NUM = ["fan1_min","fan2_min","sport_min","pages","water"];

// Sanalar "YYYY-MM-DD" ko'rinishida, Toshkent vaqti bo'yicha (baza qoidalari bilan bir xil)
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent" }).format(new Date());
const D = s => new Date(s + "T00:00:00Z");
const iso = d => d.toISOString().slice(0, 10);
const add = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const short = s => D(s).getUTCDate() + "-" + OY[D(s).getUTCMonth()];
const hours = m => Math.round(m / 6) / 10 + " soat";
const clock = v => v == null ? "–" : String(Math.floor(v % 1440 / 60)).padStart(2, "0") + ":" + String(v % 60).padStart(2, "0");

function range(p, off) {
  const t = today();
  if (p === "week") { const a = add(t, -((D(t).getUTCDay() + 6) % 7) + off * 7); return [...Array(7)].map((_, i) => add(a, i)); }
  const y = D(t).getUTCFullYear(), m = D(t).getUTCMonth() + off;
  const first = iso(new Date(Date.UTC(y, m, 1))), n = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return [...Array(n)].map((_, i) => add(first, i));
}
function el(tag, text, cls) { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; }
function tr(cells, head, cls) { const r = el("tr", undefined, cls); cells.forEach(c => r.append(el(head ? "th" : "td", c))); return r; }
const say = text => { $("status").textContent = text; };

const sb = window.supabase && window.CONFIG ? window.supabase.createClient(CONFIG.url, CONFIG.key) : null;
let uid = null, profiles = [], mine = {}, signup = false;
let dayOff = 0, rp = "week", roff = 0, lp = "week", who = null, ticket = 0;

async function q(promise) { const { data, error } = await promise; if (error) throw error; return data; }
async function allLogs(id) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const page = await q(sb.from("logs").select("*").eq("user_id", id).order("day").range(from, from + 999));
    out.push(...page);
    if (page.length < 1000) return Object.fromEntries(out.map(r => [r.day, r]));
  }
}
const me = () => profiles.find(p => p.id === uid) || { name: "", fan1: "1-fan", fan2: "2-fan" };
function streak(days) { let d = today(), c = 0; if (!days[d]?.points) d = add(d, -1); while (days[d]?.points) { c++; d = add(d, -1); } return c; }

async function guard(fn) {
  try { await fn(); }
  catch (e) { console.error(e); say("Amal bajarilmadi: " + (e.message || "internetni tekshiring") + ". Qayta urinib ko‘ring."); }
}

/* Bugun */
function renderDay() {
  const day = add(today(), dayOff), e = mine[day] || {};
  $("dayTitle").textContent = (dayOff === 0 ? "Bugun, " : dayOff === -1 ? "Kecha, " : "") + short(day);
  $("prev").disabled = dayOff <= -6; $("next").disabled = dayOff >= 0;
  $("l1").textContent = me().fan1; $("l2").textContent = me().fan2;
  NUM.forEach(k => { $(k).value = e[k] || ""; });
  // Tungi uyqu oldingi kunga yoziladi: soat 00:00 dan keyin yotilsa ham
  const night = add(day, -1), closed = dayOff <= -6;
  $("bedTitle").textContent = short(night) + " kechasi yotish";
  $("bedHint").textContent = closed ? "Bu kechani o‘zgartirish muddati o‘tgan."
    : "00:00 dan keyin yotgan bo‘lsangiz ham shu yerga. 23:00 gacha 10, 00:00 gacha 5 ball.";
  $("bedtime").value = (mine[night]?.bedtime || "").slice(0, 5);
  $("bedtime").disabled = closed;
  $("wake_time").value = (e.wake_time || "").slice(0, 5);
  $("pts").textContent = $("bar").value = e.points || 0;
  $("streak").textContent = streak(mine);
}
async function saveLog(day, values) {
  const row = await q(sb.from("logs").upsert({ user_id: uid, day, ...values }, { onConflict: "user_id,day" }).select().single());
  mine[row.day] = row;
}
$("logForm").onsubmit = ev => { ev.preventDefault(); guard(async () => {
  const day = add(today(), dayOff), v = { wake_time: $("wake_time").value || null };
  const night = add(day, -1), bed = $("bedtime").value || null;
  const bedChanged = !$("bedtime").disabled && bed !== ((mine[night]?.bedtime || "").slice(0, 5) || null);
  if (bedChanged && bed && bed >= "08:00" && bed < "18:00")
    return say("Yotish vaqti kunduzga to‘g‘ri kelyapti. 24 soatlik ko‘rinishda yozing: kechki 11 bu 23:00, tungi 12 bu 00:00.");
  NUM.forEach(k => { v[k] = Math.max(0, Math.round(+$(k).value || 0)); });
  if (bedChanged) await saveLog(night, { bedtime: bed });
  await saveLog(day, v); renderDay();
  say(bedChanged ? "Saqlandi. Yotish vaqti " + short(night) + " hisobiga yozildi." : "Saqlandi.");
}); };
$("prev").onclick = () => { dayOff--; renderDay(); };
$("next").onclick = () => { dayOff++; renderDay(); };

/* Ibodat (shaxsiy) */
const PRAYERS = ["bomdod","peshin","asr","shom","xufton"];
const COUNTS = ["salovat","istigfor"];
let worship = {}, iOff = 0;
const prayed = r => r ? PRAYERS.filter(k => r[k]).length : 0;
function fillWorship() {
  const day = add(today(), iOff), e = worship[day] || {};
  $("iTitle").textContent = (iOff === 0 ? "Bugun, " : iOff === -1 ? "Kecha, " : "") + short(day);
  $("iprev").disabled = iOff <= -6; $("inext").disabled = iOff >= 0;
  $("worshipForm").dataset.day = day;
  PRAYERS.forEach(k => { $(k).checked = !!e[k]; });
  COUNTS.forEach(k => { $(k).value = e[k] || ""; showCount(k); });
  disarm();
}
function worshipStats() {
  const tiles = [];
  for (const [p, label] of [["week", "shu hafta"], ["month", "shu oy"]]) {
    const ds = range(p, 0).filter(d => d <= today()), sum = f => ds.reduce((a, d) => a + f(worship[d]), 0);
    tiles.push([sum(prayed) + " / " + ds.length * 5, "namoz, " + label], [sum(r => r?.salovat || 0), "salovat, " + label], [sum(r => r?.istigfor || 0), "istig‘for, " + label]);
  }
  let d = today(), c = 0; if (prayed(worship[d]) < 5) d = add(d, -1); while (prayed(worship[d]) === 5) { c++; d = add(d, -1); }
  tiles.push([c, "kun ketma-ket 5 vaqt"]);
  $("iStats").replaceChildren(...tiles.map(([v, l]) => { const t = el("div", undefined, "tile"); t.append(el("div", v, "big"), el("small", l)); return t; }));
  const rows = Object.keys(worship).sort().reverse().slice(0, 14).map(k => worship[k]);
  $("iTable").replaceChildren(...(rows.length ? [tr(["Kun", "Namoz", "Salovat", "Istig‘for"], true), ...rows.map(r => tr([short(r.day), prayed(r) + " / 5", r.salovat, r.istigfor]))] : [tr(["Hali yozuv yo‘q."])]));
}
function showCount(k) {
  const v = +$(k).value || 0;
  $(k + "Num").textContent = v;
  $(k + "Round").textContent = "33 talik davra: " + (v && v % 33 === 0 ? 33 : v % 33) + " / 33 · to‘liq davra: " + Math.floor(v / 33);
}
// Har bir bosish darhol ekranda, bazaga esa qisqa tanaffusdan keyin ketma-ket yoziladi
let pending = new Map(), saveWait = null, saving = Promise.resolve();
function changed() {
  const day = $("worshipForm").dataset.day; if (!day || !uid) return;
  const row = { user_id: uid, day };
  PRAYERS.forEach(k => { row[k] = $(k).checked; });
  COUNTS.forEach(k => { row[k] = Math.min(100000, Math.max(0, Math.round(+$(k).value || 0))); showCount(k); });
  worship[day] = row; pending.set(day, row); worshipStats();
  $("iSaved").textContent = "Saqlanmoqda…";
  clearTimeout(saveWait); saveWait = setTimeout(flush, 800);
}
function flush() {
  clearTimeout(saveWait);
  saving = saving.then(async () => {
    for (const [day, row] of [...pending]) {
      if (row.user_id !== uid) { pending.delete(day); continue; }
      await q(sb.from("worship").upsert(row, { onConflict: "user_id,day" }));
      if (pending.get(day) === row) pending.delete(day);
    }
    if (!pending.size) $("iSaved").textContent = "Saqlandi.";
  }).catch(e => {
    console.error(e); $("iSaved").textContent = "Saqlanmadi. Internetni tekshiring, qayta urinilmoqda…";
    clearTimeout(saveWait); saveWait = setTimeout(flush, 5000);
  });
  return saving;
}
document.addEventListener("visibilitychange", () => { if (document.hidden && pending.size) flush(); });
addEventListener("beforeunload", e => { if (pending.size) { flush(); e.preventDefault(); } });
async function renderWorship() {
  const id = uid, from = add(today(), -400);
  await flush();
  const list = await q(sb.from("worship").select("*").eq("user_id", id).gte("day", from));
  if (id !== uid) return;
  worship = Object.fromEntries(list.map(r => [r.day, r]));
  pending.forEach((row, day) => { worship[day] = row; });
  fillWorship(); worshipStats();
}
$("worshipForm").onsubmit = ev => ev.preventDefault();
$("worshipForm").oninput = changed;
function setCount(k, v) { $(k).value = Math.min(100000, Math.max(0, v)); changed(); }
document.querySelectorAll("[data-tap]").forEach(b => b.onclick = () => {
  const k = b.dataset.tap; if (!$("worshipForm").dataset.day) return;
  disarm(); setCount(k, (+$(k).value || 0) + 1);
  if (+$(k).value % 33 === 0) navigator.vibrate?.(200);
});
document.querySelectorAll("[data-minus]").forEach(b => b.onclick = () => { disarm(); setCount(b.dataset.minus, (+$(b.dataset.minus).value || 0) - 1); });
// Tasodifan o'chib ketmasligi uchun nollash ikki marta bosiladi
function disarm() { document.querySelectorAll("[data-reset]").forEach(b => { b.textContent = "Nollash"; delete b.dataset.armed; }); }
document.querySelectorAll("[data-reset]").forEach(b => b.onclick = () => {
  if (!b.dataset.armed) { disarm(); b.dataset.armed = "1"; b.textContent = "Rostdan nollansinmi?"; return; }
  disarm(); setCount(b.dataset.reset, 0);
});
$("iprev").onclick = () => { iOff--; fillWorship(); };
$("inext").onclick = () => { iOff++; fillWorship(); };

/* Fanlar va taymer */
const timerKey = () => "timer:" + uid;
function getTimer() { try { return JSON.parse(localStorage.getItem(timerKey())); } catch { return null; } }
function setTimer(t) { try { t ? localStorage.setItem(timerKey(), JSON.stringify(t)) : localStorage.removeItem(timerKey()); } catch {} }
function renderSubjects() {
  const week = range("week", 0), month = range("month", 0), running = getTimer();
  $("fan1").value = me().fan1; $("fan2").value = me().fan2;
  $("subjects").replaceChildren(...[1, 2].map(n => {
    const k = "fan" + n + "_min", sum = keys => keys.reduce((a, d) => a + (mine[d]?.[k] || 0), 0);
    const box = el("div", undefined, "tile"), btn = el("button", "Taymerni boshlash");
    box.append(el("b", me()["fan" + n]), el("small", "Hafta: " + hours(sum(week))), el("small", "Oy: " + hours(sum(month))), el("small", "Jami: " + hours(sum(Object.keys(mine)))));
    if (running?.n === n) { btn.textContent = "To‘xtatish (" + Math.floor((Date.now() - running.start) / 60000) + " daq)"; btn.className = "main"; btn.dataset.running = "1"; }
    btn.disabled = !!running && running.n !== n;
    btn.onclick = () => guard(async () => {
      if (!running) { setTimer({ n, start: Date.now() }); return renderSubjects(); }
      btn.disabled = true;
      const mins = Math.min(720, Math.floor((Date.now() - running.start) / 60000)), day = today();
      if (mins > 0) await saveLog(day, { [k]: Math.min(1440, (mine[day]?.[k] || 0) + mins) });
      setTimer(null); renderSubjects(); say(mins > 0 ? mins + " daqiqa qo‘shildi." : "1 daqiqadan kam, qo‘shilmadi.");
    });
    box.append(btn); return box;
  }));
}
setInterval(() => { const t = getTimer(), b = document.querySelector("[data-running]"); if (t && b) b.textContent = "To‘xtatish (" + Math.floor((Date.now() - t.start) / 60000) + " daq)"; }, 15000);
async function saveProfile(values) {
  const row = await q(sb.from("profiles").update(values).eq("id", uid).select().single());
  profiles = profiles.map(p => p.id === uid ? row : p);
}
$("fanForm").onsubmit = ev => { ev.preventDefault(); guard(async () => {
  const fan1 = $("fan1").value.trim(), fan2 = $("fan2").value.trim();
  if (!fan1 || !fan2) return say("Ikkala fan nomini ham kiriting.");
  await saveProfile({ fan1, fan2 }); renderSubjects(); say("Fan nomlari saqlandi.");
}); };
$("nameForm").onsubmit = ev => { ev.preventDefault(); guard(async () => {
  const name = $("pName").value.trim(); if (!name) return say("Ism kiriting.");
  await saveProfile({ name }); say("Ism saqlandi.");
}); };

/* Vazifalar */
async function renderTasks() {
  const list = await q(sb.from("tasks").select("*").order("done").order("created_at", { ascending: false }).limit(200));
  $("tasks").replaceChildren(...(list.length ? list.map(t => {
    const li = el("li", undefined, t.done ? "done" : ""), box = el("input"), del = el("button", "O‘chirish");
    box.type = "checkbox"; box.checked = t.done; box.setAttribute("aria-label", "Bajarildi: " + t.title);
    box.onchange = () => guard(async () => { await q(sb.from("tasks").update({ done: box.checked }).eq("id", t.id)); await renderTasks(); });
    del.onclick = () => guard(async () => { await q(sb.from("tasks").delete().eq("id", t.id)); await renderTasks(); });
    li.append(box, el("span", t.title), del); return li;
  }) : [el("li", "Hozircha vazifa yo‘q.")]));
}
$("taskForm").onsubmit = ev => { ev.preventDefault(); guard(async () => {
  const title = $("taskTitle").value.trim(); if (!title) return;
  await q(sb.from("tasks").insert({ title })); $("taskTitle").value = ""; await renderTasks();
}); };

/* Hisobot */
async function renderReport() {
  const n = ++ticket;
  profiles = await q(sb.from("profiles").select("*").order("name"));
  if (!profiles.some(p => p.id === who)) who = uid;
  const days = who === uid ? mine : await allLogs(who);
  if (n !== ticket) return;
  $("who").replaceChildren(...profiles.map(p => { const o = el("option", p.name + (p.id === uid ? " (men)" : "")); o.value = p.id; return o; }));
  $("who").value = who;
  const p = profiles.find(x => x.id === who), ds = range(rp, roff);
  const rows = ds.map(d => days[d]).filter(Boolean), sum = k => rows.reduce((a, r) => a + r[k], 0);
  const beds = rows.map(r => r.bedtime && r.bedtime.split(":").slice(0, 2).map(Number)).filter(b => b && (b[0] >= 18 || b[0] < 12)).map(([h, m]) => h * 60 + m + (h < 12 ? 1440 : 0));
  const wakes = rows.map(r => r.wake_time && r.wake_time.split(":").slice(0, 2).map(Number)).filter(w => w && w[0] >= 3 && w[0] < 15).map(([h, m]) => h * 60 + m);
  $("rtitle").textContent = rp === "week" ? short(ds[0]) + " – " + short(ds[6]) : OY[D(ds[0]).getUTCMonth()] + " " + D(ds[0]).getUTCFullYear();
  $("rnext").disabled = roff >= 0;
  $("tiles").replaceChildren(...[[sum("points"), "jami ball"], [rows.length ? Math.round(sum("points") / rows.length) : 0, "o‘rtacha kunlik ball"],
    [hours(sum("fan1_min")), p.fan1], [hours(sum("fan2_min")), p.fan2], [hours(sum("sport_min")), "badan tarbiya"],
    [clock(beds.length ? Math.round(beds.reduce((a, b) => a + b, 0) / beds.length) : null), "o‘rtacha yotish vaqti"],
    [clock(wakes.length ? Math.round(wakes.reduce((a, b) => a + b, 0) / wakes.length) : null), "o‘rtacha turish vaqti"],
    [sum("pages"), "bet kitob"], [sum("water"), "stakan suv"]].map(([v, l]) => { const t = el("div", undefined, "tile"); t.append(el("div", v, "big"), el("small", l)); return t; }));
  $("chart").replaceChildren(...ds.map(d => { const i = el("i"), v = days[d]?.points || 0; i.style.height = v + "%"; i.title = short(d) + ": " + v + " ball"; return i; }));
  $("xl").replaceChildren(...ds.map((d, i) => el("span", rp === "week" ? HK[D(d).getUTCDay()] : i % 5 === 0 ? i + 1 : "")));
  $("dtable").replaceChildren(...(rows.length ? [tr(["Kun", p.fan1, p.fan2, "Sport", "Turdi", "Tunda yotdi", "Bet", "Suv", "Ball"], true),
    ...rows.slice().reverse().map(r => tr([short(r.day), r.fan1_min, r.fan2_min, r.sport_min, (r.wake_time || "–").slice(0, 5), (r.bedtime || "–").slice(0, 5), r.pages, r.water, r.points]))] : [tr(["Bu davrda yozuv yo‘q."])]));
}
$("rp").onclick = e => { if (e.target.dataset.p) { rp = e.target.dataset.p; roff = 0; route(); } };
$("rprev").onclick = () => { roff--; route(); };
$("rnext").onclick = () => { roff++; route(); };
$("who").onchange = e => { who = e.target.value; route(); };

/* Reyting */
async function renderBoard() {
  const period = lp, ds = period === "all" ? null : range(period, 0);
  const list = await q(sb.rpc("leaderboard", { from_day: ds ? ds[0] : "2000-01-01", to_day: today() }));
  if (period !== lp) return;
  let rank = 0, last = null;
  $("board").replaceChildren(tr(["O‘rin", "Ism", "Ball", "Fanlar", "Sport", "Kitob", "Yotish", "Turish"], true), ...list.map((r, i) => {
    if (r.points !== last) { rank = i + 1; last = r.points; }
    return tr([rank, r.name + (r.user_id === uid ? " (men)" : ""), r.points, hours(r.study_min), r.sport_days + " kun", r.pages + " bet", clock(r.avg_bed_min), clock(r.avg_wake_min)], false, r.user_id === uid ? "me" : "");
  }));
}
$("lp").onclick = e => { if (e.target.dataset.p) { lp = e.target.dataset.p; route(); } };

/* Yutuqlar */
function renderBadges() {
  const rows = Object.values(mine), sum = f => rows.reduce((a, r) => a + f(r), 0);
  let best = 0, run = 0, prev = null;
  rows.filter(r => r.points > 0).map(r => r.day).sort().forEach(d => { run = prev && add(prev, 1) === d ? run + 1 : 1; prev = d; best = Math.max(best, run); });
  $("badges").replaceChildren(...[
    ["Bir hafta uzluksiz", "7 kun ketma-ket ball yig‘ing", best, 7],
    ["Bir oy uzluksiz", "30 kun ketma-ket ball yig‘ing", best, 30],
    ["Bilimdon", "Fanlarga jami 20 soat", Math.floor(sum(r => r.fan1_min + r.fan2_min) / 60), 20],
    ["Sportchi", "10 kun badan tarbiya", sum(r => r.sport_min > 0 ? 1 : 0), 10],
    ["Kitobxon", "300 bet o‘qing", sum(r => r.pages), 300],
    ["Mukammal kun", "Bir kunda 100 ball", sum(r => r.points === 100 ? 1 : 0), 1],
    ["Ming ball", "Jami 1000 ball", sum(r => r.points), 1000]
  ].map(([name, text, have, need]) => {
    const done = have >= need, box = el("div", undefined, "tile badge" + (done ? "" : " off")), bar = el("progress");
    bar.max = need; bar.value = Math.min(have, need);
    box.append(el("b", name + (done ? " ✓" : "")), el("small", text + " — " + Math.min(have, need) + " / " + need), bar); return box;
  }));
}

/* Sahifalar */
const VIEWS = { bugun: renderDay, ibodat: renderWorship, fanlar: renderSubjects, vazifalar: renderTasks, hisobot: renderReport, reyting: renderBoard, yutuqlar: renderBadges, profil: () => { $("pName").value = me().name; } };
function route() {
  if (!uid) return;
  const v = Object.hasOwn(VIEWS, location.hash.slice(1)) ? location.hash.slice(1) : "bugun";
  document.querySelectorAll("[data-view]").forEach(s => { s.hidden = s.dataset.view !== v; });
  document.querySelectorAll("#nav a").forEach(a => a.hash === "#" + v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  for (const [box, val] of [["rp", rp], ["lp", lp]]) $(box).querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.p === val));
  say(""); guard(async () => VIEWS[v]());
}
addEventListener("hashchange", route);

/* Kirish */
$("authSwitch").onclick = () => {
  signup = !signup;
  $("nameRow").hidden = !signup; $("aName").required = signup;
  $("authTitle").textContent = $("authBtn").textContent = signup ? "Ro‘yxatdan o‘tish" : "Kirish";
  $("authSwitch").textContent = signup ? "Hisobim bor, kiraman" : "Hisobim yo‘q, ro‘yxatdan o‘taman";
  $("aPass").autocomplete = signup ? "new-password" : "current-password";
};
$("authForm").onsubmit = ev => { ev.preventDefault(); guard(async () => {
  $("authBtn").disabled = true; say("Kutib turing…");
  try {
    const cred = { email: $("aEmail").value.trim(), password: $("aPass").value };
    if (signup) {
      const data = await q(sb.auth.signUp({ ...cred, options: { data: { name: $("aName").value.trim() }, emailRedirectTo: location.origin + location.pathname } }));
      if (!data.session) say("Emailingizga yuborilgan havola orqali hisobni tasdiqlang, keyin kiring.");
    } else await q(sb.auth.signInWithPassword(cred));
  } finally { $("authBtn").disabled = false; }
}); };
$("logout").onclick = () => guard(async () => { await flush(); await q(sb.auth.signOut()); location.hash = ""; });

async function start(session) {
  const id = session?.user.id || null;
  if (id && id === uid) return;
  uid = id; mine = {}; profiles = []; who = id; dayOff = 0;
  $("auth").hidden = !!id; $("app").hidden = true; $("logout").hidden = !id;
  $("tasks").replaceChildren();
  worship = {}; iOff = 0; pending.clear(); clearTimeout(saveWait); $("worshipForm").reset(); delete $("worshipForm").dataset.day; $("iStats").replaceChildren(); $("iTable").replaceChildren();
  if (!id) return say("");
  say("Yuklanmoqda…");
  await guard(async () => {
    const [p, logs] = await Promise.all([q(sb.from("profiles").select("*").order("name")), allLogs(id)]);
    if (uid !== id) return;
    profiles = p; mine = logs; $("app").hidden = false; route();
  });
  if (uid === id && $("app").hidden) uid = null;
}
// setTimeout: Supabase callback ichida to'g'ridan-to'g'ri so'rov yubormaslik kerak
if (sb) sb.auth.onAuthStateChange((_, session) => setTimeout(() => start(session), 0));
else say("Supabase kutubxonasi yuklanmadi. Internetni tekshirib, sahifani yangilang.");

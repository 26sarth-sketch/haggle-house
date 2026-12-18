"use client";
// THE FRONTEND: everything the player sees and taps on their phone.
// It never knows the secret values; it only shows what the server sends back.
import { useEffect, useRef, useState } from "react";
import { ItemArt, itemFile } from "./Art";
import { POWER_INFO, START_POWERS, randomPower, type PowerKey, type Powers, type Prize } from "./Powers";
import Auction, { preloadFirstLot, type LotResult } from "./Auction";
import Tutorial from "./Tutorial";
import DailyResult, { dailyShare } from "./DailyResult";
import ShareCard, { type ShareData } from "./ui/ShareCard";
import { Overlay, Panel, useZoom } from "./ui/Popup";
import Counter from "./Counter";
import { Shutter, Taps } from "./ui/Fx";
import Home, { AskName } from "./Home";
import Morning, { Evening } from "./Morning";
import GameOver, { Board, Rate, type XpGain } from "./GameOver";
import Verdict, { type Reveal } from "./Verdict";
import { DEFAULT_LOOK, LookContext, StylePicker, loadLook, saveLook, styleOf, type Look } from "./Cosmetics";
import { addRun, dailyNumber, loadBoard, loadDaily, saveDaily, type DailyOutcome, type DailySave, type Run } from "@/lib/progress";
import Backdrop, { type Place } from "./ui/Backdrop";
import { buzz } from "@/lib/haptics";
import { loadMusic, loadMuted, setMuted as saveMuted, setMusic as saveMusic, sfx, startMusic } from "@/lib/sound";
import { DEFAULT_SPEED, loadSpeed, saveSpeed, type Speed } from "@/lib/pacing";
import Workbench, { type BenchItem } from "./Workbench";
import Missions from "./Missions";
import Album from "./Album";
import { ALBUM_SIZE, albumPerks, collect, loadAlbum } from "@/lib/album";
import { MISSION_STARS, MISSION_XP, isDone, missionsFor, type Mission, type MissionEvent } from "@/lib/missions";
import type { Grade } from "@/lib/game/restore";
import { levelFor, xpForGame } from "@/lib/levels";

// ---------- Types matching the server's responses ----------
interface PublicCustomer {
  id: string;
  key: string;
  role: "seller" | "buyer";
  name: string;
  emoji: string;
  tagline: string;
  patience: number;
  item?: { name: string; emoji: string; category: string; visibleClue: string; hiddenClue: string };
  askPrice?: number;
  token: string;
}
interface TraceStep { tool: string; note: string }
interface PlanInfo { day: number; news: string; reasoning: string; source: "gemini" | "fallback"; patience: number; trace: TraceStep[]; error: string | null }
type DayResp = { plan: PlanInfo; customers: PublicCustomer[] };
interface ShelfItem { token: string; name: string; emoji: string; category: string; paid: number; isFake: boolean; trueValue: number; restored?: boolean }
interface ChatLine { who: "player" | "customer"; text: string }
interface AIInfo { reasoning: string; trace: TraceStep[]; source: "gemini" | "fallback"; model?: string; ms?: number; corrected?: string | null; error?: string | null; hidden?: boolean }
interface HaggleRecord { role: "seller" | "buyer"; category: string; openingPct: number; rounds: number; outcome: "deal" | "walk" | "pass"; inspected: boolean; boughtFake: boolean }

interface Haggle {
  customer: PublicCustomer;
  item: { name: string; emoji: string; category: string; visibleClue: string; hiddenClue: string };
  shelfItem?: ShelfItem; // when the customer is a buyer
  standing: number;
  firstStanding: number;
  stateToken?: string;
  round: number;
  transcript: ChatLine[];
  inspected: boolean;
  done: boolean;
  firstOffer?: number;
  outcome?: "deal" | "walk";
  xray?: boolean; // X-Ray result: true = fake
  charmed?: boolean;
  gain?: number; // profit, once you've sold it
  brag?: ShareData; // a share card, earned by a huge sale
}

type Screen = "tutorial" | "daily" | "dailyResult" | "welcome" | "loading" | "dayIntro" | "auction" | "bench" | "shop" | "dayEnd" | "gameOver";

const START_CASH = 5000;
const MAX_STRIKES = 3;
const FAKE_SPOTTED_BONUS = 150;
const BIG_SALE = 800; // profit on one sale that earns a share card
const DAILY_CASH = 8000;
const DAILY_XP = 100;
const DAILY_POWERS: Powers = { xray: 0, charm: 0, flash: 1, freeze: 1, read: 1 };
const QUICK_DEAL_BONUS = 50;
// COMBO: every good deal in a row is worth more stars. One bad deal resets it.
const COMBO_STARS = 20;
const comboMult = (n: number) => (n >= 5 ? 3 : n >= 3 ? 2 : n === 2 ? 1.5 : 1);
const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");
// Demo mode (add ?demo=1 to the URL) shows the AI's full reasoning live, for the Loom walkthrough.
const isDemo = () => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("demo") === "1";

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json as T;
}

export default function Game() {
  // ---------- Player and game state ----------
  const [screen, setScreen] = useState<Screen>("welcome");
  const [player, setPlayer] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [seed, setSeed] = useState("");
  const [day, setDay] = useState(1);
  const [cash, setCash] = useState(START_CASH);
  const [strikes, setStrikes] = useState(0);
  const [bonus, setBonus] = useState(0);
  const [shelf, setShelf] = useState<ShelfItem[]>([]);
  const [stats, setStats] = useState({ fakesBought: 0, fakesSpotted: 0, deals: 0, auctionsWon: 0 });
  const [xp, setXp] = useState(0);
  const [startCash, setStartCash] = useState(START_CASH);
  const [xpGain, setXpGain] = useState<XpGain | null>(null);
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [customers, setCustomers] = useState<PublicCustomer[]>([]);
  const [idx, setIdx] = useState(0);
  const [haggle, setHaggle] = useState<Haggle | null>(null);
  const [busy, setBusy] = useState(false);
  const [ai, setAi] = useState<AIInfo | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [muted, setMutedState] = useState(false);
  const zoom = useZoom();
  const [toast, setToast] = useState<{ text: string; tone: "good" | "bad" | "info" } | null>(null);
  const [best, setBest] = useState(0);
  const [won, setWon] = useState(false);
  const [finalScore, setFinalScore] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const historyRef = useRef<HaggleRecord[]>([]);
  const [powers, setPowers] = useState<Powers>(START_POWERS);
  const [streak, setStreak] = useState(0);
  const [spun, setSpun] = useState(false);
  const [comboPop, setComboPop] = useState<{ id: number; text: string } | null>(null);
  const [streakPop, setStreakPop] = useState<string | null>(null);
  const [speed, setSpeedState] = useState<Speed>(DEFAULT_SPEED);
  const [look, setLook] = useState<Look>(DEFAULT_LOOK);
  const [board, setBoard] = useState<Run[]>([]);
  const [daily, setDaily] = useState<DailySave>({ last: null, streak: 0, best: 0 });
  const [dailyXp, setDailyXp] = useState(0);
  const [share, setShare] = useState<ShareData | null>(null);
  const [peek, setPeek] = useState<"bag" | "brain" | "plan" | null>(null); // a quick look at your shelf or at what the AI did
  const [menu, setMenu] = useState<"board" | "styles" | "album" | "rate" | "name" | null>(null);
  // Feedback from players (Milestone 3): what they said, shown back to them as a thank-you card
  const [stars, setStars] = useState(0);
  const [thanks, setThanks] = useState<{ rating: number; fun: string; issue: string; at: Date } | null>(null);
  const askedAfterDay1 = useRef(false);
  const screenNow = useRef<Screen>("welcome");
  useEffect(() => { screenNow.current = screen; }, [screen]);
  const where = () => (screen === "welcome" ? "home" : screen === "dayEnd" ? `after day ${day}` : screen);
  async function sendFeedback(f: { rating: number; fun: string; issue: string }, extra: Record<string, unknown> = {}) {
    await post("/api/log", { kind: "feedback", player: player || "Guest", sessionId: sessionId || "none", data: { ...f, where: where(), day, ...extra } });
    setThanks({ ...f, at: new Date() });
  }
  // Who started playing, on what kind of screen. No personal details: just the name they typed.
  function logStart(mode: "game" | "daily", name: string, sid: string) {
    const w = window.innerWidth, h = window.innerHeight, device = Math.min(w, h) < 600 ? "phone" : Math.min(w, h) < 900 ? "tablet" : "computer";
    post("/api/log", { kind: "session_start", player: name, sessionId: sid, data: { mode, device, screen: `${w}x${h}`, returning: xp > 0, level: levelFor(xp).level } }).catch(() => {});
  }
  const [album, setAlbum] = useState<string[]>([]);
  const [missions, setMissionsState] = useState<Mission[]>([]);
  const missionsNow = useRef<Mission[]>([]); // always the newest, even inside delayed calls
  const missionsDone = useRef(0); // in this whole run
  const [notice, setNotice] = useState<{ id: number; title: string; text: string; art?: string } | null>(null);
  const notices = useRef<{ title: string; text: string; art?: string }[]>([]);
  const noticeOn = useRef(false);
  const afterTutorial = useRef<"play" | "home">("home");
  const nextPlan = useRef<{ key: string; p: Promise<DayResp> } | null>(null); // tomorrow, planned early
  const afterName = useRef<"play" | "daily" | "rate">("play"); // where to go once a name has been typed
  function setSpeed(s: Speed) { saveSpeed(s); setSpeedState(s); }

  // Saved progress lives in localStorage, which only exists after the page loads in the browser.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading saved data once after hydration
    setBest(Number(localStorage.getItem("hh_best") || 0));
    setPlayer(localStorage.getItem("hh_name") || "");
    try { historyRef.current = JSON.parse(localStorage.getItem("hh_history") || "[]"); } catch { historyRef.current = []; }
    setMutedState(loadMuted()); setMusicState(loadMusic());
    setSpeedState(loadSpeed());
    setXp(Number(localStorage.getItem("hh_xp") || 0));
    setLook(loadLook()); setBoard(loadBoard()); setDaily(loadDaily()); setAlbum(loadAlbum());
  }, []);

  const profit = cash - startCash;
  const shopLevel = levelFor(xp);

  const [music, setMusicState] = useState(true);
  function toggleMusic() { saveMusic(!music); setMusicState(!music); sfx.tap(); }
  // Browsers only allow sound after a tap, so the music starts with the first one.
  useEffect(() => {
    const go = () => startMusic();
    window.addEventListener("pointerdown", go, { once: true });
    return () => window.removeEventListener("pointerdown", go);
  }, []);
  function toggleMute() { const m = !muted; saveMuted(m); setMutedState(m); if (!m) sfx.tap(); }
  // ---------- Missions and the collection ----------
  function setMissions(m: Mission[]) { missionsNow.current = m; setMissionsState(m); }
  // Good news slides in at the top, one card at a time.
  function tell(title: string, text: string, art?: string) {
    notices.current.push({ title, text, art });
    const next = () => {
      const n = notices.current.shift();
      noticeOn.current = !!n;
      setNotice(n ? { ...n, id: Date.now() } : null);
      if (n) { sfx.win(); setTimeout(next, 2800); }
    };
    if (!noticeOn.current) { noticeOn.current = true; setTimeout(next, 500); }
  }
  function track(event: MissionEvent) {
    const before = missionsNow.current;
    const after = before.map((m) => (m.event === event && !isDone(m) ? { ...m, count: m.count + 1 } : m));
    const finished = after.filter((m, i) => isDone(m) && !isDone(before[i]));
    setMissions(after);
    if (!finished.length) return;
    missionsDone.current += finished.length;
    setBonus((b) => b + MISSION_STARS * finished.length);
    finished.forEach((m) => tell("Mission done!", `${m.text}. +${MISSION_STARS} ⭐`));
    if (after.every(isDone)) { const k = randomPower(); addPower(k); tell("All three missions done!", `Free ${POWER_INFO[k].name} ${POWER_INFO[k].icon}`); }
  }
  function found(emojis: string[]) {
    const r = collect(emojis);
    setAlbum(r.album);
    if (r.fresh.length) tell(r.fresh.length === 1 ? "New in your collection" : `${r.fresh.length} new in your collection`, `${r.album.length} of ${ALBUM_SIZE} found`, r.fresh[0]);
    r.finished.forEach((s) => tell(`Set complete: ${s.name}`, s.perk, s.items[0]));
  }
  async function restoreItem(item: BenchItem, clean: number): Promise<{ grade: Grade; trueValue: number } | null> {
    try {
      const r = await post<{ grade: Grade; trueValue: number; itemToken: string }>("/api/customer", { mode: "restore", itemToken: item.token, clean, sessionId, player, day });
      setShelf((sh) => sh.map((s) => (s.token === item.token ? { ...s, token: r.itemToken, trueValue: r.trueValue, restored: true } : s)));
      track("restored"); if (r.grade === "mint") track("mint");
      return r;
    } catch { return null; }
  }
  // Each container you win: pay for it, cash in what the yard bought, and load the van items onto the shelf.
  function onLot(r: LotResult) {
    if (!r.won) return;
    goodDeal(r.profit > 0); // a profitable container counts towards your combo too
    setCash((c) => c - r.price + r.yardCash);
    const items: ShelfItem[] = r.kept.filter((i) => !i.junk && i.itemToken).map((i) => ({
      token: i.itemToken!, name: i.name, emoji: i.emoji, category: i.category, paid: i.paid, isFake: false, trueValue: i.trueValue,
    }));
    setShelf((sh) => [...sh, ...items]);
    setStats((st) => ({ ...st, deals: st.deals + 1, auctionsWon: st.auctionsWon + 1 }));
    track("lotWon");
    if (r.profit > 0) track("lotProfit");
    if (r.profit >= 400) track("lotBig");
    if (r.price < 1000) track("lotCheap");
    found(items.map((i) => i.emoji));
  }
  function onAuctionDone() {
    window.scrollTo(0, 0);
    if (shelf.some((s) => !s.isFake && !s.restored)) setScreen("bench"); else openShop();
  }
  function openShop() {
    window.scrollTo(0, 0);
    setScreen("shop");
    nextCustomer(-1, shelf);
  }

  function flash(text: string, tone: "good" | "bad" | "info" = "info") {
    setToast({ text, tone });
    setTimeout(() => setToast(null), 2600);
  }
  function remember(rec: HaggleRecord) {
    historyRef.current = [...historyRef.current, rec].slice(-30);
    localStorage.setItem("hh_history", JSON.stringify(historyRef.current));
  }

  // ---------- Tutorial, daily crate and styles ----------
  function openTutorial(then: "play" | "home") { afterTutorial.current = then; setScreen("tutorial"); window.scrollTo(0, 0); }
  function tutorialDone() {
    localStorage.setItem("hh_tutorial", "1");
    if (afterTutorial.current === "play") startGame(); else setScreen("welcome");
  }
  // A name is compulsory: nothing that gets recorded (a game, the daily crate, feedback) starts without one.
  // The old "Shop owner" stand-in doesn't count, so earlier nameless players are asked once.
  const hasName = (n: string = player) => !!n.trim() && n.trim() !== "Shop owner";
  // The 💬 button on the morning, shop and evening screens: feedback any time, not only after day 1.
  function openFeedback() { setStars(0); setMenu("rate"); }
  function askName(then: "play" | "daily" | "rate") { afterName.current = then; sfx.tap(); setMenu("name"); }
  function pressStart() {
    if (!hasName()) { askName("play"); return; }
    sfx.register();
    if (localStorage.getItem("hh_tutorial")) startGame(); else openTutorial("play"); // first time here: learn by doing
  }
  function nameChosen(name: string) {
    setPlayer(name);
    localStorage.setItem("hh_name", name);
    setMenu(null);
    if (afterName.current === "daily") { openDaily(name); return; }
    if (afterName.current === "rate") { setStars(0); setMenu("rate"); return; }
    sfx.register();
    if (localStorage.getItem("hh_tutorial")) startGame(name); else openTutorial("play");
  }
  function openDaily(typed?: unknown) {
    // `typed` is the name just entered; the crate button itself passes nothing useful, so only a string counts.
    const name = (typeof typed === "string" ? typed : player).trim();
    if (daily.last?.num === dailyNumber()) { sfx.gavel(); window.scrollTo(0, 0); setDailyXp(0); setScreen("dailyResult"); return; }
    if (!hasName(name)) { askName("daily"); return; }
    sfx.gavel();
    window.scrollTo(0, 0);
    setPowers(DAILY_POWERS); // the same tools for everyone
    const sid = crypto.randomUUID(); setSessionId(sid); logStart("daily", name, sid);
    setScreen("daily");
  }
  // Saved the moment the hammer falls, so a refresh can't buy a second try.
  function onDaily(o: DailyOutcome) {
    const first = loadDaily().last?.num !== o.num;
    setDaily(saveDaily(o));
    const earned = first ? DAILY_XP + (o.score > 0 ? Math.min(200, Math.round(o.score / 10)) : 0) : 0;
    setDailyXp(earned);
    if (earned) { setXp(xp + earned); localStorage.setItem("hh_xp", String(xp + earned)); }
  }

  // ---------- Starting a game and a day ----------
  async function startGame(typed?: unknown) {
    // `typed` is the name just entered; buttons that call this directly pass nothing useful, so only a string counts.
    const name = (typeof typed === "string" ? typed : player).trim().slice(0, 24) || "Shop owner";
    localStorage.setItem("hh_name", name);
    setPlayer(name);
    const sid = crypto.randomUUID();
    setSessionId(sid);
    logStart("game", name, sid);
    const s = Math.random().toString(36).slice(2);
    setSeed(s);
    const perks = albumPerks(loadAlbum()); // finished sets help in every run
    const begin = START_CASH + levelFor(xp).startBonus + perks.reduce((t, p) => t + (p.cash ?? 0), 0);
    const kit = { ...START_POWERS };
    perks.forEach((p) => { if (p.power) kit[p.power] += 1; });
    missionsDone.current = 0;
    setStartCash(begin); setXpGain(null);
    setDay(1); setCash(begin); setStrikes(0); setBonus(0); setShelf([]);
    setPowers(kit); setStreak(0); setComboPop(null);
    setStats({ fakesBought: 0, fakesSpotted: 0, deals: 0, auctionsWon: 0 });
    await loadDay(1, s, sid, name, { cash: begin, profit: 0, strikes: 0, fakesBought: 0, fakesSpotted: 0, deals: 0 });
  }

  // The AI planner takes 3-4 seconds, so tomorrow is planned while the player looks at tonight's results.
  function fetchDay(d: number, s: string, sid: string, name: string, perf: Record<string, number>) {
    const p = post<DayResp>("/api/day", { day: d, seed: s, sessionId: sid, player: name, perf, history: historyRef.current });
    p.catch(() => {});
    return p;
  }

  async function loadDay(d: number, s = seed, sid = sessionId, name = player, perf?: Record<string, number>) {
    setScreen("loading");
    setErrorMsg("");
    try {
      const early = nextPlan.current?.key === `${sid}|${s}|${d}` ? nextPlan.current.p : null;
      nextPlan.current = null;
      const res = await (early ?? fetchDay(d, s, sid, name, perf ?? { cash, profit, strikes, ...stats }));
      setPlan(res.plan);
      setCustomers(res.customers);
      setIdx(-1);
      setDay(d);
      setSpun(false);
      setMissions(missionsFor(s, d));
      setScreen("dayIntro");
      preloadFirstLot({ day: d, seed: s, history: historyRef.current, player: name, sessionId: sid }); // ready by the time they press Go
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "Could not load the level");
      setScreen("welcome");
    }
  }

  // ---------- Customers walking in ----------
  async function nextCustomer(from = idx, currentShelf = shelf) {
    setAi(null);
    // Buyers leave again if your shelf is empty.
    let i = from + 1;
    while (i < customers.length && customers[i].role === "buyer" && currentShelf.length === 0) i++;
    if (i > from + 1 && i < customers.length) flash("📦 Empty shelf! A buyer left", "info");
    setIdx(i);
    if (i >= customers.length) {
      setHaggle(null);
      endDay(currentShelf);
      return;
    }
    const c = customers[i];
    if (c.role === "seller") {
      setHaggle({
        customer: c, item: c.item!, standing: c.askPrice!, firstStanding: c.askPrice!, round: 0,
        transcript: [{ who: "customer", text: `${c.item!.name}. ${fmt(c.askPrice!)} and it's yours!` }],
        inspected: false, done: false,
      });
    } else {
      // Buyer: they want the most valuable-looking item on your shelf.
      const item = [...currentShelf].sort((a, b) => b.paid - a.paid)[0];
      setBusy(true);
      try {
        const res = await post<{ standing: number; reply: string; stateToken: string }>("/api/customer", {
          mode: "open", token: c.token, itemToken: item.token, sessionId, player, day,
        });
        setHaggle({
          customer: c, shelfItem: item,
          item: { name: item.name, emoji: item.emoji, category: item.category, visibleClue: `You paid ${fmt(item.paid)}`, hiddenClue: "" },
          standing: res.standing, firstStanding: res.standing, stateToken: res.stateToken, round: 0,
          transcript: [{ who: "customer", text: `Ooh, the ${item.name.toLowerCase()}! ${fmt(res.standing)}?` }],
          inspected: true, done: false,
        });
      } catch (e) {
        flash(e instanceof Error ? e.message : "Something went wrong", "bad");
      } finally {
        setBusy(false);
      }
    }
  }
  const latest = useRef<{ nextCustomer: () => void; finishGame: (won: boolean, cash: number) => void }>({ nextCustomer: () => {}, finishGame: () => {} });
  const cashRefValue = useRef(cash);
  cashRefValue.current = cash;
  const cashRef = () => cashRefValue.current;

  // ---------- Player actions ----------
  // ---------- Power-ups, lucky wheel and streaks ----------
  function addPower(k: PowerKey, n = 1) { setPowers((p) => ({ ...p, [k]: p[k] + n })); }
  function spendPower(k: PowerKey): boolean {
    if (powers[k] <= 0) return false;
    setPowers((p) => ({ ...p, [k]: p[k] - 1 }));
    return true;
  }
  function onPrize(p: Prize) {
    setSpun(true);
    if (p.kind === "power") addPower(p.power);
    else if (p.kind === "cash") setCash((c) => c + p.amount);
    else setBonus((b) => b + p.amount);
  }
  // A good deal (bought genuine, or sold at a profit) grows your streak; every 3 in a row pays out.
  function goodDeal(good: boolean) {
    if (!good) { if (streak >= 2) flash("💔 Streak over", "bad"); setStreak(0); return; }
    const n = streak + 1;
    setStreak(n);
    const stars = Math.round(COMBO_STARS * comboMult(n));
    setBonus((b) => b + stars);
    setComboPop({ id: Date.now(), text: `+${stars} ⭐` });
    if (n % 3 === 0) {
      const k = randomPower();
      addPower(k);
      const extra = 50 * n;
      setBonus((b) => b + extra);
      setStreakPop(`${n} in a row! +${extra} ⭐ ${POWER_INFO[k].icon}`);
      sfx.win();
      setTimeout(() => setStreakPop(null), 2600);
    }
  }
  async function usePower(k: PowerKey) {
    if (!haggle || haggle.done || busy) return;
    if (k === "xray") {
      if (haggle.customer.role !== "seller" || haggle.xray !== undefined || !spendPower("xray")) return;
      setBusy(true);
      try {
        const r = await post<{ isFake: boolean }>("/api/customer", { mode: "xray", token: haggle.customer.token, sessionId, player, day });
        sfx.whoosh();
        setHaggle((h) => h && { ...h, xray: r.isFake, transcript: [...h.transcript, { who: "player", text: "🔬 *scans the item with X-Ray specs*" }] });
      } catch (e) { addPower("xray"); flash(e instanceof Error ? e.message : "X-Ray failed", "bad"); }
      finally { setBusy(false); }
    }
    if (k === "charm") {
      if (haggle.charmed || !spendPower("charm")) return;
      setBusy(true);
      try {
        const r = await post<{ stateToken: string; reply: string }>("/api/customer", { mode: "charm", token: haggle.customer.token, itemToken: haggle.shelfItem?.token, stateToken: haggle.stateToken, sessionId, player, day });
        sfx.coin();
        setHaggle((h) => h && { ...h, charmed: true, stateToken: r.stateToken, transcript: [...h.transcript, { who: "player", text: "💬 *turns on the charm*" }, { who: "customer", text: r.reply }] });
      } catch (e) { addPower("charm"); flash(e instanceof Error ? e.message : "Charm failed", "bad"); }
      finally { setBusy(false); }
    }
  }

  function inspect() {
    if (!haggle || haggle.inspected) return;
    sfx.pop();
    track("inspect");
    setHaggle({ ...haggle, inspected: true, transcript: [...haggle.transcript, { who: "player", text: "🔍 *inspects the item closely*" }] });
  }

  async function makeOffer(offer: number) {
    if (!haggle || haggle.done || busy) return;
    const isSeller = haggle.customer.role === "seller";
    if (isSeller && cash < 10) { flash("No cash left. Pass, and sell something to the next buyer.", "bad"); return; }
    if (isSeller && offer > cash) { flash("You don't have that much cash.", "bad"); return; }
    if (offer < 10) return;
    const myLine = isSeller ? `I'll give you ${fmt(offer)}.` : `I want ${fmt(offer)} for it.`;
    const transcript = [...haggle.transcript, { who: "player" as const, text: myLine }];
    const firstOffer = haggle.firstOffer ?? offer;
    setHaggle({ ...haggle, transcript, firstOffer });
    setBusy(true);
    try {
      const res = await post<{
        action: "accept" | "counter" | "walk"; price: number; reply: string; reasoning: string; trace: TraceStep[]; hidden?: boolean;
        source: "gemini" | "fallback"; model: string; ms: number; corrected: string | null; error: string | null;
        round: number; stateToken: string; reveal?: { isFake: boolean; trueValue: number; name: string }; itemToken?: string;
      }>("/api/customer", {
        mode: "offer", token: haggle.customer.token, itemToken: haggle.shelfItem?.token, stateToken: haggle.stateToken,
        offer, inspected: haggle.inspected, history: historyRef.current, transcript, sessionId, player, day, demo: isDemo(),
      });
      setAi({ reasoning: res.reasoning, trace: res.trace, source: res.source, model: res.model, ms: res.ms, corrected: res.corrected, error: res.error, hidden: res.hidden });
      const t2 = [...transcript, { who: "customer" as const, text: res.reply }];
      const record = (outcome: HaggleRecord["outcome"], boughtFake = false) =>
        remember({
          role: haggle.customer.role, category: haggle.item.category,
          openingPct: Math.round((firstOffer / haggle.firstStanding) * 100), rounds: res.round,
          outcome, inspected: haggle.inspected, boughtFake,
        });

      if (res.action === "counter") {
        sfx.rival();
        setHaggle({ ...haggle, transcript: t2, firstOffer, standing: res.price, stateToken: res.stateToken, round: res.round });
        return;
      }
      setHaggle({ ...haggle, transcript: t2, firstOffer, stateToken: res.stateToken, round: res.round, done: true, outcome: res.action === "walk" ? "walk" : "deal" });

      if (res.action === "walk") {
        record("walk");
        sfx.whoosh();
        return;
      }
      // Deal! Let the DEAL! stamp land before the appraiser gives the verdict.
      sfx.stamp(); buzz("sold");
      await new Promise((ok) => setTimeout(ok, 1300));
      const quick = res.round <= 2 ? QUICK_DEAL_BONUS : 0;
      if (quick) { setBonus((b) => b + quick); track("quickDeal"); }
      setStats((s) => ({ ...s, deals: s.deals + 1 }));
      if (isSeller && res.reveal && res.itemToken) {
        const newCash = cash - res.price;
        setCash(newCash);
        const item: ShelfItem = {
          token: res.itemToken, name: haggle.item.name, emoji: haggle.item.emoji, category: haggle.item.category,
          paid: res.price, isFake: res.reveal.isFake, trueValue: res.reveal.trueValue,
        };
        setShelf((sh) => [...sh, item]);
        record("deal", res.reveal.isFake);
        setReveal({ emoji: haggle.item.emoji, name: haggle.item.name, fake: res.reveal.isFake, value: res.reveal.trueValue, kind: "bought" });
        goodDeal(!res.reveal.isFake);
        if (!res.reveal.isFake) { track("boughtReal"); found([haggle.item.emoji]); }
        if (res.reveal.isFake) {
          const ns = strikes + 1;
          setStrikes(ns);
          setStats((s) => ({ ...s, fakesBought: s.fakesBought + 1 }));
          sfx.buzzer(); buzz("bad");
          if (ns >= MAX_STRIKES) setTimeout(() => latest.current.finishGame(false, newCash), 1200);
        } else {
          sfx.register();
          if (quick) flash(`⚡ Quick! +${quick} ⭐`, "good");
        }
      } else if (!isSeller && haggle.shelfItem) {
        setCash((c) => c + res.price);
        sfx.coin();
        const gain = res.price - haggle.shelfItem.paid;
        setShelf((sh) => sh.filter((s) => s.token !== haggle.shelfItem!.token));
        record("deal");
        goodDeal(gain > 0);
        if (gain > 0) track("goodSale");
        if (gain >= 300) track("bigSale");
        setHaggle((h) => h && { ...h, gain });
        if (gain >= BIG_SALE) setHaggle((h) => h && { ...h, brag: {
          kicker: "What a sale!", headline: `+${fmt(gain)}`, good: true, player, caption: `Bought for ${fmt(haggle.shelfItem!.paid)}, sold for ${fmt(res.price)}`,
          item: { emoji: haggle.item.emoji, name: haggle.item.name, value: haggle.shelfItem!.trueValue },
          text: `I sold ${/^[aeiou]/i.test(haggle.item.name) ? "an" : "a"} ${haggle.item.name} for ${fmt(res.price)} and made ${fmt(gain)} profit! 🤝\nPlay Haggle House: ${window.location.origin}`,
        } });
      }
    } catch (e) {
      setHaggle((h) => h && !h.done ? haggle : h); // the offer never arrived, so take the line back
      flash(e instanceof Error ? e.message : "Something went wrong", "bad");
    } finally {
      setBusy(false);
    }
  }

  async function passCustomer() {
    if (!haggle || busy) return;
    if (haggle.done) { nextCustomer(); return; }
    if (haggle.customer.role === "seller") {
      setBusy(true);
      try {
        const res = await post<{ reveal: { isFake: boolean; trueValue: number } }>("/api/customer", {
          mode: "pass", token: haggle.customer.token, sessionId, player, day,
        });
        remember({ role: "seller", category: haggle.item.category, openingPct: haggle.firstOffer ? Math.round((haggle.firstOffer / haggle.firstStanding) * 100) : 0, rounds: haggle.round, outcome: "pass", inspected: haggle.inspected, boughtFake: false });
        setReveal({ emoji: haggle.item.emoji, name: haggle.item.name, fake: res.reveal.isFake, value: res.reveal.trueValue, kind: "passed", stars: FAKE_SPOTTED_BONUS });
        if (res.reveal.isFake) {
          setBonus((b) => b + FAKE_SPOTTED_BONUS);
          track("spotFake");
          setStats((s) => ({ ...s, fakesSpotted: s.fakesSpotted + 1 }));
          sfx.win();
        }
      } catch (e) {
        flash(e instanceof Error ? e.message : "Something went wrong", "bad");
      } finally {
        setBusy(false);
      }
    }
    // Wait for the bonus above to be counted, or the last customer's would miss the final score.
    setTimeout(() => latest.current.nextCustomer(), 0);
  }

  // ---------- Ending a day and the game ----------
  function endDay(currentShelf: ShelfItem[]) {
    if (cashRef() <= 0 && currentShelf.length === 0) { finishGame(false, cashRef()); return; }
    if (day >= 3) {
      // Unsold items are sold to a wholesaler at half of what you paid.
      const liquidation = currentShelf.reduce((sum, s) => sum + Math.round(s.paid * 0.5), 0);
      const finalCash = cashRef() + liquidation;
      setCash(finalCash);
      setShelf([]);
      finishGame(finalCash > startCash, finalCash);
      return;
    }
    post("/api/log", { kind: "day_end", player, sessionId, data: { day, cash: cashRef(), strikes, ...stats } }).catch(() => {});
    nextPlan.current = { key: `${sessionId}|${seed}|${day + 1}`, p: fetchDay(day + 1, seed, sessionId, player, { cash: cashRef(), profit: cashRef() - startCash, strikes, ...stats }) };
    setScreen("dayEnd");
    if (day === 1 && !askedAfterDay1.current) { askedAfterDay1.current = true; setTimeout(() => { if (screenNow.current === "dayEnd") { setStars(0); setMenu("rate"); } }, 2600); } // a quick check-in, in case they stop early
  }

  function finishGame(didWin: boolean, finalCash: number) {
    const s = finalCash - startCash + bonus;
    const parts = xpForGame({ profit: finalCash - startCash, deals: stats.deals, fakesSpotted: stats.fakesSpotted, auctionsWon: stats.auctionsWon, won: didWin });
    if (missionsDone.current) parts.push({ label: "Missions", icon: "🎯", xp: missionsDone.current * MISSION_XP });
    const gained = parts.reduce((t, p) => t + p.xp, 0);
    setXpGain({ before: xp, after: xp + gained, parts });
    setXp(xp + gained);
    localStorage.setItem("hh_xp", String(xp + gained));
    setWon(didWin);
    setFinalScore(s);
    setBoard(addRun({ name: player, score: s, won: didWin, day, at: Date.now() }));
    if (s > best) { localStorage.setItem("hh_best", String(s)); setBest(s); }
    setScreen("gameOver");
    (didWin ? sfx.win : sfx.lose)();
    post("/api/log", {
      kind: "session_end", player, sessionId,
      data: { won: didWin, dayReached: day, score: s, finalCash, strikes, ...stats },
    }).catch(() => {});
  }

  // Delayed calls go through here, so they always use the newest score and stats.
  useEffect(() => { latest.current = { nextCustomer, finishGame }; });

  // ---------- Rendering ----------
  // Day 1 is bright, day 2 is sunset, day 3 is night. Each day also gets later after the auction.
  const time = screen === "welcome" || screen === "loading" || screen === "tutorial" ? 0 : screen === "daily" || screen === "dailyResult" ? 1 : screen === "gameOver" ? 4 : Math.min(4, (day - 1) * 2 + (["bench", "shop", "dayEnd"].includes(screen) ? 1 : 0));
  const place: Place = screen === "shop" || screen === "bench" ? "shop" : screen === "dayEnd" || (screen === "gameOver" && !won) ? "night" : ["auction", "daily", "dailyResult", "tutorial"].includes(screen) ? "yard" : "front";
  return (
    <LookContext.Provider value={look}>
    <main className="relative min-h-dvh text-amber-50 flex justify-center overflow-x-clip">
      <div className="fixed inset-0 -z-0 pointer-events-none"><Backdrop place={place} time={time} sharp={!["auction", "daily", "shop", "bench"].includes(screen)} awning={styleOf(look, "awning").value} /></div>
      <div className="relative">
        <Taps />
        {["dayIntro", "shop", "dailyResult"].includes(screen) && <Shutter key={`${screen}${day}`} />}
        {screen === "welcome" && <Home xp={xp} player={player} setPlayer={setPlayer} best={best} daily={daily} found={album.length} onStart={pressStart} onDaily={openDaily} onTutorial={() => { sfx.tap(); openTutorial("home"); }} onMenu={(m) => { if (m === "rate" && !hasName()) { askName("rate"); return; } sfx.tap(); setMenu(m); }} error={errorMsg} muted={muted} onMute={toggleMute} music={music} onMusic={toggleMusic} speed={speed} onSpeed={setSpeed} />}

        {screen === "tutorial" && <Tutorial onDone={tutorialDone} />}

        {screen === "daily" && (
          <Auction
            day={2} seed="daily" sessionId={sessionId} player={player} history={[]} cash={DAILY_CASH} demo={false}
            renderThinking={() => null} onLot={() => {}} onDone={() => setScreen(loadDaily().last?.num === dailyNumber() ? "dailyResult" : "welcome")}
            powers={powers} spendPower={spendPower} speed={speed} muted={muted} onMute={toggleMute} onShare={setShare} daily onDaily={onDaily}
          />
        )}
        {screen === "dailyResult" && daily.last && <DailyResult save={daily} xp={dailyXp} onShare={() => { sfx.tap(); setShare(dailyShare(daily, player)); }} onHome={() => { sfx.tap(); setScreen("welcome"); }} />}

        {screen === "loading" && (
          <div role="status" aria-label="Planning the next level" className="fixed inset-0 flex flex-col items-center justify-center gap-8">
            <ItemArt emoji="⏱️" className="w-40 h-40 animate-sway" />
            <span className="dots dots-big"><i /><i /><i /></span>
          </div>
        )}

        {screen === "dayIntro" && plan && (
          <Morning key={day} day={plan.day} news={plan.news} customers={customers} missions={missions} spun={spun} cash={cash} muted={muted} onMute={toggleMute} onPrize={onPrize} onBrain={() => setPeek("plan")} onGo={() => setScreen("auction")} onFeedback={openFeedback} />
        )}

        {screen === "auction" && (
          <>
            <Auction
              key={`${seed}-${day}`} day={day} seed={seed} sessionId={sessionId} player={player} history={historyRef.current} cash={cash} demo={isDemo()}
              renderThinking={(title, info) => <ThinkingPanel title={title} info={info} />}
              onLot={onLot} onDone={onAuctionDone}
              powers={powers} spendPower={spendPower}
              speed={speed} muted={muted} onMute={toggleMute} onShare={setShare}
            />
          </>
        )}

        {screen === "bench" && <Workbench items={shelf.filter((s) => !s.isFake && !s.restored)} onRestore={restoreItem} onDone={openShop} />}

        {screen === "shop" && (
          <>
            <Counter
              deal={haggle && haggle.customer.id === customers[idx]?.id ? {
                id: haggle.customer.id, look: haggle.customer.key, name: haggle.customer.name, seller: haggle.customer.role === "seller", patience: haggle.customer.patience, round: haggle.round,
                item: haggle.item, standing: haggle.standing, first: haggle.firstStanding, paid: haggle.shelfItem?.paid, value: haggle.customer.role === "seller" ? haggle.firstStanding / 1.4 : haggle.shelfItem?.trueValue ?? haggle.standing,
                line: [...haggle.transcript].reverse().find((l) => l.who === "customer")?.text ?? "", inspected: haggle.inspected, xray: haggle.xray, charmed: haggle.charmed, done: haggle.done, outcome: haggle.outcome, gain: haggle.gain, canShare: !!haggle.brag,
              } : null}
              waiting={customers.slice(Math.max(0, idx + 1)).map((c) => c.key)} day={day} time={time} wall={shopLevel.wall} decor={shopLevel.decor.filter((d) => itemFile(d))} cash={cash} lives={MAX_STRIKES - strikes}
              combo={{ n: streak, mult: comboMult(streak), pop: comboPop }} busy={busy} paused={!!reveal || !!share || peek !== null || menu === "rate"} powers={powers} bag={shelf.length} goals={{ done: missions.filter(isDone).length, all: missions.length }}
              muted={muted} onMute={toggleMute} onInspect={inspect} onOffer={makeOffer} onPass={passCustomer} onPower={usePower} onShare={() => haggle?.brag && setShare(haggle.brag)} onBag={() => setPeek("bag")} onBrain={ai ? () => setPeek("brain") : null} onFeedback={openFeedback}
            />
            {streakPop && (
              <div className="fixed inset-x-0 top-[22%] z-50 flex justify-center pointer-events-none" style={{ zoom }}>
                <div className="mx-4 px-5 text-center big-num !text-[44px] text-yellow-200 animate-pop">{streakPop}</div>
              </div>
            )}
          </>
        )}

        {screen === "dayEnd" && <Evening day={day} cash={cash} profit={profit} lives={MAX_STRIKES - strikes} shelf={shelf} missions={missions} onNext={() => loadDay(day + 1)} onFeedback={openFeedback} />}

        {screen === "gameOver" && (
          <GameOver won={won} busted={strikes >= MAX_STRIKES} score={finalScore} best={best} stats={stats} xpGain={xpGain} player={player} day={day} board={board} onShare={setShare} onReplay={startGame} onHome={() => { sfx.tap(); setScreen("welcome"); }}
            onFeedback={(f) => sendFeedback(f, { won, score: finalScore })} />
        )}

        {reveal && <Verdict reveal={reveal} onClose={() => setReveal(null)} />}

        {peek && (
          <Overlay>
            {peek === "brain" && ai && <ThinkingPanel title={`${haggle?.customer.name ?? "Customer"}'s AI brain`} info={ai} />}
            {peek === "plan" && plan && <ThinkingPanel title="Market Master set this level's difficulty" info={{ reasoning: plan.reasoning, trace: plan.trace, source: plan.source, error: plan.error }} />}
            {peek === "bag" && <div className="flex flex-col gap-4"><Shelf shelf={shelf} /><Missions missions={missions} /></div>}
            <button className="btn-go mt-3" onClick={() => { sfx.tap(); setPeek(null); }}>Close</button>
          </Overlay>
        )}

        {menu === "styles" && <Overlay><Panel title="My style"><StylePicker xp={xp} look={look} onPick={(slot, id) => setLook((old) => { const l = { ...old, [slot]: id }; saveLook(l); return l; })} /></Panel><button className="btn-go mt-3" onClick={() => { sfx.tap(); setMenu(null); }}>Done</button></Overlay>}
        {menu === "name" && <AskName onDone={nameChosen} onClose={() => setMenu(null)} />}
        {menu === "rate" && <Rate rating={stars} setRating={setStars} onClose={() => setMenu(null)} onSend={async (fun, issue) => { await sendFeedback({ rating: stars, fun, issue }); setMenu(null); }} />}
        {thanks && (
          <Overlay>
            <Panel title={`Thank you, ${player || "friend"}!`}>
              <div className="flex flex-col items-center gap-2 text-center">
                <p className="text-[34px] leading-none" aria-label={`${thanks.rating} stars`}>{thanks.rating ? "⭐".repeat(thanks.rating) : "No stars given"}</p>
                {thanks.fun && <p className="text-amber-50"><b className="text-amber-300">Most fun:</b> {thanks.fun}</p>}
                {thanks.issue && <p className="text-amber-50"><b className="text-amber-300">Confusing or broken:</b> {thanks.issue}</p>}
                <p className="text-sm text-stone-300 mt-1">{thanks.at.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · Haggle House tester</p>
              </div>
            </Panel>
            <button className="btn-go mt-3" onClick={() => { sfx.tap(); setThanks(null); }}>Back to the game</button>
          </Overlay>
        )}
        {menu === "board" && <Overlay><Panel title="Top runs"><Board board={board} /></Panel><button className="btn-go mt-3" onClick={() => { sfx.tap(); setMenu(null); }}>Close</button></Overlay>}
        {menu === "album" && <Overlay><Panel title="My collection"><Album album={album} /></Panel><button className="btn-go mt-3" onClick={() => { sfx.tap(); setMenu(null); }}>Done</button></Overlay>}
        {notice && (
          <div key={notice.id} role="status" className="fixed inset-x-0 top-3 landscape:top-1 z-[75] flex justify-center pointer-events-none px-3" style={{ zoom }}>
            <div className="ticket rounded-xl flex items-center gap-3 px-4 py-2 animate-notice">
              {notice.art ? <ItemArt emoji={notice.art} className="w-12 h-12" /> : <span className="text-3xl">🎯</span>}
              <span><span className="block font-display text-lg leading-tight">{notice.title}</span><span className="block text-[15px] font-semibold leading-snug">{notice.text}</span></span>
            </div>
          </div>
        )}
        {share && <ShareCard data={share} onClose={() => setShare(null)} />}

        {toast && !reveal && (
          <div style={{ zoom }} className={`fixed left-1/2 -translate-x-1/2 top-20 w-max max-w-[360px] text-center z-[70] rounded-full px-5 py-3 text-base font-black shadow-xl animate-pop ${toast.tone === "good" ? "bg-emerald-400 text-emerald-950" : toast.tone === "bad" ? "bg-rose-500 text-white" : "bg-amber-200 text-stone-900"}`}>
            {toast.text}
          </div>
        )}
      </div>
    </main>
    </LookContext.Provider>
  );
}

// ---------- Visual constants ----------
const TOOL_ICON: Record<string, { icon: string; label: string }> = {
  get_item_truth: { icon: "📦", label: "Item" },
  get_customer_profile: { icon: "👤", label: "Profile" },
  evaluate_offer: { icon: "⚖️", label: "Offer" },
  search_knowledge: { icon: "📚", label: "Guide (RAG)" },
  recall_player_history: { icon: "🧠", label: "Your habits" },
  get_player_performance: { icon: "📊", label: "Your results" },
  get_base_difficulty: { icon: "🎚️", label: "Base level" },
};
// ---------- Small components ----------
function ThinkingPanel({ title, info }: { title: string; info: AIInfo }) {
  const tools = info.trace ?? [];
  return (
    <div className="panel bg-gradient-to-b from-amber-800 to-amber-900 p-3 text-sm">
      <p className="font-display text-xl text-amber-100">🧠 {title}</p>
        <div className="mt-3 flex flex-col gap-2 text-sky-100">
          {tools.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {tools.map((t, i) => (
                <div key={i} className="rounded-xl bg-sky-900/80 border border-sky-700/50 px-2 py-1.5 text-xs flex items-start gap-1.5 w-full">
                  <span className="text-lg leading-none">{TOOL_ICON[t.tool]?.icon ?? "🔧"}</span>
                  <span><b className="text-sky-200">{TOOL_ICON[t.tool]?.label ?? t.tool}</b> · {t.note}</span>
                </div>
              ))}
            </div>
          )}
          {info.reasoning && <p className="rounded-xl bg-white/10 px-3 py-2 italic">💭 &ldquo;{info.reasoning}&rdquo;</p>}
          {info.hidden && <p className="text-xs text-sky-300">🔒 Secret thoughts revealed when the haggle ends</p>}
          <p className="text-[12px] text-sky-300 flex flex-wrap gap-x-2">
            <span>{info.source === "gemini" ? `✨ Gemini${info.model ? ` · ${info.model.replace("google/", "")}` : ""}` : `🛟 Backup rules${info.error ? ` · ${info.error}` : ""}`}</span>
            {info.ms ? <span>⏱️ {(info.ms / 1000).toFixed(1)}s</span> : null}
            {info.corrected ? <span>🛡️ {info.corrected}</span> : null}
          </p>
        </div>
    </div>
  );
}

// Your finds, standing on real planks with a paper tag showing what you paid.
function Shelf({ shelf }: { shelf: ShelfItem[] }) {
  if (!shelf.length) return <p className="on-scene text-center text-lg">Your shelf is empty</p>;
  return (
    <div role="list" aria-label="Your shelf" className="flex flex-col gap-5">
      {Array.from({ length: Math.ceil(shelf.length / 4) }, (_, r) => shelf.slice(r * 4, r * 4 + 4)).map((row) => (
        <div key={row[0].token} className="plank justify-center !gap-2">
          {row.map((s, i) => (
            <span key={s.token} role="listitem" aria-label={`${s.name}, paid ${fmt(s.paid)}${s.isFake ? ", fake" : s.restored ? ", restored" : ""}`} className="relative animate-pop" style={{ animationDelay: `${i * 0.06}s`, animationFillMode: "backwards" }}>
              <ItemArt emoji={s.emoji} className={`w-[78px] h-[78px] text-5xl ${s.isFake ? "grayscale" : ""}`} />
              <span className="loot-tag loot-tag-on !top-auto !-bottom-[17px]">{fmt(s.paid)}</span>
              {s.restored && <span aria-hidden className="absolute -top-1 left-0 text-2xl">✨</span>}
              {s.isFake && <span aria-hidden className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-12 rounded border-[3px] border-rose-600 bg-[#f6ecd9] px-1.5 font-display text-base text-rose-600">FAKE</span>}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

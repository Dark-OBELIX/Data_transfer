// Commits GitHub des x derniers jours, en grille de contributions.
const USER = "Dark-OBELIX", MAX_REPOS = 20, MAX_BRANCHES = 20, MAX_REQUESTS = 50;   // tous les dépôts publics, toutes les branches
const SMALL_DAYS = 90, PERIODS = [180, 365];   // jours : petit format, puis les 2 vues du bouton
const LANG = "fr-FR";

// Fonctions de start.js, telles quelles
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;                                           // month: 1 to 12. dayAt(2026, 11, 31) is Dec 1
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };   // each format is made 1 time: to make one is slow
const dayOf = (when, zone) => {   // NaN when there is no date: null, "", a text that is no date. Guard it, and show a dash
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;   // a day already
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};   // 1e9 to 4e9 are the seconds of 2001 to 2096. As ms they would be 5 weeks of 1970
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };   // weekday: 0 is Sunday
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));   // the weekday and the date from 1 number: "Sat, Nov 14"
const count = (n, one, many = one + "s") => n + " " + (+n === 1 ? one : many);                                       // "1 day", "2 days", "0 days"
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o }), pill = (label, color, { icon, font = 15, ...o }) => HStack({ spacing: 6, clip: "capsule", ...o }, icon ? Icon(icon, { font: 17, weight: "semibold", color }) : null, t(label, font, "semibold", { color, padding: { trailing: icon ? 4 : 0 } }));
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    main: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ground, { height: 40, padding: { horizontal: 16 }, background: ink, ...o, hidden: undefined })),
    quiet: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ink, { height: 32, padding: { horizontal: 12 }, border: { color: { color: ink, opacity: 0.2 }, width: 1 }, ...o, hidden: undefined })),
    round: (icon, label, action, args, o) => Button({ action, args, hidden: o?.hidden }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o, hidden: undefined })),
    tile: (name, o = {}) => Icon(name, { font: 20, color: accent, width: 36, height: 36, background: well, cornerRadius: 12, ...o }),
    hero: (label, value, font = 34, o = {}) => VStack({ align: "leading", spacing: 2 }, t(label, 15, "regular", { color: gray }), t(value, font, "bold", { contentTransition: "numericText", accentable: true, ...o })),
    pair: (title, line, font = 15, o = {}) => VStack({ align: "leading", spacing: font > 13 ? 6 : 4, maxWidth: "infinity", frameAlign: "leading" }, t(title, font, "semibold", o), line ? t(line, font, "regular", { color: gray, ...o }) : null),
    chip: (value, font = 15, o = {}) => t(value, font, "bold", { color: ground, background: accent, cornerRadius: 10, height: 36, padding: { horizontal: 8 }, ...o }),
    box: (o, ...kids) => VStack({ align: "leading", spacing: 6, padding: 12, background: well, cornerRadius: 16, ...o }, kids),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };

const P = (light, dark) => ({ light, dark });
const GREEN = P("#0B8A35", "#39D353");
const { t, second, quiet, round, hero, pair, root } = system({ ground: P("#FFFFFF", "#0D1117"), well: P("#EBEDF0", "#1C222B"), ink: P("#1F2328", "#F0F6FC"), gray: P("#1F2328B3", "#F0F6FCB3"), muted: P("#1F23289E", "#F0F6FC8C"), accent: GREEN });

const today = ctx => dayOf(ctx.now, ctx.timeZone);
const on = (ctx, day) => ctx.state.perDay?.[day] ?? 0;
const total = (ctx, days) => { let n = 0; for (let i = 0; i < days; i++) n += on(ctx, today(ctx) - i); return n; };
const known = ctx => !!ctx.state.perDay;
const say = (ctx, days) => (known(ctx) ? count(total(ctx, days), "commit") : "Lecture…");

// Une colonne par semaine, du lundi au dimanche ; 4 teintes, par quartiles des jours actifs
const grid = (ctx, days, width, height) => {
  const end = today(ctx), first = end - days + 1, lead = (partsOf(first).weekday + 6) % 7;
  const values = Array.from({ length: days }, (_, i) => on(ctx, first + i)), active = values.filter(Boolean).sort((a, b) => a - b), cuts = [0.25, 0.5, 0.75].map(q => active[Math.floor(active.length * q)]);
  const shade = v => (v ? [0.35, 0.55, 0.78, 1][cuts.filter(c => v > c).length] : 0);
  const tail = (7 - (lead + days) % 7) % 7;
  return Dots({ data: [...Array(lead).fill(null), ...values.map(shade), ...Array(tail).fill(null)], rows: 7, gap: 0.22, shape: "rounded", color: GREEN, today: lead + days - 1,
    width, height, frameAlign: "leading", accentable: true, label: say(ctx, days) + " en " + days + " jours" });
};

// Commits par mois, 6 derniers mois
const months = (ctx, height) => {
  const { year, month } = partsOf(today(ctx));
  const data = [5, 4, 3, 2, 1, 0].map(back => {
    const from = dayAt(year, month - back, 1), to = dayAt(year, month - back + 1, 1);
    let y = 0; for (let d = from; d < to; d++) y += on(ctx, d);
    return { x: sayDay(from, LANG, { month: "short" }), y };
  });
  return VStack({ align: "leading", spacing: 8, maxWidth: "infinity" }, t("Par mois", 17, "semibold"),
    Chart({ type: "bar", data, color: GREEN, yAxis: false, barWidth: 0.6, barRadius: 4, height, maxWidth: "infinity" }));
};

const empty = ctx => VStack({ spacing: 8, ...FULL }, Icon("calendar", { font: 28, style: "duotone", color: GREEN }), second(known(ctx) ? "Aucun commit" : "Lecture des commits"));
const head = (title, trailing = 0) => Header({ height: 32, padding: { trailing } }, t(title, 17, "semibold", { maxWidth: "infinity", frameAlign: "leading", minScale: 0.8 }));
// Titre long : coupé après un mot, le reste est sur GitHub
const short = title => (title.length <= 96 ? title : title.slice(0, 96).replace(/\s+\S*$/, "") + " (suite)");
const github = "https://github.com/" + USER + "/";

// Commits de la période par dépôt : la somme est le grand nombre du haut
const repoList = (ctx, height, days) => {
  const end = today(ctx), items = (ctx.state.repos ?? []).map(([name, perDay]) => [name, Object.entries(perDay).reduce((n, [d, v]) => n + (+d > end - days && +d <= end ? v : 0), 0)]).filter(r => r[1]).sort((a, b) => b[1] - a[1]);
  if (!items.length) return empty(ctx);
  const all = items.length <= 6;   // jusqu'à 6 dépôts : tous visibles, sans pages
  return List({ id: "repos", spacing: 0 }, all ? null : head("Par dépôt"), items.map(([name, n]) => Link(github + name,
    HStack({ spacing: 8, height: Math.floor(all ? height / 6 : (height - 32) / 5), maxWidth: "infinity" }, t(name, 13, "semibold", { maxWidth: "infinity", frameAlign: "leading" }), second(count(n, "commit"), 13, { fixedSize: true })))));
};
const list = (ctx, height, rows, trailing = 0) => {
  if (!ctx.state.latest?.length) return empty(ctx);
  return List({ id: "commits", spacing: 0 }, head("Derniers commits", trailing),
    ctx.state.latest.map(([sha, ms, title, repo = "Data_transfer"]) => Link(github + repo + "/commit/" + sha,
      HStack({ height: Math.floor((height - 32) / rows), maxWidth: "infinity" }, VStack({ align: "leading", spacing: 6, maxWidth: "infinity", frameAlign: "leading" },
        t(short(title), 13, "semibold", { lineLimit: 3, lineGap: 0 }), second(repo + ", " + sayDay(dayOf(ms, ctx.timeZone), LANG, { day: "numeric", month: "short" }), 13, { minScale: 0.8 }))))));
};

const refresh = () => round("arrow-clockwise", "Actualiser", "refresh", {}, { frameAlign: "trailing" });
const buttons = (ctx, both = true) => HStack({ spacing: 8 },
  quiet(ctx.state.view ? "6 mois" : "1 an", "period", {}, { font: 13, width: 72, padding: 0 }), both ? refresh() : null);

widget = {
  layout: 2,
  initialState: { view: 0, perDay: null, latest: null, repos: null },
  refreshMinutes: 60,
  leftOut: { small: ["period", "refresh"] },
  async load(ctx) {
    const zone = ctx.timeZone, end = today(ctx), first = end - 366, iso = day => new Date(day * DAY).toISOString().slice(0, 10);
    const get = async path => {
      const r = await fetch("https://api.github.com/" + path);
      if (!r.ok) throw new Error("HTTP " + r.status + " for " + path.split("?")[0] + ": " + (await r.text()).slice(0, 200));
      return r.json();
    };
    const save = (key, value) => { try { storage.set(key, value); } catch { } };
    const row = c => [c.sha.slice(0, 10), Date.parse(c.commit?.author?.date), String(c.commit?.message ?? "").split("\n")[0].slice(0, 200)];
    const add = (repo, rows) => {
      for (const [, ms] of rows) { const d = dayOf(ms, zone); repo.perDay[d] = (repo.perDay[d] ?? 0) + 1; }
      repo.latest = [...rows, ...repo.latest].sort((a, b) => b[1] - a[1]).slice(0, 20);
      return repo;
    };

    // 1. Recherche GitHub : les branches principales de tous les dépôts, en 1 à 5 requêtes, sur un quota à part.
    // Tout l'an une fois par semaine, sinon seulement les 5 derniers jours.
    const search = async () => {
      const key = "search-" + zone, old = storage.get(key, null), full = !old || ctx.now - old.full > 7 * DAY, from = full ? first : end - 5, repos = {};
      if (!full) for (const [name, r] of Object.entries(old.repos)) repos[name] = { perDay: Object.fromEntries(Object.entries(r.perDay).filter(([d]) => +d < from && +d >= first)), latest: r.latest.filter(c => dayOf(c[1], zone) < from) };
      const hits = new Map();
      for (let page = 1; page <= 5; page++) {
        const part = await get(`search/commits?q=author:${USER}+user:${USER}+author-date:%3E=${iso(from - 1)}&sort=author-date&order=desc&per_page=100&page=${page}`);
        if (!Array.isArray(part?.items)) throw new Error("search/commits: not a list");
        for (const c of part.items) hits.set(c.sha, c);
        if (part.items.length < 100) break;
      }
      for (const c of hits.values()) {
        const r = row(c), name = c.repository?.name;
        if (name && r[1] && dayOf(r[1], zone) >= from) add(repos[name] ??= { perDay: {}, latest: [] }, [r]);
      }
      save(key, { full: full ? ctx.now : old.full, repos });
      return repos;
    };

    // 2. Les autres branches, dépôt par dépôt, si le quota de cette connexion le permet (60 requêtes par heure).
    // Un dépôt n'est relu qu'après un push ; une lecture coupée reprend à la prochaine heure.
    const complete = {};
    const allBranches = async () => {
      const key = "repos-" + zone, old = storage.get(key, {});
      let left = Math.min(MAX_REQUESTS, ((await get("rate_limit"))?.resources?.core?.remaining ?? 0) - 5);
      const ask = path => { if (--left < 0) throw new Error("quota"); return get(path); };
      const repos = (await ask(`users/${USER}/repos?type=owner&sort=pushed&per_page=100`)).filter(r => r.pushed_at >= iso(first)).slice(0, MAX_REPOS);
      for (const r of repos) if (old[r.name]?.pushed === r.pushed_at) complete[r.name] = old[r.name];
      for (const r of repos.filter(r => !complete[r.name])) {   // un par un : même un petit quota fait avancer
        const found = new Map(), at = `repos/${USER}/${r.name}/`;
        // Branche principale d'abord ; un commit présent sur plusieurs branches compte 1 fois
        const branches = (await ask(at + "branches?per_page=100")).sort((a, b) => (b.name === r.default_branch) - (a.name === r.default_branch)).slice(0, MAX_BRANCHES);
        for (const b of branches) {
          if (found.has(b.commit?.sha)) continue;   // déjà fusionnée
          for (let page = 1; page <= 10; page++) {
            const part = await ask(`${at}commits?sha=${encodeURIComponent(b.name)}&author=${USER}&per_page=100&page=${page}&since=${iso(first)}T00:00:00Z`);
            for (const c of part) found.set(c.sha, row(c));
            if (part.length < 100) break;
          }
        }
        complete[r.name] = { pushed: r.pushed_at, ...add({ perDay: {}, latest: [] }, [...found.values()].filter(c => c[1])) };
        save(key, complete);
      }
    };

    const [base] = await Promise.allSettled([search(), Promise.race([allBranches(), sleep(12000)])]);
    if (base.status === "rejected") throw base.reason;
    const all = Object.entries({ ...base.value, ...complete }), perDay = {};
    for (const [, r] of all) for (const [d, n] of Object.entries(r.perDay)) perDay[d] = (perDay[d] ?? 0) + n;
    ctx.state.perDay = perDay;
    ctx.state.repos = all.map(([name, r]) => [name, r.perDay]);
    ctx.state.latest = all.flatMap(([name, r]) => r.latest.map(c => [...c, name])).sort((a, b) => b[1] - a[1]).slice(0, 20);
  },
  timeline(ctx) { return midnights(ctx.now); },   // la grille avance d'un jour à minuit
  actions: {
    period(ctx) { ctx.state.view = ctx.state.view ? 0 : 1; },
    async refresh(ctx) { await widget.load(ctx); },
  },
  render(ctx) {
    const f = ctx.family, W = ctx.width - 40, H = ctx.height - 40, days = PERIODS[ctx.state.view] ?? PERIODS[0];
    const card = { ...root, spacing: 0, align: "leading" }, gap = Spacer({ minLength: 0 });
    if (f === "small") return VStack(card, hero("Commits, " + SMALL_DAYS + " j", known(ctx) ? total(ctx, SMALL_DAYS) : "…", 28), gap, grid(ctx, SMALL_DAYS, W, 62));
    const period = days + " derniers jours";
    const line = HStack({ align: "top", spacing: 8, height: 48, maxWidth: "infinity" }, VStack({ align: "leading", spacing: 6, maxWidth: "infinity", frameAlign: "leading" }, t(say(ctx, days), 20, "bold", { contentTransition: "numericText", accentable: true }), second(period, 15)), buttons(ctx));
    if (f === "medium") return VStack(card, line, gap, grid(ctx, days, W, 70));
    if (f === "large") return VStack({ ...card, spacing: 6 }, line, grid(ctx, days, W, 66), repoList(ctx, H - 126, days));
    const top = HStack({ align: "top", spacing: 8, height: 60, maxWidth: "infinity" }, hero(period, say(ctx, days), 34, { minScale: 0.7 }), Spacer({ minLength: 0 }), buttons(ctx, f !== "extraWide"));
    if (f === "extraWide") { const col = (W - 32) / 2; return HStack({ ...card, spacing: 32, align: "top" },
      VStack({ align: "leading", spacing: 0, width: col, height: H }, top, gap, grid(ctx, days, col, 88), gap, months(ctx, 100)),
      ZStack({ align: "topTrailing", width: col, height: H }, list(ctx, H, 3, 32), refresh())); }
    return VStack({ ...card, spacing: 8 }, top, grid(ctx, days, W, 78), list(ctx, H - 154, 4));
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => VStack({ spacing: 0 }, Text(known(ctx) ? String(total(ctx, 30)) : "…", { font: 20, weight: "bold", lineLimit: 1, minScale: 0.6 }), Text("commits", { font: 11, lineLimit: 1 })),
    rectangular: ctx => VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
      Text("Commits", { font: 15, weight: "semibold", lineLimit: 1 }),
      Text(known(ctx) ? total(ctx, 7) + " en 7 jours" : "Lecture…", { font: 15, lineLimit: 1 }),
      Text(known(ctx) ? total(ctx, 30) + " en 30 jours" : " ", { font: 15, lineLimit: 1, color: "secondary" })),
    inline: ctx => Text(known(ctx) ? count(total(ctx, 30), "commit") + " en 30 j" : "Commits : lecture…"),
  },
};

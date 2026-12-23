const CATEGORY_PREVIEW = 8;
const VALID_SOURCES = new Set(["all", "modrinth", "curseforge", "github", "custom"]);
const VALID_SORTS = new Set(["alpha", "number", "version"]);
const VALID_VIEWS = new Set(["cards", "list"]);

const sourceMeta = {
  modrinth: { label: "Modrinth", className: "source-modrinth" },
  curseforge: { label: "CurseForge", className: "source-curseforge" },
  github: { label: "GitHub", className: "source-github" },
  custom: { label: "Кастомный", className: "source-custom" },
};

const categoryIconPaths = {
  all: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  world: '<path d="M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3V7Z"/><path d="M9 4v13M15 7v13"/>',
  combat: '<path d="m14 4 6 6L8 22H2v-6L14 4ZM13 7l4 4M5 17l2 2"/>',
  magic: '<path d="m4 20 11-11M14 4l.8 2.2L17 7l-2.2.8L14 10l-.8-2.2L11 7l2.2-.8L14 4ZM20 12l.6 1.4L22 14l-1.4.6L20 16l-.6-1.4L18 14l1.4-.6L20 12Z"/>',
  mobs: '<circle cx="7" cy="8" r="2"/><circle cx="12" cy="5.5" r="2"/><circle cx="17" cy="8" r="2"/><path d="M7.5 16.5c0-3 2-5 4.5-5s4.5 2 4.5 5-2 4.5-4.5 4.5-4.5-1.5-4.5-4.5Z"/>',
  technology: '<circle cx="12" cy="12" r="3.5"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>',
  food: '<path d="M12 7c-4-3-8 0-8 5s4 9 8 7c4 2 8-2 8-7s-4-8-8-5ZM12 7c0-3 2-4 4-4"/>',
  building: '<path d="M3 10h8v11H3zM13 3h8v18h-8zM17 7h.01M17 11h.01M17 15h.01M7 14h.01M7 17h.01"/>',
  logistics: '<path d="M4 8h16v12H4zM4 8l2-4h12l2 4M4 12h16M10 11h4v3h-4z"/>',
  performance: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>',
  utility: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
  audio: '<path d="M4 9h4l5-5v16l-5-5H4V9ZM17 8c2 2 2 6 0 8M20 5c4 4 4 10 0 14"/>',
  social: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 4a3 3 0 0 1 0 6m2 10v-2a5 5 0 0 0-2-4"/>',
  library: '<path d="M4 4h4v16H4zM10 4h4v16h-4zM16 5l4-1 3 15-4 1-3-15Z"/>',
};

const params = new URLSearchParams(window.location.search);
const state = {
  items: [],
  categories: [],
  categoryMap: new Map(),
  byUrl: {},
  byName: {},
  q: params.get("q") || "",
  source: VALID_SOURCES.has(params.get("source")) ? params.get("source") : "all",
  category: params.get("category") || "all",
  sort: VALID_SORTS.has(params.get("sort")) ? params.get("sort") : "alpha",
  view: VALID_VIEWS.has(params.get("view")) ? params.get("view") : "cards",
  expanded: new Set(),
  filtered: [],
};

const els = {
  search: document.querySelector("#searchInput"),
  clearSearch: document.querySelector("#clearSearch"),
  sort: document.querySelector("#sortSelect"),
  results: document.querySelector("#results"),
  status: document.querySelector("#resultsStatus"),
  loading: document.querySelector("#loadingState"),
  error: document.querySelector("#errorState"),
  errorMessage: document.querySelector("#errorMessage"),
  retry: document.querySelector("#retryButton"),
  catalogLayout: document.querySelector("#catalogLayout"),
  categoryNav: document.querySelector("#categoryNav"),
  categoryMobileSelect: document.querySelector("#categoryMobileSelect"),
  activeBanner: document.querySelector("#activeCategoryBanner"),
  activeName: document.querySelector("#activeCategoryName"),
  clearCategoryTop: document.querySelector("#clearCategoryTop"),
  empty: document.querySelector("#emptyState"),
  emptyTitle: document.querySelector("#emptyTitle"),
  emptyText: document.querySelector("#emptyText"),
  reset: document.querySelector("#resetFilters"),
  export: document.querySelector("#exportButton"),
  share: document.querySelector("#shareButton"),
  toast: document.querySelector("#toast"),
  sourceNote: document.querySelector("#sourceNote"),
};

els.search.value = state.q;
els.sort.value = state.sort;
syncControlStates();

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getTokens() {
  return [...new Set(state.q.trim().toLowerCase().split(/\s+/).filter(Boolean))];
}

function highlight(text, tokens) {
  if (!tokens.length) return escapeHTML(text);
  const pattern = new RegExp(`(${tokens.sort((a, b) => b.length - a.length).map(escapeRegExp).join("|")})`, "gi");
  const tokenSet = new Set(tokens);
  return String(text).split(pattern).map((part) =>
    tokenSet.has(part.toLowerCase()) ? `<mark>${escapeHTML(part)}</mark>` : escapeHTML(part)
  ).join("");
}

function pluralize(count, forms) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

function pluralizeMods(count) {
  return `${count} ${pluralize(count, ["мод", "мода", "модов"])}`;
}

function pluralizeCategories(count) {
  return `${count} ${pluralize(count, ["категория", "категории", "категорий"])}`;
}

function iconMarkup(categoryId, extraClass = "") {
  const body = categoryIconPaths[categoryId] || categoryIconPaths.utility;
  return `<svg class="${extraClass}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}

function detectSource(url) {
  if (!url) return "custom";
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host === "modrinth.com" || host.endsWith(".modrinth.com")) return "modrinth";
    if (host === "curseforge.com" || host.endsWith(".curseforge.com")) return "curseforge";
    if (host === "github.com" || host.endsWith(".github.com")) return "github";
  } catch {
    return "custom";
  }
  return "custom";
}

function splitMarkdownRow(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith("|")) return null;
  const cells = [];
  let current = "";

  for (let i = 0; i < trimmed.length; i += 1) {
    const char = trimmed[i];
    if (char === "\\" && trimmed[i + 1] === "|") {
      current += "\\|";
      i += 1;
    } else if (char === "|") {
      cells.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  if (cells[0] === "") cells.shift();
  if (cells.at(-1) === "") cells.pop();
  return cells;
}

export function parseModList(markdown) {
  const mcMatch = markdown.match(/Minecraft:\*\*\s*([^\s]+)/i);
  const totalMatch = markdown.match(/Всего модов:\*\*\s*(\d+)/i);
  const items = [];

  for (const line of markdown.split(/\r?\n/)) {
    const row = splitMarkdownRow(line);
    if (!row || row.length < 3 || !/^\d+$/.test(row[0])) continue;

    const [rawId, rawLabel, ...versionParts] = row;
    const rawVersion = versionParts.join(" | ");
    const linked = rawLabel.match(/^\[([\s\S]+)\]\((https?:\/\/[^)\s]+)\)$/);
    const unescapeCell = (value) => value.replace(/\\([[\]|])/g, "$1").trim();
    const name = unescapeCell(linked ? linked[1] : rawLabel);
    const url = linked ? linked[2] : null;

    items.push({
      id: Number(rawId),
      name,
      version: unescapeCell(rawVersion),
      url,
      source: detectSource(url),
    });
  }

  return {
    mcVersion: mcMatch ? mcMatch[1] : "1.21.1",
    declaredTotal: totalMatch ? Number(totalMatch[1]) : null,
    items,
  };
}

function inferCategory(name) {
  const text = name.toLowerCase();
  if (/\b(api|library)\b|lib\b/i.test(name)) return "library";
  if (/sound|audio|music|footstep/i.test(text)) return "audio";
  if (/fps|optimi|sodium|lithium|shader|render|cull|memory leak/i.test(text)) return "performance";
  if (/create|mekan|ae2|machine|automation|industrial/i.test(text)) return "technology";
  if (/spell|magic|wand|enchant|thaum|witch/i.test(text)) return "magic";
  if (/combat|sword|armor|armour|weapon|shield|rpg/i.test(text)) return "combat";
  if (/boss|mob|creature|animal/i.test(text)) return "mobs";
  if (/food|cook|farm|crop|fish|delight|kitchen/i.test(text)) return "food";
  if (/backpack|storage|chest|waystone|teleport|boat/i.test(text)) return "logistics";
  if (/biome|world|dimension|dungeon|structure/i.test(text)) return "world";
  if (/chat|team|skin|emote|voice/i.test(text)) return "social";
  return "utility";
}

function assignCategories(items, payload) {
  state.categories = payload.categories;
  state.categoryMap = new Map(payload.categories.map((category) => [category.id, category]));
  state.byUrl = payload.byUrl || {};
  state.byName = payload.byName || {};

  for (const item of items) {
    const mapped = (item.url && state.byUrl[item.url]) || state.byName[item.name];
    item.category = mapped && state.categoryMap.has(mapped) ? mapped : inferCategory(item.name);
  }

  if (state.category !== "all" && !state.categoryMap.has(state.category)) {
    state.category = "all";
  }
}

async function loadData() {
  els.loading.hidden = false;
  els.error.hidden = true;
  els.catalogLayout.hidden = true;
  els.results.setAttribute("aria-busy", "true");
  els.status.textContent = "Загрузка списка…";

  try {
    const [modResponse, categoryResponse] = await Promise.all([
      fetch("./MOD_LIST.md", { cache: "no-cache" }),
      fetch("./data/categories.json", { cache: "no-cache" }),
    ]);
    if (!modResponse.ok) throw new Error(`MOD_LIST.md: HTTP ${modResponse.status}`);
    if (!categoryResponse.ok) throw new Error(`categories.json: HTTP ${categoryResponse.status}`);

    const [markdown, categoryPayload] = await Promise.all([modResponse.text(), categoryResponse.json()]);
    const parsed = parseModList(markdown);
    if (!parsed.items.length) throw new Error("В таблице MOD_LIST.md не найдено строк с модами");

    assignCategories(parsed.items, categoryPayload);
    state.items = parsed.items;
    hydrateMetadata(parsed);
    els.loading.hidden = true;
    els.catalogLayout.hidden = false;
    els.results.setAttribute("aria-busy", "false");
    updateResults();
  } catch (error) {
    els.loading.hidden = true;
    els.catalogLayout.hidden = true;
    els.results.setAttribute("aria-busy", "false");
    els.error.hidden = false;
    els.status.textContent = "Ошибка загрузки";
    els.errorMessage.textContent = window.location.protocol === "file:"
      ? "Браузер не разрешает читать MOD_LIST.md при открытии напрямую. Запусти локальный сервер командой npm run dev или открой сайт через GitHub Pages."
      : `Не удалось загрузить данные (${error.message}). Проверь, что MOD_LIST.md и data/categories.json лежат на месте.`;
  }
}

function hydrateMetadata({ mcVersion, declaredTotal, items }) {
  document.querySelectorAll("[data-mc-version]").forEach((node) => { node.textContent = mcVersion; });
  document.querySelectorAll("[data-active-count]").forEach((node) => { node.textContent = items.length; });
  document.title = `Список модов сборки — Minecraft ${mcVersion}`;

  const counts = countSources(items);
  document.querySelector('[data-source-stat="modrinth"]').textContent = counts.modrinth;
  document.querySelector('[data-source-stat="curseforge"]').textContent = counts.curseforge;
  document.querySelector('[data-source-stat="other"]').textContent = counts.github + counts.custom;

  for (const source of ["all", "modrinth", "curseforge", "github", "custom"]) {
    const value = source === "all" ? items.length : counts[source];
    document.querySelector(`[data-filter-count="${source}"]`).textContent = value;
    const button = document.querySelector(`[data-source="${source}"]`);
    if (source !== "all") button.hidden = value === 0;
  }

  const sourceLink = '<a href="./MOD_LIST.md" target="_blank" rel="noopener noreferrer">MOD_LIST.md</a>';
  if (declaredTotal !== null && declaredTotal !== items.length) {
    els.sourceNote.innerHTML = `В шапке ${sourceLink} указано <strong>${declaredTotal}</strong> модов, но в таблице ниже найдено <strong>${items.length}</strong> строк. Сайт автоматически показывает все ${items.length} строк и раскладывает их по ${state.categories.length} категориям. При редактировании ${sourceLink} страница обновится сама.`;
  } else {
    els.sourceNote.innerHTML = `Все моды загружаются автоматически из ${sourceLink} и распределяются по ${pluralizeCategories(state.categories.length)}. Достаточно изменить этот файл в репозитории — сайт обновится без правки кода.`;
  }
}

function countSources(items) {
  const counts = { all: items.length, modrinth: 0, curseforge: 0, github: 0, custom: 0 };
  for (const item of items) counts[item.source] = (counts[item.source] || 0) + 1;
  return counts;
}

function sortItems(items) {
  const sorted = [...items];
  const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
  const nameKey = (name) => name.normalize("NFKC").toLowerCase().replace(/^[^\p{L}\p{N}]+/u, "");

  sorted.sort((a, b) => {
    if (state.sort === "number") return a.id - b.id;
    if (state.sort === "version") return collator.compare(a.version, b.version) || collator.compare(a.name, b.name);
    const keyA = nameKey(a.name);
    const keyB = nameKey(b.name);
    return (keyA < keyB ? -1 : keyA > keyB ? 1 : 0) || a.id - b.id;
  });
  return sorted;
}

function getBaseFilteredItems() {
  const tokens = getTokens();
  return state.items.filter((item) => {
    if (state.source !== "all" && item.source !== state.source) return false;
    if (!tokens.length) return true;
    const haystack = `${item.name} ${item.version} ${item.category}`.toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}

function getFilteredItems() {
  const base = getBaseFilteredItems();
  const filtered = state.category === "all" ? base : base.filter((item) => item.category === state.category);
  return sortItems(filtered);
}

function renderCategoryNavigation(baseItems) {
  const counts = Object.fromEntries(state.categories.map((category) => [category.id, 0]));
  for (const item of baseItems) counts[item.category] = (counts[item.category] || 0) + 1;

  const allActive = state.category === "all";
  let navHTML = `<button class="category-nav-button${allActive ? " is-active" : ""}" type="button" data-category="all" aria-pressed="${allActive}">
    ${iconMarkup("all", "category-nav-icon")}
    <span class="category-nav-label">Все категории</span>
    <span class="category-nav-count">${baseItems.length}</span>
  </button>`;

  const options = [`<option value="all">Все категории (${baseItems.length})</option>`];
  for (const category of state.categories) {
    const active = state.category === category.id;
    const disabled = counts[category.id] === 0 && !active;
    navHTML += `<button class="category-nav-button${active ? " is-active" : ""}" type="button" data-category="${escapeHTML(category.id)}" aria-pressed="${active}" ${disabled ? "disabled" : ""}>
      ${iconMarkup(category.id, "category-nav-icon")}
      <span class="category-nav-label">${escapeHTML(category.short)}</span>
      <span class="category-nav-count">${counts[category.id] || 0}</span>
    </button>`;
    options.push(`<option value="${escapeHTML(category.id)}" ${disabled ? "disabled" : ""}>${escapeHTML(category.short)} (${counts[category.id] || 0})</option>`);
  }

  els.categoryNav.innerHTML = navHTML;
  els.categoryMobileSelect.innerHTML = options.join("");
  els.categoryMobileSelect.value = state.category;
}

function cardTemplate(item, tokens) {
  const meta = sourceMeta[item.source] || sourceMeta.custom;
  const title = highlight(item.name, tokens);
  const externalIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>';
  const heading = item.url
    ? `<a class="mod-title" href="${escapeHTML(item.url)}" target="_blank" rel="noopener noreferrer"><span>${title}</span>${externalIcon}</a>`
    : `<h3 class="mod-title mod-title-static">${title}</h3>`;

  return `<article class="mod-card" data-mod-id="${item.id}">
    <div class="mod-card-top">
      <span class="mod-index">#${String(item.id).padStart(3, "0")}</span>
      <span class="source-badge ${meta.className}">${meta.label}</span>
    </div>
    ${heading}
    <div class="mod-version">
      <span>Версия</span>
      <code>${highlight(item.version, tokens)}</code>
    </div>
  </article>`;
}

function categorySectionTemplate(category, items, tokens) {
  const singleCategory = state.category !== "all";
  const isExpanded = singleCategory || state.expanded.has(category.id);
  const visibleItems = isExpanded ? items : items.slice(0, CATEGORY_PREVIEW);
  const remaining = Math.max(0, items.length - visibleItems.length);
  const showToggle = remaining > 0 || (isExpanded && !singleCategory);

  return `<section class="category-section" data-category-section="${escapeHTML(category.id)}" aria-labelledby="category-title-${escapeHTML(category.id)}">
    <div class="category-section-head">
      <div class="category-heading-main">
        <span class="category-icon-box">${iconMarkup(category.id)}</span>
        <div>
          <h3 id="category-title-${escapeHTML(category.id)}">${escapeHTML(category.name)}</h3>
          <p>${escapeHTML(category.description)}</p>
        </div>
      </div>
      <span class="category-count">${pluralizeMods(items.length)}</span>
    </div>
    <div class="mod-grid category-grid${state.view === "list" ? " is-list" : ""}">
      ${visibleItems.map((item) => cardTemplate(item, tokens)).join("")}
    </div>
    ${showToggle ? `<div class="category-more-wrap">
      <button class="category-more" type="button" data-expand-category="${escapeHTML(category.id)}" aria-expanded="${isExpanded}">
        <span>${remaining > 0 ? `Показать ещё (${remaining})` : "Свернуть категорию"}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${isExpanded ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"}"/></svg>
      </button>
    </div>` : ""}
  </section>`;
}

function updateResults({ resetExpanded = true } = {}) {
  if (resetExpanded) state.expanded.clear();

  const base = getBaseFilteredItems();
  state.filtered = getFilteredItems();
  const tokens = getTokens();
  const groups = new Map();
  for (const category of state.categories) groups.set(category.id, []);
  for (const item of state.filtered) groups.get(item.category)?.push(item);

  renderCategoryNavigation(base);

  const nonEmptyGroups = state.categories.filter((category) => (groups.get(category.id) || []).length > 0);
  const visibleCategories = state.category === "all"
    ? nonEmptyGroups
    : state.categories.filter((category) => category.id === state.category);

  els.results.innerHTML = visibleCategories.map((category) =>
    categorySectionTemplate(category, groups.get(category.id) || [], tokens)
  ).join("");

  els.status.textContent = state.category !== "all"
    ? pluralizeMods(state.filtered.length)
    : `${pluralizeMods(state.filtered.length)} · ${pluralizeCategories(nonEmptyGroups.length)}`;

  els.activeBanner.hidden = state.category === "all";
  if (state.category !== "all") {
    els.activeName.textContent = state.categoryMap.get(state.category)?.name || state.category;
  }

  els.empty.hidden = state.filtered.length !== 0;
  if (!els.empty.hidden) {
    if (state.category !== "all") {
      els.emptyTitle.textContent = "В этой категории ничего не нашлось";
      els.emptyText.textContent = state.q
        ? `По запросу «${state.q.trim()}» в выбранном разделе нет совпадений. Попробуй другой запрос или вернись ко всем категориям.`
        : "Для выбранных фильтров в этом разделе нет модов. Сбрось фильтры, чтобы увидеть весь список.";
    } else {
      els.emptyTitle.textContent = "Такого мода не нашлось";
      els.emptyText.textContent = "Попробуй сократить запрос или сбросить выбранный источник.";
    }
  }

  els.export.disabled = state.filtered.length === 0;
  syncControlStates();
  syncUrl();
}

function syncControlStates() {
  els.clearSearch.hidden = !state.q;
  document.querySelectorAll("[data-source]").forEach((button) => {
    const active = button.dataset.source === state.source;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  document.querySelectorAll("[data-view]").forEach((button) => {
    const active = button.dataset.view === state.view;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

function syncUrl() {
  try {
    const next = new URLSearchParams();
    if (state.q.trim()) next.set("q", state.q.trim());
    if (state.source !== "all") next.set("source", state.source);
    if (state.category !== "all") next.set("category", state.category);
    if (state.sort !== "alpha") next.set("sort", state.sort);
    if (state.view !== "cards") next.set("view", state.view);
    const query = next.toString();
    history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
  } catch {
    // При открытии с нестандартного локального протокола история может быть недоступна.
  }
}

function scrollToCatalog() {
  const catalog = document.querySelector("#catalog");
  const top = catalog.getBoundingClientRect().top + window.scrollY - 82;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top, behavior: reduced ? "auto" : "smooth" });
}

let toastTimer;
function showToast(message) {
  clearTimeout(toastTimer);
  els.toast.textContent = message;
  els.toast.hidden = false;
  toastTimer = setTimeout(() => { els.toast.hidden = true; }, 2800);
}

async function shareCurrentView() {
  const url = window.location.href;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(url);
    } else {
      const area = document.createElement("textarea");
      area.value = url;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.append(area);
      area.select();
      const copied = document.execCommand("copy");
      area.remove();
      if (!copied) throw new Error("copy failed");
    }
    showToast("Ссылка на текущую выборку скопирована");
  } catch {
    showToast("Не удалось скопировать автоматически — скопируй адрес из строки браузера");
  }
}

function exportCsv() {
  if (!state.filtered.length) return;
  const quote = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const rows = [
    ["№", "Название", "Категория", "Версия", "Источник", "Ссылка"],
    ...state.filtered.map((item) => [
      item.id,
      item.name,
      state.categoryMap.get(item.category)?.name || item.category,
      item.version,
      sourceMeta[item.source].label,
      item.url || "",
    ]),
  ];
  const csv = `\uFEFF${rows.map((row) => row.map(quote).join(";")).join("\r\n")}`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "mod-list-filtered.csv";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`CSV сформирован: ${pluralizeMods(state.filtered.length)}`);
}

els.search.addEventListener("input", () => {
  state.q = els.search.value;
  updateResults();
});

els.search.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (state.q) {
      state.q = "";
      els.search.value = "";
      updateResults();
    } else {
      els.search.blur();
    }
  }
});

els.clearSearch.addEventListener("click", () => {
  state.q = "";
  els.search.value = "";
  updateResults();
  els.search.focus();
});

els.sort.addEventListener("change", () => {
  state.sort = els.sort.value;
  updateResults();
});

document.querySelectorAll("[data-source]").forEach((button) => {
  button.addEventListener("click", () => {
    state.source = button.dataset.source;
    updateResults();
  });
});

document.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => {
    state.view = button.dataset.view;
    updateResults({ resetExpanded: false });
  });
});

els.categoryNav.addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button || button.disabled) return;
  state.category = button.dataset.category;
  updateResults();
  scrollToCatalog();
});

els.categoryMobileSelect.addEventListener("change", () => {
  state.category = els.categoryMobileSelect.value;
  updateResults();
  scrollToCatalog();
});

function clearCategory() {
  state.category = "all";
  updateResults();
  scrollToCatalog();
}

els.clearCategoryTop.addEventListener("click", clearCategory);

els.results.addEventListener("click", (event) => {
  const button = event.target.closest("[data-expand-category]");
  if (!button) return;
  const categoryId = button.dataset.expandCategory;
  if (state.expanded.has(categoryId)) state.expanded.delete(categoryId);
  else state.expanded.add(categoryId);
  updateResults({ resetExpanded: false });
  els.results.querySelector(`[data-expand-category="${CSS.escape(categoryId)}"]`)?.focus({ preventScroll: true });
});

els.reset.addEventListener("click", () => {
  state.q = "";
  state.source = "all";
  state.category = "all";
  state.sort = "alpha";
  els.search.value = "";
  els.sort.value = "alpha";
  updateResults();
  els.search.focus();
});

els.retry.addEventListener("click", loadData);
els.share.addEventListener("click", shareCurrentView);
els.export.addEventListener("click", exportCsv);

document.addEventListener("keydown", (event) => {
  if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
  const tag = document.activeElement?.tagName;
  if (["INPUT", "TEXTAREA", "SELECT"].includes(tag)) return;
  event.preventDefault();
  els.search.focus();
});

loadData();

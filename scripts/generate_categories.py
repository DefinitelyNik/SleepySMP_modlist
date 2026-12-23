#!/usr/bin/env python3
"""Генерирует data/categories.json из MOD_LIST.md и категорий Modrinth API.

Использование:
    python scripts/generate_categories.py

Категории для уже известных проектов сохраняются в data/categories.json. Для модов,
добавленных в MOD_LIST.md после генерации, сайт использует встроенный разбор по словам.
"""

import argparse
import json
import pathlib
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
CATEGORIES = [
    {"id": "world", "name": "Приключения, мир и структуры", "short": "Мир и структуры", "description": "Измерения, биомы, структуры, данжоны и исследование мира."},
    {"id": "combat", "name": "Бой, снаряжение и RPG", "short": "Бой и RPG", "description": "Оружие, броня, реликвии, классы, атрибуты и боевая система."},
    {"id": "magic", "name": "Магия и заклинания", "short": "Магия", "description": "Магические школы, заклинания, чары, артефакты и мистические ритуалы."},
    {"id": "mobs", "name": "Мобы и боссы", "short": "Мобы и боссы", "description": "Новые существа, животные, жители, боссы и поведение мобов."},
    {"id": "technology", "name": "Технологии и автоматизация", "short": "Технологии", "description": "Механизмы, энергия, автоматизация, Create, AE2 и промышленные системы."},
    {"id": "food", "name": "Еда, фермерство и рыбалка", "short": "Еда и ферма", "description": "Готовка, кухня, урожай, рыбалка, напитки и кулинарные аддоны."},
    {"id": "building", "name": "Строительство и декор", "short": "Строительство", "description": "Мебель, архитектура, декоративные блоки и оформление построек."},
    {"id": "logistics", "name": "Хранение, транспорт и логистика", "short": "Хранение и логистика", "description": "Склады, рюкзаки, контейнеры, телепортация, транспорт и перемещение."},
    {"id": "performance", "name": "Производительность и графика", "short": "Графика и FPS", "description": "Оптимизация FPS и памяти, рендеринг, шейдеры, модели и визуальные эффекты."},
    {"id": "utility", "name": "Интерфейс, квесты и удобство", "short": "Интерфейс и удобство", "description": "Карты, квесты, рецепты, настройки, подсказки и качество жизни."},
    {"id": "audio", "name": "Звук и атмосфера", "short": "Звук", "description": "Звуки окружения, шаги, музыка, акустика и аудиоэффекты."},
    {"id": "social", "name": "Мультиплеер и прочее", "short": "Мультиплеер", "description": "Команды, чат, скины, анимации персонажа, экономика и специальные механики."},
    {"id": "library", "name": "Библиотеки и API", "short": "Библиотеки", "description": "Вспомогательные библиотеки, загрузчики контента и программные интерфейсы."},
]
VALID_IDS = {c["id"] for c in CATEGORIES}

MANUAL_URLS = {
    "https://www.curseforge.com/minecraft/mc-mods/alltheleaks": "performance",
    "https://www.curseforge.com/minecraft/mc-mods/framework": "library",
    "https://www.curseforge.com/minecraft/mc-mods/ftb-filter-system": "library",
    "https://www.curseforge.com/minecraft/mc-mods/ftb-library-forge": "library",
    "https://www.curseforge.com/minecraft/mc-mods/ftb-quests-forge": "utility",
    "https://www.curseforge.com/minecraft/mc-mods/ftb-teams-forge": "social",
    "https://www.curseforge.com/minecraft/mc-mods/ftb-xmod-compat": "library",
    "https://www.curseforge.com/minecraft/mc-mods/refurbished-furniture": "building",
    "https://www.curseforge.com/minecraft/mc-mods/spellbooks-of-twilight-irons-spells-x-the-twilight": "magic",
    "https://www.curseforge.com/minecraft/mc-mods/studious-keybinds": "utility",
    "https://www.curseforge.com/minecraft/mc-mods/thaumaturge": "magic",
    "https://www.curseforge.com/minecraft/mc-mods/the-twilight-forest": "world",
    "https://www.curseforge.com/minecraft/mc-mods/touch-and-motion": "social",
    "https://www.curseforge.com/minecraft/mc-mods/twilight-lootr": "utility",
    "https://www.curseforge.com/minecraft/mc-mods/weather-glass": "performance",
    "https://www.curseforge.com/minecraft/mc-mods/frieren-flight-irons-spells": "magic",
    "https://github.com/Pocky-l/deck-the-fir": "building",
    "https://github.com/Pocky-l/handson-fishing": "food",
}

MANUAL_NAMES = {
    "Boss Director (кастомный)": "mobs",
    "Ice and Fire Punchy Compatibility (кастомный)": "combat",
    "RPG Balance Bridge (кастомный)": "combat",
}

# Точечные исключения для известных проектов Modrinth, где основной тег выбран слишком широко.
MANUAL_SLUGS = {
    "ae2": "technology",
    "waystones": "logistics",
    "curios": "library",
    "curios-api": "library",
    "iris": "performance",
    "sodium": "performance",
    "sodium-extra": "performance",
    "modmenu": "utility",
    "jei": "utility",
    "just-enough-items": "utility",
    "roughly-enough-items": "utility",
    "patchouli": "utility",
    "refined-storage": "technology",
    "sophisticated-backpacks": "logistics",
    "sophisticated-storage": "logistics",
    "storage-drawers": "logistics",
    "iron-chests": "logistics",
    "shulker-box-tooltip": "utility",
    "shulkerbox-tooltip": "utility",
    "baguettelib": "library",
    "configurable": "library",
    "bobby-reneoforged": "performance",
    "extra-mod-integrations": "utility",
    "gravestone-x-curios-api-compat": "combat",
    "obscure-tooltips": "utility",
    "irons-lib": "library",
    "entity-model-features": "performance",
    "entitytexturefeatures": "performance",
    "better-block-entities": "performance",
    "better-third-person": "utility",
    "enderman-overhaul": "mobs",
    "explosion-overhaul-a-new-level-of-destruction": "world",
    "subtle-effects": "performance",
    "female-gender": "social",
    "fallingleavesforge": "performance",
    "smooth-swapping": "utility",
    "ribbits": "mobs",
    "punchy-fpa": "social",
    "punchymoves": "social",
    "do-a-barrel-roll": "logistics",
    "powah": "technology",
    "alexs-caves-unofficial-port": "world",
    "the-luminous-mod": "world",
    "create-alloyed": "technology",
    "emiffect": "utility",
    "emi-enchanting": "utility",
    "emi-loot": "utility",
    "enchantment-descriptions": "utility",
    "bettercombatpunchyfix": "combat",
    "aces-spell-utils": "library",
    "advanced-netherite": "combat",
    "advancedae": "technology",
    "almostunified": "utility",
    "apothic-attributes": "combat",
    "attributefix": "combat",
    "appleskin": "utility",
    "attributes": "combat",
    "azurelib-armor": "library",
    "blur-plus": "performance",
    "book-of-dragons": "mobs",
    "clumps": "performance",
    "comforts": "utility",
    "connector": "library",
    "craftpresence": "social",
    "create-deco": "building",
    "create-steam-n-rails-1.21.1": "technology",
    "creeper-overhaul": "mobs",
    "customskinloader": "social",
    "cwhitelist": "social",
    "dap-ur-homies": "social",
    "dark-doppelganger": "mobs",
    "directauth": "social",
    "elytra-physics": "social",
    "eternal-starlight": "world",
    "euphoria-patches": "performance",
    "exposure-polaroid": "utility",
    "fauna-engine": "library",
    "gravestone-mod": "utility",
    "interiors": "building",
    "item-highlighter": "utility",
    "jacaranda": "performance",
    "l_enders-cataclysm": "mobs",
    "lambdynamiclights": "performance",
    "mi-tweaks": "technology",
    "modonomicon": "utility",
    "mouse-tweaks": "utility",
    "neovitae": "magic",
    "perception": "performance",
    "plushie-buddies": "building",
    "potion-stacks": "utility",
    "prism-lib": "library",
    "ranged-weapon-api": "library",
    "resourceful-config": "library",
    "sinytra-connector": "library",
    "skills": "combat",
    "slice-and-dice": "food",
    "snow-real-magic": "world",
    "spark": "performance",
    "spell-engine": "library",
    "spell-power": "library",
    "steam-n-rails": "technology",
    "travelers-titles": "utility",
    "untitled-duck-mod": "mobs",
    "yacl": "library",
}

OFFICIAL_TO_GROUP = {
    "technology": "technology",
    "magic": "magic",
    "equipment": "combat",
    "adventure": "world",
    "worldgen": "world",
    "mobs": "mobs",
    "food": "food",
    "decoration": "building",
    "storage": "logistics",
    "transportation": "logistics",
    "optimization": "performance",
    "utility": "utility",
    "management": "utility",
    "game-mechanics": "utility",
    "library": "library",
    "social": "social",
    "economy": "social",
    "cursed": "social",
}


def has(text, pattern):
    return re.search(pattern, text, flags=re.IGNORECASE) is not None


def score_project(title, description, categories, additional=()):
    name = title.lower()
    text = f"{title} {description}".lower()
    scores = {cid: 0.0 for cid in VALID_IDS}
    for index, cat in enumerate(categories):
        group = OFFICIAL_TO_GROUP.get(cat)
        if group:
            scores[group] += (4.0, 3.0, 2.0, 1.0)[min(index, 3)]
    for cat in additional:
        group = OFFICIAL_TO_GROUP.get(cat)
        if group:
            scores[group] += 0.5

    # Библиотеки и API: не принимаем за библиотеку обычный аддон, где слово API лишь в описании.
    lib_title = bool(re.search(r"\b(library|lib)\b|lib$", name)) or (
        bool(re.search(r"\bapi\b", name)) and not re.search(r"compat|integration|addon|plugin", name)
    )
    lib_desc = bool(re.search(r"library mod|is a library|a library (used|for|that|of|contains)|shared library|modding library|for mod developers|for modders", text))
    if lib_title or lib_desc:
        scores["library"] += 8
    if "library" in categories and (lib_title or lib_desc):
        scores["library"] += 3

    # Звук.
    if re.search(r"\bsounds?\b|\baudio\b|\bmusic\b|footstep|acoustic|ambientsound|ambient sound|sonic", name):
        scores["audio"] += 12
    if re.search(r"\bsounds?\b|\baudio\b|\bmusic\b|footstep|acoustic|ambientsound|ambient sound", text):
        scores["audio"] += 6

    # Оптимизация и графика.
    if re.search(r"\bsodium\b|\blithium\b|embeddium|\biris\b|optifine|\bfps\b|performance|optimization|memory leak|\bleaks?\b|culling|\brender\b|\bshader", name):
        scores["performance"] += 9
    if re.search(r"shader|texture|custom entity model|model replacement|render distance|particle|visual effect|blur effect|graphics", name):
        scores["performance"] += 5
    if "optimization" in categories:
        scores["performance"] += 2

    # Технологии: Create-поделки не обязаны быть технологиями (мебель, еда, декор).
    if re.search(r"applied energistics|\bae2\b|refined storage|mekanism|automation|\bmachines?\b|machinery|electricity|power generation|industrial", text):
        scores["technology"] += 6
    if re.search(r"mekan|\btech\b|automation|industrial|machine|generator|engine", name):
        scores["technology"] += 4
    if name.startswith("create"):
        scores["technology"] += 2.5

    # Магия.
    if re.search(r"spellbook|spell book|\bspells?\b|magic|wizard|sorcery|arcane|thaum|ritual|\bwand\b|\bmana\b|witchcraft|enchanting system|blood magic|occult", text):
        scores["magic"] += 6
    if re.search(r"magic|spell|arcane|witch|thau|enchant|malum|botania|occult", name):
        scores["magic"] += 3

    # Бой и снаряжение.
    if re.search(r"\bcombat\b|\bweapons?\b|\bswords?\b|\barmou?r\b|\bshields?\b|archer|rpg series|berserker|paladin|assassin|cleric|\brelics?\b|\battributes?\b", name):
        scores["combat"] += 7
    if re.search(r"melee combat|weapons?|\barmou?r set|trinket|\bcurios\b|character class|player class|critical hit", text):
        scores["combat"] += 4

    # Мир и структуры.
    if re.search(r"worldgen|world gen|biome|dimension|structure|dungeon|terrain|twilight forest|\baether\b|\bdungeons\b|archeology|archaeology", name):
        scores["world"] += 7
    if re.search(r"new dimension|new biome|structures? (generation|spawn)|overhauled biomes|exploration", text):
        scores["world"] += 4

    # Мобы и боссы.
    if re.search(r"\bboss(es)?\b|\bmobs?\b|creature|animal|villager|monster|beast|enderman", name):
        scores["mobs"] += 7
    if re.search(r"boss fight|new mobs|creatures?|\banimals?\b|villagers?|enderman", text):
        scores["mobs"] += 4

    # Еда и фермерство.
    if re.search(r"\bfood\b|cook|kitchen|\bmeal\b|\bfarm|crop|harvest|\bfish|bread|cake|delight|herbalbrew|coffee|\btea\b", name):
        scores["food"] += 8
    if re.search(r"food|crops?|fishing|meals?|farming|farmer's delight|kitchen", text):
        scores["food"] += 4

    # Строительство и декор.
    if re.search(r"furniture|\bblocks?\b|building|architect|decor|macaw|\bwood\b|\bstone\b|brick|glass|\bdoors?\b|\bwindows?\b|\bstairs?\b|fence|bridge|roof|chimney", name):
        scores["building"] += 6

    # Хранение и транспорт.
    if re.search(r"backpack|storage|\bchest|drawer|warehouse|waystone|teleport|travel|\bboat|\bmount\b|vehicle|elevator|grapple|airship|elytra flight", name):
        scores["logistics"] += 7
    if "transportation" in categories and "technology" not in categories:
        scores["logistics"] += 2

    # Интерфейс и удобство.
    if re.search(r"\bmap\b|minimap|\bhud\b|\bgui\b|\bui\b|tooltip|keybind|\bconfig\b|quest|advancement|recipe|inventory|hotbar|modlist|\bbook\b|\bnbt\b|\bemi\b|\bjei\b|\brei\b|tooltips|viewer", name):
        scores["utility"] += 8
    if re.search(r"quality.of.life|user interface|\bhud\b|keybind|tooltip|advancement|recipe viewer|minimap|settings menu", text):
        scores["utility"] += 4

    # Мультиплеер и прочее.
    if re.search(r"\bchat\b|\bteam|skins?\b|cape|emote|voice|party|animation|animation|economy|currency|multiplayer|player model", name):
        scores["social"] += 8

    # Если ни один сигнал не сработал, остаётся взвешенный официальный тег.
    tie_priority = ["magic", "combat", "mobs", "technology", "food", "audio", "performance", "logistics", "world", "building", "utility", "social", "library"]
    tie_bonus = {cid: (len(tie_priority) - i) * 0.001 for i, cid in enumerate(tie_priority)}
    best = max(scores, key=lambda cid: (round(scores[cid] + tie_bonus[cid], 4),))
    if max(scores.values()) == 0:
        return "utility"
    return best


def fetch_modrinth_projects(slugs):
    projects = {}
    for start in range(0, len(slugs), 100):
        chunk = slugs[start:start + 100]
        query = urllib.parse.urlencode({"ids": json.dumps(chunk, separators=(",", ":"))})
        req = urllib.request.Request(
            f"https://api.modrinth.com/v2/projects?{query}",
            headers={"User-Agent": "ModpackManifestSite/1.0 (category metadata generator)"},
        )
        with urllib.request.urlopen(req, timeout=45) as response:
            for project in json.loads(response.read().decode("utf-8")):
                projects[project["slug"]] = project
        time.sleep(0.3)
    return projects


def parse_markdown(md):
    entries = []
    for line in md.splitlines():
        stripped = line.strip()
        if not stripped.startswith("|"):
            continue
        cells, cur, i = [], "", 0
        while i < len(stripped):
            ch = stripped[i]
            if ch == "\\" and i + 1 < len(stripped) and stripped[i + 1] == "|":
                cur += "|"
                i += 2
                continue
            if ch == "|":
                cells.append(cur.strip())
                cur = ""
            else:
                cur += ch
            i += 1
        if cur.strip():
            cells.append(cur.strip())
        if cells and cells[0] == "":
            cells = cells[1:]
        if cells and cells[-1] == "":
            cells = cells[:-1]
        if len(cells) >= 3 and cells[0].isdigit():
            label = cells[1]
            m = re.match(r"^\[([\s\S]+)\]\((https?:\/\/[^)\s]+)\)$", label)
            name = (m.group(1) if m else label).replace("\\[", "[").replace("\\]", "]")
            entries.append({"name": name, "url": m.group(2) if m else None})
    return entries


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=pathlib.Path, help="Необязательно: локальный JSON ответа Modrinth API")
    args = parser.parse_args()

    md = (ROOT / "MOD_LIST.md").read_text(encoding="utf-8")
    entries = parse_markdown(md)
    slugs = []
    entry_slug = {}
    for entry in entries:
        if entry["url"] and "modrinth.com" in urllib.parse.urlparse(entry["url"]).hostname.lower():
            slug = urllib.parse.urlparse(entry["url"]).path.rstrip("/").split("/")[-1]
            entry_slug[entry["url"]] = slug
            if slug not in slugs:
                slugs.append(slug)

    if args.cache:
        cached = json.loads(args.cache.read_text(encoding="utf-8"))
        projects = {p["slug"]: p for p in cached}
    else:
        projects = fetch_modrinth_projects(slugs)

    by_url, by_name, unresolved = {}, {}, []
    for entry in entries:
        url, name = entry["url"], entry["name"]
        if name in MANUAL_NAMES:
            category = MANUAL_NAMES[name]
            by_name[name] = category
        elif url in MANUAL_URLS:
            category = MANUAL_URLS[url]
        else:
            slug = entry_slug.get(url)
            project = projects.get(slug) if slug else None
            if project:
                category = MANUAL_SLUGS.get(slug) or score_project(
                    project.get("title", name), project.get("description", ""),
                    project.get("categories", []), project.get("additional_categories", []),
                )
            else:
                category = score_project(name, "", [], [])
                unresolved.append(name)
        if category not in VALID_IDS:
            raise ValueError(f"Неизвестная категория {category} для {name}")
        if url:
            by_url[url] = category
        else:
            by_name[name] = category

    payload = {
        "version": 1,
        "source": "Modrinth API categories + manual verification for non-Modrinth projects",
        "categories": CATEGORIES,
        "byUrl": dict(sorted(by_url.items())),
        "byName": dict(sorted(by_name.items())),
    }
    out = ROOT / "data" / "categories.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    counts = {cid: 0 for cid in VALID_IDS}
    names_by_cat = {cid: [] for cid in VALID_IDS}
    for entry in entries:
        cat = by_url.get(entry["url"]) or by_name.get(entry["name"])
        counts[cat] += 1
        names_by_cat[cat].append(entry["name"])
    print(f"Записано {out.relative_to(ROOT)}: {len(entries)} модов, категорий: {len(CATEGORIES)}")
    for cat in CATEGORIES:
        cid = cat["id"]
        print(f"{cat['name']}: {counts[cid]}")
        print("  ", ", ".join(names_by_cat[cid][:14]))
    if unresolved:
        print("Без страницы Modrinth — распределены по названию:", len(unresolved), file=sys.stderr)


if __name__ == "__main__":
    main()

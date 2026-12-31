/**
 * Live destination knowledge from open data sources (no API keys):
 *  - OpenStreetMap via the Overpass API  -> places by category (sights, food, adventure, stays, essentials)
 *  - Wikipedia                           -> destination summary + photo, notable landmarks near a point
 *  - Wikivoyage                          -> traveller-written local knowledge (Understand / Eat / Stay safe ...)
 * Every upstream call is cached, time-limited and falls back gracefully. `fetchImpl` is injectable for tests.
 */
import { config } from "../config/index.js";
import { CATEGORIES, CATEGORY_KEYS, DEFAULT_CATEGORIES } from "../data/categories.js";
import { haversineKm } from "../utils/helpers.js";
import { round1, simplifyLine } from "../utils/geo.js";
import { createCache } from "./cache.js";
import { fetchJson, UpstreamError } from "./http.js";

const PRIORITY = [
  "hospital", "pharmacy", "police", "fuel", "hotel", "temple", "museum", "adventure", "trek", "beach",
  "park", "nightlife", "restaurant", "cafe", "streetfood", "shopping", "landmark",
];

const HOUR = 3_600_000;

export function buildOverpassQuery({ lat, lng, radiusM, categories, limit = 80 }) {
  const parts = categories.map((key, i) => categorySets(key, `${radiusM},${lat},${lng}`, `c${i}`, limit));
  return `[out:json][timeout:25];${parts.join("")}`;
}

/** One Overpass set per category, plus a second one for its broader `more` selectors so they never crowd out the first. */
function categorySets(key, around, set, limit) {
  const { selectors, more } = CATEGORIES[key];
  const block = (list, name) => `(${list.map((s) => `nwr(around:${around})${s}["name"];`).join("")})->.${name};.${name} out center tags ${limit};`;
  return block(selectors, set) + (more ? block(more, `${set}m`) : "");
}

const flatKm = (a, b) => Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180)) * 111.32;

/** Query for places beside a road: the line is cut into pieces so results are spread over the whole drive. */
export function buildAlongQuery({ line, categories, bufferM, chunks = 5, limit = 40 }) {
  const short = simplifyLine(line, 90);
  const size = Math.max(2, Math.ceil(short.length / chunks) + 1);
  const parts = [];
  for (let start = 0, n = 0; start < short.length - 1; start += size - 1, n++) {
    const around = `${bufferM},${short.slice(start, start + size).map(([a, b]) => `${a.toFixed(4)},${b.toFixed(4)}`).join(",")}`;
    categories.forEach((key, i) => parts.push(categorySets(key, around, `r${n}c${i}`, limit)));
  }
  return `[out:json][timeout:25];${parts.join("")}`;
}

/** Adds how far along the line each place is (`alongKm`) and how far off it (`offKm`). */
export function placeOnLine(line, places) {
  const points = line.map(([lat, lng]) => ({ lat, lng }));
  const travelled = [0];
  for (let i = 1; i < points.length; i++) travelled.push(travelled[i - 1] + flatKm(points[i - 1], points[i]));
  return places.map((p) => {
    let off = Infinity;
    let along = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const k = Math.cos((a.lat * Math.PI) / 180);
      const dx = (b.lng - a.lng) * k;
      const dy = b.lat - a.lat;
      const t = dx || dy ? Math.min(1, Math.max(0, ((p.lng - a.lng) * k * dx + (p.lat - a.lat) * dy) / (dx * dx + dy * dy))) : 0;
      const d = flatKm(p, { lat: a.lat + t * dy, lng: a.lng + t * (b.lng - a.lng) });
      if (d < off) { off = d; along = travelled[i - 1] + t * (travelled[i] - travelled[i - 1]); }
    }
    return { ...p, alongKm: round1(along), offKm: round1(off) };
  });
}

export function classify(tags, wanted) {
  for (const key of PRIORITY) {
    if (wanted.includes(key) && CATEGORIES[key].test(tags)) return key;
  }
  return null;
}

const safeUrl = (value) => (typeof value === "string" && /^https?:\/\//i.test(value.trim()) ? value.trim().slice(0, 300) : undefined);

function wikipediaUrl(tag) {
  if (typeof tag !== "string") return undefined;
  const m = tag.match(/^([a-z]{2,10}(?:-[a-z]+)?):(.+)$/i);
  if (!m) return undefined;
  return `https://${m[1].toLowerCase()}.wikipedia.org/wiki/${encodeURIComponent(m[2].replace(/ /g, "_"))}`;
}

function address(tags) {
  const street = [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" ");
  return [tags["addr:housename"], street, tags["addr:suburb"], tags["addr:city"]].filter(Boolean).join(", ").slice(0, 250) || undefined;
}

export function scorePlace(tags, distanceKm) {
  let s = 0;
  if (tags.wikidata) s += 3;
  if (tags.wikipedia) s += 3;
  if (tags.website || tags["contact:website"]) s += 1;
  if (tags.opening_hours) s += 0.5;
  if (tags.phone || tags["contact:phone"]) s += 0.3;
  if (tags.stars) s += 1;
  if (tags.cuisine) s += 0.7;
  if (tags["name:en"]) s += 0.3;
  if (tags.tourism === "attraction") s += 1.5;
  if (tags.heritage) s += 1;
  return Number((s - distanceKm * 0.08).toFixed(2));
}

// Water works and power plants are mapped as lakes and buildings; nobody visits them.
const UTILITY = /\b(pump ?house|pumping|sump|sub-?station|forebay|water tank|overhead tank|treatment (plant|works)|sewage|effluent|ash pond)\b/i;

export function normaliseElement(el, center, wanted) {
  const tags = el?.tags || {};
  const name = (tags["name:en"] || tags.name || "").trim();
  if (!name || UTILITY.test(name)) return null;
  const lat = el.lat ?? el.center?.lat;
  const lng = el.lon ?? el.center?.lon;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const category = classify(tags, wanted);
  if (!category) return null;
  const def = CATEGORIES[category];
  const distanceKm = round1(haversineKm(center, { lat, lng }));
  const fee = tags.fee === "yes" ? "yes" : tags.fee === "no" ? "no" : undefined;
  const cost = category === "landmark" ? (fee === "no" ? 0 : fee === "yes" ? 200 : def.cost) : def.cost;
  const diet = tags["diet:vegetarian"] || tags["diet:vegan"];
  return {
    id: `${el.type}-${el.id}`,
    name: name.slice(0, 150),
    category,
    group: def.group,
    emoji: def.emoji,
    label: def.label,
    lat,
    lng,
    distanceKm,
    address: address(tags),
    cuisine: tags.cuisine ? tags.cuisine.split(";").map((c) => c.trim().replace(/_/g, " ")).filter(Boolean).slice(0, 4) : undefined,
    openingHours: tags.opening_hours ? String(tags.opening_hours).slice(0, 200) : undefined,
    website: safeUrl(tags.website || tags["contact:website"]),
    phone: tags.phone || tags["contact:phone"] || undefined,
    wikipedia: tags.wikipedia && wikipediaUrl(tags.wikipedia) ? tags.wikipedia : undefined,
    wikipediaUrl: wikipediaUrl(tags.wikipedia),
    fee,
    vegetarianFriendly: diet === "yes" || diet === "only" ? true : undefined,
    costEstimate: cost,
    durationMin: def.minutes,
    score: scorePlace(tags, distanceKm),
    source: "OpenStreetMap",
  };
}

export function dedupe(places) {
  const seen = new Set();
  const out = [];
  for (const p of places) {
    const key = `${p.category}|${p.name.toLowerCase()}|${p.lat.toFixed(3)}|${p.lng.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  return out;
}

/** Splits wikitext-ish plain text (explaintext, exsectionformat=wiki) into level-2 sections. */
export function parseSections(text, wanted, maxChars = 1300) {
  if (!text) return [];
  const parts = text.split(/^==\s*([^=\n][^\n]*?)\s*==\s*$/m);
  const sections = [];
  for (let i = 1; i < parts.length; i += 2) {
    const title = parts[i].trim();
    if (!wanted.some((w) => w.toLowerCase() === title.toLowerCase())) continue;
    let body = (parts[i + 1] || "")
      .replace(/^={3,}\s*(.+?)\s*={3,}\s*$/gm, "\n$1:")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (body.length < 40) continue;
    if (body.length > maxChars) {
      const cut = body.slice(0, maxChars);
      const stop = Math.max(cut.lastIndexOf("\n\n"), cut.lastIndexOf(". "));
      body = `${cut.slice(0, stop > maxChars * 0.5 ? stop + 1 : maxChars).trim()}…`;
    }
    sections.push({ key: title.toLowerCase().replace(/\s+/g, "-"), title, text: body });
  }
  return sections;
}

const GUIDE_SECTIONS = ["Understand", "Get in", "Get around", "See", "Do", "Eat", "Drink", "Buy", "Sleep", "Stay safe", "Stay healthy", "Respect"];
const NON_TOURIST = /(school|college|university|railway station|metro station|bus station|company|constituency|assembly|hospital|institute|airport|industrial|stadium|mandal|taluk|village|ward)/i;

// Wikipedia also lists the towns themselves near a point; those are not places to visit.
const SETTLEMENT = /^(census |municipal )?(city|town|municipality|district|suburb|neighbou?rhood|human settlement|locality)\b/i;

export function createDiscoveryService({ fetchImpl = fetch, overpassUrls = config.overpassUrls } = {}) {
  const placesCache = createCache({ ttlMs: 6 * HOUR, max: 300 });
  const landmarkCache = createCache({ ttlMs: 12 * HOUR, max: 300 });
  const guideCache = createCache({ ttlMs: 24 * HOUR, max: 300 });
  const summaryCache = createCache({ ttlMs: 7 * 24 * HOUR, max: 1000 });
  const infoCache = createCache({ ttlMs: 7 * 24 * HOUR, max: 1000 });
  // Stop sending traffic to public mirrors briefly after they both rate-limit us.
  // This protects shared OSM infrastructure and makes subsequent UI requests fail fast.
  let overpassCooldownUntil = 0;
  const OVERPASS_COOLDOWN_MS = 60_000;

  async function overpass(query) {
    if (Date.now() < overpassCooldownUntil) {
      throw new UpstreamError("Overpass providers are rate-limiting requests; retry shortly", { status: 429 });
    }
    let lastError;
    for (let index = 0; index < overpassUrls.length; index++) {
      const url = overpassUrls[index];
      try {
        const json = await fetchJson(url, {
          fetchImpl,
          method: "POST",
          timeoutMs: 18_000,
          headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
          body: `data=${encodeURIComponent(query)}`,
        });
        // Overpass answers 200 with a remark when the query timed out on the server.
        if (json.remark && /(timed out|out of memory)/i.test(json.remark) && !(json.elements || []).length) {
          throw new UpstreamError("Overpass query timed out");
        }
        return json.elements || [];
      } catch (err) {
        lastError = err;
        if (err?.status === 429 && index === overpassUrls.length - 1) {
          overpassCooldownUntil = Date.now() + OVERPASS_COOLDOWN_MS;
        }
      }
    }
    throw lastError || new UpstreamError("No places provider configured");
  }

  /**
   * Keep public Overpass requests small. If a two-category request is rejected or times out,
   * retry each category independently so one expensive selector cannot hide all results.
   * Successful categories are retained when another category is temporarily unavailable.
   */
  async function overpassBatches(categories, queryFor) {
    const batches = [];
    for (let i = 0; i < categories.length; i += 2) batches.push(categories.slice(i, i + 2));
    const results = new Array(batches.length);
    let next = 0;
    // Public Overpass instances are shared infrastructure: cap concurrent requests.
    async function worker() {
      while (next < batches.length) {
        const index = next++;
        const batch = batches[index];
        try {
          results[index] = { elements: await overpass(queryFor(batch)), failed: [] };
        } catch (batchError) {
          // A 429 is a provider-wide signal, not a query-size problem. Do not fan out
          // individual retries: that would amplify the rate limit and make the UI slower.
          if (batchError?.status === 429) throw batchError;
          const individual = [];
          for (const category of batch) {
            try {
              individual.push({ elements: await overpass(queryFor([category])), failed: [] });
            } catch (error) {
              // A category-level 429 means the provider is throttling this service.
              // Stop immediately; parallel retries would multiply requests and latency.
              if (error?.status === 429) throw error;
              console.warn("[discovery] Overpass category unavailable", {
                category,
                status: error?.status ?? null,
                message: error?.message ?? "unknown upstream error",
              });
              individual.push({ elements: [], failed: [error] });
            }
          }
          const recovered = individual.some((item) => item.failed.length === 0);
          if (!recovered) {
            console.warn("[discovery] Overpass batch unavailable", {
              categories: batch,
              status: batchError?.status ?? null,
              message: batchError?.message ?? "unknown upstream error",
            });
            results[index] = { elements: [], failed: [batchError] };
          } else {
            results[index] = {
              elements: individual.flatMap((item) => item.elements),
              failed: individual.flatMap((item) => item.failed),
            };
          }
        }
      }
    }
    await worker();
    const elements = results.flatMap((item) => item.elements);
    const failures = results.flatMap((item) => item.failed);
    if (!elements.length && failures.length) throw failures[failures.length - 1];
    if (failures.length) {
      console.warn("[discovery] Partial place results returned", {
        failedCategories: failures.length,
        successfulCategories: categories.length - failures.length,
      });
    }
    return elements;
  }

  async function places({ lat, lng, radiusKm = 12, categories = DEFAULT_CATEGORIES, limitPerCategory = 40 }) {
    const wanted = [...new Set(categories)].filter((c) => CATEGORY_KEYS.includes(c));
    if (!wanted.length) return { center: { lat, lng }, radiusKm, count: 0, counts: {}, places: [], attribution: "OpenStreetMap contributors" };
    const radiusM = Math.round(Math.min(Math.max(radiusKm, 1), 40) * 1000);
    const key = `${lat.toFixed(2)},${lng.toFixed(2)}|${radiusM}|${[...wanted].sort().join(",")}|${limitPerCategory}`;
    return placesCache.wrap(key, async () => {
      const center = { lat, lng };
      const queryFor = (batch) => buildOverpassQuery({ lat, lng, radiusM, categories: batch, limit: Math.max(limitPerCategory * 2, 60) });
      const elements = await overpassBatches(wanted, queryFor);
      const all = dedupe(elements.map((el) => normaliseElement(el, center, wanted)).filter(Boolean)).sort((a, b) => b.score - a.score);
      const taken = {};
      const list = all.filter((p) => {
        taken[p.category] = (taken[p.category] || 0) + 1;
        return taken[p.category] <= limitPerCategory;
      });
      const counts = {};
      for (const p of list) counts[p.category] = (counts[p.category] || 0) + 1;
      return { center, radiusKm: radiusM / 1000, count: list.length, counts, places: list, attribution: "OpenStreetMap contributors" };
    });
  }

  /** Places within `bufferKm` of a route ([[lat,lng], ...]), ordered from start to end. */
  async function alongRoute({ line, categories, bufferKm = 3, max = 60 }) {
    const wanted = [...new Set(categories)].filter((c) => CATEGORY_KEYS.includes(c));
    const query = buildAlongQuery({ line, categories: wanted, bufferM: Math.round(bufferKm * 1000) });
    return placesCache.wrap(`along|${query}`, async () => {
      const elements = await overpassBatches(wanted, (batch) => buildAlongQuery({ line, categories: batch, bufferM: Math.round(bufferKm * 1000) }));
      const [lat, lng] = line[0];
      const found = dedupe(elements.map((el) => normaliseElement(el, { lat, lng }, wanted)).filter(Boolean));
      const placed = placeOnLine(line, found);
      // Keep the best few in each tenth of the drive, so a big city at one end cannot take every slot.
      const length = Math.max(1, ...placed.map((p) => p.alongKm));
      const buckets = new Map();
      for (const p of placed.sort((a, b) => b.score + b.distanceKm * 0.08 - b.offKm * 0.3 - (a.score + a.distanceKm * 0.08 - a.offKm * 0.3))) {
        const k = Math.min(9, Math.floor((p.alongKm / length) * 10));
        buckets.set(k, [...(buckets.get(k) || []), p]);
      }
      const list = [];
      for (let rank = 0; list.length < max && [...buckets.values()].some((b) => b[rank]); rank++) {
        for (const b of buckets.values()) if (b[rank] && list.length < max) list.push(b[rank]);
      }
      list.sort((a, b) => a.alongKm - b.alongKm);
      return { count: list.length, places: list.map(({ distanceKm, ...p }) => p), attribution: "OpenStreetMap contributors" };
    });
  }

  /** Notable places (with photos and a short description) near a point, from Wikipedia geosearch. */
  async function landmarks({ lat, lng, radiusKm = 10 }) {
    const radius = Math.round(Math.min(Math.max(radiusKm, 1), 10) * 1000); // geosearch maximum is 10 km
    const key = `${lat.toFixed(2)},${lng.toFixed(2)}|${radius}`;
    return landmarkCache.wrap(key, async () => {
      const url =
        "https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&generator=geosearch" +
        `&ggscoord=${lat}%7C${lng}&ggsradius=${radius}&ggslimit=40&prop=pageimages%7Cextracts%7Ccoordinates%7Cdescription` +
        "&piprop=thumbnail&pithumbsize=480&exintro=1&explaintext=1&exsentences=2&exlimit=max&colimit=max";
      const json = await fetchJson(url, { fetchImpl });
      const center = { lat, lng };
      const list = (json.query?.pages || [])
        .filter((p) => p.coordinates?.[0] && !NON_TOURIST.test(p.description || "") && !SETTLEMENT.test(p.description || ""))
        .map((p) => {
          const c = p.coordinates[0];
          const distanceKm = round1(haversineKm(center, { lat: c.lat, lng: c.lon }));
          const extract = (p.extract || "").trim();
          return {
            id: `wp-${p.pageid}`,
            name: p.title,
            category: "landmark",
            group: "see",
            emoji: CATEGORIES.landmark.emoji,
            label: p.description ? p.description.replace(/^./, (ch) => ch.toUpperCase()).slice(0, 80) : CATEGORIES.landmark.label,
            lat: c.lat,
            lng: c.lon,
            distanceKm,
            description: extract || undefined,
            image: p.thumbnail?.source,
            wikipedia: `en:${p.title}`,
            wikipediaUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, "_"))}`,
            costEstimate: CATEGORIES.landmark.cost,
            durationMin: CATEGORIES.landmark.minutes,
            score: (p.thumbnail ? 2 : 0) + (extract.length > 100 ? 1 : 0) - distanceKm * 0.1,
            source: "Wikipedia",
          };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 24);
      return { center, count: list.length, places: list, attribution: "Wikipedia contributors (CC BY-SA)" };
    });
  }

  /** Destination summary + hero photo from Wikipedia (best match for "name admin country"). */
  async function destinationSummary(query) {
    const q = String(query).trim().slice(0, 150);
    return summaryCache.wrap(q.toLowerCase(), async () => {
      const url =
        "https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&generator=search" +
        `&gsrsearch=${encodeURIComponent(q)}&gsrlimit=1&prop=pageimages%7Cextracts%7Cinfo%7Cdescription` +
        "&inprop=url&piprop=thumbnail&pithumbsize=1400&exintro=1&explaintext=1&exsentences=5";
      const json = await fetchJson(url, { fetchImpl });
      const page = (json.query?.pages || []).sort((a, b) => (a.index ?? 0) - (b.index ?? 0))[0];
      if (!page || page.missing) return null;
      return {
        title: page.title,
        description: page.description,
        summary: (page.extract || "").trim(),
        image: page.thumbnail?.source,
        url: page.fullurl,
        source: "Wikipedia",
      };
    });
  }

  async function voyage(title) {
    const url =
      "https://en.wikivoyage.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=extracts%7Cinfo" +
      `&explaintext=1&exsectionformat=wiki&inprop=url&titles=${encodeURIComponent(title)}`;
    const json = await fetchJson(url, { fetchImpl, timeoutMs: 15_000 });
    const page = (json.query?.pages || [])[0];
    if (!page || page.missing || !page.extract) return null;
    const sections = parseSections(page.extract, GUIDE_SECTIONS);
    return sections.length ? { url: page.fullurl, sections } : null;
  }

  /** Full destination guide: Wikipedia overview + Wikivoyage traveller tips. Either part may be absent. */
  async function guide({ name, admin, country }) {
    const query = [name, admin, country].filter(Boolean).join(" ");
    return guideCache.wrap(query.toLowerCase(), async () => {
      const [overview, direct] = await Promise.allSettled([destinationSummary(query), voyage(name)]);
      const summary = overview.status === "fulfilled" ? overview.value : null;
      let travel = direct.status === "fulfilled" ? direct.value : null;
      if (!travel && summary?.title && summary.title !== name) {
        try {
          travel = await voyage(summary.title);
        } catch {
          travel = null;
        }
      }
      if (!summary && !travel && overview.status === "rejected") throw overview.reason;
      return {
        title: summary?.title || name,
        description: summary?.description,
        summary: summary?.summary || "",
        image: summary?.image,
        url: summary?.url,
        travel,
        attribution: "Text from Wikipedia and Wikivoyage contributors (CC BY-SA). Photos from Wikimedia Commons.",
      };
    });
  }

  /** Short Wikipedia card for one place: wikipedia = "en:Charminar". */
  async function wikiInfo(tag) {
    const m = String(tag).match(/^([a-z]{2,10}(?:-[a-z]+)?):(.+)$/i);
    if (!m) throw new UpstreamError("Invalid Wikipedia reference");
    const lang = m[1].toLowerCase();
    const title = m[2];
    return infoCache.wrap(`${lang}:${title}`, async () => {
      const json = await fetchJson(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`, { fetchImpl });
      return {
        title: json.title,
        description: json.description,
        extract: json.extract,
        image: json.thumbnail?.source,
        url: json.content_urls?.desktop?.page,
        source: "Wikipedia",
      };
    });
  }

  return { places, alongRoute, landmarks, destinationSummary, guide, wikiInfo };
}

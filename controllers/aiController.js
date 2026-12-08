const Listing = require("../models/listing");
const {
  extractStaySearchFilters,
  AIServiceError,
} = require("../services/geminiService");

const MAX_QUERY_LENGTH = 500;
const MAX_LIST_ITEMS = 5;
const ALLOWED_SORTS = new Set(["price_asc", "price_desc"]);

const COUNTRY_SYNONYMS = {
  usa: ["United States", "USA", "US"],
  us: ["United States", "USA", "US"],
  america: ["United States", "USA", "US"],
  "united states": ["United States", "USA", "US"],
  uk: ["United Kingdom", "UK", "Scotland", "England"],
  britain: ["United Kingdom", "UK", "Scotland", "England"],
  "great britain": ["United Kingdom", "UK", "Scotland", "England"],
  england: ["England", "United Kingdom", "UK"],
  scotland: ["Scotland", "United Kingdom", "UK"],
  "united kingdom": ["United Kingdom", "UK", "Scotland", "England"],
  uae: ["United Arab Emirates", "UAE", "Dubai"],
  "united arab emirates": ["United Arab Emirates", "UAE", "Dubai"],
};

const ACCOMMODATION_SYNONYMS = {
  villa: ["villa", "villas"],
  cabin: ["cabin", "cabins", "chalet", "lodge"],
  cottage: ["cottage", "cottages", "bungalow"],
  apartment: ["apartment", "apartments", "loft", "penthouse", "condo", "studio", "flat"],
  house: ["house", "brownstone", "cottage", "villa"],
  chalet: ["chalet", "chalets", "cabin"],
  castle: ["castle", "castles", "fort", "palace", "chateau"],
  treehouse: ["treehouse", "treehouses"],
  bungalow: ["bungalow", "bungalows", "cottage"],
  lodge: ["lodge", "lodges", "cabin"],
  loft: ["loft", "lofts", "apartment"],
  penthouse: ["penthouse", "apartment"],
};

const AMENITY_SYNONYMS = {
  pool: ["pool", "pools", "swimming pool", "private pool", "infinity pool"],
  "swimming pool": ["pool", "pools", "swimming pool", "private pool", "infinity pool"],
  beachfront: ["beach", "beachfront", "seaside", "coastal", "ocean", "shore", "sandy", "overwater"],
  beach: ["beach", "beachfront", "seaside", "coastal", "ocean", "shore", "sandy", "overwater"],
  seaside: ["beach", "beachfront", "seaside", "coastal", "ocean", "shore", "sandy", "overwater"],
  coastal: ["beach", "beachfront", "seaside", "coastal", "ocean", "shore", "sandy", "overwater"],
  mountain: ["mountain", "mountains", "mountain view", "mountain views", "alps", "rockies", "chalet", "slopes"],
  mountains: ["mountain", "mountains", "mountain view", "mountain views", "alps", "rockies", "chalet", "slopes"],
  "mountain view": ["mountain", "mountains", "mountain view", "mountain views", "alps", "rockies"],
  lake: ["lake", "lakefront", "waterfront", "canal"],
  lakefront: ["lake", "lakefront", "waterfront", "canal"],
  ski: ["ski", "ski-in", "ski-out", "slopes", "alps"],
  forest: ["forest", "nature", "treetops"],
  nature: ["forest", "nature", "treetops", "wild"],
  garden: ["garden", "patio", "yard"],
};

const PREFERENCE_SYNONYMS = {
  peaceful: ["peaceful", "quiet", "serene", "secluded", "tranquil", "relax", "relaxing", "unwind", "cozy", "quaint"],
  quiet: ["peaceful", "quiet", "serene", "secluded", "tranquil", "relax", "relaxing", "unwind", "cozy"],
  serene: ["peaceful", "quiet", "serene", "secluded", "tranquil", "relax", "relaxing", "unwind"],
  secluded: ["peaceful", "quiet", "serene", "secluded", "tranquil", "private"],
  luxury: ["luxury", "luxurious", "premium", "upscale", "opulent", "exclusive", "indulge", "glamour", "penthouse", "overwater"],
  premium: ["luxury", "luxurious", "premium", "upscale", "opulent", "exclusive", "penthouse"],
  upscale: ["luxury", "luxurious", "premium", "upscale", "opulent", "exclusive", "penthouse"],
  historic: ["historic", "history", "restored", "1920s", "timeless"],
  rustic: ["rustic", "charming", "log cabin"],
  "eco-friendly": ["eco-friendly", "eco", "nature", "forest"],
  modern: ["modern", "stylish", "art deco", "penthouse"],
};

const BUDGET_PREFERENCES = new Set([
  "budget-friendly",
  "budget",
  "affordable",
  "cheap",
  "low-cost",
]);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildSynonymRegex(term, synonymMap) {
  const key = term.toLowerCase();
  const terms = synonymMap[key] || [term];
  const pattern = terms.map((item) => escapeRegex(item)).join("|");
  return new RegExp(`\\b(?:${pattern})\\b`, "i");
}

function sanitizeOptionalString(value, maxLength = 100) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength) return null;
  return trimmed;
}

function sanitizeStringArray(value) {
  const seen = new Set();
  const result = [];
  if (!Array.isArray(value)) return result;

  for (const item of value) {
    const cleaned = sanitizeOptionalString(item, 40);
    if (!cleaned) continue;
    const lower = cleaned.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      result.push(cleaned);
    }
    if (result.length >= MAX_LIST_ITEMS) break;
  }
  return result;
}

function parseValidatedPrice(value, fieldName) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new AIServiceError(
      400,
      `Invalid ${fieldName} value. Price must be a non-negative number.`
    );
  }
  return value;
}

function validateExtractedFilters(rawFilters) {
  const interpretation =
    sanitizeOptionalString(rawFilters.interpretation, 300) ||
    "Showing stays matching your search criteria.";

  const location = sanitizeOptionalString(rawFilters.location, 100);
  const country = sanitizeOptionalString(rawFilters.country, 100);
  const minPrice = parseValidatedPrice(rawFilters.minPrice, "minPrice");
  const maxPrice = parseValidatedPrice(rawFilters.maxPrice, "maxPrice");

  if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
    throw new AIServiceError(
      400,
      "Invalid price range: minimum price cannot exceed maximum price."
    );
  }

  const accommodationType = sanitizeOptionalString(rawFilters.accommodationType, 40);
  const amenities = sanitizeStringArray(rawFilters.amenities);
  const preferences = sanitizeStringArray(rawFilters.preferences);

  // Backward-compatible combined keyword list for existing API consumers
  const legacyKeywords = sanitizeStringArray([
    ...(accommodationType ? [accommodationType] : []),
    ...amenities,
    ...preferences,
    ...(Array.isArray(rawFilters.keywords) ? rawFilters.keywords : []),
  ]);

  const rawSort = sanitizeOptionalString(rawFilters.sortBy, 20);
  let sortBy = rawSort && ALLOWED_SORTS.has(rawSort) ? rawSort : null;

  const hasBudgetPreference = preferences.some((p) =>
    BUDGET_PREFERENCES.has(p.toLowerCase())
  );
  const hasLuxuryPreference = preferences.some((p) =>
    ["luxury", "premium", "upscale"].includes(p.toLowerCase())
  );

  if (!sortBy && hasBudgetPreference) {
    sortBy = "price_asc";
  } else if (!sortBy && hasLuxuryPreference && maxPrice === null) {
    sortBy = "price_desc";
  }

  return {
    interpretation,
    location,
    country,
    minPrice,
    maxPrice,
    accommodationType,
    amenities,
    preferences,
    keywords: legacyKeywords,
    sortBy,
  };
}

function buildMongoQuery(filters) {
  const hardConditions = [];

  if (filters.location) {
    const locRegex = buildSynonymRegex(filters.location, COUNTRY_SYNONYMS);
    hardConditions.push({
      $or: [
        { location: locRegex },
        { country: locRegex },
        { title: locRegex },
        { description: locRegex },
      ],
    });
  }

  if (filters.country) {
    const countryRegex = buildSynonymRegex(filters.country, COUNTRY_SYNONYMS);
    hardConditions.push({
      $or: [
        { country: countryRegex },
        { title: countryRegex },
        { location: countryRegex },
      ],
    });
  }

  if (filters.minPrice !== null || filters.maxPrice !== null) {
    const priceQuery = {};
    if (filters.minPrice !== null) priceQuery.$gte = filters.minPrice;
    if (filters.maxPrice !== null) priceQuery.$lte = filters.maxPrice;
    hardConditions.push({ price: priceQuery });
  }

  if (filters.accommodationType) {
    const typeRegex = buildSynonymRegex(
      filters.accommodationType,
      ACCOMMODATION_SYNONYMS
    );
    hardConditions.push({
      $or: [{ title: typeRegex }, { description: typeRegex }],
    });
  }

  for (const amenity of filters.amenities) {
    const amenityRegex = buildSynonymRegex(amenity, AMENITY_SYNONYMS);
    hardConditions.push({
      $or: [{ title: amenityRegex }, { description: amenityRegex }],
    });
  }

  const textPreferences = filters.preferences.filter(
    (pref) => !BUDGET_PREFERENCES.has(pref.toLowerCase())
  );

  // Only filter by descriptive preferences in MongoDB when no harder constraints exist,
  // avoiding overly restrictive $and queries that eliminate relevant matches.
  if (hardConditions.length === 0 && textPreferences.length > 0) {
    const prefOrClauses = textPreferences.flatMap((pref) => {
      const prefRegex = buildSynonymRegex(pref, PREFERENCE_SYNONYMS);
      return [{ title: prefRegex }, { description: prefRegex }];
    });
    hardConditions.push({ $or: prefOrClauses });
  }

  return hardConditions.length > 0 ? { $and: hardConditions } : {};
}

function rankByPreferences(listings, preferences, sortBy) {
  const textPreferences = preferences.filter(
    (pref) => !BUDGET_PREFERENCES.has(pref.toLowerCase())
  );
  if (textPreferences.length === 0) return listings;

  const prefRegexes = textPreferences.map((pref) =>
    buildSynonymRegex(pref, PREFERENCE_SYNONYMS)
  );

  return [...listings].sort((a, b) => {
    const textA = `${a.title || ""} ${a.description || ""}`;
    const textB = `${b.title || ""} ${b.description || ""}`;
    const scoreA = prefRegexes.reduce(
      (sum, rx) => sum + (rx.test(textA) ? 1 : 0),
      0
    );
    const scoreB = prefRegexes.reduce(
      (sum, rx) => sum + (rx.test(textB) ? 1 : 0),
      0
    );

    if (scoreB !== scoreA) return scoreB - scoreA;
    if (sortBy === "price_asc") return (a.price || 0) - (b.price || 0);
    if (sortBy === "price_desc") return (b.price || 0) - (a.price || 0);
    return 0;
  });
}

module.exports.staySearch = async (req, res) => {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request body. Expected JSON with a query string.",
      });
    }

    const { query } = req.body;
    if (typeof query !== "string") {
      return res.status(400).json({
        success: false,
        message: "Search query must be a non-empty text string.",
      });
    }

    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      return res.status(400).json({
        success: false,
        message: "Please enter a stay description to search.",
      });
    }

    if (trimmedQuery.length > MAX_QUERY_LENGTH) {
      return res.status(400).json({
        success: false,
        message: `Search query must be ${MAX_QUERY_LENGTH} characters or fewer.`,
      });
    }

    const rawFilters = await extractStaySearchFilters(trimmedQuery);
    const appliedFilters = validateExtractedFilters(rawFilters);
    const mongoQuery = buildMongoQuery(appliedFilters);

    let dbQuery = Listing.find(mongoQuery).select("-__v");
    if (appliedFilters.sortBy === "price_asc") {
      dbQuery = dbQuery.sort({ price: 1 });
    } else if (appliedFilters.sortBy === "price_desc") {
      dbQuery = dbQuery.sort({ price: -1 });
    }

    const rawListings = await dbQuery.lean();
    const listings = rankByPreferences(
      rawListings,
      appliedFilters.preferences,
      appliedFilters.sortBy
    );

    return res.status(200).json({
      success: true,
      query: trimmedQuery,
      interpretation: appliedFilters.interpretation,
      appliedFilters: {
        location: appliedFilters.location,
        country: appliedFilters.country,
        minPrice: appliedFilters.minPrice,
        maxPrice: appliedFilters.maxPrice,
        accommodationType: appliedFilters.accommodationType,
        amenities: appliedFilters.amenities,
        preferences: appliedFilters.preferences,
        keywords: appliedFilters.keywords,
        sortBy: appliedFilters.sortBy,
      },
      count: listings.length,
      listings,
    });
  } catch (err) {
    if (err instanceof AIServiceError) {
      return res.status(err.statusCode).json({
        success: false,
        message: err.message,
      });
    }
    console.error("AI stay search error:", err.message);
    return res.status(500).json({
      success: false,
      message: "Unable to complete AI stay search right now.",
    });
  }
};

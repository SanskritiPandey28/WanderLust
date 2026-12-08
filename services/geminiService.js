const { GoogleGenAI, Type } = require("@google/genai");

const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

class AIServiceError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.name = "AIServiceError";
    this.statusCode = statusCode;
  }
}

const STAY_FILTER_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    interpretation: {
      type: Type.STRING,
      description: "A concise one-sentence summary of the user's stay search intent.",
    },
    location: {
      type: Type.STRING,
      nullable: true,
      description:
        "City, town, island, or region name mentioned by the user (e.g. 'Manali', 'Aspen', 'Bali', 'Tuscany'), or null.",
    },
    country: {
      type: Type.STRING,
      nullable: true,
      description:
        "Country name mentioned by the user normalized to full English name when clear (e.g. 'United States', 'United Kingdom', 'India', 'Italy'), or null.",
    },
    minPrice: {
      type: Type.NUMBER,
      nullable: true,
      description: "Minimum nightly price as a non-negative number, or null if not specified.",
    },
    maxPrice: {
      type: Type.NUMBER,
      nullable: true,
      description: "Maximum nightly price as a non-negative number, or null if not specified.",
    },
    accommodationType: {
      type: Type.STRING,
      nullable: true,
      description:
        "Specific property type requested (e.g. 'villa', 'cabin', 'cottage', 'apartment', 'treehouse', 'castle', 'chalet', 'bungalow', 'lodge', 'house', 'loft', 'penthouse'), or null.",
    },
    amenities: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "Concrete features, amenities, or settings requested (use canonical root terms like 'pool', 'beachfront', 'mountain', 'lake', 'garden', 'ski', 'forest').",
    },
    preferences: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "Descriptive vibes or price-tier preferences (normalize synonyms: use 'peaceful' for quiet/serene/secluded, 'budget-friendly' for affordable/cheap/low-cost, 'luxury' for premium/upscale, or terms like 'historic', 'rustic', 'eco-friendly', 'modern').",
    },
    sortBy: {
      type: Type.STRING,
      nullable: true,
      description:
        "Optional sort preference: 'price_asc' for budget-friendly/affordable/cheap/low-cost stays, 'price_desc' for luxury/premium/upscale stays, otherwise null.",
    },
  },
  required: ["interpretation", "amenities", "preferences"],
};

const SYSTEM_INSTRUCTION = `You are a search parameter extractor for WanderLust, a stay and accommodation discovery platform.
Convert the user's natural-language accommodation query into structured JSON search filters matching ONLY fields available in the database:
- title and description (searched via accommodationType, amenities, and descriptive preferences)
- location (city/region)
- country
- price (nightly numeric price via minPrice / maxPrice)

Rules:
1. Never invent property listings or assume properties have unstated amenities.
2. Distinguish clearly between:
   - location: city, town, island, or region (e.g., "Aspen", "Manali", "Tuscany")
   - country: full country name (e.g., "USA"/"US" -> "United States", "UK" -> "United Kingdom", "UAE" -> "United Arab Emirates")
   - minPrice / maxPrice: numeric bounds without currency symbols (e.g., "under ₹5000" -> maxPrice: 5000; "between 1500 and 3000" -> minPrice: 1500, maxPrice: 3000)
   - accommodationType: singular property type like "villa", "cabin", "cottage", "apartment", "castle", "treehouse", "chalet", "bungalow", "lodge", "house" (or null if generic like "stay", "property", "place", "accommodation")
   - amenities: concrete features or surroundings like "pool" (for swimming pool), "beachfront" (for beach/seaside/coastal), "mountain" (for mountain views/mountains), "lake", "ski", "garden"
   - preferences: descriptive qualities like "peaceful" (for peaceful/quiet/serene/secluded), "budget-friendly" (for affordable/cheap/low-cost/budget), "luxury" (for luxury/premium/upscale), "historic", "rustic", "modern", "eco-friendly"
3. Set sortBy to "price_asc" when the user asks for budget-friendly/affordable/cheap/low-cost stays (unless they only want expensive ones), and "price_desc" when they ask for luxury/premium/upscale stays without a low budget cap.
4. Keep amenities and preferences concise (at most 5 each). Do not include generic filler words like "stay", "place", "accommodation", "property", or "find".`;

/**
 * Extract structured stay search parameters from a natural-language user query using Gemini.
 * @param {string} userQuery
 * @returns {Promise<object>}
 */
async function extractStaySearchFilters(userQuery) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new AIServiceError(503, "AI search service is currently unavailable.");
  }

  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });

  let response;
  try {
    response = await ai.models.generateContent({
      model: DEFAULT_MODEL,
      contents: userQuery,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema: STAY_FILTER_SCHEMA,
      },
    });
  } catch (err) {
    const status = err?.status || err?.code;
    if (status === 429) {
      throw new AIServiceError(
        429,
        "AI search rate limit reached. Please try again in a moment."
      );
    }
    if (status === 401 || status === 403) {
      throw new AIServiceError(
        503,
        "AI search service authentication failed. Please check server configuration."
      );
    }
    throw new AIServiceError(
      502,
      "Unable to process your search with the AI service right now. Please try again."
    );
  }

  const rawText = response?.text;
  if (!rawText || typeof rawText !== "string") {
    throw new AIServiceError(502, "AI service returned an empty response.");
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new AIServiceError(502, "AI service returned an invalid response format.");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new AIServiceError(502, "AI service returned an unexpected response structure.");
  }

  return parsed;
}

module.exports = {
  extractStaySearchFilters,
  AIServiceError,
};

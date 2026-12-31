export const runtime = "nodejs";

const spec = {
  openapi: "3.0.3",
  info: {
    title: "Prysm Market API",
    version: "1.0.0",
    description:
      "Prysm is a market education workspace. This API serves live quotes, historical data, workspace state, billing, and AI analysis endpoints.",
    contact: {
      name: "Prysm Support",
      url: "https://prysm.ai/docs",
    },
  },
  servers: [
    { url: "http://localhost:3000", description: "Local development" },
    { url: "https://prysm.ai", description: "Production" },
  ],
  tags: [
    { name: "Market", description: "Live quotes, historical candles, directory" },
    { name: "Auth", description: "Passkey, Google, Firebase, Supabase authentication" },
    { name: "Workspace", description: "User workspace state, watchlist, notes, ledger" },
    { name: "Billing", description: "Membership plans, checkout, payment verification" },
    { name: "AI", description: "Analyst chat, chart analysis, comparison" },
    { name: "System", description: "Health, records, status" },
  ],
  paths: {
    "/api/alerts": {
      get: { tags: ["Workspace"], summary: "List your price and reference reminders",
        responses: { "200": { description: "Alerts and plan limit" }, "401": { description: "Sign-in required" } } },
      post: {
        tags: ["Workspace"], summary: "Create, toggle or remove a one-time reminder",
        description: "Use action=create with kind=entry, stop or profit and the hash of your current verdict. For price or reference use symbol, condition (above or below) and targetPrice. Reference reminders use delayed daily FX values only. Use action=delete with id to remove a reminder.",
        responses: { "200": { description: "Saved" }, "400": { description: "Invalid reminder" },
          "403": { description: "Plan limit reached" }, "409": { description: "Refresh your analysis" } },
      },
    },
    "/api/alerts/check": {
      get: { tags: ["Workspace"], summary: "Check current member’s active reminders outside quiet hours",
        responses: { "200": { description: "All reminders and newly triggered notifications" },
          "401": { description: "Sign-in required" } } },
    },
    "/api/settings": {
      get: {
        tags: ["Workspace"],
        summary: "Read your preferences and current revision",
        responses: { "200": { description: "Preferences and revision" }, "401": { description: "Sign-in required" } },
      },
      patch: {
        tags: ["Workspace"],
        summary: "Save your complete preferences using the revision from GET",
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object", additionalProperties: false,
            required: ["preferences", "revision"], properties: {
              preferences: { type: "object" }, revision: { type: "integer", minimum: 0 },
            },
          } } },
        },
        responses: {
          "200": { description: "New revision" },
          "400": { description: "Invalid preferences" },
          "401": { description: "Sign-in required" },
          "409": { description: "Revision conflict; reload before editing again" },
        },
      },
    },
    "/api/forex": {
      get: {
        tags: ["Market"],
        summary: "Daily and weekly currency strength from Currency API reference rates",
        responses: { "200": { description: "Rankings and dates" }, "401": { description: "Sign-in required" } },
      },
    },
    "/api/health": {
      get: {
        tags: ["System"],
        summary: "Health check",
        responses: { "200": { description: "Service healthy" } },
      },
    },
    "/api/directory": {
      get: {
        tags: ["Market"],
        summary: "List all available instruments",
        responses: { "200": { description: "Instrument directory" } },
      },
    },
    "/api/market": {
      get: {
        tags: ["Market"],
        summary: "Get live quotes and history for symbols",
        parameters: [
          { name: "s", in: "query", required: true, schema: { type: "string" } },
        ],
        responses: { "200": { description: "Quote and history" } },
      },
    },
    "/api/records": {
      get: {
        tags: ["System"],
        summary: "Public locked market records archive",
        responses: { "200": { description: "Archive of locked records" } },
      },
    },
    "/api/comparison": {
      get: {
        tags: ["AI"],
        summary: "Compare image label with live quote",
        parameters: [
          { name: "s", in: "query", required: true, schema: { type: "string" } },
        ],
        responses: { "200": { description: "Live quote for comparison" } },
      },
    },
    "/api/read-chart": {
      post: {
        tags: ["AI"],
        deprecated: true,
        summary: "Legacy OCR unavailable. Send a chart to /api/analyst instead.",
        requestBody: {
          required: true,
          content: {
            "image/png": { schema: { type: "string", format: "binary" } },
            "image/jpeg": { schema: { type: "string", format: "binary" } },
            "image/webp": { schema: { type: "string", format: "binary" } },
          },
        },
        responses: {
          "400": { description: "Invalid image or unavailable OCR" },
        },
      },
    },
    "/api/analyst": {
      post: {
        tags: ["AI"],
        summary: "Stream AI analysis for a question about an asset",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["q", "s"],
                properties: {
                  q: { type: "string", description: "Question (max 300 chars)" },
                  s: { type: "string", description: "Asset symbol" },
                  period: { type: "string", description: "Time period (1W, 1M, 3M, 6M, 1Y, All)" },
                  history: { type: "array", description: "Conversation history" },
                  image: { type: "string", description: "Base64 data URL of chart image" },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Progress events followed by a final validated signal, SHA-256 hash, explanation and source figures, or a safe error." },
          "401": { description: "Sign in required" },
          "429": { description: "Daily limit reached or analyst busy" },
        },
      },
    },
    "/api/ask": {
      post: {
        tags: ["AI"],
        summary: "Ask AI about an asset (non-streaming)",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["q", "s"],
                properties: {
                  q: { type: "string", description: "Question" },
                  s: { type: "string", description: "Asset symbol" },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Validated signal, SHA-256 hash, explanation and source figures" },
          "502": { description: "Signal validation failed twice" },
        },
      },
    },
    "/api/signals": {
      get: {
        tags: ["AI"],
        summary: "Read the signed-in member's latest signals and paper trades",
        responses: { "200": { description: "Private records, newest first" } },
      },
      post: {
        tags: ["AI"],
        summary: "Record a simulated trade against a verified signal",
        requestBody: {
          required: true,
          content: { "application/json": { schema: {
            type: "object", required: ["hash", "units"],
            properties: { hash: { type: "string" }, units: { type: "number" } },
          } } },
        },
        responses: { "200": { description: "Simulated entry price and units" } },
      },
    },
    "/api/workspace": {
      get: {
        tags: ["Workspace"],
        summary: "Get user workspace state",
        responses: { "200": { description: "Workspace state" } },
      },
      post: {
        tags: ["Workspace"],
        summary: "Save user workspace state",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["owner", "state", "revision"],
                properties: {
                  owner: { type: "string" },
                  state: { type: "object" },
                  revision: { type: "integer" },
                },
              },
            },
          },
        },
        responses: { "200": { description: "Saved with new revision" } },
      },
    },
    "/api/billing": {
      get: {
        tags: ["Billing"],
        summary: "Get billing dashboard (plans and orders)",
        responses: { "200": { description: "Billing data" } },
      },
      post: {
        tags: ["Billing"],
        summary: "Start checkout, submit manual payment, or verify payment",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  action: { type: "string", enum: ["checkout", "manual", "verify", "resume"] },
                  plan: { type: "string", enum: ["Pro", "Elite"] },
                  term: { type: "string", enum: ["monthly", "yearly"] },
                  currency: { type: "string", enum: ["ETB", "USD"] },
                  amount: { type: "integer" },
                  receiptEmail: { type: "string" },
                  transactionId: { type: "string" },
                  ref: { type: "string" },
                },
              },
            },
          },
        },
        responses: { "200": { description: "Billing result" } },
      },
    },
    "/api/usage": {
      get: {
        tags: ["Billing"],
        summary: "Get current usage counters",
        responses: { "200": { description: "Usage counts" } },
      },
    },
    "/api/account": {
      get: {
        tags: ["Auth"],
        summary: "Get current user and available auth methods",
        responses: { "200": { description: "User profile" } },
      },
      post: {
        tags: ["Auth"],
        summary: "Sign in, sign up, reset password, or sign out",
        responses: { "200": { description: "Auth result" } },
      },
    },
    "/api/account/passkey": {
      post: {
        tags: ["Auth"],
        summary: "Passkey register/login/verify",
        responses: { "200": { description: "Passkey result" } },
      },
    },
    "/api/account/google": {
      post: {
        tags: ["Auth"],
        summary: "Google sign-in verify",
        responses: { "200": { description: "Google auth result" } },
      },
    },
    "/api/account/firebase": {
      post: {
        tags: ["Auth"],
        summary: "Firebase token verify",
        responses: { "200": { description: "Firebase auth result" } },
      },
    },
    "/api/webhooks/chapa": {
      post: {
        tags: ["Billing"],
        summary: "Chapa payment webhook",
        responses: { "200": { description: "Webhook acknowledged" } },
      },
    },
  },
  components: {
    securitySchemes: {
      cookieAuth: {
        type: "apiKey",
        in: "cookie",
        name: "prysm-passkey",
        description: "HTTP-only session cookie set after successful authentication",
      },
    },
  },
  security: [{ cookieAuth: [] }],
};

export async function GET() {
  return Response.json(spec, {
    headers: { "Cache-Control": "public, max-age=3600" },
  });
}

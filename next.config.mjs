export default {
  devIndicators: false,
  outputFileTracingRoot: new URL(".", import.meta.url).pathname,
  serverExternalPackages: ["undici"],
  async rewrites() {
    return [
      {
        source:
          "/app/:section(markets|analyst|settings|watchlist|saved|notebook|ledger|help)",
        destination: "/app",
      },
      { source: "/app/markets/:symbol", destination: "/app" },
    ];
  },
};

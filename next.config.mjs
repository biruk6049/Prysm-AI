export default {
  devIndicators: false,
  serverExternalPackages: ["node-llama-cpp", "undici"],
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

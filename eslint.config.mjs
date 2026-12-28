import ts from "typescript-eslint";
export default ts.config(
  { ignores: [".next/**", "models/**", "node_modules/**", "next-env.d.ts"] },
  ...ts.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_" },
      ],
    },
  },
);

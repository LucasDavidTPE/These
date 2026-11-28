import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "node_modules", "public/sw.js", "e2e"] },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { ecmaVersion: 2022, globals: globals.browser },
    rules: { "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", ignoreRestSiblings: true }] },
  },
  {
    files: ["src/ui/**/*.tsx", "src/ui/**/*.ts", "src/main.tsx"],
    plugins: { "react-hooks": reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    // Le cœur est du TypeScript pur : ni React, ni DOM, ni stockage du navigateur.
    // Il se teste entièrement sous Node.
    files: ["src/core/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: ["react", "react-dom", "../ui/*", "../platform/*", "../../ui/*", "../../platform/*"] }],
      "no-restricted-globals": ["error", "window", "document", "localStorage", "indexedDB", "navigator"],
    },
  },
);

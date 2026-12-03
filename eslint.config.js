import globals from "globals";
import js from "@eslint/js";
import importPlugin from "eslint-plugin-import";

export default [
  js.configs.recommended,
  {
    plugins: {
      import: importPlugin,
    },
    rules: {
      // Yeh rule case-sensitive file path check karega
      "import/no-unresolved": [2, { "caseSensitive": true }],
      
      // Kuch extra useful rules (optional)
      "no-unused-vars": "warn",
      "no-console": "off",
    },
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "commonjs", // Aapka project CommonJS (require/module.exports) use karta hai
      globals: {
        ...globals.node, // Node.js ke liye global variables
      },
    },
  },
];
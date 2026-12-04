import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Folders that must stay pure (ARCHITECTURE.md P1, P6; docs/tickets shared rules):
// no React, Next.js, database, network, clock or randomness. Data access lives in
// lib/geo/queries (server only) and app/ route handlers, never in these folders.
export const ENGINE_FOLDERS = [
  "lib/cvi/**",
  "lib/ncvi/**",
  "lib/suitability/**",
  "lib/compliance/**",
  "lib/checklist/**",
  "lib/matrix/**",
  "lib/assessment/**",
  "lib/geo/**",
  "lib/ai/**",
];

const UI_IMPORTS = [
  { name: "react", message: "lib/ and types/ have no React (principle P6)." },
  { name: "react-dom", message: "lib/ and types/ have no React (principle P6)." },
];

const UI_IMPORT_PATTERNS = [
  { group: ["react/*", "react-dom/*", "next", "next/*", "@/components/*", "@/app/*"], message: "lib/ and types/ must not depend on the interface (principle P6)." },
];

const IMPURE_IMPORT_PATTERNS = [
  {
    group: [
      "pg", "pg-*", "postgres", "@neondatabase/*", "drizzle-orm", "drizzle-orm/*",
      "@vercel/postgres", "@prisma/*", "kysely",
      "axios", "node-fetch", "undici", "ky",
      "node:http", "node:https", "node:net", "node:dns", "http", "https", "net", "dns",
      "node:fs", "node:fs/*", "fs", "fs/*",
      "node:child_process", "child_process", "node:worker_threads", "worker_threads",
      "@/lib/geo/queries", "@/lib/geo/queries/*", "**/queries", "**/queries/*",
    ],
    message: "Engines stay pure: no database, network or file access (principle P1). Load data before calling the engine.",
  },
];

// Database clients and query modules are server only (T-2). Interface components never
// import them, so DATABASE_URL cannot be pulled into a browser bundle; route handlers and
// Server Components under app/ call lib/geo/queries instead.
const DB_IMPORT_PATTERNS = [
  {
    group: [
      "pg", "pg-*", "postgres", "@neondatabase/*", "drizzle-orm", "drizzle-orm/*",
      "@vercel/postgres", "@prisma/*", "kysely",
      "@/lib/geo/queries", "@/lib/geo/queries/*", "**/geo/queries", "**/geo/queries/*",
    ],
    message: "Database access is server only: call it from a route handler or Server Component, never from components/ (T-2).",
  },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  {
    files: ["lib/**", "types/**"],
    rules: {
      "no-restricted-imports": ["error", { paths: UI_IMPORTS, patterns: UI_IMPORT_PATTERNS }],
    },
  },
  {
    files: ENGINE_FOLDERS,
    // Server-only I/O: database queries (T-2) and the AI provider call (T-16).
    ignores: ["lib/geo/queries/**", "lib/ai/provider.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { paths: UI_IMPORTS, patterns: [...UI_IMPORT_PATTERNS, ...IMPURE_IMPORT_PATTERNS] },
      ],
      "no-restricted-globals": [
        "error",
        { name: "fetch", message: "Engines make no network calls (principle P1)." },
        { name: "XMLHttpRequest", message: "Engines make no network calls (principle P1)." },
        { name: "process", message: "Engines read no environment; pass values in (principle P1)." },
      ],
      "no-restricted-properties": [
        "error",
        { object: "Date", property: "now", message: "Engines never read the clock; the orchestrator passes assessedAt (principle P1)." },
        { object: "Math", property: "random", message: "Engines are deterministic (principle P1)." },
        { object: "crypto", property: "randomUUID", message: "Engines are deterministic (principle P1)." },
        { object: "crypto", property: "getRandomValues", message: "Engines are deterministic (principle P1)." },
        { object: "globalThis", property: "fetch", message: "Engines make no network calls (principle P1)." },
        { object: "window", property: "fetch", message: "Engines make no network calls (principle P1)." },
      ],
      "no-restricted-syntax": [
        "error",
        { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: "Engines never read the clock; the orchestrator passes assessedAt (principle P1)." },
        { selector: "CallExpression[callee.name='Date']", message: "Engines never read the clock (principle P1)." },
      ],
    },
  },
  {
    files: ["components/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: DB_IMPORT_PATTERNS }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;

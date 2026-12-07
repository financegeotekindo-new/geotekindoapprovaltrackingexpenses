/**
 * v3.18.1: ambient declaration for the `__GATE_LOCAL_OVERRIDE_JSON__` global
 * injected at build time by the gateSiteConfig() vite plugin (vite `define`)
 * with the parsed contents of the gitignored gate.config.local.json, or
 * `null` when no local override exists. Node contexts (tsx verify scripts)
 * never define it — siteConfig.ts guards the read with try/catch and falls
 * back to the committed template.
 */
declare const __GATE_LOCAL_OVERRIDE_JSON__: Record<string, unknown> | null;

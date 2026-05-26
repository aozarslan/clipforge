/**
 * Prompt registry public entry point.
 *
 * Importing this file ensures all prompt definitions are registered before
 * any caller invokes `getPrompt()`. Use this everywhere:
 *
 *   import { getPrompt } from "@/lib/prompts";
 *
 * Why this layer:
 *   - `registry.ts` defines `registerPrompt()` + state
 *   - `hooks.ts`, `insights.ts`, `scripts.ts` call `registerPrompt(...)` on import
 *   - If registry.ts imported them directly → circular import (registry partially
 *     loaded when hooks.ts tries to call its functions)
 *   - This index.ts breaks the cycle: it imports registry first (full eval),
 *     then triggers side-effect imports of each definition module.
 */

// Re-export public API
export {
  getPrompt,
  listPrompts,
  getPromptVersion,
  registerPrompt,
  type PromptKey,
  type PromptVersion,
  type PromptStatus,
  type PromptModel,
} from "./registry";

// Side-effect imports — registers each prompt key into the central registry.
// Order doesn't matter since each call is independent.
import "./hooks";
import "./insights";
import "./scripts";
import "./captions";
import "./titles";
import "./comments";
import "./instantClip";
import "./director";
import "./onboarding";

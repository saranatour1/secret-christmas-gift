/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as api_gifts from "../api/gifts.js";
import type * as api_noteCheck from "../api/noteCheck.js";
import type * as auth from "../auth.js";
import type * as lib_daily from "../lib/daily.js";
import type * as lib_deck from "../lib/deck.js";
import type * as lib_distress from "../lib/distress.js";
import type * as lib_kindNotes from "../lib/kindNotes.js";
import type * as lib_limits from "../lib/limits.js";
import type * as lib_messages from "../lib/messages.js";
import type * as lib_moderation from "../lib/moderation.js";
import type * as lib_sessions from "../lib/sessions.js";
import type * as lib_slugs from "../lib/slugs.js";
import type * as lib_verdict from "../lib/verdict.js";
import type * as model_gifts from "../model/gifts.js";
import type * as model_noteCheck from "../model/noteCheck.js";
import type * as model_painter from "../model/painter.js";
import type * as model_review from "../model/review.js";
import type * as model_seed from "../model/seed.js";
import type * as model_users from "../model/users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  "api/gifts": typeof api_gifts;
  "api/noteCheck": typeof api_noteCheck;
  auth: typeof auth;
  "lib/daily": typeof lib_daily;
  "lib/deck": typeof lib_deck;
  "lib/distress": typeof lib_distress;
  "lib/kindNotes": typeof lib_kindNotes;
  "lib/limits": typeof lib_limits;
  "lib/messages": typeof lib_messages;
  "lib/moderation": typeof lib_moderation;
  "lib/sessions": typeof lib_sessions;
  "lib/slugs": typeof lib_slugs;
  "lib/verdict": typeof lib_verdict;
  "model/gifts": typeof model_gifts;
  "model/noteCheck": typeof model_noteCheck;
  "model/painter": typeof model_painter;
  "model/review": typeof model_review;
  "model/seed": typeof model_seed;
  "model/users": typeof model_users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
  noteCheckPool: import("@convex-dev/workpool/_generated/component.js").ComponentApi<"noteCheckPool">;
};

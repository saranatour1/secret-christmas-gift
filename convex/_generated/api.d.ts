/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as daily from "../daily.js";
import type * as deck from "../deck.js";
import type * as distress from "../distress.js";
import type * as gifts from "../gifts.js";
import type * as limits from "../limits.js";
import type * as messages from "../messages.js";
import type * as moderation from "../moderation.js";
import type * as noteCheck from "../noteCheck.js";
import type * as painter from "../painter.js";
import type * as review from "../review.js";
import type * as sessions from "../sessions.js";
import type * as slugs from "../slugs.js";
import type * as users from "../users.js";
import type * as verdict from "../verdict.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  daily: typeof daily;
  deck: typeof deck;
  distress: typeof distress;
  gifts: typeof gifts;
  limits: typeof limits;
  messages: typeof messages;
  moderation: typeof moderation;
  noteCheck: typeof noteCheck;
  painter: typeof painter;
  review: typeof review;
  sessions: typeof sessions;
  slugs: typeof slugs;
  users: typeof users;
  verdict: typeof verdict;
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

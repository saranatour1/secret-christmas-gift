/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as daily from "../daily.js";
import type * as deck from "../deck.js";
import type * as distress from "../distress.js";
import type * as gifts from "../gifts.js";
import type * as limits from "../limits.js";
import type * as messages from "../messages.js";
import type * as moderation from "../moderation.js";
import type * as noteCheck from "../noteCheck.js";
import type * as verdict from "../verdict.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  daily: typeof daily;
  deck: typeof deck;
  distress: typeof distress;
  gifts: typeof gifts;
  limits: typeof limits;
  messages: typeof messages;
  moderation: typeof moderation;
  noteCheck: typeof noteCheck;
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
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
  noteCheckPool: import("@convex-dev/workpool/_generated/component.js").ComponentApi<"noteCheckPool">;
};

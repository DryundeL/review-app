import {
  MAX_REVIEW_BODY,
  MAX_ULTIMATE_REVIEW_BODY,
} from "../../../shared/lib/reviewBody.ts";
import type { UltimateStatus } from "./types.ts";

/** An unknown status allows the longer text: the server decides, a subscriber sees no false error. */
export function reviewBodyLimit(status: UltimateStatus | undefined): number {
  return status?.active === false ? MAX_REVIEW_BODY : MAX_ULTIMATE_REVIEW_BODY;
}

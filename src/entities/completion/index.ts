export type {
  CompletionItem,
  CompletionList,
  CompletionState,
  ListCompletionsParams,
} from "./model/types";
export { completionLabel, completionVerb } from "./model/label";
export {
  fetchCompletion,
  listCompletions,
  markCompleted,
  unmarkCompleted,
} from "./api/completionsApi";

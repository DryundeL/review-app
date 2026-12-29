export type { PlatformAdapter, PlatformKind, PlatformTheme, PlatformUser } from "./types";
export { PlatformProvider, usePlatform } from "./PlatformProvider";
export {
  isInsideTelegram,
  readTelegramInitData,
  readTelegramLanguageCode,
} from "./telegram";

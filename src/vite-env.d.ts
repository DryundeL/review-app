/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
  readonly VITE_TELEGRAM_BOT_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

type TelegramWebAppUser = {
  id: number;
  username?: string;
  first_name?: string;
  last_name?: string;
  photo_url?: string;
  language_code?: string;
};

type TelegramThemeParams = {
  bg_color?: string;
  secondary_bg_color?: string;
  text_color?: string;
  button_color?: string;
  button_text_color?: string;
};

type TelegramHeaderColor = "bg_color" | "secondary_bg_color" | `#${string}`;
type TelegramBackgroundColor = "bg_color" | "secondary_bg_color" | `#${string}`;

type TelegramSafeAreaInset = {
  top: number;
  bottom: number;
  left: number;
  right: number;
};

type TelegramWebAppEvent =
  | "viewportChanged"
  | "safeAreaChanged"
  | "contentSafeAreaChanged"
  | "fullscreenChanged"
  | "themeChanged";

type TelegramWebApp = {
  initData: string;
  initDataUnsafe?: { user?: TelegramWebAppUser };
  themeParams?: TelegramThemeParams;
  colorScheme?: "light" | "dark";
  /** ios | android | android_x | macos | tdesktop | weba | webk | … */
  platform?: string;
  isFullscreen?: boolean;
  viewportHeight?: number;
  safeAreaInset?: TelegramSafeAreaInset;
  contentSafeAreaInset?: TelegramSafeAreaInset;
  enableClosingConfirmation?: () => void;
  disableClosingConfirmation?: () => void;
  ready: () => void;
  expand: () => void;
  requestFullscreen?: () => void;
  exitFullscreen?: () => void;
  setHeaderColor?: (color: TelegramHeaderColor) => void;
  setBackgroundColor?: (color: TelegramBackgroundColor) => void;
  onEvent?: (eventType: TelegramWebAppEvent, callback: () => void) => void;
  offEvent?: (eventType: TelegramWebAppEvent, callback: () => void) => void;
  openLink: (url: string) => void;
  isVersionAtLeast?: (version: string) => boolean;
  openInvoice?: (
    url: string,
    callback: (status: "paid" | "cancelled" | "failed" | "pending") => void,
  ) => void;
  HapticFeedback?: {
    impactOccurred: (style: "light" | "medium" | "heavy") => void;
  };
};

interface Window {
  Telegram?: {
    WebApp?: TelegramWebApp;
  };
  /** Задаётся public/telegram-bootstrap.js только внутри Mini App. */
  __reviewTelegramSdk?: Promise<void>;
}

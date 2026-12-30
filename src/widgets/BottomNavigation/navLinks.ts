import { tr } from "@/shared/i18n";

export const homeLink = {
  to: "/",
  label: () => tr("Главная", "Home"),
  icon: "home",
} as const;
export const searchLink = {
  to: "/search",
  label: () => tr("Поиск", "Search"),
  icon: "search",
} as const;
export const notificationsLink = {
  to: "/notifications",
  label: () => tr("Уведомления", "Notifications"),
  icon: "bell",
} as const;
export const profileLink = {
  to: "/profile",
  label: () => tr("Профиль", "Profile"),
  icon: "user",
} as const;

/** Публичные разделы: на ПК — в шапке, на телефоне — плитками на экране поиска. */
export const sectionLinks = [
  {
    to: "/catalog",
    label: () => tr("Каталог", "Catalog"),
    hint: () => tr("По типам и жанрам", "By type and genre"),
    icon: "catalog",
  },
  {
    to: "/lists",
    label: () => tr("Топы", "Tops"),
    hint: () => tr("Рейтинги и тир-листы", "Rankings and tier lists"),
    icon: "list",
  },
  {
    to: "/battles",
    label: () => tr("Битвы", "Battles"),
    hint: () => tr("Голосования «что лучше»", "“Which is better” votes"),
    icon: "battle",
  },
] as const;

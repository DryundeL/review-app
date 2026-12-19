import { BrowserRouter } from "react-router-dom";
import type { DehydratedState } from "@tanstack/react-query";
import { AppProviders } from "@/app/providers";
import { AppRoutes } from "@/app/router";
import { EN_PREFIX, splitLocalePath } from "@/shared/i18n/localePath";

export function App({ dehydratedState }: { dehydratedState?: DehydratedState }) {
  // Как на SSR: на /en роутер видит путь без префикса и ставит его во все ссылки.
  const basename =
    splitLocalePath(window.location.pathname).locale === "en" ? EN_PREFIX : undefined;
  return (
    <AppProviders dehydratedState={dehydratedState}>
      <BrowserRouter basename={basename}>
        <AppRoutes />
      </BrowserRouter>
    </AppProviders>
  );
}

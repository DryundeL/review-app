import { tr } from "@/shared/i18n";
export function AuthLoadingScreen() {
  return (
    <main
      className="auth-loading"
      aria-busy="true"
      aria-label={tr("Загрузка приложения", "Loading the app")}
    >
      <img
        className="auth-loading__mark"
        src="/favicon.png"
        width={72}
        height={72}
        alt=""
      />
      <p className="auth-loading__title" role="status">
        {tr("Готовим ваш Review Hub", "Getting your Review Hub ready")}
      </p>
      <div className="auth-loading__track" aria-hidden="true" />
    </main>
  );
}

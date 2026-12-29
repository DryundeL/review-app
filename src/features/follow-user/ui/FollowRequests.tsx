import { Link } from "react-router-dom";
import { Button, UserName } from "@/shared/ui";
import { useFollowRequests, useResolveFollowRequest } from "../model/useFollowRequests";
import "./FollowRequests.css";
import { tr } from "@/shared/i18n";

export function FollowRequests() {
  const requests = useFollowRequests();
  const resolve = useResolveFollowRequest();
  const items = requests.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <section aria-labelledby="follow-requests-heading">
      <h2 id="follow-requests-heading">{tr("Запросы на подписку", "Follow requests")}</h2>
      {requests.isLoading ? (
        <p role="status">{tr("Загрузка запросов…", "Loading requests…")}</p>
      ) : null}
      {requests.isError ? (
        <div role="alert">
          <p>{tr("Не удалось загрузить запросы.", "Could not load requests.")}</p>
          <Button variant="secondary" onClick={() => void requests.refetch()}>
            {tr("Повторить", "Retry")}
          </Button>
        </div>
      ) : null}
      {!requests.isLoading && !requests.isError && items.length === 0 ? (
        <p>{tr("Входящих запросов нет.", "No incoming requests.")}</p>
      ) : null}
      <ul className="follow-requests__list">
        {items.map((item) => (
          <li className="follow-requests__row" key={item.userId}>
            <Link to={`/profiles/${item.userId}`}>
              <UserName nameplate={item.nameplate} badge={item.badge}>
                {item.username ? `@${item.username}` : tr("Пользователь", "User")}
              </UserName>
            </Link>
            <Button
              disabled={resolve.isPending}
              onClick={() => resolve.mutate({ userId: item.userId, accept: true })}
            >
              {tr("Принять", "Accept")}
            </Button>
            <Button
              variant="secondary"
              disabled={resolve.isPending}
              onClick={() => resolve.mutate({ userId: item.userId, accept: false })}
            >
              {tr("Отклонить", "Decline")}
            </Button>
          </li>
        ))}
      </ul>
      {requests.hasNextPage ? (
        <Button
          variant="secondary"
          disabled={requests.isFetchingNextPage || resolve.isPending}
          onClick={() => void requests.fetchNextPage()}
        >
          {tr("Ещё", "More")}
        </Button>
      ) : null}
      {resolve.isError ? (
        <p role="alert">
          {tr("Не удалось обработать запрос.", "Could not process the request.")}
        </p>
      ) : null}
    </section>
  );
}

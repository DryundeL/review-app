# Деплой review-app

GitHub Actions собирает и проверяет образ, публикует его в
`ghcr.io/dryundel/review-app:<sha>` и одним SSH-подключением запускает деплой
в системный Docker (`/var/run/docker.sock`) от пользователя `wapp` на `194.146.223.221`. Сервер скачивает
из GHCR только недостающие слои; по SSH передаётся лишь конфигурация (несколько КБ)
и временный read-only `GITHUB_TOKEN` (`packages: read`), действующий до конца job.
Токен хранится только во временном `DOCKER_CONFIG` и удаляется после `docker pull`;
в `~/.docker` учётные данные registry не сохраняются.
Frontend слушает только `127.0.0.1:8081`, API — `127.0.0.1:8080`.
Хостовый nginx обслуживает `review-hub.ru`:

- `/` — Node.js SSR для публичных страниц и React-клиент для личных разделов;
- `/api/v1/...` — `/v1/...` существующего review-api;
- остальные `/api/...` — 404, служебные endpoints API наружу не публикуются.

## Первоначальная настройка

1. DNS: A-запись `review-hub.ru` → `194.146.223.221`.
   Не добавляйте AAAA без настроенного IPv6 сервера.
2. В GitHub-репозитории `DryundeL/review-app` задайте Actions Secrets:
   `DEPLOY_SSH_KEY` (ключ доступа пользователя wapp); проверенные публичные SSH-ключи
   сервера сохранены в `deploy/known_hosts`. При легитимной смене ключей
   обновите этот файл после проверки отпечатка через консоль провайдера.
3. Запустите workflow на `main`. Push в `main` также запускает деплой;
   pull request выполняет только сборку с lint и проверкой TypeScript.
4. Администратор сервера устанавливает `deploy/nginx.conf` в
   `/etc/nginx/sites-available/review-hub.ru`, включает сайт ссылкой в
   `sites-enabled`, проверяет `nginx -t` и выполняет reload.
   Сначала проверьте существующие виртуальные хосты: не создавайте второй
   server-блок с тем же доменом.
5. После настройки DNS выпустите TLS-сертификат:
   `sudo certbot --nginx -d review-hub.ru --redirect`.
   Проверьте автоматическое продление: `sudo certbot renew --dry-run`.

Production API URL `/api` задаётся во время сборки Docker-образа.
Vite встраивает `VITE_*` в браузерный JavaScript: секреты туда не помещать.
Контейнер теперь запускает Node.js SSR вместо nginx. `SSR_API_BASE_URL`
задаётся во время запуска через compose; по умолчанию используется
`https://review-hub.ru/api` — существующий хостовый nginx передаёт запросы в Go API.
Поэтому этот URL должен быть доступен из контейнера. При изменении адреса укажите
фиксированный URL доступного API, без токенов, логина и пароля. `127.0.0.1:8080`
внутри контейнера относится к самому frontend, а не к Go API на хосте.

Порты frontend и маршрут `/api/v1/` сохранены. После обновления `deploy/nginx.conf`
перезагрузите хостовый nginx: он сжимает проксируемые JS, CSS, JSON, SVG, XML и шрифты.
Healthcheck `/healthz` проверяет процесс frontend независимо от доступности API.
HTML имеет `Cache-Control: no-store`; файлы `/assets/` кэшируются как immutable.

## Перезапуск и откат

От `wapp`, без sudo:

```sh
sh /home/wapp/apps/review-app/pull.sh
sh /home/wapp/apps/review-app/pull.sh <PREVIOUS_COMMIT_SHA>
```

После успешного запуска `pull.sh` оставляет только релизы и образы `current` и
`previous`; остальные каталоги, образы `ghcr.io/dryundel/review-app:*` (и старые
`review-app:*`) и dangling-слои удаляются. Откат возможен только на `previous`
(`readlink .../review-app/previous`), его образ уже есть локально, registry не нужен.
Каталог из `incoming` удаляется после деплоя, брошенные — старше суток при следующем деплое. Деплой берёт общий с review-api lock
`/home/wapp/.local/share/review-deploy.lock` (ожидание до 15 минут); ссылки
`current`/`previous` меняются только после успешного healthcheck.
Слой `node_modules` собирается в отдельной стадии только из `package*.json`, а CI берёт
inline-кэш из образа `:main`: при неизменном `package-lock.json` и базовом образе слой
переиспользуется байт в байт, CI не загружает его в GHCR повторно, а сервер не скачивает
и не распаковывает: передаются только `dist`/`server` (~4 МБ). Свежая сборка без кэша
такой гарантии не даёт: BuildKit может записать те же файлы в tar в другом порядке,
и дайджест слоя изменится. Healthcheck во время `start_period` (600 с) выполняется
каждые 5 с, `--wait` ждёт до 600 с; после старта — раз в сутки. `start_period` должен
перекрывать самый медленный старт: после него следующая проверка только через сутки.
При ошибке контейнер может уже быть заменён: запускайте откат явно.
Это не zero-downtime деплой.

Служебные файлы: `/home/wapp/.local/share/review-app/{releases,incoming,current,previous}`.
В `/home/wapp/apps/review-app` хранится только `pull.sh`.

## Проверка

```sh
curl --fail http://127.0.0.1:8081/healthz
curl --fail https://review-hub.ru/
curl --fail https://review-hub.ru/profile
curl -i https://review-hub.ru/api/v1/auth/identity
curl -i https://review-hub.ru/api/metrics
```

Запрос identity без авторизации должен вернуть ответ API об отсутствии
авторизации; `/api/metrics` должен вернуть 404, а не HTML React.
Порт frontend не открывайте в firewall; снаружи нужны только HTTP/HTTPS.

## Поисковая индексация

Главная, поиск, произведения, опубликованные обзоры и публичные профили
рендерятся на сервере и гидратируются в браузере. HTML содержит данные страницы,
canonical, title/description, Open Graph и JSON-LD `WebSite`.
Приватные профили, черновики и отсутствующие объекты получают настоящий 404.
Личные разделы получают `noindex`; API не получает входящие cookies/Authorization
SSR-запроса. При ошибке основного API сервер возвращает 503 с `Retry-After: 30`.
Запросы к API ограничены таймаутом 5 секунд; кэш разделён между SSR-запросами.

`robots.txt` разрешает обход HTML-страниц, чтобы робот мог прочитать `noindex`.
В нём заблокированы только `/api/` и `/healthz`. Личные разделы, внутренний поиск и страницы
произведений без обзоров и описания исключены из индекса через серверные метатеги и `X-Robots-Tag`; черновики и закрытые
профили дополнительно не выдаются гостям. `robots.txt` не является механизмом защиты данных.

`/robots.txt` отдаётся статически, `/sitemap.xml` — динамический sitemap index.
Он ссылается на `/sitemap-pages.xml` и `/sitemap-{reviews|authors|media|list-results}-N.xml`.
Данные берутся из `GET /v1/sitemap/:entity` полным обходом курсоров с `limit=1000`.
Отдельный XML ограничен 50 000 URL и 50 МБ; `lastmod` берётся из `updatedAt` API, если дата есть.
Готовый набор XML кэшируется в памяти процесса на 5 минут, обновляется при обращении
и публикуется целиком только после успешной генерации. При ошибке API устаревшие
данные не выдаются: sitemap отвечает 503 с `Retry-After: 30`. Внешнее кэширование
отключено через `Cache-Control: no-store`, чтобы закрытые профили и снятые с публикации
обзоры исчезали после обновления. Кэш сбрасывается при перезапуске контейнера.

Перед деплоем frontend нужно обновить backend с новым sitemap-контрактом.
В Search Console достаточно оставить существующий адрес `/sitemap.xml`.
Отсутствующие статические файлы возвращают 404.
Переход HTTP → HTTPS с кодом 301 на хостовом nginx ожидаем.

После публикации:

1. Подтвердите домен в Google Search Console и Яндекс Вебмастере.
2. Отправьте `https://review-hub.ru/sitemap.xml` в обе системы.
3. Проверьте главную через инструмент проверки URL и запросите переобход.
4. Проверьте фактические показы, запросы и индексацию после переобхода.

Название сайта и рекомендации Google:
[WebSite](https://developers.google.com/search/docs/appearance/site-names),
[сниппеты](https://developers.google.com/search/docs/appearance/snippet).

## Проверка SSR до публикации

`npm test`, `npm run build`, `npm run test:ssr` и `npm run lint`.
Docker-сборка также запускает unit- и SSR-тесты с локальным API-стабом.
`deploy/smoke-test.sh` проверяет production-контейнер без сети: healthcheck,
личный маршрут с noindex, 503 страницы и sitemap при недоступном API, robots.txt и отсутствие SPA
fallback для неизвестных assets/API путей. Также подключает временный PNG через
read-only bind mount, проверяет его выдачу и `RW=false`. Запускайте скрипт из корня
репозитория; настоящий storage API он не использует. Для публичной страницы с данными:

```sh
curl --fail https://review-hub.ru/media-objects/<UUID>
curl --fail https://review-hub.ru/reviews/<UUID>
curl -i https://review-hub.ru/reviews/not-a-uuid
```

В ответе первых двух запросов должны быть название/текст и метаданные без запуска
JavaScript. Последний должен вернуть 404. Для черновика автор сможет войти и
прочитать его в браузере; SSR не публикует его содержимое.

## Публичные фотографии из storage API

Контейнер `app` раздаёт `GET`/`HEAD /storage/<относительный-путь>` из `/app/storage`.
Например, файл `photos/a.jpg` доступен как `https://review-hub.ru/storage/photos/a.jpg`.
Хостовый nginx уже проксирует этот маршрут в Node.js; `deploy/app.conf` — прежняя
конфигурация nginx-контейнера, в текущем Dockerfile она не используется.

Compose подключает существующий каталог
`${STORAGE_HOST_PATH:-/home/wapp/apps/review-api/storage}` через bind mount только
для чтения и с `create_host_path: false`. Отсутствующий каталог останавливает
деплой, автоматически создавать его нельзя. Фотографии не входят в образ или
каталог релиза (`storage` исключён из Docker build context). API сохраняет свой
существующий mount с записью. Права, владельца и содержимое storage не менять.
Пользователь `node` (UID 1000) внутри контейнера должен уже иметь права чтения
файлов и прохода по каталогам; если их нет, деплой следует остановить и согласовать
схему доступа, не запускать frontend от root.

Разрешены PNG, JPEG, WebP, GIF и ICO; HTML, SVG и остальные типы не публикуются.
Каталоги, отсутствующие файлы и симлинки за пределы storage возвращают 404 без
SSR fallback. Запись по HTTP запрещена (405); ответы содержат `nosniff` и
`Cache-Control: no-cache`, поэтому замена фотографии API не фиксируется immutable-кэшем.
API должен возвращать для `photoUrl` и `posterUrl` публичный HTTPS URL вида
`https://review-hub.ru/storage/...`: проверка URL этих полей в клиенте требует HTTPS.
Относительные URL используются только для изображений магазина, косметики и достижений.
`GET /v1/shop/items` и `GET /v1/profiles/{id}/achievements` возвращают поле `url`.
Фронтенд проверяет путь `/storage/...` и использует его без изменения имён каталогов
или генерации имени файла из `code`. Для надетой косметики
профили, авторы обзоров, лента и поиск возвращают `avatarFrame`, `backdrop`,
`background` — безопасные относительные пути `/storage/...` или `null`.
Фронтенд использует эти ссылки напрямую, не ищет изображения в каталоге магазина
и не строит имя файла из кода. В ответах `gamification/me` и смены экипировки эти поля также содержат URL.
В запросе на надевание по-прежнему отправляются коды товаров из магазина;
список `ownedCodes` также остаётся списком кодов. Магазин определяет надетый
предмет сравнением его `url` с URL соответствующего слота. При отсутствующем или небезопасном
URL соответствующее оформление не отображается; остальные данные продолжают работать.

Перед деплоем frontend примените миграцию backend `00025` и обновите API,
включая поля URL косметики в профилях и списках.
Примеры путей из API: `/storage/gemification/frame_gold.webp` и
`/storage/achevments/first_review.webp`. Названия `gemification` и `achevments`
используются буквально: файлы на сервере должны лежать в соответствующих каталогах.
Проверьте оба URL через `curl --fail --head https://review-hub.ru/storage/...`.
Старые ответы без `url` обрабатываются без ошибки, но соответствующие изображения
не отображаются; fallback на локальные файлы отсутствует.

Каталоги `public/achievements` и `public/gamification` исключены из Docker-контекста;
изображения магазина и достижений должны находиться в storage. Логотип, favicon
и фон авторизации остаются статическими ресурсами frontend.

После публикации изменений запустите от `wapp` (без sudo):

```sh
unset DOCKER_CONTEXT
export DOCKER_HOST=unix:///var/run/docker.sock
export STORAGE_HOST_PATH=/home/wapp/apps/review-api/storage
test -d "$STORAGE_HOST_PATH"
sh /home/wapp/apps/review-app/pull.sh
cd /home/wapp/.local/share/review-app/current
docker compose config --quiet
docker compose exec -T app node -e '
const fs = require("node:fs");
fs.accessSync("/app/storage", fs.constants.R_OK | fs.constants.X_OK);
'
docker inspect "$(docker compose ps -q app)" \
  --format '{{range .Mounts}}{{if eq .Destination "/app/storage"}}{{.Source}} -> {{.Destination}} RW={{.RW}}{{end}}{{end}}'
```

В inspect ожидается `RW=false` и исходный каталог API. Для нестандартного пути
передавайте один и тот же `STORAGE_HOST_PATH` при каждом деплое, включая запуск
через Actions (переменная SSH-shell автоматически туда не переносится).

Проверьте **существующее** изображение, не создавая тестовый файл в storage.
Замените `photos/existing.jpg` реальным относительным путём, URL-кодируя пробелы:

```sh
curl --fail --silent --show-error -D /tmp/review-photo.headers \
  -o /tmp/review-photo.jpg http://127.0.0.1:8081/storage/photos/existing.jpg
curl --fail --head https://review-hub.ru/storage/photos/existing.jpg
curl -i https://review-hub.ru/storage/nonexistent-test-image.png
curl -i https://review-hub.ru/storage/
curl --fail http://127.0.0.1:8081/healthz
```

Ожидаются 200 с корректным `Content-Type: image/...` для изображения и HEAD,
404 для отсутствующего файла и каталога. Локальные тесты `npm run test:ssr`
используют временный PNG вне настоящего storage и проверяют также запрет POST,
обхода пути и выхода через симлинк. Проверка mount не пытается записывать в storage.

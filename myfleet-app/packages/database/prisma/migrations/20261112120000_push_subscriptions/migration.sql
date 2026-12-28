-- push_subscriptions — Web Push subscriptions of eksport / weryfikator browsers.
-- One row per BROWSER push subscription (Push API `PushSubscription`): the
-- push-service `endpoint` (FCM / WNS / Mozilla autopush) and the two client
-- keys `p256dh` / `auth` the sender needs to encrypt a payload. The row belongs
-- to the browser, not to a person: `endpoint` is UNIQUE, and `userId` is the
-- LAST user who opened an eksport / weryfikator panel in that browser — the
-- panel upserts by `endpoint` and re-binds the row, so a shared
-- office PC never shows the first user's pushes to the second. Recipients are
-- resolved at send time from users + roles; no role here.
--
-- Data-minimisation, non-negotiable: there are NO columns for notification
-- content (titles, bodies, delegation ids, plates, carrier names) or delivery
-- history, and none may be added — only the endpoint, the keys, the locale and
-- the user agent. `userAgent` is a support hint, truncated by the writer (api);
-- the CHECK below only caps it.

-- CreateTable
CREATE TABLE "push_subscriptions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSuccessAt" TIMESTAMP(3),

    CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "push_subscriptions_endpoint_key" ON "push_subscriptions"("endpoint");

-- CreateIndex
CREATE INDEX "push_subscriptions_userId_idx" ON "push_subscriptions"("userId");

-- AddForeignKey
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscription_endpoint_length"
  CHECK (char_length("endpoint") BETWEEN 1 AND 2048);

ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscription_endpoint_https"
  CHECK ("endpoint" LIKE 'https://%');

-- An empty / whitespace-only key would fail the payload encryption on every
-- send. Exact base64url lengths (p256dh 65 bytes, auth 16 bytes) are Zod's job.
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscription_p256dh_not_blank"
  CHECK (btrim("p256dh", E' \t\n\r\f\x0B') <> '');

ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscription_auth_not_blank"
  CHECK (btrim("auth", E' \t\n\r\f\x0B') <> '');

-- The api truncates the User-Agent header to this length before writing.
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscription_user_agent_length"
  CHECK ("userAgent" IS NULL OR char_length("userAgent") <= 512);

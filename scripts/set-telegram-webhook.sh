#!/usr/bin/env bash
# Points the Telegram bot at the deployed site.
# Usage: TELEGRAM_BOT_TOKEN=... TELEGRAM_WEBHOOK_SECRET=... ./scripts/set-telegram-webhook.sh https://your-site.netlify.app
set -euo pipefail
SITE="${1:?site url}"
curl -sS "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook" \
  --data-urlencode "url=${SITE%/}/api/telegram/webhook" \
  --data-urlencode "secret_token=${TELEGRAM_WEBHOOK_SECRET}" \
  --data-urlencode 'allowed_updates=["message","channel_post","edited_channel_post"]'
echo

#!/usr/bin/env bash
set -euo pipefail

# Setup GitHub Secret Scanning Alert Webhook
#
# Usage: ./scripts/setup-secret-scanning-webhook.sh <webhook-url> [<secret>]
#
# Example:
#   ./scripts/setup-secret-scanning-webhook.sh https://hooks.slack.com/services/T00/B00/xxx
#
# If no URL is provided, prints available events and exits.

REPO="jforyou-aia/jforyou-core"

if [ $# -eq 0 ]; then
  echo "Usage: $0 <webhook-url> [<secret>]"
  echo ""
  echo "Available webhook events for secret scanning:"
  echo "  secret_scanning_alert      - A secret scanning alert was created or resolved"
  echo "  secret_scanning_alert_location  - A secret scanning alert location was created"
  echo ""
  echo "Example:"
  echo "  $0 https://hooks.example.com/security-alerts my-webhook-secret"
  exit 0
fi

WEBHOOK_URL="$1"
WEBHOOK_SECRET="${2:-}"

echo "Creating webhook for $REPO..."
echo "  URL: $WEBHOOK_URL"
echo "  Events: secret_scanning_alert"

CONFIG='{"url":"'"$WEBHOOK_URL"'","content_type":"json"}'
if [ -n "$WEBHOOK_SECRET" ]; then
  CONFIG='{"url":"'"$WEBHOOK_URL"'","content_type":"json","secret":"'"$WEBHOOK_SECRET"'"}'
fi

gh api repos/jforyou-aia/jforyou-core/hooks \
  --method POST \
  --field "name=web" \
  --field "active=true" \
  --field "events[]=secret_scanning_alert" \
  --field "config[url]=$WEBHOOK_URL" \
  --field "config[content_type]=json" \
  ${WEBHOOK_SECRET:+--field "config[secret]=$WEBHOOK_SECRET"}

echo ""
echo "Webhook created successfully!"
echo "Now verify your endpoint receives the test ping."

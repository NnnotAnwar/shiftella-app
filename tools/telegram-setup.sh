#!/usr/bin/env bash
# =============================================================================
# Telegram bot setup: webhook + command menus + Mini App menu button +
# descriptions (EN + CS + SK + UK).
# Idempotent — safe to re-run. See docs/telegram.md.
#
#   TELEGRAM_BOT_TOKEN=… TELEGRAM_WEBHOOK_SECRET=… SUPABASE_PROJECT_REF=… \
#     bash tools/telegram-setup.sh
#
# The token is only sent to api.telegram.org and never printed.
# =============================================================================
set -euo pipefail

: "${TELEGRAM_BOT_TOKEN:?set TELEGRAM_BOT_TOKEN}"
: "${TELEGRAM_WEBHOOK_SECRET:?set TELEGRAM_WEBHOOK_SECRET (the same value as the Supabase secret)}"
: "${SUPABASE_PROJECT_REF:?set SUPABASE_PROJECT_REF (e.g. dcqvipzjqxpbaymaxhxu)}"

API="https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}"
WEBHOOK_URL="https://${SUPABASE_PROJECT_REF}.supabase.co/functions/v1/telegram-webhook"

call() { # call <method> <json>
  local out
  out=$(curl -sS -X POST "${API}/$1" -H 'Content-Type: application/json' --data "$2")
  case "$out" in
    *'"ok":true'*) echo "✓ $1" ;;
    *) echo "✗ $1: $out" >&2; exit 1 ;;
  esac
}

call setWebhook "$(cat <<JSON
{"url":"${WEBHOOK_URL}","secret_token":"${TELEGRAM_WEBHOOK_SECRET}","allowed_updates":["message","callback_query"],"drop_pending_updates":true,"max_connections":20}
JSON
)"

call setMyCommands '{"commands":[
  {"command":"shifts","description":"Your shifts for the next 7 days"},
  {"command":"today","description":"Today'"'"'s shift and who else is on"},
  {"command":"hours","description":"Hours worked this month"},
  {"command":"news","description":"Latest announcements"},
  {"command":"open","description":"Open shifts you can take"},
  {"command":"brief","description":"Team brief for today (managers)"},
  {"command":"requests","description":"Requests waiting for your decision"},
  {"command":"language","description":"Change the bot language"},
  {"command":"help","description":"What I can do"},
  {"command":"stop","description":"Disconnect this chat"}]}'

# Czech users: the same English commands, with Czech descriptions.
call setMyCommands '{"language_code":"cs","commands":[
  {"command":"shifts","description":"Vaše směny na příštích 7 dní"},
  {"command":"today","description":"Dnešní směna a kdo je s vámi"},
  {"command":"hours","description":"Odpracované hodiny tento měsíc"},
  {"command":"news","description":"Nejnovější oznámení"},
  {"command":"open","description":"Volné směny, které si můžete vzít"},
  {"command":"brief","description":"Dnešní přehled týmu (vedoucí)"},
  {"command":"requests","description":"Žádosti, které čekají na vás"},
  {"command":"language","description":"Změnit jazyk bota"},
  {"command":"help","description":"Co umím"},
  {"command":"stop","description":"Odpojit tento chat"}]}'

call setMyCommands '{"language_code":"sk","commands":[
  {"command":"shifts","description":"Vaše zmeny na najbližších 7 dní"},
  {"command":"today","description":"Dnešná zmena a kto je s vami"},
  {"command":"hours","description":"Odpracované hodiny tento mesiac"},
  {"command":"news","description":"Najnovšie oznámenia"},
  {"command":"open","description":"Voľné zmeny, ktoré si môžete vziať"},
  {"command":"brief","description":"Dnešný prehľad tímu (vedúci)"},
  {"command":"requests","description":"Žiadosti, ktoré čakajú na vás"},
  {"command":"language","description":"Zmeniť jazyk bota"},
  {"command":"help","description":"Čo viem"},
  {"command":"stop","description":"Odpojiť tento chat"}]}'

call setMyCommands '{"language_code":"uk","commands":[
  {"command":"shifts","description":"Ваші зміни на найближчі 7 днів"},
  {"command":"today","description":"Сьогоднішня зміна і хто ще працює"},
  {"command":"hours","description":"Відпрацьовані години цього місяця"},
  {"command":"news","description":"Останні оголошення"},
  {"command":"open","description":"Вільні зміни, які можна взяти"},
  {"command":"brief","description":"Зведення по команді на сьогодні (керівники)"},
  {"command":"requests","description":"Запити, що чекають на ваше рішення"},
  {"command":"language","description":"Змінити мову бота"},
  {"command":"help","description":"Що я вмію"},
  {"command":"stop","description":"Від’єднати цей чат"}]}'

# Menu button (left of the message box) → the Mini App of THIS environment.
case "$SUPABASE_PROJECT_REF" in
  dcqvipzjqxpbaymaxhxu) APP_URL=https://shiftella.app ;;
  fusnqxykhdzcvhqbsevb) APP_URL=https://dev.shiftella.app ;;
  *) APP_URL="${APP_URL:-https://shiftella.app}" ;;
esac
call setChatMenuButton "{\"menu_button\":{\"type\":\"web_app\",\"text\":\"Shiftella\",\"web_app\":{\"url\":\"${APP_URL}/tg\"}}}"

call setMyDescription '{"description":"Shiftella in Telegram: shift and schedule notifications, team announcements, your hours, and approving requests with one tap. Link it from the app: Settings → Notifications → Telegram."}'
call setMyDescription '{"language_code":"cs","description":"Shiftella v Telegramu: oznámení o směnách a rozpisu, novinky z týmu, vaše hodiny a schvalování žádostí jedním klepnutím. Propojíte v aplikaci: Nastavení → Oznámení → Telegram."}'
call setMyDescription '{"language_code":"sk","description":"Shiftella v Telegrame: upozornenia na zmeny a rozpis, novinky z tímu, vaše hodiny a schvaľovanie žiadostí jedným ťuknutím. Prepojíte v aplikácii: Nastavenia → Upozornenia → Telegram."}'
call setMyDescription '{"language_code":"uk","description":"Shiftella в Telegram: сповіщення про зміни та графік, оголошення команди, ваші години й схвалення запитів одним дотиком. Під’єднайте в застосунку: Налаштування → Сповіщення → Telegram."}'
call setMyShortDescription '{"short_description":"Shift notifications and quick answers from Shiftella."}'
call setMyShortDescription '{"language_code":"cs","short_description":"Oznámení o směnách a rychlé odpovědi ze Shiftelly."}'
call setMyShortDescription '{"language_code":"sk","short_description":"Upozornenia na zmeny a rýchle odpovede zo Shiftelly."}'
call setMyShortDescription '{"language_code":"uk","short_description":"Сповіщення про зміни та швидкі відповіді від Shiftella."}'

# Show what Telegram now has (no secrets in this output).
curl -sS "${API}/getWebhookInfo" | sed -E 's/"ip_address":"[^"]*",?//'
echo

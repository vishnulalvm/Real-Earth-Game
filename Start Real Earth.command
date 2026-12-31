#!/bin/zsh
# Double-click: starts Real Earth and opens it in Brave. Close this window to stop it.
cd "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
page="http://localhost:8787"
show() { open -a "Brave Browser" "$page" 2>/dev/null || open -a "Google Chrome" "$page" 2>/dev/null || open "$page"; }
if curl -fs -m 3 "$page/api/world" >/dev/null 2>&1; then echo "Real Earth is running already."; show; exit 0; fi
if ! command -v node >/dev/null; then echo "Node.js is missing. Install it from https://nodejs.org and try again."; read -k 1 "?Press a key to close."; exit 1; fi
[[ -d node_modules ]] || npm install || exit 1
[[ -f dist/index.html ]] || npm run build || exit 1
(for i in {1..40}; do curl -fs -m 1 "$page/api/world" >/dev/null 2>&1 && { show; break; }; sleep 0.25; done) &
echo "Real Earth is running at $page. Close this window to stop it."
exec node server/main.mjs

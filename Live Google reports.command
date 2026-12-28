#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
echo "Easy Does It  •  Google report connection"
echo "After the first read, open https://demos.tallkarol.com/easy-does-it"
exec node --env-file=.env.local scripts/easy-evidence.mjs --listen

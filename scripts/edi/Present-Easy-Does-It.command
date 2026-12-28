#!/bin/zsh
set -eu
label=com.tallkarol.daedalus-easy-does-it
plist="$HOME/Library/LaunchAgents/$label.plist"
domain="gui/$(id -u)"
if [[ ! -f "$plist" ]]; then
  echo "Install the Easy Does It presenter on this Mac first."
  exit 1
fi
cd "$(/usr/bin/plutil -extract WorkingDirectory raw -o - "$plist")"
node_path="$(/usr/bin/plutil -extract ProgramArguments.0 raw -o - "$plist")"
if ! /bin/launchctl print "$domain/$label" >/dev/null 2>&1; then
  /bin/launchctl bootstrap "$domain" "$plist"
fi
/bin/launchctl kickstart "$domain/$label"
"$node_path" scripts/edi/presenter.cjs pair
echo "Opening Easy Does It. Allow local network access in Chrome if asked."

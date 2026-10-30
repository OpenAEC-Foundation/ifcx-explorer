#!/usr/bin/env bash
set -euo pipefail

: "${DEPLOY_HOST:?}" "${DEPLOY_PORT:?}" "${DEPLOY_USER:?}" "${GITHUB_SHA:?}"
[[ "$GITHUB_SHA" =~ ^[a-f0-9]{40}$ ]]
site=ifcx-explorer.open-aec.com
target="$DEPLOY_USER@$DEPLOY_HOST"
release="/var/www/.ifcx-explorer-releases/$GITHUB_SHA"

ssh -p "$DEPLOY_PORT" "$target" "mkdir -p '$release'"
rsync -az --delete -e "ssh -p $DEPLOY_PORT" release/site/ "$target:$release/"
scp -P "$DEPLOY_PORT" deploy/nginx.conf "$target:$release.nginx.conf"

ssh -p "$DEPLOY_PORT" "$target" bash -s -- "$release" "$site" <<'REMOTE'
set -euo pipefail
release=$1
site=$2
webroot="/var/www/$site"
config="/etc/nginx/sites-available/$site"
test -f "$release/index.html"
test -f "$release/release-manifest.json"
if [ -e "$webroot" ] && [ ! -L "$webroot" ]; then
    echo 'Expected the managed website symlink' >&2
    exit 1
fi
previous=$(readlink "$webroot" || true)
install -m 644 "$release.nginx.conf" "$config"
rm "$release.nginx.conf"
ln -sfn "$config" "/etc/nginx/sites-enabled/$site"
nginx -t
ln -sfn "$release" "$webroot.next"
mv -Tf "$webroot.next" "$webroot"
systemctl reload nginx
if ! curl --fail --silent --show-error --resolve "$site:443:127.0.0.1" "https://$site/" -o /dev/null; then
    if [ -n "$previous" ]; then
        ln -sfn "$previous" "$webroot.next"
        mv -Tf "$webroot.next" "$webroot"
    fi
    exit 1
fi
if [ -n "$previous" ] && [ "$previous" != "$release" ]; then
    [[ "$previous" =~ ^/var/www/\.ifcx-explorer-releases/[a-f0-9]{40}$ ]]
    rm -rf -- "$previous"
fi
REMOTE

curl --fail --silent --show-error --resolve "$site:443:$DEPLOY_HOST" \
    "https://$site/release-manifest.json" -o release/deployed-manifest.json
python3 - <<'PY'
import json, os
from pathlib import Path
manifest = json.loads(Path('release/deployed-manifest.json').read_text())
assert manifest['commit'] == os.environ['GITHUB_SHA']
assert manifest['publicReleaseReady'] is True
assert manifest['dirty'] is False
print('Verified deployed commit:', manifest['commit'])
PY

#!/usr/bin/env bash
set -euo pipefail
mkdir -p public/assets/rpg-native
curl --fail --location --silent --show-error --retry 2 --max-time 90 'https://opengameart.org/sites/default/files/tiny-rpg-forest-files.zip' -o /tmp/top.zip
echo '20820baf4fcc4172d0bb68507010a91abe3087b78ecceb8c3382903ff76409e6  /tmp/top.zip' | sha256sum -c -
python3 -m venv /tmp/pm-rpg-native-venv
/tmp/pm-rpg-native-venv/bin/python -m pip install --disable-pip-version-check --quiet Pillow==11.3.0
/tmp/pm-rpg-native-venv/bin/python scripts/build_rpg_native_pack.py
gzip -dc /tmp/pack.json.gz > public/assets/rpg-native/pack.json
node scripts/test-rpg-native-pack.mjs

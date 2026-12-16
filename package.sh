#!/bin/sh
# Builds the Chrome Web Store upload.
cd "$(dirname "$0")" && rm -f tgc-by-eagleos.zip &&
  zip -qr tgc-by-eagleos.zip manifest.json content.js bridge.js styles.css popup.html popup.css popup.js icons banners fonts -x '*.DS_Store' &&
  echo "tgc-by-eagleos.zip ($(du -h tgc-by-eagleos.zip | cut -f1))"

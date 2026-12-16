# TGC by EagleOS

Makes Toddle look and feel like Google Classroom. Install it and Toddle stays reskinned.

- Matches Classroom's top bar, card grid with colored headers, pill navigation, rows and Google Sans.
- Light, dark or auto theme, six accent colors, three card header styles, compact density.
- Reads nothing and sends nothing. The only permission is `storage` (for your settings), and it runs only on `*.toddleapp.com`.

Built by [EagleOS](https://eagleos.zcombinator.club). Not affiliated with Google or Toddle. Google Classroom and Toddle are trademarks of their owners. Google Sans is licensed under the SIL OFL (`fonts/OFL.txt`).

## Develop
Load the folder at `chrome://extensions` with Developer mode on, then "Load unpacked".

## Chrome Web Store
`zip -r tgc.zip manifest.json styles.css content.js popup.* icons fonts` and upload. Listing text and the privacy statement are in `STORE.md`.

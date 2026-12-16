# TGC by EagleOS

Makes Toddle look, feel and navigate like Google Classroom. Install it and Toddle stays that way.

- Classroom shell: top app bar with breadcrumb, navigation drawer (Home, Calendar, To-do, every class), account menu.
- Classroom home: "Due soon" panel and a class card grid with illustrated subject banners, class avatars and upcoming work.
- Classroom class pages: Stream / Classwork / Course plan / Portfolio tabs, Stream banner, Classwork status filter.
- Classroom To-do: Assigned / Missing / Done tabs, topic-style groups, Classroom rows.
- Google Sans with Classroom's type scale and weights, Material 3 colors, light / dark / auto.
- Settings popup: on/off, theme, accent color, card style, density, font.

Toddle keeps working underneath: every Classroom control forwards to Toddle's own buttons and routes. Nothing is read from or sent to any server. Permissions: `storage` (settings and a local cache of class names), content scripts on `*.toddleapp.com` only.

Built by [EagleOS](https://eagleos.zcombinator.club). Not affiliated with Google or Toddle. Google Classroom and Toddle are trademarks of their owners. Google Sans is licensed under the SIL OFL (`fonts/OFL.txt`).

## Develop
Load the folder at `chrome://extensions` (Developer mode → Load unpacked). After edits, hit reload on the card and refresh Toddle.

`dev/` (git-ignored) holds a replica test bed: `node dev/serve.js` serves captured Toddle pages with Toddle's real CSS plus this extension at `http://127.0.0.1:5179/platform/<id>/courses` (append `?theme=dark`).

## Package for the Chrome Web Store
```sh
./package.sh   # writes tgc-by-eagleos.zip
```
Listing text and privacy answers are in `STORE.md`.

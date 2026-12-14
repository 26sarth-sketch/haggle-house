# The 3D rooms
`scene.js` models the four containers with three.js and lights them. Bundle it, open it in Chrome and call
`window.shoot(type, view, 1.9, 220, withBoxes)` and `window.masks(type, view, 1.9)` to get the renders.
`pack.py` turns those into `public/scenes/room-*.webp`, `public/scenes/boxes-*.webp` and `lib/rooms.json`
(the exact spot of every place something can stand).

None of this runs in the game, and three.js is not one of its packages. Players only download finished pictures.

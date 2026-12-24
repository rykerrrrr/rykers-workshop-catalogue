/* Made by tools/build-catalogue.js from data/catalogue.json. Do not edit: edit catalogue.json and run the tool again. */
window.WORKSHOP_CATALOGUE = {
  "catalogue": "rykers-workshop",
  "format": 1,
  "serial": 7,
  "generated": "2026-12-24T00:04:49Z",
  "test": false,
  "note": "The Rykers Mod Workshop list (Early Access Alpha).",
  "addons": [
    {
      "id": "my_first_addon",
      "title": "My First Addon (example)",
      "author": "Ryker",
      "authorUrl": "https://github.com/rykerrrrr",
      "type": "model",
      "code": false,
      "tags": [
        "example",
        "spawnlist",
        "props"
      ],
      "summary": "Try it, copy it, make it yours. Adds two small lists of everyday things to the Q menu.",
      "description": "A small working addon, made to be copied. Try it in the game, then use it to start your own. No programming needed.\n\n## What it adds\n- Two lists in the Addons tab of the Q menu: **Cozy Lights** and **Party Corner**\n- A candle, a lantern, a floor lamp, a work light, a gym tyre, a balloon display, a party light and something for bowling\n\nThey are the same props as in the normal Props tab. It holds only text files.\n\n## Make your own\n- Open the GitHub page of this addon and make your own copy of it\n- Rename the folder `my_first_addon` to your own id, and set the same id in `addon.txt`\n- Change the lists, then run `python tools/check_addon.py` until it says All good\n- Never change the Workshop copy in your addons folder: an update or Unsubscribe replaces or removes it, with your changes\n\nThe `README.md` and `AGENTS.md` there explain every step. Licence: MIT-0, so copy it freely.",
      "repo": "https://github.com/rykerrrrr/rykers-addon-template",
      "tag": "v1.0.0",
      "asset": "my_first_addon-1.0.0.zip",
      "size": 3175,
      "sha256": "b8e8716cb4e697ba4bec11f641a89ac9a4dd00b1103013f46b5ac97fce3ec85f",
      "api": 0,
      "worksWith": "0.10.0",
      "version": "1.0.0",
      "license": "MIT-0",
      "spoilers": false,
      "featured": true,
      "created": "2026-12-17",
      "updated": "2026-12-17",
      "changelog": [
        {
          "version": "1.0.0",
          "date": "2026-12-17",
          "notes": [
            "First release."
          ]
        }
      ],
      "images": [
        "images/official/my_first_addon.jpg"
      ],
      "pictureSha256": "355ae45c4ebc1d09adb29980e49b1e495c12249c269c30a9e5ce3b8df166cfc7",
      "official": true
    },
    {
      "id": "workshop-test-pack",
      "title": "6 Handy Props (example)",
      "author": "Ryker",
      "authorUrl": "https://github.com/rykerrrrr",
      "type": "model",
      "code": false,
      "tags": [
        "example",
        "spawnlist",
        "props"
      ],
      "summary": "A tiny example to try the Workshop with. Adds one list with 6 everyday props to the Q menu.",
      "description": "A tiny example addon. Use it to see how subscribing works, or open it on GitHub to see how small an addon can be.\n\n## What it adds\n- One list in the Addons tab of the Q menu, with a candle, a lantern, a work light, a fire extinguisher, a gym tyre and something for bowling\n- In the game the list is called **Test pack: 6 handy props**, a name from the days before launch\n\nThey are the same props as in the normal Props tab. It holds only text files and one picture.",
      "repo": "https://github.com/rykerrrrr/rykers-workshop-test",
      "tag": "v1.0.0",
      "asset": "workshop-test-pack-1.0.0.zip",
      "size": 5083,
      "sha256": "70cf4bf4be42b5c27334d28d10f163c74a843bc4f7dd3c7f896a33a57d322bc7",
      "api": 0,
      "worksWith": "0.10.0",
      "version": "1.0.0",
      "license": "MIT",
      "spoilers": false,
      "featured": false,
      "pictureSha256": "e9caddfad280f85d151b0715942067bcbc9f21adbe8fa1aae64728b51a41a644",
      "images": [
        "images/official/workshop-test-pack.jpg"
      ],
      "created": "2026-12-17",
      "updated": "2026-12-17",
      "changelog": [
        {
          "version": "1.0.0",
          "date": "2026-12-17",
          "notes": [
            "First release."
          ]
        }
      ],
      "official": true
    },
    {
      "id": "nuke-pack",
      "title": "Nuke Pack",
      "author": "Ryker",
      "authorUrl": "https://github.com/rykerrrrr",
      "type": "tool",
      "tags": [
        "explosions",
        "sandbox"
      ],
      "summary": "Silly big bombs for the sandbox. Still being made.",
      "description": "A pack of silly big bombs, in the spirit of the first addon many people ever downloaded for a sandbox game.\n\n## The plan\n- Bombs in different sizes, from a small pop to far too big\n- Our own names and our own effects, nothing taken from another addon\n\nIt is still being made and tested, so the list above can change.",
      "repo": "https://github.com/rykerrrrr/rykers-nuke-pack",
      "official": true,
      "soon": true,
      "pictureSha256": "155980cd7c234a63fe309e160ff3a34911ff4a224949b60c1db04cc97f7e6a01",
      "images": [
        "images/official/nuke-pack.jpg"
      ]
    }
  ],
  "revoked": []
};

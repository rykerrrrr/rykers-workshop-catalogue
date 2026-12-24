# Rykers Mod Workshop: the catalogue

This repo holds one list: the addons shown on the [Workshop page](https://stream.striatagames.com/workshop/) and in the
Workshop tab of Rykers Mod. The addons themselves stay on their authors' own GitHub.

Rykers Mod is in **Early Access Alpha** and the Workshop is new. You can send in your own addon. A person looks at every one, so give
us a few days.

## Add your addon

1. Make it with the [addon template](https://github.com/rykerrrrr/rykers-addon-template) and run its checker. Today the mod
   reads **spawn lists** only. Tools, game modes and scripts come later.
2. Put it in a public repo of your own, make a release and attach the zip.
3. Fill in the form on [Add your addon](https://stream.striatagames.com/workshop/submit.html). It writes your entry.
4. Open a pull request here that adds the entry to `"addons"` in `data/catalogue.json`. Change nothing else.
5. A check runs by itself, then a person looks at your release. If both are fine, it is merged, the list is signed, and
   your addon shows up on the page and in the game.

**"Official" is not for you to set.** The lines `"official"` and `"soon"` are only for addons by the maker of Rykers Mod
(repos at github.com/rykerrrrr). The check refuses them in anybody else's entry. A name, author or picture that pretends to be
official is refused too, also with look-alike letters. `"featured"`, `"stars"` and `"live"` are set by the list keepers.

New version: a new release and a new pull request. Never swap the file of a release that is already listed.

The rules: https://stream.striatagames.com/workshop/rules.html

## Report an addon

Open an issue here with the addon's name and what is wrong. Something dangerous? Use **Security > Report a vulnerability**.

## For the keepers

The check on a pull request prints `LOOK` lines for each new or changed entry: the name, the author and the GitHub account as people
will see them, texts that say "official" or "Ryker", and the pictures. Read them and open the pictures yourself. No program can tell
that an "Official" mark is drawn into a picture.

Under **Files changed** there must be only `data/catalogue.json`. A pull request can also change the check itself, and then a green
mark means nothing.

`node tools/build-catalogue.js --check` checks the list. After merging: `node tools/build-catalogue.js --stamp`, sign it with the Workshop key on
your own PC, then upload it. The private key is never in this repo.

Pictures that start with `images/` live on the website, not here.

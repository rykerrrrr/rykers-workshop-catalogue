/*
 * Rykers Mod Workshop: checks for the catalogue (data/catalogue.json, format 1).
 *
 * The catalogue is the ONE addon list: the site, the companion (workshop-sync.ps1) and the in-game
 * Workshop tab all read it. It is treated as UNTRUSTED. Every entry goes through checkEntry() before
 * the site shows it, and only the cleaned copy is used.
 * The same file is used by the submit form and by tools/build-catalogue.js (Node).
 * The written-out rules: CATALOGUE-SCHEMA.md. If the two disagree, this file wins.
 */
(function (root) {
  'use strict';

  var CATALOGUE_NAME = 'rykers-workshop';
  // "format": the same number the companion (workshop-sync.ps1) and the in-game tab check.
  var FORMAT = 1;

  // The same folders as the in-game Workshop tab (Maps, Tools, Game modes, Models), in its order.
  var CATEGORIES = {
    map: 'Maps',
    tool: 'Tools',
    gamemode: 'Game modes',
    model: 'Models'
  };
  // One of a kind, for chips on a single addon ("Map", "Tool", ...).
  var CATEGORY_ONE = { map: 'Map', tool: 'Tool', gamemode: 'Game mode', model: 'Model' };

  // Mounted games an addon can need (the player's own copy). Unknown ids are shown as they are.
  var GAMES = { hl2: 'Half-Life 2' };

  // Fields a reader knows. Others are ignored (a NOTE in the strict tool), so new optional fields need no new schema.
  var ENTRY_KEYS = ['id', 'title', 'author', 'authorUrl', 'type', 'code', 'summary', 'description', 'repo', 'tag', 'asset',
    'size', 'sha256', 'api', 'worksWith', 'version', 'license', 'tags', 'needsGames', 'requires', 'spoilers', 'images',
    'featured', 'stars', 'created', 'updated', 'changelog', 'pictureSha256', 'live', 'official', 'soon'];

  // "official": true = made by the maker of Rykers Mod. It counts only in the signed list, and only for a repo of this one
  // GitHub account, spelled exactly like this. "soon": true = not out yet, for official addons only.
  var OFFICIAL_OWNER = 'rykerrrrr';
  // A "soon" entry has no release and no date, so it never carries these.
  var SOON_NEVER = ['tag', 'asset', 'size', 'sha256', 'version', 'created', 'updated', 'changelog', 'live', 'stars', 'featured'];
  var DATE_WORDS_RE = /\b20\d\d\b|\b\d{1,2}[.\/-]\d{1,2}[.\/-]\d{2,4}\b|\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?)\.? \d{1,2}\b|\b(tomorrow|next (week|month|year)|christmas|new year)\b/i;
  // Ids the game's addon loader refuses for everybody (addons.h, reserved()): an entry with one could never load.
  var RESERVED_IDS = ['sandbox', 'admin', 'rp-base', 'rykers', 'rykersmod', 'rykers-mod', 'ours', 'base', 'core', 'rykersoutfits', 'override',
    'chat', 'voice', 'kerosene', 'vicehook', 'vodka', 'larp'];
  var TOP_KEYS = ['catalogue', 'format', 'serial', 'generated', 'test', 'expires', 'note', 'addons', 'revoked'];

  // Same rule as addon.txt "id" in docs/ADDON-API.md: 1 to 32 of a-z, 0-9, - and _
  // (here it must also start with a letter or digit).
  var ID_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/;
  var SHA_RE = /^[0-9a-f]{64}$/;
  var GIT_TAG_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
  var SEMVER_RE = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
  var MODVER_RE = /^\d{1,3}\.\d{1,3}(\.\d{1,3})?$/;
  var TAG_WORD_RE = /^[a-z0-9][a-z0-9-]{0,23}$/;
  var GH_OWNER_RE = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/;
  var GH_REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;
  var DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  var TIME_RE = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d:[0-5]\dZ$/;
  var GAME_RE = /^[a-z0-9][a-z0-9-]{0,23}$/;
  var ASSET_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}\.zip$/;
  var LICENSE_RE = /^[A-Za-z0-9][A-Za-z0-9.+ -]{0,39}$/;
  var LOCAL_IMG_RE = /^images\/[a-z0-9][a-z0-9_-]*(\/[a-z0-9][a-z0-9_-]*)*\.(svg|png|jpg|jpeg|webp|gif)$/;
  var REMOTE_IMG_PATH_RE = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;
  var REMOTE_IMG_EXT_RE = /\.(png|jpg|jpeg|webp|gif)$/i;
  var COMMIT_RE = /^[0-9a-f]{40}$/;
  // Control characters, plus invisible and text-direction characters (they can make look-alike names).
  // \n and \t are handled by cleanLine / cleanText.
  var CTRL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u061C\u180E\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
  // GitHub's own pages, which are not users, orgs or repo owners.
  var GH_RESERVED = ['about', 'account', 'apps', 'blog', 'codespaces', 'collections', 'contact', 'copilot', 'customer-stories',
    'dashboard', 'enterprise', 'enterprises', 'events', 'explore', 'features', 'github', 'issues', 'join', 'login', 'logout',
    'marketplace', 'new', 'notifications', 'organizations', 'orgs', 'pricing', 'pulls', 'search', 'security', 'sessions',
    'settings', 'signup', 'site', 'sponsors', 'stars', 'team', 'teams', 'topics', 'trending', 'users'];

  var LIMITS = {
    title: 60,
    author: 40,
    summary: 140,
    description: 4000, // the companion drops a longer one
    tags: 8,
    requires: 8, // the companion reads the first 8
    images: 8,
    changelog: 20,
    notes: 20,
    note: 200,
    needsGames: 4,
    size: 4194304, // 4 MiB: the most the companion downloads ($MostZip)
    catalogue: 1048576, // 1 MiB: the most the companion and the tab read
    entries: 2000, // the companion and the tab read the first 2000
    reason: 140
  };

  function isStr(v) { return typeof v === 'string'; }

  /** Git tag names: our short pattern, plus git's own bans ("..", ending in "." or ".lock"). */
  function isGitTag(t) {
    return isStr(t) && GIT_TAG_RE.test(t) && !/\.\.|\.$|\.lock$/i.test(t);
  }

  function isGithubName(n) {
    return GH_OWNER_RE.test(n) && n.indexOf('--') === -1 && !/-$/.test(n) && GH_RESERVED.indexOf(n.toLowerCase()) === -1;
  }

  /* ---------- Names that look like the mod's maker ----------
   * skeleton(): the text as an eye reads it: accents off, letters of other alphabets and digits that look like a Latin
   * letter turned into it, everything else left out. i, l, 1 and | become one letter.
   */
  var LOOKS = {
    // Cyrillic
    '\u0430': 'a', '\u0432': 'b', '\u0435': 'e', '\u0451': 'e', '\u0454': 'e', '\u0456': 'i', '\u0457': 'i', '\u0458': 'j', '\u043a': 'k', '\u04cf': 'i', '\u043c': 'm',
    '\u043e': 'o', '\u0440': 'p', '\u0433': 'r', '\u0491': 'r', '\u0455': 's', '\u0441': 'c', '\u0442': 't', '\u0443': 'y', '\u045e': 'y', '\u04af': 'y', '\u04b1': 'y', '\u0445': 'x', '\u0501': 'd',
    '\u051b': 'q', '\u051d': 'w', '\u04bb': 'h', '\u044f': 'r', '\u049b': 'k', '\u04a1': 'k', '\u0493': 'f',
    // Greek
    '\u03b1': 'a', '\u03b5': 'e', '\u03b9': 'i', '\u03ba': 'k', '\u03bd': 'v', '\u03bf': 'o', '\u03c1': 'p', '\u03c4': 't', '\u03c5': 'u', '\u03c7': 'x', '\u03b3': 'y', '\u03c3': 'o', '\u03c2': 'c', '\u03f2': 'c', '\u03f3': 'j',
    // Armenian, Cherokee
    '\u0585': 'o', '\u057d': 'u', '\u0570': 'h', '\u0581': 'g', '\u0584': 'f', '\u13a1': 'r', '\u13d2': 'r', '\u13f4': 'b', '\u13a9': 'y', '\u13e6': 'k', '\u13ac': 'e', '\uab71': 'r', '\uaba2': 'r', '\uab79': 'y', '\uabb6': 'k', '\uab7c': 'e',
    // Latin letters that are drawn like another one
    '\u0280': 'r', '\u028f': 'y', '\u1d0b': 'k', '\u1d07': 'e', '\u0274': 'n', '\u1d0f': 'o', '\u0131': 'i', '\u0269': 'i', '\u026a': 'i', '\u029f': 'l', '\u1d04': 'c', '\u1d00': 'a', '\ua730': 'f', '\u0251': 'a', '\u025b': 'e',
    '\u0279': 'r', '\u027e': 'r', '\u024d': 'r', '\u027d': 'r', '\u01b4': 'y', '\u024f': 'y', '\u0263': 'y', '\u028e': 'y', '\u0199': 'k', '\ua741': 'k', '\u0247': 'e', '\u01dd': 'e', '\u0259': 'e', '\u00f8': 'o', '\u0192': 'f', '\u0142': 'l',
    '\u0138': 'k', '\u0188': 'c', '\u023c': 'c', '\u019a': 'l', '\u0268': 'i', '\u0275': 'o', '\u1eff': 'y', '\u2c65': 'a', '\u00a2': 'c', '\u00a9': 'c', '\u00a5': 'y', '\u00ae': 'r', '\u00a1': 'i',
    // Digits and signs
    '0': 'o', '3': 'e', '4': 'a', '5': 's', '$': 's', '@': 'a', '\u20ac': 'e', '1': 'i', '!': 'i', '|': 'i'
  };
  function skeleton(v) {
    var s = String(v).replace(/[\u017f\u1e9b]/g, 'f'); // the old long s reads as an f
    if (s.normalize) s = s.normalize('NFKD');
    s = s.toLowerCase();
    if (s.normalize) s = s.normalize('NFKD');
    return Array.from(s).map(function (c) {
      c = Object.prototype.hasOwnProperty.call(LOOKS, c) ? LOOKS[c] : c;
      return /^[a-z]$/.test(c) ? (c === 'l' ? 'i' : c) : '';
    }).join('');
  }
  /** Reads as "Ryker" (the mod's maker, "Rykers Mod team"...), whatever the letters really are; a letter typed twice counts once. */
  function looksLikeMaker(v) { return skeleton(v).replace(/(.)\1+/g, '$1').indexOf('ryker') !== -1; }
  /** An author who sounds like the people behind the mod, without the name. */
  function soundsLikeTeam(v) { return /modteam|modmaker|makerofthe|workshop(team|keeper|staff|admin)|^(admin|administrator|moderator|staff)$|verified/.test(skeleton(v).replace(/^the/, '')); }
  /** Says the addon is by Ryker, or uses the name other than in the mod's own ("for Rykers Mod" is fine). */
  function claimsMaker(v) {
    var k = skeleton(v).replace(/(.)\1+/g, '$1');
    return /(by|from)ryker|rykersmod(team|oficiai)/.test(k) || k.replace(/rykersmod/g, '').indexOf('ryker') !== -1;
  }
  /** Reads as "official", also in a wrong spelling ("offical"). The one honest word "unofficial" is fine, "Sun Official" is not that word. */
  function saysOfficial(v) { return /o+f+i+c+i*a+i/.test(skeleton(String(v).replace(/(^|[^a-z0-9])unofficial(?![a-z0-9])/gi, '$1 '))); }
  /** A word made of Latin letters and letters of another alphabet: nobody writes that way, only fakes do (Chinese, Japanese and Korean do mix). */
  var MIXED_RE = null;
  /**
   * The signs a name may have: letters of the alphabets people write in, digits, single spaces, plain punctuation, emoji. Not: rare
   * alphabets that copy Latin letters, letters in boxes and circles, blank letters, check marks (they look like the badge).
   */
  var NAME_RE = null, STACKED_RE = null;
  try {
    var CJK = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}';
    MIXED_RE = new RegExp('\\p{Script=Latin}\\p{M}*(?![\\p{Script=Latin}\\p{Script=Common}\\p{Script=Inherited}' + CJK + '])\\p{L}|' +
      '(?![\\p{Script=Latin}\\p{Script=Common}\\p{Script=Inherited}' + CJK + '])\\p{L}\\p{M}*\\p{Script=Latin}', 'u');
    NAME_RE = new RegExp('^(?:(?![\\u115F\\u1160\\u3164\\uFFA0\\u01C0-\\u01C3\\u2611\\u2705\\u2714\\u2B55\\u24C2\\u{1F100}-\\u{1F2FF}])(?:' +
      '[ -~\\u00A1-\\u00AC\\u00AE-\\u024F\\u1E00-\\u1EFF\\uFE0F\\u2013\\u2014\\u2018-\\u201E\\u2022\\u2026\\u20AC\\u2122\\u3001-\\u3003\\u3005-\\u3011\\u301C\\u30FB\\u30FC\\uFF01-\\uFF60]|\\p{M}|' +
      '(?=[\\p{L}\\p{N}\\p{P}])[\\p{Script=Cyrillic}\\p{Script=Greek}\\p{Script=Armenian}\\p{Script=Georgian}\\p{Script=Hebrew}\\p{Script=Arabic}\\p{Script=Devanagari}' +
      '\\p{Script=Bengali}\\p{Script=Tamil}\\p{Script=Telugu}\\p{Script=Thai}' + CJK + ']|\\p{Extended_Pictographic}|[\\u{1F3FB}-\\u{1F3FF}]))+$', 'u');
    STACKED_RE = new RegExp('\\p{M}{4}', 'u');
  } catch (e) { /* an old browser: the list maker checks it */ }
  function mixedAlphabets(v) { return !!MIXED_RE && MIXED_RE.test(String(v)); }
  function oddSigns(v) { return !!NAME_RE && (!NAME_RE.test(String(v)) || STACKED_RE.test(String(v))); }

  /**
   * Field names that the signing tool and the game's helper (Windows PowerShell) can't read: "a" beside "A", an empty name, its own
   * reserved words, endless nesting. One of them anywhere, also in a field nobody uses, and the whole list would be unreadable for everybody.
   */
  function unreadable(v, depth) {
    if (typeof v === 'number') return isFinite(v) ? '' : 'a number that is too big';
    if (!v || typeof v !== 'object') return '';
    if ((depth || 0) > 8) return 'lists in lists in lists';
    var seen = Object.create(null), names = Object.keys(v);
    for (var i = 0; i < names.length; i++) {
      if (!Array.isArray(v)) {
        var low = names[i].toLowerCase();
        if (!names[i] || /^(ps(object|base|adapted|extended|typenames)|__.*)$/.test(low)) return 'a field with the name "' + names[i].slice(0, 30) + '"';
        if (seen[low]) return 'the field "' + names[i].slice(0, 30) + '" twice, in big and small letters';
        seen[low] = true;
      }
      var in1 = unreadable(v[names[i]], (depth || 0) + 1);
      if (in1) return in1;
    }
    return '';
  }

  function isReservedId(id) { return RESERVED_IDS.indexOf(id) !== -1 || /^rykers[-_]/.test(id); }

  /** Line numbers (from 1) of description lines with an odd number of || spoiler marks. */
  function unclosedSpoilerLines(text) {
    var bad = [];
    if (!isStr(text)) return bad;
    text.split('\n').forEach(function (line, i) {
      if ((line.split('||').length - 1) % 2 === 1) bad.push(i + 1);
    });
    return bad;
  }

  function cleanLine(v, max) {
    if (!isStr(v)) return null;
    var s = v.replace(CTRL_RE, '').replace(/[\r\n\t]+/g, ' ').trim();
    if (!s || s.length > max) return null;
    return s;
  }

  function cleanText(v, max) {
    if (!isStr(v)) return null;
    var s = v.replace(/\r\n?/g, '\n').replace(CTRL_RE, '').replace(/\t/g, '  ').trim();
    if (s.length > max) return null;
    return s;
  }

  function isRealDate(s) {
    var m = isStr(s) && DATE_RE.exec(s);
    if (!m) return false;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (y < 2020 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return false;
    var dt = new Date(Date.UTC(y, mo - 1, d));
    return dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
  }

  /** Parses a GitHub repo link. Only https://github.com/owner/repo (no deeper path, no query). */
  function parseGithubRepo(url) {
    if (!isStr(url) || url.length > 200) return null;
    var m = /^https:\/\/github\.com\/([^\/?#\s]+)\/([^\/?#\s]+?)\/?$/.exec(url.trim());
    if (!m) return null;
    var owner = m[1], repo = m[2];
    if (!isGithubName(owner)) return null;
    if (!GH_REPO_RE.test(repo) || repo === '.' || repo === '..' || /\.git$/i.test(repo)) return null;
    return { owner: owner, repo: repo, url: 'https://github.com/' + owner + '/' + repo };
  }

  /** Parses a GitHub user/org link: https://github.com/name */
  function parseGithubUser(url) {
    if (!isStr(url) || url.length > 80) return null;
    var m = /^https:\/\/github\.com\/([^\/?#\s]+)\/?$/.exec(url.trim());
    if (!m || !isGithubName(m[1])) return null;
    return { owner: m[1], url: 'https://github.com/' + m[1] };
  }

  /**
   * Picture links: either the site's own images/ folder, or a raw GitHub link
   * into the addon's OWN repo, PINNED to the entry's release tag or to a 40-character commit:
   * https://raw.githubusercontent.com/owner/repo/<tag or commit>/path.png
   * (a branch like "main" is refused: the picture could change later without a new pull request).
   * Returns the cleaned link or null.
   */
  function checkImage(url, repoInfo, tag) {
    if (!isStr(url) || url.length > 300) return null;
    var s = url.trim();
    if (LOCAL_IMG_RE.test(s)) return s;
    var prefix = 'https://raw.githubusercontent.com/';
    if (s.indexOf(prefix) !== 0 || !repoInfo) return null;
    var parts = s.slice(prefix.length).split('/');
    // owner / repo / ref / ...path / file.ext
    if (parts.length < 4 || parts.length > 12) return null;
    if (parts[0].toLowerCase() !== repoInfo.owner.toLowerCase()) return null;
    if (parts[1].toLowerCase() !== repoInfo.repo.toLowerCase()) return null;
    if (!COMMIT_RE.test(parts[2]) && !(isStr(tag) && parts[2] === tag)) return null;
    for (var i = 2; i < parts.length; i++) {
      if (!REMOTE_IMG_PATH_RE.test(parts[i]) || parts[i] === '..' || parts[i] === '.') return null;
    }
    if (!REMOTE_IMG_EXT_RE.test(parts[parts.length - 1])) return null;
    return s;
  }

  function compareVersions(a, b) {
    var pa = String(a).split('.'), pb = String(b).split('.');
    for (var i = 0; i < 3; i++) {
      var x = +(pa[i] || 0), y = +(pb[i] || 0);
      if (x !== y) return x < y ? -1 : 1;
    }
    return 0;
  }

  /**
   * Checks one entry. Returns { ok, errors: [{field, message}], warnings: [...], value }.
   * ok is false when a required field is missing or wrong; bad optional fields are dropped
   * with a warning (strict mode turns those into errors too, for the submit form and the tool).
   */
  function checkEntry(e, opts) {
    var strict = !!(opts && opts.strict);
    var errors = [];
    var warnings = [];
    var out = {};
    function err(field, message) { errors.push({ field: field, message: message }); }
    function warn(field, message) { (strict ? errors : warnings).push({ field: field, message: message }); }
    // A hint that is never an error, not even in strict mode.
    function hint(field, message) { warnings.push({ field: field, message: message }); }

    if (!e || typeof e !== 'object' || Array.isArray(e)) {
      return { ok: false, errors: [{ field: '', message: 'Entry is not an object.' }], warnings: [], value: null };
    }

    if (strict) {
      var odd = unreadable(e);
      if (odd) err('', 'The entry has ' + odd + ': the game could not read the list. Take it out.');
      Object.keys(e).forEach(function (k) {
        var real = ENTRY_KEYS.filter(function (x) { return x !== k && x.toLowerCase() === k.toLowerCase(); })[0];
        if (real) err(real, 'Write the field "' + k.slice(0, 30) + '" exactly like this: "' + real + '".');
      });
    }

    // Official and coming soon first: a "soon" entry has other required fields.
    var owner = parseGithubRepo(e.repo);
    var ours = !!owner && owner.owner === OFFICIAL_OWNER && owner.url === e.repo;
    if (e.official !== undefined && typeof e.official !== 'boolean') warn('official', 'Official must be true or false.');
    else if (e.official === true && !ours) {
      warn('official', '"official" is only for addons by the maker of Rykers Mod (a repo at https://github.com/' + OFFICIAL_OWNER + '/...). ' +
        'This entry\'s repo is somebody else\'s, so take the "official" line out.');
    }
    out.official = e.official === true && ours;
    var soon = e.soon === true && out.official;
    if (e.soon !== undefined && typeof e.soon !== 'boolean') err('soon', 'Soon must be true or false.');
    else if (e.soon === true && !out.official) err('soon', '"soon" (coming soon) is only for official addons by the maker of Rykers Mod. List your addon when its release is out.');
    out.soon = soon;

    // Required
    if (isStr(e.id) && ID_RE.test(e.id)) out.id = e.id;
    else err('id', 'Id must be 1 to 32 characters: a-z, 0-9, - and _, starting with a letter or digit.');
    if (strict && out.id && isReservedId(out.id)) err('id', 'The id "' + out.id + '" is kept for the mod itself (also every id that starts with "rykers-" or "rykers_"): the game refuses such an addon. Pick another one.');

    // Strict (the catalogue repo's check): the text must already be clean, because the companion and the tab take it as it is.
    function exact(k, v) { if (strict && v && v !== e[k]) err(k, 'The ' + k + ' has hidden characters, line breaks or spaces at the ends. Remove them.'); }
    out.title = cleanLine(e.title, LIMITS.title);
    if (!out.title) err('title', 'Name is required (at most ' + LIMITS.title + ' characters).');
    exact('title', out.title);

    out.author = cleanLine(e.author, LIMITS.author);
    if (!out.author) err('author', 'Author is required (at most ' + LIMITS.author + ' characters).');
    exact('author', out.author);

    if (isStr(e.type) && Object.prototype.hasOwnProperty.call(CATEGORIES, e.type)) out.type = e.type;
    else err('type', 'Category ("type") must be one of: ' + Object.keys(CATEGORIES).join(', ') + '.');

    if (typeof e.code === 'boolean') out.code = e.code;
    else if (soon && e.code === undefined) out.code = false;
    else err('code', 'Code must be true (the addon has .luau scripts) or false (data only).');

    out.summary = cleanLine(e.summary, LIMITS.summary);
    if (!out.summary) err('summary', 'Short line is required (at most ' + LIMITS.summary + ' characters).');
    exact('summary', out.summary);

    // Strict: nobody else may look like the mod's maker or call their addon official. (Pictures can't be read by a program:
    // a badge drawn into a cover is on the list keepers' check list.)
    if (strict) {
      [['title', out.title], ['author', out.author]].forEach(function (f) {
        if (f[1] && (oddSigns(f[1]) || /  /.test(f[1]))) err(f[0], 'The ' + f[0] + ' has signs that aren\'t normal letters (boxed or rare look-alike letters, check marks, blank letters, two spaces in a row). Type it again with normal letters.');
        else if (f[1] && mixedAlphabets(f[1])) err(f[0], 'The ' + f[0] + ' mixes letters of two alphabets in one word (look-alike letters). Type it again with normal letters.');
      });
      if (!ours) {
        var link = parseGithubUser(e.authorUrl);
        if (link && link.owner.toLowerCase() === OFFICIAL_OWNER) err('authorUrl', 'The author link is the page of the maker of Rykers Mod. Use your own GitHub page.');
        if (out.summary && (oddSigns(out.summary) || mixedAlphabets(out.summary) || / {3}/.test(out.summary))) err('summary', 'The short line has signs that aren\'t normal letters (boxed or look-alike letters, check marks, many spaces in a row). Type it again with normal letters.');
        if ((out.title && claimsMaker(out.title)) || (out.summary && /byryker|rykersmodteam/.test(skeleton(out.summary)))) err('title', 'The name and short line may not say the addon is by Ryker ("for Rykers Mod" is fine): this repo is somebody else\'s.');
        // A person reads these: honest texts can have the words too.
        var words = [['summary', out.summary], ['description', e.description]].concat((Array.isArray(e.changelog) ? e.changelog : []).map(function (c) {
          return ['changelog', c && Array.isArray(c.notes) ? c.notes.filter(isStr).join('\n') : ''];
        }));
        words.forEach(function (w) {
          if (isStr(w[1]) && (saysOfficial(w[1]) || claimsMaker(w[1]))) hint(w[0], 'The ' + w[0] + ' says "official" or "Ryker". List keepers: read it and look if it pretends to be ours.');
        });
        if (out.author && soundsLikeTeam(out.author)) err('author', 'The author sounds like the team behind Rykers Mod. Use your GitHub name or another name.');
        if (out.author && looksLikeMaker(out.author)) err('author', 'The author looks like the maker of Rykers Mod ("Ryker"). Use your GitHub name or another name. If it really is your name, open an issue first.');
        if ([out.title, out.author, out.id, e.license].concat(Array.isArray(e.tags) ? e.tags : [], Array.isArray(e.needsGames) ? e.needsGames : []).some(function (x) { return isStr(x) && saysOfficial(x); })) {
          err('title', 'The name, author, id, license and tags may not say "official": only addons by the maker of Rykers Mod are.');
        }
        if (out.id && looksLikeMaker(out.id) && !isReservedId(out.id)) err('id', 'The id may not have the name of the maker of Rykers Mod in it. Pick another one.');
      }
    }

    var repo = parseGithubRepo(e.repo);
    if (repo && repo.url === e.repo) { out.repo = repo.url; out._repo = repo; }
    else err('repo', 'GitHub link must look like https://github.com/owner/repo (nothing after the repo name).');

    if (soon) {
      SOON_NEVER.forEach(function (k) {
        if (e[k] !== undefined) warn(k, 'A "soon" entry has no release and no date yet: take "' + k + '" out (or take "soon" out when the addon is released).');
      });
      if (e.api !== undefined || e.worksWith !== undefined) warn('api', 'A "soon" entry needs no "api" and no "worksWith" yet: take them out.');
      if (strict && [e.title, e.summary, e.description].some(function (x) { return isStr(x) && DATE_WORDS_RE.test(x); })) {
        err('description', 'A "soon" entry gives no date, also not in its texts. Take the date out.');
      }
      e = Object.assign({}, e);
      SOON_NEVER.concat('api', 'worksWith').forEach(function (k) { delete e[k]; });
    } else {
      if (isGitTag(e.tag)) out.tag = e.tag;
      else err('tag', 'Release tag must be 1 to 64 characters: letters, digits, . _ and - (for example v1.2.0), with no ".." and not ending in "." or ".lock".');

      if (isStr(e.asset) && ASSET_RE.test(e.asset) && e.asset.indexOf('..') === -1) out.asset = e.asset;
      else err('asset', 'Release file must be the name of the .zip attached to the release: letters, digits, . _ and - only.');

      if (typeof e.size === 'number' && e.size % 1 === 0 && e.size >= 1 && e.size <= LIMITS.size) out.size = e.size;
      else err('size', 'Size must be the exact size of the zip in bytes (a whole number, at most 4 MiB = 4194304).');

      if (isStr(e.sha256) && SHA_RE.test(e.sha256)) out.sha256 = e.sha256;
      else err('sha256', 'Fingerprint must be the SHA-256 of the release file: exactly 64 characters 0-9 and a-f.');

      if (typeof e.api === 'number' && e.api % 1 === 0 && e.api >= 0 && e.api <= 99) out.api = e.api;
      else err('api', 'API version must be a whole number from 0 to 99.');

      if (isStr(e.worksWith) && MODVER_RE.test(e.worksWith)) out.worksWith = e.worksWith;
      else err('worksWith', 'Rykers Mod version must look like 0.10 or 0.10.0.');

      // The companion refuses an entry without it, and the zip's addon.txt must say the same version.
      if (isStr(e.version) && SEMVER_RE.test(e.version)) out.version = e.version;
      else err('version', 'Version is required and must look like 1.2.0 (the same as in addon.txt).');
    }

    // Optional
    if (e.pictureSha256 !== undefined) {
      if (isStr(e.pictureSha256) && SHA_RE.test(e.pictureSha256)) out.pictureSha256 = e.pictureSha256;
      else warn('pictureSha256', 'Picture fingerprint must be 64 characters 0-9 and a-f.');
    }
    if (e.description !== undefined) {
      var d = cleanText(e.description, LIMITS.description);
      if (d !== null) {
        out.description = d;
        var open = unclosedSpoilerLines(d);
        if (open.length) warn('description', 'Spoiler marks || are not closed on line ' + open.slice(0, 5).join(', ') +
          ' of the description. Start and end each spoiler on the same line, like ||this||. (The site hides everything after an unclosed mark.)');
      }
      else warn('description', 'Description must be text of at most ' + LIMITS.description + ' characters.');
    }
    if (e.license !== undefined) {
      var lic = cleanLine(e.license, 40);
      if (lic && LICENSE_RE.test(lic)) out.license = lic;
      else warn('license', 'License must be a short name like MIT or CC-BY-4.0.');
    }
    if (e.authorUrl !== undefined) {
      var u = parseGithubUser(e.authorUrl);
      if (u) out.authorUrl = u.url;
      else warn('authorUrl', 'Author link must look like https://github.com/name.');
    }
    if (e.spoilers !== undefined) {
      if (typeof e.spoilers === 'boolean') out.spoilers = e.spoilers;
      else warn('spoilers', 'Spoilers must be true or false.');
    }
    out.spoilers = !!out.spoilers;

    if (e.featured !== undefined && typeof e.featured !== 'boolean') warn('featured', 'Featured must be true or false.');
    out.featured = e.featured === true;

    // live: true = a REAL addon that can be downloaded, even in a test catalogue ("test": true). In a test catalogue an
    // entry without it is not offered for download (the made-up examples were such entries until catalogue number 5).
    // In a real catalogue (test: false) every entry is real and this changes nothing.
    if (e.live !== undefined && typeof e.live !== 'boolean') warn('live', 'Live must be true or false.');
    out.live = e.live === true;

    if (e.stars !== undefined) {
      if (typeof e.stars === 'number' && e.stars % 1 === 0 && e.stars >= 0 && e.stars < 1e7) out.stars = e.stars;
      else warn('stars', 'Stars must be a whole number.');
    }
    out.stars = out.stars || 0;

    ['created', 'updated'].forEach(function (k) {
      if (e[k] === undefined) return;
      if (isRealDate(e[k])) out[k] = e[k];
      else warn(k, 'Date must look like 2026-12-15.');
    });
    if (!out.updated && out.created) out.updated = out.created;
    if (!out.created && out.updated) out.created = out.updated;

    out.tags = [];
    if (e.tags !== undefined) {
      if (!Array.isArray(e.tags)) warn('tags', 'Tags must be a list.');
      else {
        e.tags.forEach(function (t) {
          var tt = isStr(t) ? t.trim().toLowerCase() : '';
          if (!TAG_WORD_RE.test(tt)) warn('tags', 'Tag "' + String(t).slice(0, 30) + '" must be 1 to 24 of a-z, 0-9 and -.');
          else if (out.tags.indexOf(tt) === -1) out.tags.push(tt);
        });
        if (out.tags.length > LIMITS.tags) { warn('tags', 'At most ' + LIMITS.tags + ' tags.'); out.tags.length = LIMITS.tags; }
      }
    }

    out.needsGames = [];
    if (e.needsGames !== undefined) {
      if (!Array.isArray(e.needsGames)) warn('needsGames', 'Needed games must be a list of game ids like hl2.');
      else {
        e.needsGames.forEach(function (g) {
          if (!isStr(g) || !GAME_RE.test(g)) warn('needsGames', 'Game id "' + String(g).slice(0, 30) + '" must be 1 to 24 of a-z, 0-9 and -.');
          else if (out.needsGames.indexOf(g) === -1) out.needsGames.push(g);
        });
        if (out.needsGames.length > LIMITS.needsGames) { warn('needsGames', 'At most ' + LIMITS.needsGames + ' games.'); out.needsGames.length = LIMITS.needsGames; }
      }
    }

    out.requires = [];
    if (e.requires !== undefined) {
      if (!Array.isArray(e.requires)) warn('requires', 'Requirements must be a list of addon ids.');
      else {
        e.requires.forEach(function (r) {
          if (!isStr(r) || !ID_RE.test(r)) warn('requires', 'Requirement "' + String(r).slice(0, 40) + '" is not a valid addon id.');
          else if (r === out.id) warn('requires', 'An addon cannot need itself.');
          else if (out.requires.indexOf(r) === -1) out.requires.push(r);
        });
        if (out.requires.length > LIMITS.requires) { warn('requires', 'At most ' + LIMITS.requires + ' requirements.'); out.requires.length = LIMITS.requires; }
      }
    }

    out.images = [];
    if (e.images !== undefined) {
      if (!Array.isArray(e.images)) warn('images', 'Pictures must be a list of links.');
      else {
        e.images.forEach(function (img) {
          var ok = checkImage(img, repo, out.tag);
          if (ok) { if (out.images.indexOf(ok) === -1) out.images.push(ok); }
          else warn('images', 'Picture link not allowed: "' + String(img).slice(0, 80) + '". Use https://raw.githubusercontent.com/ links into this addon\'s own repo at its release tag (owner/repo/' + (out.tag || 'v1.0.0') + '/...) or at a full commit id.');
        });
        if (out.images.length > LIMITS.images) { warn('images', 'At most ' + LIMITS.images + ' pictures.'); out.images.length = LIMITS.images; }
      }
    }

    out.changelog = [];
    if (e.changelog !== undefined) {
      if (!Array.isArray(e.changelog)) warn('changelog', 'Changelog must be a list.');
      else {
        e.changelog.slice(0, LIMITS.changelog).forEach(function (c) {
          if (!c || typeof c !== 'object') { warn('changelog', 'Changelog item is not an object.'); return; }
          var item = {};
          if (isStr(c.version) && SEMVER_RE.test(c.version)) item.version = c.version;
          else { warn('changelog', 'Changelog version must look like 1.2.0.'); return; }
          if (c.date !== undefined) {
            if (isRealDate(c.date)) item.date = c.date;
            else warn('changelog', 'Changelog date must look like 2026-12-15.');
          }
          item.notes = [];
          if (c.notes !== undefined && !Array.isArray(c.notes)) warn('changelog', 'Changelog notes for ' + item.version + ' must be a list of lines.');
          if (Array.isArray(c.notes)) {
            c.notes.slice(0, LIMITS.notes).forEach(function (n) {
              var nn = cleanLine(n, LIMITS.note);
              if (nn) item.notes.push(nn);
              else warn('changelog', 'Changelog note must be text of at most ' + LIMITS.note + ' characters.');
            });
          }
          out.changelog.push(item);
        });
        if (e.changelog.length > LIMITS.changelog) warn('changelog', 'At most ' + LIMITS.changelog + ' changelog items.');
      }
    }

    Object.keys(e).forEach(function (k) {
      if (ENTRY_KEYS.indexOf(k) === -1) hint(k, 'Unknown field "' + k.slice(0, 30) + '" is ignored.');
    });

    // Version, tag and newest changelog item should agree.
    if (out.version && out.tag && out.tag.indexOf(out.version) === -1) {
      hint('version', 'Release tag "' + out.tag + '" does not contain the version ' + out.version + '. Usually the tag is v' + out.version + '.');
    }
    if (out.version && out.changelog.length && out.changelog[0].version !== out.version) {
      warn('changelog', 'The newest changelog item (' + out.changelog[0].version + ') is not the version ' + out.version + '. Put the newest version first.');
    }

    return { ok: errors.length === 0, errors: errors, warnings: warnings, value: errors.length ? null : out };
  }

  /**
   * Checks a whole list file. Returns { addons: [clean entries], rejected: [{index, id, errors}], warnings }.
   * Duplicate ids: the first one wins.
   */
  function checkList(data, opts) {
    var list = data && Array.isArray(data.addons) ? data.addons : (Array.isArray(data) ? data : null);
    var result = { addons: [], rejected: [], warnings: [] };
    if (!list) {
      result.rejected.push({ index: -1, id: '', errors: [{ field: '', message: 'The file has no "addons" list.' }] });
      return result;
    }
    var seen = Object.create(null);
    if (list.length > LIMITS.entries) result.warnings.push({ index: -1, id: '', field: 'addons', message: 'Only the first ' + LIMITS.entries + ' entries are read.' });
    list.slice(0, LIMITS.entries).forEach(function (raw, i) {
      var r = checkEntry(raw, opts);
      var id = raw && isStr(raw.id) ? raw.id.slice(0, 40) : '';
      if (r.ok && seen[r.value.id]) {
        r.ok = false;
        r.errors.push({ field: 'id', message: 'Id "' + r.value.id + '" is used twice.' });
      }
      if (!r.ok) { result.rejected.push({ index: i, id: id, errors: r.errors }); return; }
      seen[r.value.id] = true;
      r.warnings.forEach(function (w) { result.warnings.push({ index: i, id: id, field: w.field, message: w.message }); });
      result.addons.push(r.value);
    });
    return result;
  }

  /**
   * What somebody who is not the mod's maker may not do to the maker's own entries (official, coming soon, or of their repos), compared with the list as it is now.
   * before, after: the raw "addons" lists. Returns plain messages (empty: fine). Used by build-catalogue.js --base --sender.
   */
  function strangerChanges(before, after) {
    var said = [];
    var old = Object.create(null), now = Object.create(null);
    function marked(e) {
      return !!e && typeof e === 'object' && (e.official !== undefined || e.soon !== undefined ||
        (isStr(e.repo) && e.repo.toLowerCase().indexOf('https://github.com/' + OFFICIAL_OWNER + '/') === 0));
    }
    function idOf(e) { return e && typeof e === 'object' && isStr(e.id) ? e.id.slice(0, 40) : ''; }
    (Array.isArray(before) ? before : []).forEach(function (e) { if (marked(e)) old[idOf(e)] = JSON.stringify(e); });
    (Array.isArray(after) ? after : []).forEach(function (e, i) {
      var id = idOf(e);
      if (marked(e) && !(old[id] !== undefined && old[id] === JSON.stringify(e))) {
        said.push((ID_RE.test(id) ? id : '#' + i) + ': only the maker of Rykers Mod can mark an addon "official" or "soon", or add or change an entry of their own. ' +
          'Take the "official" and "soon" lines out of your entry, use your own repo, and leave the maker\'s entries as they are.');
      }
      if (marked(e)) now[id] = true;
    });
    Object.keys(old).forEach(function (id) {
      if (!now[id] && !said.some(function (m) { return m.indexOf(id + ':') === 0; })) said.push(id + ': this is an entry of the maker of Rykers Mod: only the maker of Rykers Mod can take it off or change it. Put it back as it was.');
    });
    return said;
  }

  /**
   * The rest of what a pull request from somebody else may not do: change anything beside "addons", set what only the list keepers set,
   * or give an addon the name of an official one. before, after: the raw lists. Returns { errors, look } (look: for a person to decide).
   */
  function strangerList(before, after, sender) {
    var errors = [], look = [], old = Object.create(null), names = Object.create(null);
    if (!after || typeof after !== 'object' || !Array.isArray(after.addons)) return { errors: errors, look: look };
    Object.keys(Object.assign({}, before, after)).forEach(function (k) {
      if (k !== 'addons' && JSON.stringify(before[k]) !== JSON.stringify(after[k])) errors.push('top [' + k.slice(0, 30) + ']: only the list keepers change this. Put it back as it was: a pull request only adds or changes your own entry in "addons".');
    });
    function idOf(e) { return e && typeof e === 'object' && isStr(e.id) ? e.id.slice(0, 40) : ''; }
    function ownerOf(e) { var r = e && parseGithubRepo(e.repo); return r ? r.owner : '?'; }
    function plain(t) { return skeleton(t).replace(/^(the|my|new|real|best)/, '').replace(/(addon|pack|mod|hd|new|the|v|x)+$/, ''); }
    before.addons.forEach(function (e) {
      old[idOf(e)] = e;
      if (e && e.official === true && isStr(e.title) && plain(e.title).length > 2) names[plain(e.title)] = e.title;
    });
    var now = Object.create(null);
    after.addons.forEach(function (e) {
      var id = idOf(e), was = old[id], show = ID_RE.test(id) ? id : 'an entry without a good id';
      now[id] = true;
      if (!e || typeof e !== 'object' || (was && JSON.stringify(was) === JSON.stringify(e))) return;
      ['featured', 'stars', 'live'].forEach(function (k) {
        if (e[k] !== undefined && !(was && was[k] === e[k])) errors.push(show + ': "' + k + '" is for the list keepers to set. Take it out of your entry.');
      });
      if (e.official !== true && isStr(e.title) && names[plain(e.title)]) errors.push(show + ': the name is (almost) the same as the official addon "' + names[plain(e.title)] + '". Pick another one.');
      if (Array.isArray(e.images) && e.images.some(function (x) { return !/^https:/.test(String(x)); })) errors.push(show + ': pictures that start with "images/" are the website\'s own (also the ones of the official addons). Use pictures from your own repo.');
      var soonest = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10); // two days: it is tomorrow already somewhere
      ['created', 'updated'].forEach(function (k) { if (isStr(e[k]) && e[k] > soonest) errors.push(show + ': "' + k + '" is a day in the future.'); });
      if (ownerOf(e).toLowerCase() !== String(sender).toLowerCase()) look.push(show + ': the repo belongs to ' + ownerOf(e) + ', but ' + String(sender).slice(0, 40) + ' sent it in. Is it their own work?');
      if (!was && Array.isArray(before.revoked) && before.revoked.some(function (x) { return x && x.id === id; })) look.push(show + ': an addon with this id was taken off the Workshop before.');
      if (was && ownerOf(was).toLowerCase() !== String(sender).toLowerCase()) look.push(show + ': this entry belongs to ' + ownerOf(was) + ', but ' + String(sender).slice(0, 40) + ' changes it. Is that right?');
    });
    Object.keys(old).forEach(function (id) {
      if (id && !now[id] && ownerOf(old[id]).toLowerCase() !== String(sender).toLowerCase()) look.push(id + ': this entry belongs to ' + ownerOf(old[id]) + ', but ' + String(sender).slice(0, 40) + ' takes it off. Is that right?');
    });
    return { errors: errors, look: look };
  }

  /** Link to the release page on GitHub (shown on the site). */
  function releaseUrl(a) { return a.repo + '/releases/tag/' + encodeURIComponent(a.tag); }

  /** The ONLY address the companion downloads an addon from. Built from repo, tag and asset; never read from the list. */
  function downloadUrl(a) { return a.repo + '/releases/download/' + encodeURIComponent(a.tag) + '/' + encodeURIComponent(a.asset); }

  function gameName(id) { return Object.prototype.hasOwnProperty.call(GAMES, id) ? GAMES[id] : id; }

  function checkRevoked(list, problems) {
    var out = [];
    if (list === undefined) return out;
    if (!Array.isArray(list)) { problems.push({ field: 'revoked', message: '"revoked" must be a list.' }); return out; }
    list.slice(0, LIMITS.entries).forEach(function (r, i) {
      var where = 'revoked #' + i + ': ';
      if (!r || typeof r !== 'object' || Array.isArray(r)) { problems.push({ field: 'revoked', message: where + 'not an object.' }); return; }
      var item = {};
      if (isStr(r.id) && ID_RE.test(r.id)) item.id = r.id; else { problems.push({ field: 'revoked', message: where + 'bad id.' }); return; }
      if (r.sha256 !== undefined) {
        if (isStr(r.sha256) && SHA_RE.test(r.sha256)) item.sha256 = r.sha256;
        else { problems.push({ field: 'revoked', message: where + 'sha256 must be 64 of 0-9 a-f.' }); return; }
      }
      if (isRealDate(r.date)) item.date = r.date; else { problems.push({ field: 'revoked', message: where + 'date must look like 2026-12-17.' }); return; }
      item.reason = cleanLine(r.reason, LIMITS.reason);
      if (!item.reason) { problems.push({ field: 'revoked', message: where + 'reason is needed (at most ' + LIMITS.reason + ' characters).' }); return; }
      out.push(item);
    });
    return out;
  }

  /**
   * Checks a whole catalogue file (format 1): the top-level fields, every entry and the revoked list.
   * Returns { ok, problems: [{field, message}], header: {serial, generated, test, expires, note},
   *           addons, rejected, warnings, revoked }.
   * ok is false when the top level is wrong (wrong name, unknown format, missing serial...). The site then shows
   * an error instead of a list; entries that fail are only hidden (rejected).
   */
  function checkCatalogue(data, opts) {
    var problems = [];
    var header = {};
    var bad = function (field, message) { problems.push({ field: field, message: message }); };
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      bad('', 'The catalogue is not a JSON object.');
      return { ok: false, problems: problems, header: header, addons: [], rejected: [], warnings: [], revoked: [] };
    }
    if (opts && opts.strict) {
      var odd = unreadable(Object.assign({}, data, { addons: [] })); // the entries are looked at one by one
      if (odd) bad('', 'The list has ' + odd + ': the game could not read it.');
    }
    if (data.catalogue !== CATALOGUE_NAME) bad('catalogue', '"catalogue" must be "' + CATALOGUE_NAME + '".');
    if (data.format !== FORMAT) bad('format', 'Unknown format ' + String(data.format).slice(0, 10) + ' (this reader knows ' + FORMAT + ').');
    if (typeof data.serial === 'number' && data.serial % 1 === 0 && data.serial >= 1 && data.serial <= 2147483647) header.serial = data.serial;
    else bad('serial', '"serial" must be a whole number from 1 up.');
    var tm = isStr(data.generated) && TIME_RE.exec(data.generated);
    if (tm && isRealDate(tm[1])) header.generated = data.generated;
    else bad('generated', '"generated" must look like 2026-12-17T12:00:00Z.');
    if (typeof data.test === 'boolean') header.test = data.test;
    else bad('test', '"test" must be true or false.');
    if (data.expires !== undefined) {
      if (isRealDate(data.expires)) header.expires = data.expires; else bad('expires', '"expires" must look like 2027-01-31.');
    }
    if (data.note !== undefined) {
      var n = cleanLine(data.note, 300);
      if (n) header.note = n; else bad('note', '"note" must be one line of at most 300 characters.');
    }
    if (!Array.isArray(data.addons)) bad('addons', 'The catalogue has no "addons" list.');
    var res = Array.isArray(data.addons) ? checkList(data.addons, opts) : { addons: [], rejected: [], warnings: [] };
    var revoked = checkRevoked(data.revoked, problems);
    revoked.forEach(function (r) {
      res.addons.forEach(function (a) {
        if (a.id !== r.id) return;
        if (!r.sha256) bad('revoked', 'Addon "' + r.id + '" is in "addons" and fully revoked at the same time.');
        else if (r.sha256 === a.sha256) bad('revoked', 'Addon "' + r.id + '": the listed file is the revoked file.');
      });
    });
    Object.keys(data).forEach(function (k) {
      if (TOP_KEYS.indexOf(k) === -1) res.warnings.push({ index: -1, id: '', field: k, message: 'Unknown top-level field "' + k.slice(0, 30) + '" is ignored.' });
    });
    return { ok: problems.length === 0, problems: problems, header: header, addons: res.addons, rejected: res.rejected,
      warnings: res.warnings, revoked: revoked };
  }

  var api = {
    CATALOGUE_NAME: CATALOGUE_NAME,
    FORMAT: FORMAT,
    CATEGORIES: CATEGORIES,
    CATEGORY_ONE: CATEGORY_ONE,
    GAMES: GAMES,
    ENTRY_KEYS: ENTRY_KEYS,
    OFFICIAL_OWNER: OFFICIAL_OWNER,
    SOON_NEVER: SOON_NEVER,
    skeleton: skeleton,
    looksLikeMaker: looksLikeMaker,
    saysOfficial: saysOfficial,
    mixedAlphabets: mixedAlphabets,
    isReservedId: isReservedId,
    strangerChanges: strangerChanges,
    strangerList: strangerList,
    claimsMaker: claimsMaker,
    oddSigns: oddSigns,
    unreadable: unreadable,
    CTRL_RE: CTRL_RE,
    LIMITS: LIMITS,
    ID_RE: ID_RE,
    SHA_RE: SHA_RE,
    GIT_TAG_RE: GIT_TAG_RE,
    SEMVER_RE: SEMVER_RE,
    MODVER_RE: MODVER_RE,
    TAG_WORD_RE: TAG_WORD_RE,
    isGitTag: isGitTag,
    unclosedSpoilerLines: unclosedSpoilerLines,
    parseGithubRepo: parseGithubRepo,
    parseGithubUser: parseGithubUser,
    checkImage: checkImage,
    compareVersions: compareVersions,
    checkEntry: checkEntry,
    checkList: checkList,
    checkCatalogue: checkCatalogue,
    releaseUrl: releaseUrl,
    downloadUrl: downloadUrl,
    gameName: gameName
  };

  root.WorkshopValidate = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

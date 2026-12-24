#!/usr/bin/env node
/*
 * Rykers Mod Workshop: checks data/catalogue.json and writes data/catalogue.js from it.
 *
 *   node tools/build-catalogue.js           check, then write data/catalogue.js
 *   node tools/build-catalogue.js --check   check only (exit code 1 if anything is wrong): the catalogue repo's pull request check
 *   node tools/build-catalogue.js --stamp   serial + 1 and generated = now, rewrite catalogue.json, then as above
 *   node tools/build-catalogue.js --put <entry.json> --stamp
 *                                           puts one entry in first (in place of the one with that id); a bad one changes nothing
 *   ... --put <entry.json> --picture <png> --stamp
 *                                           the same, and copies the picture (PNG, at most 256 KB) to pics/<id>.png and notes its fingerprint
 *   node tools/build-catalogue.js --check --base <the list as it is now> --sender <GitHub name>
 *                                           for a pull request: somebody who is not the mod's maker may not set "official" or
 *                                           "soon", nor touch the maker's own entries or anything beside "addons"; also names what a
 *                                           person has to look at
 *   (any of them: --dir <site folder> to work on another copy, used by the tests)
 *
 * Uses the same checks as the website (js/validate.js), in strict mode: any wrong field is an error.
 * After --stamp (or any edit) sign it again: tools/sign-catalogue.ps1. This tool says whether
 * data/catalogue.json.sig still fits, using the public key in data/workshop-key.txt.
 * data/catalogue.js is only for opening the site from disk (file://). Nothing is downloaded or sent anywhere.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const args = process.argv.slice(2);
const dirArg = args.indexOf('--dir');
const siteDir = dirArg !== -1 ? path.resolve(args[dirArg + 1]) : path.resolve(__dirname, '..');
const V = require(path.join(__dirname, '..', 'js', 'validate.js'));
const jsonPath = path.join(siteDir, 'data', 'catalogue.json');
const sigPath = jsonPath + '.sig';
const wrapPath = path.join(siteDir, 'data', 'catalogue-signed.json');
const keyPath = path.join(siteDir, 'data', 'workshop-key.txt');
const jsPath = path.join(siteDir, 'data', 'catalogue.js');
const checkOnly = args.includes('--check');
const stamp = args.includes('--stamp');

function fail(msg) { console.error(msg); process.exit(1); }
function option(name) {
  const at = args.indexOf(name);
  if (at === -1) return null;
  if (!args[at + 1] || /^--/.test(args[at + 1])) fail(name + ' needs a value.');
  return args[at + 1];
}
const basePath = option('--base');
const sender = option('--sender');
if ((basePath === null) !== (sender === null)) fail('--base and --sender go together.');

let bytes;
try { if (fs.lstatSync(jsonPath).isSymbolicLink()) fail('data/catalogue.json is a link, not a file.'); } catch (e) { /* said below */ }
try { bytes = fs.readFileSync(jsonPath); } catch (e) { fail('Cannot read ' + jsonPath + ': ' + e.message); }
if (bytes.length > V.LIMITS.catalogue) fail('catalogue.json is ' + bytes.length + ' bytes; the companion reads at most ' + V.LIMITS.catalogue + '.');
if (bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) fail('catalogue.json starts with a BOM. Save it as UTF-8 without BOM.');
let text = bytes.toString('utf8');
if (text.indexOf('\r') !== -1) fail('catalogue.json has Windows line ends (CR LF). Use LF only: the signature covers the exact bytes.');

let data;
try { data = JSON.parse(text); } catch (e) { fail('data/catalogue.json is not valid JSON: ' + e.message); }
// The same field twice in one entry: only the last one counts, so a person reading the first one would be fooled.
function fields(v) { return !v || typeof v !== 'object' ? 0 : Object.keys(v).reduce((n, k) => n + fields(v[k]), Array.isArray(v) ? 0 : Object.keys(v).length); }
if ((text.match(/"(?:[^"\\]|\\.)*"(?:\s*:)?/g) || []).filter((x) => /:$/.test(x)).length !== fields(data)) fail('data/catalogue.json has the same field twice in one entry. Take one out.');
if (!data || typeof data !== 'object' || Array.isArray(data)) fail('data/catalogue.json is not a list.');

const put = option('--put'), picture = option('--picture');
if (picture !== null && put === null) fail('--picture goes with --put.');
let picBytes = null;
if (put !== null) {
  if (!stamp || checkOnly) fail('--put goes with --stamp.');
  let entry;
  try { entry = JSON.parse(fs.readFileSync(put, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { fail('Cannot read ' + put + ': ' + e.message); }
  if (!Array.isArray(data.addons)) fail('The list has no "addons".');
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) fail(put + ' is not one entry.');
  if (picture !== null) {
    try { picBytes = fs.readFileSync(picture); } catch (e) { fail('Cannot read ' + picture + ': ' + e.message); }
    if (picBytes.length > 262144 || picBytes.toString('latin1', 0, 8) !== '\x89PNG\r\n\x1a\n') fail('The picture must be a PNG of at most 256 KB.');
    entry.pictureSha256 = crypto.createHash('sha256').update(picBytes).digest('hex');
  }
  const at = data.addons.findIndex((a) => a && a.id === entry.id);
  const old = at === -1 ? null : data.addons[at], ownerOf = (a) => (V.parseGithubRepo(a.repo) || {}).owner;
  // The id is all that the game knows an addon by: whoever has the other one would be taken for having this one.
  if (old && ownerOf(old) !== ownerOf(entry)) fail('The id "' + entry.id + '" belongs to an addon of ' + ownerOf(old) + ' on this list. Nothing was changed. Pick another id.');
  if (!old && Array.isArray(data.revoked) && data.revoked.some((x) => x && x.id === entry.id)) console.warn('NOTE   ' + entry.id + ': an addon with this id was taken off the Workshop before.');
  if (old && old.version && entry.soon) console.warn('NOTE   ' + entry.id + ' is out already (' + old.version + '): with "soon" nobody can download it any more.');
  if (old && old.version && entry.version && V.compareVersions(entry.version, old.version) < 0) console.warn('NOTE   ' + entry.id + ': the list has ' + old.version + ', this is the older ' + entry.version + '. Is it the right file?');
  if (at === -1) data.addons.push(entry); else data.addons[at] = entry;
  const t = V.checkCatalogue(data, { strict: true });
  if (!t.ok || t.rejected.length) fail('That entry doesn\'t fit, so nothing was changed:\n' + t.problems.concat(...t.rejected.map((x) => x.errors)).map((x) => '  ' + (x.field ? '[' + x.field + '] ' : '') + x.message).join('\n'));
  if (!picBytes && entry.pictureSha256 && fs.existsSync(path.join(siteDir, 'pics'))) {
    let b = null;
    try { b = fs.readFileSync(path.join(siteDir, 'pics', entry.id + '.png')); } catch (e) { /* said below */ }
    if (!b || crypto.createHash('sha256').update(b).digest('hex') !== entry.pictureSha256) fail('The entry has a picture, but pics/' + entry.id + '.png is ' + (b ? 'another one' : 'missing') + '. Give it with --picture <the png from step 3>. Nothing was changed.');
  }
  if (picBytes) { fs.mkdirSync(path.join(siteDir, 'pics'), { recursive: true }); fs.writeFileSync(path.join(siteDir, 'pics', entry.id + '.png'), picBytes); }
  console.log((at === -1 ? 'Added ' : 'Replaced ') + entry.id + '.');
}

if (stamp && !checkOnly) {
  if (typeof data.serial !== 'number') fail('No "serial" to count up.');
  data.serial += 1;
  data.generated = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  text = JSON.stringify(data, null, 2) + '\n';
  fs.writeFileSync(jsonPath, text);
  bytes = Buffer.from(text, 'utf8');
  console.log('Stamped: serial ' + data.serial + ', generated ' + data.generated + '. Sign it again (tools/sign-catalogue.ps1).');
}

const res = V.checkCatalogue(data, { strict: true });
let problems = 0;

res.problems.forEach((p) => { problems++; console.error('ERROR  top' + (p.field ? ' [' + p.field + ']' : '') + ': ' + p.message); });
res.rejected.forEach((r) => {
  r.errors.forEach((e) => {
    problems++;
    console.error('ERROR  #' + r.index + (r.id ? ' ' + r.id : '') + (e.field ? ' [' + e.field + ']' : '') + ': ' + e.message);
  });
});
res.warnings.forEach((w) => {
  console.warn('NOTE   ' + (w.index >= 0 ? '#' + w.index : 'top') + (w.id ? ' ' + w.id : '') + (w.field ? ' [' + w.field + ']' : '') + ': ' + w.message);
});

if (sender !== null) {
  let base;
  try { base = JSON.parse(fs.readFileSync(basePath, 'utf8')); } catch (e) { fail('Cannot read the list as it is now (' + basePath + '): ' + e.message); }
  if (!base || !Array.isArray(base.addons)) fail('The list as it is now has no "addons".');
  if (sender !== V.OFFICIAL_OWNER) V.strangerChanges(base.addons, data && data.addons).forEach((m) => { problems++; console.error('ERROR  ' + m); });
  if (sender !== V.OFFICIAL_OWNER) {
    const l = V.strangerList(base, data, sender);
    l.errors.forEach((m) => { problems++; console.error('ERROR  ' + m); });
    l.look.forEach((m) => console.log('LOOK   ' + m));
  }
  // No program can tell that a badge is drawn into a picture: a person looks at each new one.
  const had = new Map(base.addons.filter((a) => a && a.id).map((a) => [a.id, JSON.stringify(a)]));
  res.addons.forEach((a) => {
    const raw = data.addons.find((x) => x && x.id === a.id);
    if (!a.official && had.get(a.id) !== JSON.stringify(raw)) {
      const near = V.looksLikeMaker(a._repo.owner) || /r.?[yiuv].?k.?[ec]r/.test(V.skeleton(a.author + ' ' + a._repo.owner));
      console.log('LOOK   ' + a.id + ': shown as "' + a.title + '" by "' + a.author + '", from the GitHub account ' + a._repo.owner + (near ? ' (NOT the maker of Rykers Mod, but close to the name)' : '') + '.');
      console.log('LOOK   ' + a.id + ': open ' + (a.images.length ? 'these pictures' : 'its page') + ' and check that no "Official" mark is drawn on them and nothing says it is ours: ' + (a.images.join(' ') || a.repo));
    }
  });
}

const ids = new Set(res.addons.map((a) => a.id));
res.addons.forEach((a) => {
  a.requires.forEach((r) => {
    if (!ids.has(r)) { problems++; console.error('ERROR  ' + a.id + ' [requires]: "' + r + '" is not in the catalogue.'); }
    else if (!a.soon && res.addons.some((x) => x.id === r && x.soon)) { problems++; console.error('ERROR  ' + a.id + ' [requires]: "' + r + '" is not out yet.'); }
  });
  // Pictures of the site itself: looked for only where the site is (the catalogue repo has no images folder).
  if (fs.existsSync(path.join(siteDir, 'images'))) a.images.forEach((img) => {
    if (/^images\//.test(img) && !fs.existsSync(path.join(siteDir, img))) {
      problems++;
      console.error('ERROR  ' + a.id + ' [images]: file not found: ' + img);
    }
  });
});

// The picture for the game's tab (and the site's spare one): not in the catalogue repo, which has no pics folder.
if (fs.existsSync(path.join(siteDir, 'pics'))) {
  res.addons.filter((a) => a.pictureSha256).forEach((a) => {
    let b = null;
    try { b = fs.readFileSync(path.join(siteDir, 'pics', a.id + '.png')); } catch (e) { /* said below */ }
    if (!b || crypto.createHash('sha256').update(b).digest('hex') !== a.pictureSha256) {
      problems++;
      console.error('ERROR  ' + a.id + ' [pictureSha256]: pics/' + a.id + '.png ' + (b ? 'is another picture than the one in the entry.' : 'is missing. Copy the picture there.'));
    }
  });
}

const official = res.addons.filter((a) => a.official);
if (official.length) console.log('Official: ' + official.map((a) => a.id + (a.soon ? ' (coming soon)' : '')).join(', ') + '.');
console.log(res.addons.length + ' entries OK, ' + res.rejected.length + ' refused, ' + res.revoked.length + ' revoked, ' +
  problems + ' problem(s). Serial ' + res.header.serial + (res.header.test ? ', TEST catalogue' : '') + '.');

/** Checks data/catalogue.json.sig against data/workshop-key.txt (RSA PKCS#1 v1.5, SHA-256 over the exact bytes). */
function signatureState() {
  let sigText, keyText;
  try { sigText = fs.readFileSync(sigPath, 'ascii'); } catch (e) { return 'missing'; }
  try { keyText = fs.readFileSync(keyPath, 'ascii'); } catch (e) { return 'no public key (data/workshop-key.txt)'; }
  const m = /^([A-Za-z0-9+/]{512})\n?$/.exec(sigText);
  if (!m) return 'not a signature file';
  const mod = (keyText.match(/^[A-Za-z0-9+/]{510,514}={0,2}$/m) || [])[0];
  if (!mod) return 'no modulus in data/workshop-key.txt';
  const key = crypto.createPublicKey({ key: { kty: 'RSA', n: Buffer.from(mod, 'base64').toString('base64url'), e: 'AQAB' }, format: 'jwk' });
  if (!crypto.verify('sha256', bytes, { key, padding: crypto.constants.RSA_PKCS1_PADDING }, Buffer.from(m[1], 'base64'))) return 'DOES NOT FIT';
  // The companion downloads data/catalogue-signed.json: the same bytes and signature in its wrapper.
  let w;
  try { w = fs.readFileSync(wrapPath, 'ascii'); } catch (e) { return 'catalogue-signed.json missing'; }
  const wm = /^\{"rykers":"workshop list","text":"([A-Za-z0-9+/]{4,1500000}={0,2})","signature":"([A-Za-z0-9+/]{512})"\}\s*$/.exec(w);
  if (!wm || !Buffer.from(wm[1], 'base64').equals(bytes) || wm[2] !== m[1]) return 'catalogue-signed.json does not match';
  return 'OK';
}
// A real list never goes with a site whose settings are still made up: its Report button would lead nowhere.
if (res.header.test !== true) {
  let cfg = '';
  try { cfg = fs.readFileSync(path.join(siteDir, 'js', 'config.js'), 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''); } catch (e) { /* the list's own repo has no pages */ }
  if (/isTest:\s*true/.test(cfg)) { problems++; console.error('ERROR  js/config.js: isTest is still true, but this is no test list.'); }
  if (/example/i.test(cfg)) { problems++; console.error('ERROR  js/config.js: catalogueRepo or reportEmail is still the made-up one.'); }
}
const sig = signatureState();
console.log('Signature (catalogue.json.sig): ' + sig + (sig === 'OK' ? '' : ' -> run tools/sign-catalogue.ps1 before uploading.'));

if (problems) fail('Fix the problems above. data/catalogue.js was NOT written.');

if (!checkOnly) {
  // Re-serialise the parsed JSON so the .js file can only ever hold plain data.
  const body = JSON.stringify(data, null, 2).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029').replace(/<\//g, '<\\/');
  fs.writeFileSync(jsPath, '/* Made by tools/build-catalogue.js from data/catalogue.json. Do not edit: edit catalogue.json and run the tool again. */\n' +
    'window.WORKSHOP_CATALOGUE = ' + body + ';\n');
  console.log('Wrote data/catalogue.js');
}

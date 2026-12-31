// Every word the app shows, in one place (company/quality.md FEEL: read each line aloud; if it sounds like a form,
// rewrite it). {name} style slots are filled by t(). The product name and support address come from app.config.js.
import APP from "./config.js";

const N = APP.name;
const SUPPORT_EMAIL = APP.support;
const HELLO = "hello@skillmerc.com"; // company alias for account help (lands in the company inbox)

export const STRINGS = {
  // the page
  "nav.pro": "Pro", "nav.proOn": "Pro is on",
  "hero.name": "your name", "demo.name": "Your Name", "demo.logo": "YOUR LOGO",
  "undo": "Undo", "close": "Close",

  // the wall
  "crowd.one": "1 photo", "crowd.count": "{n} photos", "crowd.add": "Add more", "crowd.over": "Start over", "crowd.gpsOne": "1 of them says where it was taken", "crowd.gps": "{n} of them say where they were taken", "crowd.towns": ": {towns}", "crowd.townsMore": ": {towns} and {n} more", "crowd.noDateOne": "No date found in 1 of them", "crowd.noDate": "No date found in {n} of them",
  "wall.label": "Your photos", "wall.open": "Open {name}", "wall.out": "Leave out {name}", "wall.outShort": "Leave out",
  "tile.heic": "HEIC: this browser cannot open it", "tile.bad": "Could not be opened, so it is left out",

  // the dock
  "dock.label": "Your mark", "dock.name": "Type your name", "dock.nameToo": "Add words too", "dock.orName": "Or your name", "dock.nameLabel": "The name to put on your photos",
  "dock.copy": "Copyright sign in front of the name", "dock.folder": "Folder",
  "lead.name": "Add a name", "lead.nameShort": "Name", "lead.size": "New size", "lead.type": "File type", "lead.save": "Save as {type}", "lead.keep": "Keep the file type", "lead.clean": "Removes location, date and camera", "lead.cleanShort": "Removes location and date",
  "chip.kept": "{from}, kept", "chip.to": "{from} to {to}", "chip.noDate": "No date found", "chip.place": "location", "chip.near": "near {town}", "chip.far": "{km} km from {town}", "chip.date": "date", "chip.out": "{what}, removed",
  "go.choose": "Choose photos", "go.save.one": "Save 1 photo", "go.save": "Save {n} photos",
  "drop.photos": "Drop your photos", "drop.logo": "Drop your logo",

  // the logo
  "logo.word": "Logo", "logo.add": "Add your logo", "logo.remove": "Take the logo off", "logo.boxed": "Added, but its background could not be taken off. Use a PNG with a clear background, or a photo taken in even light.", "logo.on": "Logo added.", "logo.lifted": "Logo added, without its background.",
  "logo.off": "Logo taken off.", "logo.bad": "That file does not work as a logo. Use a PNG, JPG, WebP or SVG.",

  // photos coming in
  "left.one": "{name} is not a photo this can open.", "left.some": "{n} files are not photos this can open, so they stay out.", "left.none": "None of those can be opened here. Try JPG, PNG, WebP or HEIC.",
  "add.same": "Those photos are already here.", "add.wait": "Still saving. Add these once it is done.", "add.none": "No photos in there.",
  "bad.one": "{name} could not be opened, so it is left out.", "bad.some": "{n} photos could not be opened, so they are left out.",
  "bad.heicOne": "This browser cannot open 1 iPhone photo (HEIC). {who}", "bad.heic": "This browser cannot open {n} iPhone photos (HEIC). {who}", "heic.chrome": "Try Chrome.", "heic.safari": "Safari on a Mac or iPhone can.",
  "out.done": "{name} is left out.", "over.done": "All cleared.",

  // saving
  "save.how": "Other ways to save", "save.beside": "Beside my photos", "save.besideSay": "In a new folder inside {name}", "save.folder": "Into a folder", "save.folderSay": "A new folder, where you choose",
  "save.zip": "As one ZIP", "save.zipSay": "Goes to your Downloads", "save.no": "That folder cannot be written to.", "save.zipNow": "Save a ZIP",
  "save.at": "{done} of {n}", "save.stop": "Stop saving", "save.photos": "Share or save", "save.broken": "The photos could not be written. The disk may be full, or the folder has moved.",
  "ask.name": "Type your name first, or save them without a mark.", "ask.noDate": "These photos carry no date or place that can be read, so nothing would be printed.", "ask.noTowns": "The list of towns could not be loaded, so no town is printed. Try again with the internet on.", "ask.logo": "Add your logo first, or save them without a mark.", "ask.plain": "Save without",
  "done.one": "1 photo saved", "done.n": "{n} photos saved", "done.folder": "in {name}.", "done.zip": "as one ZIP in Downloads.", "done.file": "in your Downloads.",
  "done.clean": "Location, date and camera removed.", "done.next": "Next set", "done.send": "Share this mark", "done.tell": "Tell a friend", "done.friend": "Show a friend", "done.none": "None of these could be saved. Try fewer photos at once.",
  "done.missOne": "{name} could not be saved.", "done.miss": "{n} could not be saved.", "done.cut": "{n} were too large for this device and are saved a little smaller.", "done.cutOne": "1 was too large for this device and is saved a little smaller.",
  "done.stop": "Stopped. Nothing was saved.", "done.stopFolder": "Stopped. What was finished is in {name}.",
  "share.ready.one": "1 photo is ready.", "share.ready": "{n} photos are ready.", "share.zip": "Save a ZIP", "share.each": "Save to this device",
  "zip.name": "Folderstamp",

  // passed on: this page, or a mark as a link
  "tell.text": "{job} Free, and nothing is uploaded.", "tell.copied": "Link copied. Thank you for passing it on.",
  "friend.ask": "Type their name. They open the link and see it on every photo.", "friend.name": "Their name", "friend.copy": "Copy link", "friend.send": "Send link", "friend.text": "Look, your name on every photo:",
  "friend.copied": "Link copied. Send it to {name}.", "friend.hello": "A friend typed your name. Add your photos and it goes on all of them. Free, and nothing is uploaded.",
  "send.text": "Our photo mark, {mark}. Open it and drop your photos in.", "send.copied": "Link copied. Anyone who opens it gets this mark, ready for their photos.",
  "send.copiedLogo": "Link copied. It carries the words and the look. Your logo stays on this device.", "linked": "This link came with a mark: {mark}. Add your photos and it goes on all of them.",

  // one photo, large
  "view.title": "One photo", "view.hand": "The mark. Drag it, or use the arrow keys", "view.handAt": "{x} percent across, {y} percent down",
  "view.prev": "Photo before", "view.next": "Next photo", "view.close": "Back to all photos", "view.only": "Moved on this photo.", "view.all": "Same on all {n}", "view.allDone": "Moved on all {n}.",
  "view.own": "This photo has its own spot.", "view.reset": "Put it back",

  // adjust: the mark
  "adj.team": "Team", "adj.title": "Adjust", "adj.mark": "Mark", "adj.files": "Files", "adj.look": "Look", "adj.size": "Size", "adj.strength": "Strength", "adj.font": "Letters", "adj.ink": "Ink", "adj.ownColour": "Your own colour", "adj.place": "Place",
  "adj.told": "From the photo", "told.": "Nothing", "told.d": "Date", "told.dt": "Date and time", "told.dp": "Date and town", "told.dtp": "Date, time and town", "told.p": "Town", "told.film": "Old camera date", "told.near": "near {town}", "demo.town": "Your town",
  "adj.day": "Written as", "day.film": "{x}, like an old camera",
  "adj.camera": "Camera settings", "adj.cameraSay": "Read from each photo. Where there are none, only your name shows.",
  "look.corner": "Corner", "look.across": "Across", "look.repeat": "Repeat", "look.frame": "Border",
  "font.clean": "Clean", "font.classic": "Classic", "font.signature": "Signature", "font.poster": "Poster", "font.round": "Round", "font.typed": "Typed", "font.film": "Old camera",
  "ink.auto": "White or black, whichever reads", "ink.light": "White", "ink.dark": "Black", "ink.autoSay": "Chosen for each photo",
  "place.auto": "Best spot", "place.same": "Same spot", "place.autoSay": "Bottom right, unless another spot is much calmer.", "place.pick": "Where on the photo",
  "place.tl": "Top left", "place.tc": "Top middle", "place.tr": "Top right", "place.ml": "Left", "place.mc": "Middle", "place.mr": "Right", "place.bl": "Bottom left", "place.bc": "Bottom middle", "place.br": "Bottom right",

  // adjust: the files
  "file.size": "Size", "file.fit": "Shape", "file.ground": "Fill", "file.type": "File type", "file.owner": "Write my name inside the file too", "file.ownerSay": "Google Images can show it as the creator. Location and camera details are always removed.",
  "size.same": "Same as the original", "size.sameFolder": "Full size", "size.long-3000": "3000 px, long side", "size.long-2048": "2048 px, long side", "size.long-1600": "1600 px, long side", "size.long-1080": "1080 px, long side",
  "size.square-2000": "Square, 2000 \u00d7 2000", "size.square-1080": "Square, 1080 \u00d7 1080", "size.portrait-1080": "Portrait, 1080 \u00d7 1350", "size.story-1080": "Story, 1080 \u00d7 1920",
  "fit.crop": "Fill and trim", "fit.pad": "Keep it whole", "type.same": "Same",

  // Pro
  "pro.marks": "Saved marks", "pro.marksSay": "One for each client or shop", "pro.sizes": "Several sizes at once", "pro.sizesSay": "One save, a folder for each size", "pro.names": "File names", "pro.namesSay": "listing-001, listing-002, or by date taken",
  "marks.name": "Name this mark", "marks.keep": "Keep", "marks.remove": "Remove {name}", "names.empty": "Empty keeps your own names. You can use {n}, {name} and {date}, the day it was taken.",
  "gate.getPro": `Get Pro, ${APP.prices.currency} ${APP.prices.proOnce} once`, "gate.title": "For people who do this every week",

  "lic.empty.title": "Paste your license key first.",
  "lic.empty.body": "It is in your purchase email and your Freemius account.",
  "lic.notOnSale.title": `Not activated: ${N} Pro is not on sale yet.`,
  "lic.notOnSale.body": "Free features still work. Nothing was sent.",
  "lic.wrongKey.title": "Not activated: that license key was not found.",
  "lic.wrongKey.body": "Check it against your purchase email and paste it again. Free features still work.",
  "lic.seats.title": "Not activated: this key is already active on as many browsers as it allows.",
  "lic.seats.body": `Press Free this browser in ${N} on one of them, then press Activate here. Or write to ${SUPPORT_EMAIL} and we will free one.`,
  "lic.ended.title": "Not activated: this license key was cancelled or has expired.",
  "lic.ended.body": "Free features still work. Write to us if this looks wrong.",
  "lic.other.title": "Not activated just now.",
  "lic.other.body": "Try again in a minute. Free features still work.",
  "lic.trouble.title": "Not activated: the license check could not be reached.",
  "lic.trouble.body": "Check your connection and press Activate again. Nothing has changed.",
  "lic.troubleSent.body": `Check your connection and press Activate again. If your license key then counts this browser twice, write to ${SUPPORT_EMAIL} and we will free the extra seat.`,
  "lic.activated.title": "Pro is on. Enjoy it.",
  "lic.activated.body": "Every Pro feature is open on this browser. Your photos still never leave this device.",
  "lic.stopped.title": "Pro has ended on this browser.",
  "lic.stopped.body": `The license check says this key no longer works here: it was cancelled, refunded or has ended, or this browser was freed from another one. Nothing you made is lost and Free features still work. If this looks wrong, write to ${SUPPORT_EMAIL}.`,
  "lic.checkTrouble": "Could not check the license just now. Pro stays on.",
  "lic.freed.title": "This browser is Free again.",
  "lic.freed.body": "The license key can now be used on another browser.",
  "lic.freedOffline.body": `The license check could not be reached, so this browser's seat may still be held. Free it later from your Freemius account, or write to ${SUPPORT_EMAIL} and we will free it.`,
  "lic.label.free": "Free",
  "lic.label.pro": "Pro",
  "lic.label.stale": "Pro (not checked lately)",
  "lic.label.stopped": "Free",
  "lic.detail.free": "No license key entered.",
  "lic.detail.pro": "Pro is active on this browser. License key ending {ending}.",
  "lic.detail.stale": "Pro is active on this browser. License key ending {ending}. It has not been checked for a week: it is checked again when this device is online.",
  "licView.title": `${N} Pro`,
  "licView.back": "Back",
  "licView.gains": "Several sizes in one save, a folder for each\nFile names your way, in order or by date taken\nA saved mark for each client or shop",
  "licView.getProHint": "Opens the checkout in a new tab. Your photos stay open here.",
  "licView.fine": `Yours for good, on up to ${APP.seatsPerKey} browsers. Full refund within 60 days. The key comes by email.`,
  "licView.price": "Plus VAT where it applies",
  "licView.haveKey": "Already have a license key?",
  "licView.keyLabel": "License key",
  "licView.keyPlaceholder": "Starts with sk_",
  "licView.activate": "Activate",
  "licView.activating": "Activating",
  "licView.seats": "This key is active on {used} of {of} browsers.",
  "licView.free": "Free this browser",
  "licView.freeing": "Freeing",
  "licView.freeHint": "Turns Pro off here and frees this browser's seat, so the key works on another browser. Clearing this site's data does not free the seat: press this first.",
  "licView.check": "Check now",
  "licView.checking": "Checking",
  "licView.checked": "Checked: Pro is active.",
  "licView.sentTitle": "What is sent, and to whom",
  "licView.privacy": `Your photos never leave this device. To check Pro, ${N} sends your license key, a random id for this browser, the install id Freemius gave it and the app name and version to Freemius, our licensing provider. Visits, adding photos and finished exports are counted without cookies, never with anything about your photos or your work.`,
  "licView.seller": "Sold by SKILLMERC (Pty) Ltd through Freemius, which takes the payment and emails the license key.",
  "licView.version": `${N} version {version}`,

  "acct.open": "Sign in",
  "acct.openSigned": "Account",
  "acct.title": "Sign in",
  "acct.intro": `Got Pro with a deal code or on our site? Sign in with your SKILLMERC account and Pro turns on in this browser.`,
  "acct.email": "Email",
  "acct.password": "Password",
  "acct.submit": "Sign in",
  "acct.submitting": "Signing in",
  "acct.forgot": "Forgot password?",
  "acct.forgotHint": "No password yet? Press \"Forgot password?\". It opens skillmerc.com in a new tab, and we email you a link to set a password.",
  "acct.freeNote": "Nothing is sent until you press Sign in.",
  "acct.signedInAs": "Signed in as {who}.",
  "acct.signOut": "Sign out",
  "acct.signingOut": "Signing out",
  "acct.signOutHint": "Turns Pro off here and frees this browser's seat, so you can use it on another browser. Your work on this device stays.",
  "acct.delete": "Delete my account",
  "acct.deleteHint": "Opens skillmerc.com in a new tab. Deleting the account does not cancel Pro: your license key keeps working in the browsers that have it.",
  "acct.privacyLink": "What your account holds",
  "acct.empty.title": "Type your email and password.",
  "acct.empty.body": "Both are needed to sign in.",
  "acct.wrong.title": "Not signed in: the email or password is wrong.",
  "acct.wrong.body": "Check both and try again, or press Forgot password? and we email you a link to set a new one.",
  "acct.nopro.title": `Not signed in: this account has no ${N} Pro yet.`,
  "acct.nopro.body": `Redeem your deal code at ${APP.redeemUrl}, or get Pro on our site. Free features still work.`,
  "acct.revoked.title": "Not signed in: the Pro on this account was refunded or cancelled.",
  "acct.revoked.body": `If that looks wrong, write to ${HELLO} and we will sort it out. Free features still work.`,
  "acct.rate.title": "Too many tries for now.",
  "acct.rate.body": "Wait 15 minutes, then try again. Nothing has changed on this browser.",
  "acct.trouble.title": "Could not sign you in just now.",
  "acct.trouble.body": `Our server did not answer. Check your connection and try again in a minute, or write to ${HELLO}. Pro already on this browser keeps working.`,
  "acct.seats.title": "Not signed in: your Pro is already on as many browsers as it allows.",
  "acct.seats.body": `Press Sign out in ${N} on a browser you no longer use, then sign in here. Or write to ${HELLO} and we will free one.`,
  "acct.signedIn.title": "You're signed in. Pro is on in this browser.",
  "acct.signedIn.body": "Every Pro feature is open. Your photos still never leave this device.",
  "acct.signedOut.title": "Signed out. This browser is Free again.",
  "acct.signedOut.body": "Its seat is free for another browser. Your work on this device stays.",
  "acct.signedOutOffline.title": "Signed out. This browser is Free again.",
  "acct.signedOutOffline.body": `The license check could not be reached, so this browser's seat may still be held. Write to ${HELLO} and we will free it.`,

  "review.ask": "An honest review of {name} on AppSumo helps other people decide.",
  "review.go": "Write a review",
  "review.no": "No thanks",
};

export function t(key, vars = {}) {
  const s = STRINGS[key];
  if (s === undefined) throw new Error(`Missing string: ${key}`);
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

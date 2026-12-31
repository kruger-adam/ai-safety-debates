# ai-safety-debates

A static page (`src/`) built into `dist/` by `build.mjs` and deployed on Vercel. Data and sign-in use Firebase (Firestore and Google sign-in).

## Layout

- `src/index.html`: markup and styles
- `src/app.js`: page logic
- `src/questions.js`: the list of questions (`Q`), shared with the emails
- `src/figures.js`: public figures’ inferred positions (`FIGURES`), each with an exact quote and source, used by the page and `api/correction.js`. Add or change one only with the owner’s approval
- `src/replies.js`: which replies are new to someone, shared by the page and the emails
- `api/send-replies.js`: daily job (Vercel cron) that emails people their new replies through Resend. `api/unsubscribe.js`: the link in those emails. `api/correction.js`: emails the owner what’s sent through the “Confirm or correct it” form. `lib/email.js`: shared by all three
- `firestore.rules`: who can read and write what. A change here must also be pasted into the Firebase console (Firestore Database → Rules) and published.
- `build.mjs`: writes `dist/`, including `config.js` (from env vars) and the Firebase browser files in `dist/vendor/`, with their imports pointed at our own copy instead of Google’s CDN
- `dev-server.mjs`: local server with the same security headers as production
- `firebase.json`: emulator settings for local testing
- `src/og.png` and `tools/og-image.js`: the link-preview image and the Mac script that draws it

## Data

- `q/{questionId}`: `a.<uid>` is a person’s position `{s, w, c, u, t, f, h}` (`u` is the “not sure what would change my mind, but open to hearing arguments” tick, which replaces `c`; `h.<id>` is a change of stance `{s, n, x, r, b, t}`: old, new, reason, credited reply as `author/id`, held since, changed on; absent if none); `r.<uid>.<replyId>` is a reply `{to, x, k, t}` (`k` marked a “possible root of disagreement”, a feature since removed; new replies always store false, because the rules require the field); `last` names the reply or change of stance just added; `mod` names the author whose reply the owner is removing.
- `meta/names`: `<uid>: display name`. `meta/site`: `{owner: uid}`, set only in the Firebase console.
- `d/{uid}`: `{o, q, t}`, the org that person picked for a $50 donation, a question they gave reasoning on, and when. Can’t be changed once saved. Only they and the page owner can read this copy. `meta/gifts`: `{n, p}`, public: how many picks there are (at most 50), and `p.<uid>` = `{o, t}`, the picks shown on the site. Picks made before they were public, or taken down by the owner, are missing from `p`.
- `s/{uid}`: that person's suggested questions, `i.<id>` = `{x, w, t}`; `last` names the one just added. Private: only the author and the page owner can read it.
- `u/{uid}`: `{all, ids, off}`: replies read (everything up to `all`, plus `ids` as `author/id`) and `off` if they don’t want emails. Private to that person.
- `mail/state`: `{start}`, when emails began. `mail/{uid}`: `{upTo}`, the newest reply they’ve been emailed about. `mail/corrections`: `{day, n}`, how many corrections were sent that day. Only the server functions can read or write these.

## Rules

- Never commit keys. The `FIREBASE_` settings live in Vercel’s env vars and in `.env.local`. Never put a service account or private key anywhere in this repo or the page. The email job’s key (`MAILER_SERVICE_ACCOUNT`) lives only in Vercel’s env vars.
- Never log email addresses or what people wrote.
- Access control belongs in `firestore.rules`, not only in `app.js`. Test rule changes against the emulators before publishing them.
- Escape all user text with `esc()` before it goes into HTML.
- Don’t rename an existing question `id`: answers are stored against it.
- No inline `<script>` and no third-party scripts beyond Google’s sign-in helper: the Content-Security-Policy in `vercel.json` blocks them.

## Before every commit

Check whether README.md needs updating. Update it if any of the following changed:
- Features or what visitors can do
- The questions
- Setup steps, env vars, the data layout or `firestore.rules`
- Stack or deployment

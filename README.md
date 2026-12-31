# AI safety debates

Where people in AI safety stand on its open questions, and why. There are 18 questions: 13 came from a conference, where people disagreed on each one, and 5 were added since. Visitors add where they stand and why, then reply to each other to work out what a disagreement really comes down to. The page owner’s positions appear like anyone else’s.

**Live:** https://aisafetydebates.org

## How it works

- Anyone can read everything without an account.
- To add a position or reply, people sign in with Google, then choose a display name in a pop-up that opens over the page (their Google name is filled in). If they close it, a “Choose your name” button takes the place of the position and reply controls until they do. Email addresses are never shown.
- On each question, the form for adding a position stays folded behind an “Add your position” button, so readers go straight to everyone’s reasoning.
- Each question shows how people split across the five options, with your own position highlighted once you’re signed in, each person’s reasoning and what would change their mind, and replies under each position.
- Public figures who haven’t posted here are placed too, from something they said elsewhere. They sit in dashed outlines under an “Inferred” label in each column, and selecting a name shows the exact quote, its source and date. They count towards the totals, as the lighter part of each bar, the question list says how many are inferred, and the line at the top of the page says how many people that covers. The page owner approved each one.
- Under those names, “Confirm or correct it” opens a short form, with no account needed, for the person to say it’s right or wrong, or for anyone to report a mistake. It’s emailed to the page owner. Anyone who says it’s about them has to give an email address, so the owner can check.
- Each position shows when it was posted, and when it was last edited if that was on a later day (“Posted Dec 14 · edited Dec 20”).
- When someone changes their stance, the old one stays under their position with both dates (“Somewhat disagree (Dec 14) → Somewhat agree (Dec 20)”). They can say what changed their mind and credit a reply, and can remove an entry later. Edits that keep the same stance aren’t listed, and neither are changes made before this was added.
- Instead of saying what would change their mind, people can tick “I’m not sure what would change my mind, but I’m open to hearing arguments.” Others can then suggest what might change that person’s mind.
- People can change or remove their own positions and replies at any time. The page owner can also remove any reply.
- Signed-in visitors can suggest a question to add, from the bottom of the page (the end of the question list links there). Only they and the page owner can see a suggestion. The owner sees every suggestion there, with a count at the end of the list, and can remove them; each person can keep up to 20.
- The first 50 people to add a position with a written reason can each choose an AI safety org for the page owner to donate $50 to. The offer is in the intro and next to the “Add your position” button. The prompt appears under their position after they save, and also for people who posted before the offer began. They can skip it and come back later. A pick is final and public: names and orgs are listed at the bottom of the page, and the prompt shows orgs already chosen. The owner can take a pick off the public list, and makes the donations by hand. Once all 50 are taken, the line in the intro says so.
- Signed-in visitors see a “new replies to you” box at the top of the page, with a link to each reply, plus “new” tags in the question list and on the replies. It covers replies under their own positions, and a position’s author writing back in a thread they posted in. A reply stops being new when they open it from the box, choose “Mark all as read”, or post in that thread after it. What’s been read is saved privately to their account, so it carries over between devices.
- People are emailed about those same replies, at most once a day, unless they’ve read or answered them first. Emails are on by default; people can turn them off at the top of the page or with the link in every email. Each reply is emailed once at most, and web addresses in replies are left out of emails.
- New positions and replies appear live for everyone viewing the page.
- Shared links show a preview card: `src/og.png`, drawn by `tools/og-image.js` (run it on a Mac with `osascript -l JavaScript tools/og-image.js "$PWD/src/og.png"`). The preview tags in `src/index.html` name the live address, so change them if the site moves to another domain.

## Stack

- **Page:** static HTML and JavaScript (`src/`), no framework
- **Database and sign-in:** Firebase (Firestore and Google sign-in), on the free Spark plan
- **Hosting:** Vercel, deployed automatically from `main`. The main page at the old address, `ai-safety-debates.vercel.app`, redirects to `aisafetydebates.org` (`redirects` in `vercel.json`). Its other paths still work, so unsubscribe links in emails already sent don’t break
- **Emails:** three Vercel functions (`api/`): the daily reply emails run by Vercel’s scheduler, the unsubscribe link, and the “Confirm or correct it” form. They send through [Resend](https://resend.com)

Each question is one Firestore document, so a visit costs about 20 reads however many people take part. The free plan allows 50,000 reads a day.

## Security

- `firestore.rules` decides who can do what. Anyone can read positions, replies and names; suggested questions are readable only by their author and the page owner. Donation picks are public, except any made before picks became public or taken off the list by the owner. The rules also hold donation picks to one per account, 50 in all, each from someone with a written reason. People can only change their own name, positions, replies and suggestions. Nobody can set the page owner from the site; it is set by hand in the Firebase console. Dates come from the server clock, and there are limits on text length, on replies (50 per person per question) and on recorded changes of view (20 per person per question).
- The page holds only Firebase’s web app settings, which every Firebase site sends to the browser. They aren’t secret: the rules are what protect the data. The build stops if it’s given a service account or private key.
- What someone has read and their email setting (`u/`) are readable only by them. The email job’s own records (`mail/`) can’t be read or changed from the site.
- The email job uses a service account key, which bypasses `firestore.rules`. It’s limited to the database and to reading sign-in accounts, and lives only in Vercel’s environment variables. Email addresses are looked up when sending, never stored in the database or logged.
- The “Confirm or correct it” form (`api/correction.js`) is open to anyone, so it checks everything it’s sent, accepts only people and questions in `src/figures.js`, and sends at most 40 emails a day. What people write goes only into the email to the page owner; the database keeps just the day’s count.
- Sign-in is Google’s. The site never sees passwords.
- The Firebase browser code is served from this site, not Google’s CDN. `vercel.json` sets a strict Content-Security-Policy: only the site’s own scripts and Google’s sign-in helper can run. Firebase’s sign-in pages under `/__/auth/` are the one exception.

## Setup

Use a personal Google account for all of this.

1. **Firebase project.** At [console.firebase.google.com](https://console.firebase.google.com), create a project. Google Analytics isn’t needed.
2. **Google sign-in.** Under **Build → Authentication**, click **Get started**, then under **Sign-in method** enable **Google**.
3. **Database.** Under **Build → Firestore Database**, create a database in **production mode** (pick a location near most visitors). Open its **Rules** tab, replace everything with the contents of `firestore.rules`, and click **Publish**.
4. **Web app settings.** In **Project settings → General → Your apps**, add a **Web** app (no Firebase Hosting needed). Copy `apiKey`, `authDomain`, `projectId` and `appId` from the config it shows.
5. **Vercel.** Import this repository. Before deploying, add these **Environment Variables**:
   - `FIREBASE_API_KEY`: starts with `AIza`
   - `FIREBASE_AUTH_DOMAIN`: like `your-project.firebaseapp.com`, or this site’s own domain (see “Sign-in on our own domain”)
   - `FIREBASE_PROJECT_ID`: like `your-project`
   - `FIREBASE_APP_ID`: like `1:123456789012:web:abc123`
6. **Allow the site’s address.** In Firebase, under **Authentication → Settings → Authorized domains**, add the Vercel address (like `your-site.vercel.app`, without `https://`), plus any custom domain.
7. **Page owner.** Sign in on the live site and choose a name. Then, in Firebase:
   - Copy your **User UID** from **Authentication → Users**.
   - In **Firestore Database → Data**, start a collection called `meta` with a document called `site`, holding one field: `owner` (string) set to that UID.

   Reload the page. It now lets you remove any reply, shows you everyone’s suggested questions, and offers to import answers from the earlier version.

### Sign-in on our own domain

Google’s sign-in window names the domain that handles sign-in. To make it say `aisafetydebates.org` instead of `firebaseapp.com`:

1. `vercel.json` passes `/__/auth/` through to the Firebase project (`rewrites`). Those are Firebase’s own pages and use inline scripts, so the Content-Security-Policy leaves them out. It lists `aisafetydebates.org` under `frame-src`.
2. In the Google Cloud console, under **APIs & Services → Credentials**, the OAuth web client’s **Authorized redirect URIs** include `https://aisafetydebates.org/__/auth/handler`. Keep the `firebaseapp.com` one too.
3. `FIREBASE_AUTH_DOMAIN` in Vercel is `aisafetydebates.org`. To undo, set it back to `ai-safety-debates.firebaseapp.com` and redeploy.

For another domain, change it in `vercel.json` and `build.mjs` too.

### Reply emails

Until all four variables below are set, the daily job does nothing. The “Confirm or correct it” form uses the first three, and sends to the address the page owner signs in with.

1. **Domain and Resend.** Add a domain you own at [resend.com](https://resend.com), add the DNS records it shows, and wait for it to say verified. Create an API key with **Sending access** only.
2. **Service account.** In the [Google Cloud console](https://console.cloud.google.com/iam-admin/serviceaccounts), pick the Firebase project and create a service account with two roles: **Cloud Datastore User** and **Firebase Authentication Viewer**. Under its **Keys** tab, add a **JSON** key. Don’t use the Firebase Admin SDK key: it can do far more.
3. **Vercel.** Add these, for **Production** only and marked **Sensitive**, then redeploy:
   - `RESEND_API_KEY`
   - `EMAIL_FROM`: like `AI safety debates <replies@aisafetydebates.org>`
   - `MAILER_SERVICE_ACCOUNT`: the whole contents of the JSON key file (then delete the file)
   - `CRON_SECRET`: a long random password of at least 32 letters and numbers. It also signs unsubscribe links, so changing it breaks the links in emails already sent.
4. **First run.** Under **Settings → Cron Jobs** in Vercel, press **Run**. The first run only records the start time, so nobody is emailed about older replies. Later runs send emails; the job’s log shows how many.

It runs daily at about 16:00 UTC (`crons` in `vercel.json`). The site’s address in emails is `SITE` in `lib/email.js`, so change it if the site moves.

If you change `firestore.rules` later, paste it into the Rules tab again and publish. To change the number of donations, update it in `firestore.rules`, `MAX_GIFTS` in `src/app.js` and the line in `src/index.html`.

## Local development

Create `.env.local` with the four `FIREBASE_` settings (it’s ignored by git), then:

```bash
npm install
npm run dev
# → http://localhost:3000
```

Signing in locally needs `localhost` in Firebase’s authorized domains (it’s there by default).

To work without touching the real project, use the [Firebase emulators](https://firebase.google.com/docs/emulator-suite) (they need Java): run `npx firebase-tools emulators:start --project demo-test` in one terminal and `FIREBASE_EMULATORS=1 npm run dev` in another. The page then reads and writes only the local emulators, using the rules in `firestore.rules`.

## Changing the public figures

They’re in `src/figures.js`, under each question’s `id`, not in the database. To add one, copy an existing entry: the quote must match the source word for word, and `s` is the option’s position from 0 (“Strongly disagree”) to 4 (“Strongly agree”). If someone listed there posts on the same question themselves, check it’s really them and then delete their entry, or they’ll be counted twice.

## Changing the questions

The questions are the `Q` list in `src/questions.js`. Don’t change an existing question’s `id`: answers are stored against it, so they would disappear from the page. Every question uses the same five options, from “Strongly disagree” to “Strongly agree” (`A5`). Answers are stored as the option’s position, first to fifth, not its wording, so relabeling an option or rewording a question changes what everyone’s existing answer says, including the public figures’. A new question’s `id` must use only lowercase letters, numbers and hyphens (the rules check this).

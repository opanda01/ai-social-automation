# Setup guide

From a fresh download to daily videos that you approve in Telegram.

## You need
- [Node.js](https://nodejs.org) 22 or newer
- [Docker Desktop](https://www.docker.com/products/docker-desktop/), running (used for the database)
- A Telegram account
- An Instagram **professional** account (Creator or Business), if you want to publish

## Install and start
```bash
git clone https://github.com/opanda01/ai-social-automation
cd ai-social-automation
npm install
npm start
```
The first `npm start` opens the setup wizard. Run it in a real terminal. Secrets are typed hidden and stored only on your computer.

## What the wizard asks

| Step | Question | If you are unsure |
|---|---|---|
| 1. Preparing | nothing; it creates the database | |
| 2. Content | puzzles, psychology stories or **your own topic**, and where scripts come from | puzzles, no AI model |
| 3. Voice | silent, your TTS service, or your own recordings | silent |
| 4. Telegram | bot token, then which chat to use | see below |
| 5. Instagram | connect an account now? | see below |
| 6. Publishing | publish automatically after approval? | no, until a test works |

The built-in sample content is mostly Turkish. The wizard's two content choices use Turkish niche files; set `language: en` in the file under `niches/` for English puzzles.

For the voice options see [own-tts.md](own-tts.md).

## Your own topic
Choose "My own topic" and describe it once: name, what the videos explain, audience and tone, what must never appear,
language and (optionally) the first video topics. This is written to `niches/my-<name>.yaml`, used in every script,
and new topics are written by the AI model when the list runs low. It needs an AI model (Claude API or an
OpenAI-compatible server). Sources are checked only when a script cites them, so **check facts before approving**.
Edit the file to change the description later.

## Telegram
1. In Telegram, open **@BotFather**, send `/newbot` and follow the prompts.
2. Paste the token into the wizard.
3. Send any message to your new bot, press Enter, and confirm the chat that is shown.

Use a separate bot for each installation. Whoever you confirm here can approve videos.

## Instagram
1. In the Instagram app, switch the account to a professional account.
2. At [developers.facebook.com](https://developers.facebook.com) create a developer account and an app with the use case for managing messages and content on Instagram.
3. The permissions needed are `instagram_business_basic`, `instagram_business_content_publish` and `instagram_business_manage_insights`.
4. Get a token. This depends on what your app dashboard shows:
   - **Instagram API with Instagram login → API setup** is available: use **Generate access tokens → Add account**, then **Generate token**. If asked, accept the tester invite in Instagram under *Apps and websites*.
   - It says *"API setup with Instagram login is not available for newer apps"*: connect the app to your **business portfolio** and get the token from the business account. The exact menu path is not documented here yet.
5. Paste the token into the wizard. It checks the account and the publish permission without posting.

Tokens last 60 days; the running app renews them.

## Publishing
- Nothing is published without your approval.
- Videos carry an AI label. If you do not enable the label through the API, approved videos are sent to you in Telegram to upload by hand.
- If you do enable it, check on your phone that your first post shows the label.
- Instagram downloads the video from a temporary public address. The tunnel tool for this is installed automatically on Windows and Linux, not on macOS; on macOS use `VIDEO_HOST=s3` (see `.env.example`).

## Daily use
- Keep `npm start` running and the computer on. A video is produced at 07:00 in the niche's time zone.
- Tap approve or reject in Telegram.
- Change your answers with `npm run setup`. Pressing Enter keeps a saved value.
- Make a video right away: `npm run produce -- --niche mantik-bulmacalari`

## Stop publishing
- In Telegram send `/stop`. It works within a minute, without restarting. `/status` shows the state; `/resume` asks you to confirm.
- Without Telegram: `npm run kill -- --stop`, `npm run kill -- --status`, `npm run kill -- --resume --i-approve`.
- `GLOBAL_PUBLISH_KILL_SWITCH=true` in `.env` also stops publishing and cannot be overridden from Telegram.

## Unclear publications
If the computer or the network fails while a video is being published, it is **not** published again. You get a warning; check the account, then:
- `npm run yayin` lists publications that are not finished.
- `npm run yayin -- --resolve <id> --post <postId> --i-approve` if the video is on Instagram.
- `npm run yayin -- --resolve <id> --failed --i-approve` if it is not.

## Updating
After pulling a new version run `npm run db:migrate` (`npm start` does this itself). Until then publications are held.

## Backups
The worker backs up the database every night to `yedek/`, and on start if the last backup is over a day old. Set `YEDEK_KOPYA_DIZINI` in `.env` to keep a second copy on another disk.

## If something fails
- Run `npm run doctor` to see what is missing.
- *Docker is not running*: start Docker Desktop and try again.
- *Port 5432 is in use*: the wizard picks another port by itself.
- Back up the `.env` file. Without `TOKEN_ENC_KEY` saved account tokens cannot be read.
- Never share `.env` or tokens when asking for help.

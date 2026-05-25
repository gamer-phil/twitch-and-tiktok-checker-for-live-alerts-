# TikTok Live Checker + Discord Bot

Made by Bob

A complete Node.js toolkit for monitoring TikTok and Twitch live streams and sending alerts to Discord. This guide covers everything from creating your Discord bot to getting the checker running on a free server.

---

## 📦 What's Included

### `checker.js` — TikTok Live Checker
A standalone script that monitors TikTok users and sends a Discord embed alert the moment they go live.

**Features:**
- Monitors multiple TikTok accounts
- Sends alerts to multiple Discord servers simultaneously
- Accurate live detection using TikTok's status code — no false positives
- Lightweight — no browser needed, just axios

### `index.js` — Discord Bot
A full Discord bot with Twitch live alerts and music playback.

**Features:**
- Twitch live notifications with stream thumbnail
- Music playback (YouTube, Spotify, SoundCloud, Apple Music)
- Per-server alert channel configuration
- Bot status alerts (online/offline/crash)
- Admin commands: `/twitchadd`, `/twitchremove`, `/twitchlist`, `/twitch`
- Music commands: `/play`, `/pause`, `/resume`, `/skip`, `/stop`, `/queue`, `/nowplaying`
- Utility commands: `/ping`, `/uptime`, `/delete`, `/testlive`

---

## STEP 1 — Create Your Discord Bot

1. Go to [discord.com/developers/applications](https://discord.com/developers/applications)
2. Click **New Application** and give it a name
3. Go to the **Bot** tab on the left
4. Click **Add Bot** → **Yes, do it!**
5. Under the bot's username, click **Reset Token** and copy the token — save this, you'll need it later
6. Scroll down and enable these under **Privileged Gateway Intents:**
   - ✅ Server Members Intent
   - ✅ Message Content Intent
7. Go to the **OAuth2** tab → **URL Generator**
8. Under **Scopes** tick: `bot`, `applications.commands`
9. Under **Bot Permissions** tick: `Administrator`
10. Copy the generated URL at the bottom, open it in your browser, and invite the bot to your server

---

## STEP 2 — Get Your Twitch API Credentials (for index.js only)

1. Go to [dev.twitch.tv/console](https://dev.twitch.tv/console)
2. Log in with your Twitch account
3. Click **Register Your Application**
4. Fill in:
   - **Name:** anything you like
   - **OAuth Redirect URL:** `http://localhost`
   - **Category:** Chat Bot
5. Click **Create**
6. Click **Manage** on your new app
7. Copy the **Client ID** — save it
8. Click **New Secret**, copy the **Client Secret** — save it

---

## STEP 3 — Create a Discord Webhook (for checker.js)

A webhook lets checker.js post directly to a Discord channel without needing a bot in the server.

1. Open your Discord server
2. Click the ⚙️ gear icon on the channel you want alerts in
3. Go to **Integrations → Webhooks → New Webhook**
4. Give it a name (e.g. "TikTok Alerts")
5. Click **Copy Webhook URL** — save it

> ⚠️ Never share your webhook URL publicly. Anyone with it can post to your channel.

---

## STEP 4 — Set Up a Free Server (Google Cloud)

Both scripts need to run 24/7 on a server. Google Cloud offers a **free VM that never expires**.

### Create the free VM:
1. Go to [cloud.google.com](https://cloud.google.com) and sign in with a Google account
2. Go to **Compute Engine → VM Instances → Create Instance**
3. Use these settings to stay on the free tier:
   - **Region:** `us-east1`, `us-west1`, or `us-central1`
   - **Machine type:** `e2-micro`
   - **Boot disk:** 30GB standard persistent disk
   - **OS:** Ubuntu 22.04 LTS
4. Click **Create**
5. Once it starts, click the **SSH** button to open a terminal

### Install Node.js and PM2:
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
sudo npm install -g pm2
```

Verify the install:
```bash
node -v
npm -v
```

---

## STEP 5 — Set Up the TikTok Checker (checker.js)

### Create the project folder:
```bash
mkdir tiktok-checker && cd tiktok-checker
npm init -y
npm install axios
```

### Upload checker.js:
Copy `checker.js` from this repo into the `tiktok-checker` folder on your server. You can use FileZilla, WinSCP, or paste the contents with `nano`:
```bash
nano checker.js
# paste the contents, then Ctrl+O to save, Ctrl+X to exit
```

### Edit the config at the top of checker.js:
```js
const DISCORD_WEBHOOKS = [
  'YOUR_DISCORD_WEBHOOK_URL_HERE',
  // add more webhook URLs here for more Discord servers
];

const TIKTOK_USERS = [
  'username1',
  'username2',
  // add as many TikTok usernames as you want (without the @)
];
```

### Start with PM2:
```bash
pm2 start checker.js --name tiktok-checker
pm2 save
pm2 startup
# copy and run the command it gives you
```

### Verify it's running:
```bash
pm2 logs tiktok-checker
```

You should see lines like:
```
✅ TikTok checker started
[10:00:00 AM] @username1 — live=false (status=4)
```

---

## STEP 6 — Set Up the Discord Bot (index.js)

### Create the project folder:
```bash
mkdir discord-bot && cd discord-bot
npm init -y
npm install discord.js discord-player @discord-player/extractor axios
```

### Create config.json:
```bash
nano config.json
```

Paste this (fill in your values from Steps 1 and 2):
```json
{
  "token": "YOUR_DISCORD_BOT_TOKEN",
  "clientId": "YOUR_DISCORD_CLIENT_ID",
  "twitchClientId": "YOUR_TWITCH_CLIENT_ID",
  "twitchClientSecret": "YOUR_TWITCH_CLIENT_SECRET"
}
```

### Upload index.js:
Copy `index.js` from this repo into the `discord-bot` folder.

### Start with PM2:
```bash
pm2 start index.js --name discord-bot
pm2 save
```

### Set up alert channels in Discord:
Once the bot is running, go to your Discord server and use:
- `/setchannel #channel` — sets where Twitch live alerts are posted
- `/twitchadd username` — adds a Twitch user to monitor

---

## STEP 7 — Test Everything

### Test the TikTok checker:
```bash
pm2 logs tiktok-checker
```
Wait for a check cycle. You should see status updates every 60 seconds.

### Test the Discord bot:
In Discord, type `/testlive` and select Twitch — you should get a test alert in your alert channel.

### Send a manual webhook test:
```bash
node -e "
const axios = require('axios');
axios.post('YOUR_WEBHOOK_URL', {
  embeds: [{
    title: '🔴 Test Alert',
    description: 'Webhook is working!',
    color: 0xff0050
  }]
}).then(() => console.log('✅ Success')).catch(e => console.log('❌ Failed:', e.message));
"
```

---

## 🔧 Useful Commands

```bash
pm2 status                        # see what's running
pm2 logs tiktok-checker           # view checker logs
pm2 logs discord-bot              # view bot logs
pm2 restart tiktok-checker        # restart after editing checker.js
pm2 restart discord-bot           # restart after editing index.js
pm2 stop tiktok-checker           # stop the checker
pm2 start tiktok-checker          # start it again
```

---

## 📁 Data Files (index.js)

The bot auto-creates these JSON files to store settings per server:

| File | Purpose |
|------|---------|
| `settings.json` | Alert channel per server |
| `status_settings.json` | Bot status channel per server |
| `twitch_users.json` | Tracked Twitch users per server |

---

## ❓ Troubleshooting

**TikTok checker not detecting live:**
- Run `pm2 logs tiktok-checker` and check the status code
- `status=2` means live, `status=4` means offline
- If you're getting errors, check your server has internet access

**Discord bot not responding:**
- Make sure the bot is invited to your server with the correct permissions
- Check `pm2 logs discord-bot` for errors
- Verify your `config.json` values are correct

**MODULE_NOT_FOUND error:**
```bash
cd ~/tiktok-checker && npm install axios
cd ~/discord-bot && npm install discord.js discord-player @discord-player/extractor axios
```

**Bot/checker stopped after server reboot:**
```bash
pm2 resurrect
```

---

## 📄 License

MIT — free to use and modify.

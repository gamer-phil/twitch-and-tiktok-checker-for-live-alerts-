// Made by Bob
// TikTok Live Checker — sends Discord alerts when users go live

const axios = require('axios');

// --- CONFIG ---
// Add your Discord webhook URLs below (one per line)
const DISCORD_WEBHOOKS = [
  'YOUR_DISCORD_WEBHOOK_URL_HERE',
  // 'ANOTHER_WEBHOOK_URL_HERE', // uncomment to add more servers
];

// How often to check (in milliseconds) — 60000 = 60 seconds
const CHECK_INTERVAL = 60000;

// TikTok usernames to monitor (without the @)
const TIKTOK_USERS = [
  'yourusername1',
  'yourusername2',
];
// --------------

const liveState = {};

async function checkUser(username) {
  try {
    const res = await axios.get(`https://www.tiktok.com/@${username}/live`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
      },
      timeout: 15000,
      maxRedirects: 5,
    });

    const html = res.data;
    const match = html.match(/"roomId":"(\d+)","signature":"[^"]*","status":(\d+)/);
    const status = match ? parseInt(match[2]) : null;
    const isLive = status === 2;

    console.log(`[${new Date().toLocaleTimeString()}] @${username} — live=${isLive} (status=${status})`);

    if (isLive && !liveState[username]) {
      liveState[username] = true;
      await sendDiscordAlert(username);
    } else if (!isLive && liveState[username]) {
      liveState[username] = false;
      console.log(`📴 @${username} went offline`);
    }
  } catch (e) {
    console.error(`Error checking @${username}:`, e.message);
  }
}

async function sendDiscordAlert(username) {
  for (const url of DISCORD_WEBHOOKS) {
    try {
      await axios.post(url, {
        embeds: [{
          title: '🔴 TikTok Live Alert!',
          description: `**@${username}** is now LIVE on TikTok!\n\n🔗 [Watch now](https://www.tiktok.com/@${username}/live)`,
          color: 0xff0050,
          timestamp: new Date().toISOString(),
          footer: { text: 'TikTok Live Checker' }
        }]
      });
      console.log(`✅ Discord alert sent for @${username}`);
    } catch (e) {
      console.error(`Failed to send Discord alert:`, e.message);
    }
  }
}

async function main() {
  console.log('✅ TikTok checker started');
  const run = async () => {
    for (const username of TIKTOK_USERS) {
      await checkUser(username);
    }
  };
  await run();
  setInterval(run, CHECK_INTERVAL);
}

main().catch(console.error);

const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  EmbedBuilder,
  PermissionsBitField,
  Events
} = require('discord.js');

const { Player } = require('discord-player');
const { YoutubeExtractor, SpotifyExtractor, SoundCloudExtractor, AppleMusicExtractor } = require('@discord-player/extractor');
const axios = require('axios');
const fs = require('fs');

const {
  token,
  clientId,
  twitchClientId,
  twitchClientSecret
} = require('./config.json');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildVoiceStates
  ]
});

const player = new Player(client);

player.events.on('playerError', (queue, error) => {
  console.error('Player error:', error.message);
  queue.metadata?.channel?.send('❌ Error playing track.').catch(() => {});
});

player.events.on('playerStart', (queue, track) => {
  queue.metadata?.channel?.send(`▶️ Now playing: **${track.title}**`).catch(() => {});
});

player.events.on('emptyQueue', (queue) => {
  queue.metadata?.channel?.send('✅ Queue finished!').catch(() => {});
});

const commands = [
  { name: 'ping', description: '🏓 Check bot status' },
  { name: 'help', description: '📖 Show all commands' },
  { name: 'uptime', description: '⏱️ Show how long the bot has been running' },

  {
    name: 'testlive',
    description: '🧪 Send a test live alert (Admin only)',
    options: [
      {
        name: 'platform',
        type: 3,
        description: 'Platform to test',
        required: true,
        choices: [
          { name: 'Twitch', value: 'twitch' }
        ]
      }
    ]
  },

  { name: 'twitch', description: '🟣 Check Twitch live status' },
  { name: 'twitchlist', description: '📋 List tracked Twitch users' },
  {
    name: 'twitchadd',
    description: '➕ Add Twitch user',
    options: [{ name: 'username', type: 3, description: 'Exact username', required: true }]
  },
  {
    name: 'twitchremove',
    description: '➖ Remove Twitch user',
    options: [{ name: 'username', type: 3, description: 'Exact username', required: true }]
  },

  {
    name: 'play',
    description: '🎵 Play music from a search or URL',
    options: [{ name: 'query', type: 3, description: 'Song name or URL', required: true }]
  },
  { name: 'pause', description: '⏸️ Pause current song' },
  { name: 'resume', description: '▶️ Resume paused song' },
  { name: 'skip', description: '⏭️ Skip to next song' },
  { name: 'stop', description: '⏹️ Stop music and leave channel' },
  { name: 'queue', description: '📋 Show music queue' },
  { name: 'nowplaying', description: '🎵 Show current track info' },

  {
    name: 'setchannel',
    description: '📢 Set alert channel',
    options: [{ name: 'channel', type: 7, description: 'Select channel', required: true }]
  },
  { name: 'checkchannel', description: '🔍 Show current alert channel' },
  {
    name: 'setstatuschannel',
    description: '🔒 Set private channel for bot status alerts',
    options: [{ name: 'channel', type: 7, description: 'Select channel', required: true }]
  },
  { name: 'checkstatuschannel', description: '🔍 Show current bot status channel' },
  {
    name: 'delete',
    description: '🗑️ Delete messages',
    options: [{
      name: 'amount', type: 4, min_value: 1, max_value: 100,
      description: 'Number to delete', required: true
    }]
  },
];

const rest = new REST({ version: '10' }).setToken(token);

async function registerCommands() {
  try {
    await rest.put(Routes.applicationCommands(clientId), { body: commands });
    console.log('✅ Slash commands registered globally');
  } catch (e) {
    console.error('❌ Failed to register commands:', e);
  }
}

function loadFile(path, def) {
  try { return JSON.parse(fs.readFileSync(path)); }
  catch { return def; }
}

function saveFile(path, data) {
  fs.writeFileSync(path, JSON.stringify(data, null, 2));
}

let serverSettings = loadFile('./settings.json', {});
let statusSettings = loadFile('./status_settings.json', {});
const startTime = Date.now();

let twitchUsers = loadFile('./twitch_users.json', {});
let twitchLive = {};

function ensureServer(id) {
  if (!serverSettings[id]) serverSettings[id] = null;
  if (!twitchUsers[id])    twitchUsers[id] = [];
  if (!twitchLive[id])     twitchLive[id] = {};
}

function isAuth(member) {
  return (
    member.id === member.guild.ownerId ||
    member.permissions.has(PermissionsBitField.Flags.Administrator) ||
    member.roles.cache.some(r => r.name.toLowerCase() === 'moderator')
  );
}

async function sendStatusAlert(embed) {
  for (const [guildId, channelId] of Object.entries(statusSettings)) {
    if (!channelId) continue;
    try {
      const channel = client.channels.cache.get(channelId);
      if (channel) await channel.send({ embeds: [embed] });
    } catch {}
  }
}

let twitchToken = '';

async function getTwitchToken() {
  try {
    const res = await axios.post(
      `https://id.twitch.tv/oauth2/token?client_id=${twitchClientId}&client_secret=${twitchClientSecret}&grant_type=client_credentials`
    );
    twitchToken = res.data.access_token;
    console.log('✅ Twitch token updated');
  } catch (e) {
    console.error('❌ Twitch token error:', e.message);
  }
}

async function checkTwitch() {
  if (!twitchToken) return;
  for (const [guildId, channelId] of Object.entries(serverSettings)) {
    if (!channelId) continue;
    for (const user of twitchUsers[guildId] || []) {
      const username = user.toLowerCase();
      try {
        const headers = { 'Client-ID': twitchClientId, Authorization: `Bearer ${twitchToken}` };
        const userRes = await axios.get(`https://api.twitch.tv/helix/users?login=${username}`, { headers });
        if (!userRes.data.data[0]) continue;
        const userId = userRes.data.data[0].id;
        const streamRes = await axios.get(`https://api.twitch.tv/helix/streams?user_id=${userId}`, { headers });
        const live = streamRes.data.data.length > 0;
        const stream = streamRes.data.data[0] || {};
        if (live && !twitchLive[guildId][username]) {
          twitchLive[guildId][username] = true;
          const embed = new EmbedBuilder()
            .setColor('#9146FF')
            .setTitle('🟣 Twitch LIVE!')
            .setDescription(`**${username}** is live!\n${stream.title || ''}`)
            .setImage(stream.thumbnail_url
              ? stream.thumbnail_url.replace('{width}', '1280').replace('{height}', '720')
              : null)
            .setTimestamp();
          const channel = client.channels.cache.get(channelId);
          if (channel) channel.send({ content: '@everyone 🟣 LIVE NOW!', embeds: [embed] });
        }
        if (!live && twitchLive[guildId][username]) {
          twitchLive[guildId][username] = false;
        }
      } catch {}
    }
  }
}

client.on(Events.ClientReady, async () => {
  console.log(`✅ Logged in as ${client.user.tag}`);
  await registerCommands();
  await getTwitchToken();
  setInterval(getTwitchToken, 3600000);
  setInterval(() => { checkTwitch(); }, 60000);
  console.log('[Debug] Twitch users:', JSON.stringify(twitchUsers));
  console.log('[Debug] Alert channel settings:', JSON.stringify(serverSettings));
  checkTwitch();
});

client.on('shardDisconnect', () => {
  const embed = new EmbedBuilder()
    .setColor('#FF0000')
    .setTitle('🔴 Bot Offline')
    .setDescription('Bot has lost connection to Discord.')
    .setTimestamp();
  sendStatusAlert(embed);
});

client.on('shardReconnecting', () => {
  const embed = new EmbedBuilder()
    .setColor('#FFA500')
    .setTitle('🟡 Bot Reconnecting')
    .setDescription('Bot lost connection and is attempting to reconnect...')
    .setTimestamp();
  sendStatusAlert(embed);
});

client.on('shardResume', () => {
  const embed = new EmbedBuilder()
    .setColor('#00FF00')
    .setTitle('🟢 Bot Back Online')
    .setDescription('Bot has successfully reconnected to Discord.')
    .setTimestamp();
  sendStatusAlert(embed);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err);
  const embed = new EmbedBuilder()
    .setColor('#FF0000')
    .setTitle('🔴 Bot Crashed')
    .setDescription(`Bot encountered a fatal error and is going offline.\n` + err.message)
    .setTimestamp();
  sendStatusAlert(embed);
});

client.on(Events.InteractionCreate, async i => {
  if (!i.isChatInputCommand()) return;

  ensureServer(i.guildId);

  if (!isAuth(i.member)) {
    return i.reply({ content: '❌ ACCESS DENIED\nOnly Owner / Admin / Moderator', ephemeral: true });
  }

  try {
    if (i.commandName === 'ping') return i.reply('🏓 Pong!');

    if (i.commandName === 'help') {
      return i.reply(`📖 **Commands**

🟣 **Twitch:**
/twitchadd /twitchremove /twitchlist /twitch

🎵 **Music:**
/play /pause /resume /skip /stop /queue /nowplaying

⚙️ **Settings (Admin only):**
/setchannel /checkchannel /setstatuschannel /checkstatuschannel /delete /testlive /uptime /ping

`);
    }

    if (i.commandName === 'setchannel') {
      const channel = i.options.getChannel('channel');
      serverSettings[i.guildId] = channel.id;
      saveFile('./settings.json', serverSettings);
      return i.reply(`✅ Alert channel set to ${channel}`);
    }

    if (i.commandName === 'checkchannel') {
      if (!serverSettings[i.guildId]) return i.reply('❌ No channel set');
      return i.reply(`✅ Current channel: <#${serverSettings[i.guildId]}>`);
    }

    if (i.commandName === 'play') {
      const vc = i.member?.voice?.channel;
      if (!vc) return i.reply({ content: '❌ Join a voice channel first', ephemeral: true });
      const query = i.options.getString('query');
      await i.deferReply();
      try {
        const { track } = await Promise.race([
          player.play(vc, query, {
            nodeOptions: {
              metadata: { channel: i.channel },
              leaveOnEmpty: true,
              leaveOnEmptyCooldown: 5000,
              leaveOnEnd: false,
              volume: 80
            }
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Timed out after 15s')), 15000))
        ]);
        return i.editReply(`🎵 Added to queue: **${track.title}**`);
      } catch (e) {
        console.error('Play error:', e.message);
        return i.editReply(`❌ Could not play that: ${e.message}`);
      }
    }

    if (i.commandName === 'pause') {
      const queue = player.nodes.get(i.guildId);
      if (!queue?.isPlaying()) return i.reply({ content: '❌ Nothing playing', ephemeral: true });
      queue.node.pause();
      return i.reply('⏸️ Paused');
    }

    if (i.commandName === 'resume') {
      const queue = player.nodes.get(i.guildId);
      if (!queue) return i.reply({ content: '❌ Nothing playing', ephemeral: true });
      queue.node.resume();
      return i.reply('▶️ Resumed');
    }

    if (i.commandName === 'skip') {
      const queue = player.nodes.get(i.guildId);
      if (!queue?.isPlaying()) return i.reply({ content: '❌ Nothing playing', ephemeral: true });
      queue.node.skip();
      return i.reply('⏭️ Skipped');
    }

    if (i.commandName === 'stop') {
      const queue = player.nodes.get(i.guildId);
      if (!queue) return i.reply({ content: '❌ Nothing playing', ephemeral: true });
      queue.delete();
      return i.reply('⏹️ Stopped and cleared queue');
    }

    if (i.commandName === 'queue') {
      const queue = player.nodes.get(i.guildId);
      if (!queue || queue.tracks.size === 0) return i.reply('📭 Queue is empty');
      const tracks = queue.tracks.toArray().slice(0, 10)
        .map((t, idx) => `${idx + 1}. **${t.title}**`).join('\n');
      return i.reply(`📋 **Queue (${queue.tracks.size} tracks)**\n\n${tracks}${queue.tracks.size > 10 ? `\n...and ${queue.tracks.size - 10} more` : ''}`);
    }

    if (i.commandName === 'nowplaying') {
      const queue = player.nodes.get(i.guildId);
      if (!queue?.isPlaying()) return i.reply({ content: '❌ Nothing playing', ephemeral: true });
      const track = queue.currentTrack;
      const embed = new EmbedBuilder()
        .setColor('#5865F2')
        .setTitle('🎵 Now Playing')
        .setDescription(`**[${track.title}](${track.url})**`)
        .setThumbnail(track.thumbnail)
        .addFields(
          { name: 'Duration', value: track.duration, inline: true },
          { name: 'Requested by', value: track.requestedBy?.toString() || 'Unknown', inline: true }
        );
      return i.reply({ embeds: [embed] });
    }

    if (i.commandName === 'uptime') {
      const ms = Date.now() - startTime;
      const seconds = Math.floor(ms / 1000) % 60;
      const minutes = Math.floor(ms / 60000) % 60;
      const hours = Math.floor(ms / 3600000) % 24;
      const days = Math.floor(ms / 86400000);
      const parts = [];
      if (days) parts.push(`${days}d`);
      if (hours) parts.push(`${hours}h`);
      if (minutes) parts.push(`${minutes}m`);
      parts.push(`${seconds}s`);
      return i.reply(`⏱️ Bot has been online for **${parts.join(' ')}**`);
    }

    if (i.commandName === 'setstatuschannel') {
      if (!isAuth(i.member)) return i.reply({ content: '❌ Admin only', ephemeral: true });
      const channel = i.options.getChannel('channel');
      statusSettings[i.guildId] = channel.id;
      saveFile('./status_settings.json', statusSettings);
      return i.reply({ content: `✅ Bot status alerts will be sent to <#${channel.id}>`, ephemeral: true });
    }

    if (i.commandName === 'checkstatuschannel') {
      const channelId = statusSettings[i.guildId];
      return i.reply({ content: channelId ? `🔒 Status channel: <#${channelId}>` : '❌ No status channel set. Use /setstatuschannel.', ephemeral: true });
    }

    if (i.commandName === 'testlive') {
      if (!isAuth(i.member)) return i.reply({ content: '❌ Admin only', ephemeral: true });
      const platform = i.options.getString('platform');
      const channelId = serverSettings[i.guildId];
      if (!channelId) return i.reply({ content: '❌ No alert channel set. Use /setchannel first.', ephemeral: true });
      const alertChannel = client.channels.cache.get(channelId);
      if (!alertChannel) return i.reply({ content: '❌ Alert channel not found.', ephemeral: true });

      const embed = new EmbedBuilder()
        .setColor('#9146FF')
        .setTitle('🟣 Twitch LIVE! (TEST)')
        .setDescription(`**testuser** is live!\nTest stream title`)
        .setImage('https://static-cdn.jtvnw.net/previews-ttv/live_user_testuser-1280x720.jpg')
        .setFooter({ text: 'This is a test alert' })
        .setTimestamp();
      await alertChannel.send({ content: '@everyone 🟣 LIVE NOW!', embeds: [embed] });

      return i.reply({ content: `✅ Test twitch alert sent to <#${channelId}>`, ephemeral: true });
    }

    if (i.commandName === 'twitch') {
      const list = twitchUsers[i.guildId] || [];
      if (list.length === 0) return i.reply('📭 No Twitch users being tracked');
      const statuses = list.map(u => `• ${u} — ${twitchLive[i.guildId]?.[u] ? '🟣 LIVE' : '⚫ Offline'}`).join('\n');
      return i.reply(`🟣 **Twitch Status:**\n${statuses}`);
    }

    if (i.commandName === 'twitchlist') {
      const list = twitchUsers[i.guildId] || [];
      return i.reply(list.length ? `📋 Twitch users:\n${list.map(u => `• ${u}`).join('\n')}` : '📭 No Twitch users tracked');
    }

    if (i.commandName === 'twitchadd') {
      if (!isAuth(i.member)) return i.reply({ content: '❌ Admin only', ephemeral: true });
      const username = i.options.getString('username').toLowerCase();
      if (!twitchUsers[i.guildId].includes(username)) {
        twitchUsers[i.guildId].push(username);
        saveFile('./twitch_users.json', twitchUsers);
      }
      return i.reply(`✅ Added ${username} to Twitch tracking`);
    }

    if (i.commandName === 'twitchremove') {
      if (!isAuth(i.member)) return i.reply({ content: '❌ Admin only', ephemeral: true });
      const username = i.options.getString('username').toLowerCase();
      twitchUsers[i.guildId] = twitchUsers[i.guildId].filter(u => u !== username);
      saveFile('./twitch_users.json', twitchUsers);
      return i.reply(`✅ Removed ${username} from Twitch tracking`);
    }

    if (i.commandName === 'delete') {
      if (!isAuth(i.member)) return i.reply({ content: '❌ Admin only', ephemeral: true });
      try {
        const amount = i.options.getInteger('amount');
        const deleted = await i.channel.bulkDelete(amount, true);
        return i.reply({ content: `✅ Deleted ${deleted.size} messages`, ephemeral: true });
      } catch {
        return i.reply({ content: '❌ Cannot delete messages older than 14 days', ephemeral: true });
      }
    }

  } catch (e) {
    console.error('Command error:', e);
    if (!i.replied && !i.deferred) {
      i.reply({ content: '❌ Error occurred', ephemeral: true });
    } else if (i.deferred) {
      i.editReply('❌ Error occurred');
    }
  }
});

async function start() {
  await player.extractors.register(YoutubeExtractor, {});
  await player.extractors.register(SpotifyExtractor, {});
  await player.extractors.register(SoundCloudExtractor, {});
  await player.extractors.register(AppleMusicExtractor, {});
  console.log('✅ Music extractors registered');
  await client.login(token);
}

start().catch(e => {
  console.error('❌ Fatal startup error:', e);
  process.exit(1);
});

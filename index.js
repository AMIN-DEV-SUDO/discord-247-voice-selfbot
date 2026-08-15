require('dotenv').config();
const { Client, RichPresence } = require('discord.js-selfbot-v13');
const { joinVoiceChannel, VoiceConnectionStatus, entersState } = require('@discordjs/voice');

// ==================== ENHANCED CONFIGURATION ====================
const CONFIG = {
    TOKEN: process.env.DISCORD_TOKEN,
    VOICE_CHANNEL_ID: process.env.VOICE_CHANNEL_ID,
    RECONNECT_INTERVAL: 3000,
    SELF_DEAF: false,
    SELF_MUTE: false,
    SELF_VIDEO: false,
    
    // Rich Presence Customization
    APPLICATION_ID: '',                                 // Optional: Place Bot Application ID here for verified badge/icon
    ACTIVITY_NAME: 'Live',                       // Title of the activity
    DETAILS: 'Stream',                                // Main details line
    STATE: 'DND',                                       // Secondary status line
    
    // Direct Image URLs or Imgur/Discord CDN
    LARGE_IMAGE_URL: 'your link', 
    LARGE_IMAGE_TEXT: 'Watching Now',
    
    // Interactive Enhancements
    SHOW_ELAPSED_TIME: true,                             // Displays elapsed time counter (e.g. 01:23 elapsed)
    BUTTON_LABEL: 'Name of button',                       // Clickable button text
    BUTTON_URL: 'https://youtube.com'                   // Button destination URL
};
// ================================================================

if (!CONFIG.TOKEN || !CONFIG.VOICE_CHANNEL_ID) {
    console.error('[CRITICAL] Missing TOKEN or VOICE_CHANNEL_ID in .env file!');
    process.exit(1);
}

const client = new Client({
    checkUpdate: false,
    ws: {
        properties: {
            $os: 'Windows',
            $browser: 'Discord Client',
            $device: 'Discord Client',
        }
    }
});

let voiceConnection = null;
let isConnecting = false;
const startTime = Date.now();

async function connectToVoiceChannel() {
    if (isConnecting) return;
    isConnecting = true;

    try {
        const channel = await client.channels.fetch(CONFIG.VOICE_CHANNEL_ID).catch(() => null);

        if (!channel || !channel.isVoice()) {
            console.error('[ERROR] Voice channel not found or provided ID is invalid.');
            isConnecting = false;
            setTimeout(connectToVoiceChannel, CONFIG.RECONNECT_INTERVAL);
            return;
        }

        voiceConnection = joinVoiceChannel({
            channelId: channel.id,
            guildId: channel.guild.id,
            adapterCreator: channel.guild.voiceAdapterCreator,
            selfDeaf: CONFIG.SELF_DEAF,
            selfMute: CONFIG.SELF_MUTE,
            selfVideo: CONFIG.SELF_VIDEO
        });

        console.log(`[SUCCESS] Connected to: "${channel.name}" in server: "${channel.guild.name}"`);

        voiceConnection.on(VoiceConnectionStatus.Disconnected, async () => {
            console.warn('[WARN] Disconnected from voice channel. Reconnecting...');
            try {
                await Promise.race([
                    entersState(voiceConnection, VoiceConnectionStatus.Signalling, 5_000),
                    entersState(voiceConnection, VoiceConnectionStatus.Connecting, 5_000),
                ]);
            } catch (error) {
                cleanupAndReconnect();
            }
        });

        voiceConnection.on(VoiceConnectionStatus.Destroyed, () => {
            console.warn('[WARN] Connection destroyed. Re-initiating...');
            cleanupAndReconnect();
        });

        isConnecting = false;

    } catch (error) {
        console.error('[ERROR] Exception during voice connection:', error.message);
        cleanupAndReconnect();
    }
}

function cleanupAndReconnect() {
    if (voiceConnection) {
        try { voiceConnection.destroy(); } catch (_) {}
    }
    voiceConnection = null;
    isConnecting = false;
    setTimeout(connectToVoiceChannel, CONFIG.RECONNECT_INTERVAL);
}

function setWatchingPresence() {
    try {
        const presence = new RichPresence(client)
            .setType('WATCHING')
            .setName(CONFIG.ACTIVITY_NAME)
            .setDetails(CONFIG.DETAILS)
            .setState(CONFIG.STATE)
            .setAssetsLargeImage(CONFIG.LARGE_IMAGE_URL)
            .setAssetsLargeText(CONFIG.LARGE_IMAGE_TEXT);

        if (CONFIG.APPLICATION_ID) {
            presence.setApplicationId(CONFIG.APPLICATION_ID);
        }

        if (CONFIG.SHOW_ELAPSED_TIME) {
            presence.setStartTimestamp(startTime);
        }

        if (CONFIG.BUTTON_LABEL && CONFIG.BUTTON_URL) {
            presence.addButton(CONFIG.BUTTON_LABEL, CONFIG.BUTTON_URL);
        }

        client.user.setActivity(presence);
        console.log('[PRESENCE] Enhanced WATCHING presence applied successfully!');
    } catch (error) {
        console.error('[ERROR] Failed to set presence:', error.message);
    }
}

// Events
client.on('ready', () => {
    console.log(`[AUTH] Logged in successfully as: ${client.user.tag}`);
    setWatchingPresence();
    connectToVoiceChannel();
});

client.on('shardReconnecting', () => {
    console.warn('[NETWORK] Re-establishing Discord Gateway connection...');
});

client.on('shardResume', () => {
    console.log('[NETWORK] Gateway connection restored.');
    setWatchingPresence();
    if (!voiceConnection || voiceConnection.state.status === VoiceConnectionStatus.Destroyed) {
        connectToVoiceChannel();
    }
});

// Advanced Error Handling
process.on('unhandledRejection', (reason) => {
    if (reason && reason.toString().includes("reading 'all'")) return;
    console.error('[PREVENTED CRASH] Unhandled Rejection:', reason);
});

process.on('uncaughtException', (err) => {
    if (err && err.message && err.message.includes("reading 'all'")) return;
    console.error('[PREVENTED CRASH] Uncaught Exception:', err.message);
});

// Login
client.login(CONFIG.TOKEN).catch((err) => {
    console.error('[AUTH ERROR] Login failed:', err.message);
});
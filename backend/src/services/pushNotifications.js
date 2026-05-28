const { Expo } = require('expo-server-sdk');
const db = require('../db');

const expo = new Expo();

/**
 * Send a push notification to all devices registered for a user.
 * Quietly drops invalid tokens so they don't keep failing.
 */
async function notifyUser(userId, { title, body, data }) {
  const rows = db
    .prepare('SELECT id, expo_push_token FROM devices WHERE user_id = ?')
    .all(userId);
  if (!rows.length) return { sent: 0 };

  const valid = [];
  const invalid = [];
  for (const r of rows) {
    if (Expo.isExpoPushToken(r.expo_push_token)) valid.push(r);
    else invalid.push(r);
  }
  for (const r of invalid) {
    db.prepare('DELETE FROM devices WHERE id = ?').run(r.id);
  }

  const messages = valid.map((r) => ({
    to: r.expo_push_token,
    sound: 'default',
    title,
    body,
    data: data || {},
  }));

  let sent = 0;
  const chunks = expo.chunkPushNotifications(messages);
  for (const chunk of chunks) {
    try {
      const tickets = await expo.sendPushNotificationsAsync(chunk);
      tickets.forEach((t, i) => {
        if (t.status === 'ok') sent += 1;
        else if (t.status === 'error' && t.details?.error === 'DeviceNotRegistered') {
          // Clean up tokens that the push service has invalidated.
          db.prepare('DELETE FROM devices WHERE expo_push_token = ?').run(chunk[i].to);
        }
      });
    } catch (e) {
      console.error('Push send failed:', e.message);
    }
  }
  return { sent };
}

module.exports = { notifyUser };

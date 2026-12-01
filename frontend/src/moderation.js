// Shared bookkeeping for Twitch bans/timeouts (see backend/sessions.js's
// handleClearChat and backend/twitch.js's parseClearChat). Messages are tied
// to a user by the lowercase `login` PRIVMSG carries; the CLEARCHAT notice
// only has the login in its trailing parameter, while EventSub events only
// have a username, so both are normalized through moderationKey and compared
// case-insensitively.

export function moderationKey(source) {
  return String(source?.login || source?.username || "").trim().toLowerCase();
}

// Translates a backend "moderation" event into the in-memory entry the feed
// uses to decide whether a message belongs to a moderated user. `at` is the
// moment the notice arrived; anything the user sent earlier is greyed.
export function moderationEntryFromEvent(event, now = Date.now()) {
  if (!event || (event.kind !== "ban" && event.kind !== "timeout")) return null;
  const key = moderationKey(event);
  if (!key) return null;
  const duration = Number(event.duration);
  const hasDuration = Number.isFinite(duration) && duration > 0;
  return {
    key,
    kind: event.kind,
    duration: hasDuration ? duration : null,
    at: event.timestamp || now,
  };
}

// Whether an incoming message should be rendered as moderated. A message
// whose timestamp predates the notice was sent before the moderator acted
// (Twitch can deliver it after CLEARCHAT when the overlay delayed rendering),
// so it is still grayed. A newer timestamp means the user is able to talk
// again — an unban or an early un-timeout — and clears the stale entry.
export function shouldFlagMessage(entry, messageTimestamp) {
  if (!entry) return { moderated: false, stale: false };
  if (messageTimestamp && messageTimestamp <= entry.at) {
    return { moderated: true, stale: false };
  }
  return { moderated: false, stale: true };
}

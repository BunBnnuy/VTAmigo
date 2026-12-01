// Bans and timeouts arrive over IRC as CLEARCHAT (see backend/twitch.js).
// These pin the parse and the Activity Panel record; the overlay/dashboard
// side is covered by frontend tests and the chat.html markup assertions.
import { afterAll, describe, expect, it } from "vitest";

const { parseClearChat } = require("../twitch");
const sessions = require("../sessions");
const activity = require("../activity");
const { db } = require("../db");

const TWITCH_ID = "moderation-test";

afterAll(() => {
  db.prepare(`DELETE FROM activity_events WHERE twitchId = ?`).run(TWITCH_ID);
});

describe("parseClearChat", () => {
  it("parses a timeout, including its duration in seconds", () => {
    const clear = parseClearChat(
      "@ban-duration=600;room-id=123;target-user-id=42;tmi-sent-ts=1681057151588 " +
        ":tmi.twitch.tv CLEARCHAT #channel :troll_user"
    );
    expect(clear).toEqual({
      channel: "channel",
      username: "troll_user",
      targetUserId: "42",
      roomId: "123",
      timestamp: 1681057151588,
      duration: 600,
    });
  });

  it("parses a permanent ban as having no duration", () => {
    const clear = parseClearChat(
      "@room-id=123;target-user-id=42;tmi-sent-ts=1681057151588 " +
        ":tmi.twitch.tv CLEARCHAT #channel :troll_user"
    );
    expect(clear).toMatchObject({ username: "troll_user", duration: null, targetUserId: "42" });
  });

  it("keeps a whole-channel clear distinguishable by its empty username", () => {
    expect(parseClearChat(":tmi.twitch.tv CLEARCHAT #channel")).toMatchObject({ username: "" });
  });

  it("rejects lines that aren't CLEARCHAT", () => {
    expect(parseClearChat(":tmi.twitch.tv CLEARMSG #channel :hello")).toBeNull();
    expect(parseClearChat("")).toBeNull();
  });
});

describe("handleClearChat", () => {
  it("broadcasts the moderation to that account's sockets only", () => {
    const toAccount = [];
    const toOther = [];
    sessions.attach({
      server: null,
      wss: {
        clients: [
          { readyState: 1, twitchId: TWITCH_ID, send: (raw) => toAccount.push(JSON.parse(raw)) },
          { readyState: 1, twitchId: "someone-else", send: (raw) => toOther.push(JSON.parse(raw)) },
        ],
      },
    });

    sessions.handleClearChat(TWITCH_ID, { username: "ChatGremlin", duration: 300, targetUserId: "7" });

    const message = toAccount.find((m) => m.type === "moderation");
    expect(message).toMatchObject({
      event: { kind: "timeout", username: "chatgremlin", duration: 300, userId: "7" },
    });
    expect(toOther).toEqual([]);
    sessions.attach({ server: null, wss: null });
  });

  it("records a timeout in the Activity Panel", () => {
    const event = sessions.handleClearChat(TWITCH_ID, {
      username: "Troll_User",
      duration: 600,
      targetUserId: "42",
    });
    expect(event).toMatchObject({
      kind: "timeout",
      username: "troll_user",
      login: "troll_user",
      duration: 600,
      userId: "42",
    });

    const recorded = activity.getRecent(TWITCH_ID, 10)
      .find((e) => e.kind === "timeout" && e.username === "troll_user");
    expect(recorded).toMatchObject({ username: "troll_user", duration: 600 });
  });

  it("records a permanent ban with a null duration", () => {
    const event = sessions.handleClearChat(TWITCH_ID, { username: "RuleBreaker", duration: null });
    expect(event).toMatchObject({ kind: "ban", username: "rulebreaker", duration: null });

    const recorded = activity.getRecent(TWITCH_ID, 10).find((e) => e.kind === "ban");
    expect(recorded).toMatchObject({ username: "rulebreaker", duration: null });
  });

  it("ignores a whole-channel clear instead of logging an anonymous ban", () => {
    const before = activity.getRecent(TWITCH_ID, 99).length;
    expect(sessions.handleClearChat(TWITCH_ID, { username: "", duration: null })).toBeNull();
    expect(activity.getRecent(TWITCH_ID, 99).length).toBe(before);
  });
});

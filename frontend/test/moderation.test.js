// The chat feed grays messages from users the streamer banned or timed out.
// Twitch's CLEARCHAT notice has no display name, so matching happens on the
// lowercase login both the notice and every PRIVMSG carry.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { render } from "@testing-library/react";
import ChatFeed from "../src/ChatFeed.jsx";
import {
  moderationEntryFromEvent,
  moderationKey,
  shouldFlagMessage,
} from "../src/moderation.js";

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

describe("moderation state", () => {
  it("uses the login, or the username for EventSub rows", () => {
    expect(moderationKey({ login: "Troll_User", username: "TrollUser" })).toBe("troll_user");
    expect(moderationKey({ username: "TrollUser" })).toBe("trolluser");
    expect(moderationKey({})).toBe("");
  });

  it("keeps a timeout's duration and a ban's null duration", () => {
    const timeout = moderationEntryFromEvent({
      kind: "timeout", username: "troll", duration: 600, timestamp: 1_000_000,
    });
    expect(timeout).toMatchObject({ kind: "timeout", duration: 600, at: 1_000_000 });
    expect(shouldFlagMessage(timeout, 999_000, 1_200_000)).toEqual({ moderated: true, stale: false });
    expect(shouldFlagMessage(timeout, 1_100_000, 1_200_000)).toEqual({ moderated: false, stale: true });
    expect(shouldFlagMessage(timeout, 1_700_000, 1_700_000)).toEqual({ moderated: false, stale: true });

    expect(moderationEntryFromEvent({
      kind: "ban", username: "troll", timestamp: 1_000_000,
    })).toMatchObject({ kind: "ban", duration: null, at: 1_000_000 });
  });

  it("does not flag a message sent after the notice (the user can talk again)", () => {
    const entry = moderationEntryFromEvent({ kind: "ban", username: "troll", timestamp: 1_000_000 });
    expect(shouldFlagMessage(entry, 1_000_500)).toEqual({ moderated: false, stale: true });
    expect(shouldFlagMessage(entry, 999_000)).toEqual({ moderated: true, stale: false });
  });

  it("ignores events that aren't bans or timeouts", () => {
    expect(moderationEntryFromEvent({ kind: "follow", username: "fan" })).toBeNull();
  });
});

describe("ChatFeed moderated messages", () => {
  it("renders the message muted with a reason glyph", () => {
    const message = {
      id: "1",
      timestamp: Date.now(),
      username: "TrollUser",
      color: "#ff0000",
      text: "something rude",
      isModerated: true,
      moderationKind: "timeout",
    };
    const { container, getByTitle } = render(
      createElement(ChatFeed, { messages: [message], lang: "en" })
    );

    expect(getByTitle("Message from a banned or timed-out user")).toBeTruthy();
    const user = [...container.querySelectorAll("span")].find((el) => el.textContent === "TrollUser");
    expect(user?.style.color).toBe("var(--text-muted)");
    const row = container.querySelector('[data-moderated="true"]');
    expect(row?.style.opacity).toBe("0.55");
  });
});

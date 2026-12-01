// The Activity panel shows the moderation actions the chat surfaces react to,
// with the timeout length rendered from Twitch's seconds.
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { render } from "@testing-library/react";
import ActivityPanel from "../src/ActivityPanel.jsx";

const now = Date.now();

describe("ActivityPanel moderation entries", () => {
  it("describes a ban", () => {
    const { container } = render(createElement(ActivityPanel, {
      lang: "es",
      events: [{ id: "1", timestamp: now, kind: "ban", username: "troll" }],
    }));
    expect(container.textContent).toContain("troll");
    expect(container.textContent).toContain("fue baneado del chat");
  });

  it("renders a timeout length in the coarsest sensible unit", () => {
    const { container } = render(createElement(ActivityPanel, {
      lang: "es",
      events: [
        { id: "1", timestamp: now, kind: "timeout", username: "troll", duration: 600 },
        { id: "2", timestamp: now, kind: "timeout", username: "other", duration: 3660 },
      ],
    }));
    expect(container.textContent).toContain("fue silenciado durante 10 min");
    expect(container.textContent).toContain("fue silenciado durante 1 h 1 min");
  });
});

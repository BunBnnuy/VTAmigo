import React from "react";
import { Heart, Star, Repeat, Gift, Rocket, Gem, Trophy, Sparkles, Flame, Ban, Clock } from "lucide-react";
import { useTranslation } from "./i18n/index.js";

const KIND_ICON = {
  follow: Heart,
  sub: Star,
  resub: Repeat,
  giftsub: Gift,
  raid: Rocket,
  cheer: Gem,
  streak: Flame,
  redeem: Trophy,
  ban: Ban,
  timeout: Clock,
};

const KIND_COLOR = {
  follow: "var(--accent)",
  sub: "var(--yellow)",
  resub: "var(--yellow)",
  giftsub: "var(--yellow)",
  raid: "var(--green)",
  cheer: "var(--accent-light)",
  streak: "var(--yellow)",
  redeem: "var(--accent)",
  ban: "var(--red)",
  timeout: "var(--yellow)",
};

function formatTime(ts) {
  const date = new Date(ts);
  const datePart = date.toLocaleDateString([], { month: "short", day: "numeric" });
  const timePart = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  return `${datePart}, ${timePart}`;
}

// Twitch reports timeout lengths in seconds; the panel reads better in the
// coarsest unit that still fits (10 min, 1 h 5 min, 45 s).
function formatDuration(seconds, t) {
  const total = Math.max(1, Math.round(Number(seconds) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours && minutes) return t("activityPanel.durationHoursMinutes", { hours, minutes });
  if (hours) return t("activityPanel.durationHours", { hours });
  if (minutes) return t("activityPanel.durationMinutes", { minutes });
  return t("activityPanel.durationSeconds", { seconds: secs });
}

function describeEvent(event, t) {
  switch (event.kind) {
    case "follow":
      return t("activityPanel.follow");
    case "sub":
      return t(event.isGift ? "activityPanel.subGift" : "activityPanel.sub", { tier: event.tier });
    case "resub":
      return t(event.months === 1 ? "activityPanel.resubOne" : "activityPanel.resubMany", { months: event.months });
    case "giftsub":
      return t(event.count === 1 ? "activityPanel.giftSubOne" : "activityPanel.giftSubMany", { count: event.count });
    case "raid":
      return t(event.viewers === 1 ? "activityPanel.raidOne" : "activityPanel.raidMany", { viewers: event.viewers });
    case "cheer":
      return t("activityPanel.cheer", { bits: event.bits });
    case "streak":
      return t("activityPanel.streak", { count: event.streak });
    case "redeem":
      return t("activityPanel.redeem", { reward: event.rewardTitle });
    case "ban":
      return t("activityPanel.ban");
    case "timeout":
      return t("activityPanel.timeout", { duration: formatDuration(event.duration, t) });
    default:
      return t("activityPanel.default");
  }
}

export default function ActivityPanel({ events = [], lang }) {
  const { t } = useTranslation(lang);
  const sorted = [...events].slice(-30).reverse();

  return (
    <div style={styles.panel}>
      <div style={styles.header}>
        <span style={styles.title}>{t("activityPanel.title")}</span>
        <span style={styles.count}>{sorted.length}</span>
      </div>
      <div style={styles.list}>
        {sorted.length === 0 && (
          <div style={styles.empty}>{t("activityPanel.empty")}</div>
        )}
        {sorted.map((event) => {
          const IconComp = KIND_ICON[event.kind] || Sparkles;
          return (
          <div key={event.id} style={{ ...styles.row, borderLeftColor: KIND_COLOR[event.kind] || "var(--border)" }}>
            <span style={styles.icon}><IconComp size={16} /></span>
            <div style={styles.rowBody}>
              <div style={styles.rowTop}>
                <span style={styles.username}>{event.username || t("activityPanel.anonymous")}</span>
                <span style={styles.time}>{formatTime(event.timestamp)}</span>
              </div>
              <div style={styles.desc}>{describeEvent(event, t)}</div>
              {event.message && <div style={styles.message}>&quot;{event.message}&quot;</div>}
              {event.kind === "redeem" && event.text && <div style={styles.message}>&quot;{event.text}&quot;</div>}
            </div>
          </div>
          );
        })}
      </div>
    </div>
  );
}

const styles = {
  panel: {
    display: "flex",
    flexDirection: "column",
    height: "100%",
    overflow: "hidden",
  },
  header: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "12px 14px",
    borderBottom: "1px solid var(--border)",
  },
  title: {
    fontWeight: 700,
    fontSize: 13,
    color: "var(--accent-light)",
  },
  count: {
    marginLeft: "auto",
    fontSize: 11,
    color: "var(--text-muted)",
    background: "var(--surface2)",
    borderRadius: 10,
    padding: "1px 8px",
  },
  list: {
    flex: 1,
    overflowY: "auto",
    padding: "10px 12px",
    display: "flex",
    flexDirection: "column",
    gap: 8,
  },
  empty: {
    color: "var(--text-muted)",
    textAlign: "center",
    marginTop: 40,
    fontSize: 13,
  },
  row: {
    display: "flex",
    gap: 8,
    background: "var(--surface2)",
    border: "1px solid var(--border)",
    borderLeft: "3px solid",
    borderRadius: 6,
    padding: "8px 10px",
  },
  icon: {
    fontSize: 16,
    lineHeight: 1,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
  },
  rowTop: {
    display: "flex",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 6,
  },
  username: {
    fontWeight: 700,
    fontSize: 13,
    color: "var(--text)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  time: {
    fontSize: 10,
    color: "var(--text-muted)",
    flexShrink: 0,
  },
  desc: {
    fontSize: 12,
    color: "var(--text-muted)",
    marginTop: 2,
  },
  message: {
    fontSize: 12,
    color: "var(--text)",
    fontStyle: "italic",
    marginTop: 4,
  },
};

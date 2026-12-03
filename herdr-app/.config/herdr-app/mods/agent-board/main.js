// Agents as cards in three columns: Needs you, Working, Done. Click a card to show that agent.

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, run, theme, setAgentOrder } from "herdr";

// Idle = done and already seen, so it lives in Done (dimmed).
const COLUMNS = [
  { title: "Needs you", statuses: ["blocked"], color: "blocked" },
  { title: "Working", statuses: ["working"], color: "working" },
  { title: "Done", statuses: ["done", "idle"], color: "done" },
];

function ago(since) {
  if (!since) return "";
  const m = Math.floor((Date.now() - since) / 60000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

function icon(p, color) {
  if (!p?.icon) return null;
  return p.tint ? svg(p.icon).size(14).flex_none().text_color(color) : image(p.icon).w(14).h(14).flex_none();
}

export default class AgentBoard extends View {
  init(_props, cx) {
    cx.timer.every(30000, (cx) => cx.notify()); // only for the "5m ago" labels
  }

  card(a, t, accent) {
    const seen = a.status === "idle";
    return v_flex()
      .id(`card-${a.address}`)
      .flex_none()
      .gap(6)
      .p(10)
      .rounded(8)
      .bg(a.focused ? t.selected : t.surface)
      .border(1)
      .border_color(a.focused ? accent : t.border)
      .border_l(3)
      .hover((s) => s.bg(t.hover))
      .on_click(() => run("agent.focus", { terminal: a.address }))
      .child(
        h_flex().gap(6).items_center()
          .child(icon(a.program, seen ? t.dim : t.foreground))
          .child(div().flex_1().truncate().text_size(13).font_semibold()
            .text_color(seen ? t.muted : t.foreground)
            .child(a.pane_name || a.title || a.program?.name || a.address))
          .when(a.pinned, (el) => el.child(div().text_size(11).text_color(t.dim).child("📌")))
          .child(div().flex_none().text_size(11).text_color(t.dim).child(ago(a.since))))
      .child(div().truncate().text_size(11.5).text_color(t.dim)
        .child(`${a.space_name} · ${a.tab_name || `tab ${a.tab_index + 1}`} · ${a.program?.name ?? ""}`));
  }

  render() {
    const t = theme();
    const all = agents();
    const cols = COLUMNS.map((c) => ({
      ...c,
      // pinned first, then most recently changed
      items: all.filter((a) => c.statuses.includes(a.status))
        .sort((x, y) => (y.pinned - x.pinned) || (y.seq - x.seq)),
    }));
    setAgentOrder(cols.flatMap((c) => c.items.map((a) => a.address)));

    return h_flex().size_full().bg(t.canvas).p(10).gap(10).items_start().children(cols.map((c) => {
      const accent = t[c.color] ?? t.accent;
      return v_flex().id(`col-${c.title}`).flex_1().h_full().min_w(0).gap(8)
        .child(h_flex().flex_none().gap(8).items_center().px(4).pb(2)
          .child(div().size(8).rounded(4).bg(accent))
          .child(div().text_size(12.5).font_semibold().text_color(t.foreground).child(c.title))
          .child(div().text_size(12).text_color(t.dim).child(String(c.items.length))))
        .child(v_flex().id(`list-${c.title}`).flex_1().min_h(0).gap(6).overflow_y_scrollbar()
          .children(c.items.length
            ? c.items.map((a) => this.card(a, t, accent))
            : [div().p(10).text_size(12).text_color(t.dim).child("Nothing here")]));
    }));
  }
}

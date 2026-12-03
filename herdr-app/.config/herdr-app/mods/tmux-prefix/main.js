// tmux-style prefix: ctrl-b opens this popup, the next key runs the action (from ~/dotfiles/tmux tmux.conf).

import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { run, props, closeOverlay, focused, home, theme, nextCommand, panes } from "herdr";

// tmux display-popup -E: a terminal that closes when the program exits.
// No folder by default: Herdr inherits the focused pane's and falls back to home if that
// one can't be used (an explicit focused().cwd failed on Windows with "directory name is invalid").
const open = (argv, folder) => () => run("terminal.open", folder ? { argv, folder, place: "tab" } : { argv, place: "tab" });
const edit = (file) => () => open(["nvim", home() + file], home() + file.replace(/[\\/][^\\/]*$/, ""))();

const DOTFILES = [
  ["t", "tmux.conf", edit("/dotfiles/tmux/.config/tmux/tmux.conf")],
  ["n", "nvim init.lua", edit("/AppData/Local/nvim/init.lua")],
  ["k", "herdr keys.json", edit("/.config/herdr-app/keys.json")],
];

// tmux session = Herdr space, window = tab.
const SESSIONS = [
  ["n", "New", () => run("space.new", {})],
  ["r", "Rename", () => run("space.rename", {})],
  ["k", "Kill", () => run("space.close", {})],
  ["p", "Previous", () => run("space.prev", {})],
  ["x", "Next", () => run("space.next", {})],
  ["l", "List", () => run("mod.open", { name: "picker" })],
];

const ROOT = [
  ["h", "Pane left", () => run("pane.go", { direction: "left" })],
  ["j", "Pane down", () => run("pane.go", { direction: "down" })],
  ["k", "Pane up", () => run("pane.go", { direction: "up" })],
  ["l", "Pane right", () => run("pane.go", { direction: "right" })],
  ["|", "Split right", () => run("pane.split", { direction: "right" })],
  ["-", "Split down", () => run("pane.split", { direction: "down" })],
  ["z", "Zoom pane", () => run("pane.zoom", {})],
  ["x", "Close pane", () => run("pane.close", {})],
  ["c", "New tab", () => run("tab.new", {})],
  ["n", "Next tab", () => run("tab.next", {})],
  ["p", "Previous tab", () => run("tab.prev", {})],
  ["b", "Previous tab", () => run("tab.prev", {})],
  ["&", "Close tab", () => run("tab.close", {})],
  [",", "Rename tab", () => run("tab.rename", {})],
  [".", "Rename space", () => run("space.rename", {})],
  ["1-9", "Go to tab", null],
  ["enter", "Search scrollback", () => run("terminal.search", {})],
  ["t", "Shell below", () => run("pane.split", { direction: "down" })],
  ["g", "Lazygit", open(["lazygit"])],
  ["F", "Yazi (q cds here)", (terminal) => {
    // In a shell, type the rc files' `y` wrapper so quitting yazi with q changes this shell's folder.
    const p = panes().find((p) => p.terminal === terminal);
    // Inside tmux, its title "session:window:name" names the active pane's program (verse:2:zsh).
    // shortcut: relies on tmux's default set-titles-string + automatic-rename; widen if titles change.
    const shell = p?.program?.shell || (p?.program?.key === "tmux" && /^[^:]*:\d+:(zsh|bash|fish|sh)\b/.test(p.title));
    if (!shell) return open(["yazi"])();
    for (const keys of ["y", "enter"]) run("terminal.send_key", { keys, terminal });
  }],
  ["s", "Switch space", () => run("mod.open", { name: "picker" })],
  ["w", "Switch space", () => run("mod.open", { name: "picker" })],
  ["e", "Sessions…", SESSIONS],
  ["D", "Dotfiles…", DOTFILES],
  ["?", "Help", () => run("app.help", {})],
  ["ctrl-b", "Send ctrl-b", null], // handled by passthrough()
];

// What a key event means as a menu key: "F", "|", "enter", "ctrl-b".
function keyName(e) {
  if (e.modifiers.control) return `ctrl-${e.key}`;
  if (e.key === "enter") return "enter";
  return e.key_char ?? e.key;
}

export function find(menu, key) {
  if (/^[1-9]$/.test(key) && menu === ROOT) return () => run("tab.select", { index: Number(key) });
  return menu.find(([k]) => k === key)?.[2] ?? null;
}

export default class TmuxPrefix extends View {
  init(_props, cx) {
    this.menu = ROOT;
    this.title = "Prefix";
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.terminal = focused()?.terminal; // the pane ctrl-b was pressed in
    // The second ctrl-b arrives here via keys.json's "mod:tmux-prefix" section,
    // since the global ctrl-b would just toggle this popup closed.
    cx.spawn(async () => {
      for (;;) if ((await nextCommand()) === "passthrough") this.passthrough();
    });
  }

  passthrough() {
    closeOverlay(props().overlay);
    if (this.terminal) run("terminal.send_key", { keys: "ctrl-b", terminal: this.terminal });
  }

  press(e, cx) {
    if (e.key === "escape" || ["shift", "control", "alt"].includes(e.key)) return;
    if (keyName(e) === "ctrl-b") return this.passthrough();
    const action = find(this.menu, keyName(e));
    if (Array.isArray(action)) {
      this.menu = action;
      this.title = ROOT.find(([, , a]) => a === action)[1].replace("…", "");
      cx.notify();
      return;
    }
    closeOverlay(props().overlay); // any other key cancels, like tmux
    action?.(this.terminal);
  }

  render() {
    const t = theme();
    return v_flex().id("tmux-prefix").track_focus(this.handle).on_key_down((e, cx) => this.press(e, cx))
      .w_full().bg(t.popover).p(8).gap(1).text_size(12.5)
      .child(div().px(6).pb(4).text_size(11).text_color(t.dim).child(this.title))
      .child(h_flex().flex_wrap().children(this.menu.map(([k, label]) =>
        h_flex().w_1_2().gap(8).px(6).h(22).items_center()
          .child(div().w(40).flex_none().text_color(t.accent).font_semibold().child(k))
          .child(div().flex_1().truncate().text_color(t.foreground).child(label)))));
  }
}

// Self-check: each key maps once per menu, and digits pick tabs.
for (const menu of [ROOT, SESSIONS, DOTFILES]) {
  const keys = menu.map(([k]) => k);
  if (new Set(keys).size !== keys.length) throw new Error(`tmux-prefix: duplicate key in ${keys}`);
}
if (typeof find(ROOT, "3") !== "function" || find(ROOT, "Q") !== null) throw new Error("tmux-prefix: find() broken");

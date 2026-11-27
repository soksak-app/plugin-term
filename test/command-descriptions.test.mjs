import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const manifest = JSON.parse(readFileSync(new URL("../plugin.json", import.meta.url), "utf8"));
const command = (name) => manifest.exposes.commands.find((entry) => entry.name === name);

// The read modes of core docs/spec/terminal-read.md: each read command states its mode, what it is used for and what it cannot
// see, and the next mode, so that an agent takes the first mode that holds the text that it needs.
test("the read commands state their read mode, its use and what it cannot see", () => {
  const read = command("term.screen.read").description;
  assert.match(read, /Read mode Visible/, read);
  assert.match(read, /cannot see the rows above the viewport/, read);
  assert.match(read, /term\.screen\.rows/, read);
  const rows = command("term.screen.rows").description;
  assert.match(rows, /Read mode Kept rows/, rows);
  assert.match(rows, /screen is primary or alternate/, rows);
  assert.match(rows, /no input reaches the program/, rows);
  assert.match(rows, /cannot see the rows that the program never drew/, rows);
  assert.match(rows, /alternate\.active/, rows);
});

test("term.screen.rows declares screen as a parameter of two values that it requires", () => {
  const { params } = command("term.screen.rows");
  assert.deepEqual(params.properties.screen, { type: "string", enum: ["primary", "alternate"] });
  // The schema form of a manifest has no required list, so the description states that screen is required.
  assert.match(command("term.screen.rows").description, /screen is required/);
});

test("term.session declares the members that choose a read mode", () => {
  const session = manifest.exposes.status.find((entry) => entry.name === "term.session");
  const { properties } = session.schema;
  assert.deepEqual(Object.keys(properties.scrollback.properties), ["offset", "history", "dropped"]);
  assert.deepEqual(Object.keys(properties.alternate.properties), ["active", "history", "dropped"]);
  for (const member of ["alternate", "dropped"]) assert.match(session.description, new RegExp(member), member);
});

// The process list of core docs/spec/process-list.md: term.session declares the foreground program and the background jobs
// in the form of a process, and term.process.list returns both.
const PROCESS_MEMBERS = ["group", "pid", "command", "arguments", "cwd", "started", "error"];
test("term.session and term.process.list declare the foreground program and the background jobs", () => {
  const session = manifest.exposes.status.find((entry) => entry.name === "term.session");
  const { properties } = session.schema;
  assert.deepEqual(Object.keys(properties.foreground.properties), PROCESS_MEMBERS);
  assert.deepEqual(Object.keys(properties.background.items.properties), [...PROCESS_MEMBERS, "state"]);
  assert.deepEqual(properties.background.items.properties.state, { type: "string", enum: ["running", "stopped"] });
  for (const member of ["foreground", "background", "term.process.list"]) assert.match(session.description, new RegExp(member), member);
  const list = command("term.process.list");
  assert.deepEqual(list.params, { type: "object", properties: {} });
  assert.deepEqual(list.result.properties.foreground, properties.foreground);
  assert.deepEqual(list.result.properties.background, { ...properties.background, type: "array" }, "the command always returns the jobs");
  for (const text of [/foreground program/, /background jobs/, /arguments/, /group/]) assert.match(list.description, text, list.description);
});

// The program scroll of core docs/spec/terminal-read.md#program-scroll: the description states the mode, that input reaches the
// program, the restore, and the modes to take first.
const params = (entry) => entry.params.properties;
test("term.screen.scroll.read states the read mode Program scroll and declares by and the quiet setting", () => {
  const scroll = command("term.screen.scroll.read");
  assert.match(scroll.description, /Read mode Program scroll/, scroll.description);
  assert.match(scroll.description, /input reaches the program/, scroll.description);
  assert.match(scroll.description, /restored/, scroll.description);
  assert.match(scroll.description, /term\.screen\.rows/, scroll.description);
  assert.deepEqual(params(scroll), { by: { type: "integer" } });
  // The schema form of a manifest has no required list and no bounds, so the description states them.
  assert.match(scroll.description, /by is required, an integer from -1000 to 1000 other than 0/, scroll.description);
  const quiet = manifest.settings.flatMap((page) => page.sections.flatMap((section) => section.items)).find((item) => item.key === "scrollReadQuiet");
  assert.deepEqual({ component: quiet.component, default: quiet.default, min: quiet.min, max: quiet.max },
    { component: "Number", default: 6, min: 1, max: 120 });
  assert.match(command("term.screen.rows").description, /term\.screen\.scroll\.read/);
});

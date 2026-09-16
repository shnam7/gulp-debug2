import { Buffer } from "node:buffer";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { Mutex } from "@wicle/mutex";
import { pEvent } from "p-event";
import stripAnsi from "strip-ansi";
import Vinyl from "vinyl";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import debug from "../src/index.ts";

const __pathname = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__pathname) as string;

const file = new Vinyl({
  cwd: __dirname,
  base: __dirname,
  path: path.join(__dirname, "foo.js"),
  stat: fs.statSync(__pathname),
  contents: Buffer.from("Lorem ipsum dolor sit amet, consectetuer adipiscing elit."),
});

let messages: string[] = [];
const originalArgv = [...process.argv];

function logger(message: string = "") {
  messages.push(stripAnsi(message) as string);
}

beforeEach(() => {
  messages = [];
});

afterEach(() => {
  process.argv = [...originalArgv];
  vi.restoreAllMocks();
});

test("output debug info", async () => {
  const stream = debug({
    logger,
    title: "unicorn:",
  });
  const finish = pEvent(stream, "finish");
  stream.end(file);
  await finish;

  expect(messages[0]).toBe("unicorn: tests/foo.js");
});

test("output singular item count", async () => {
  const stream = debug({
    logger,
    title: "unicorn:",
  });
  const finish = pEvent(stream, "finish");
  stream.end(file);
  await finish;

  expect(messages.at(-1)).toBe("unicorn: 1 item");
});

test("output zero item count", async () => {
  const stream = debug({
    logger,
    title: "unicorn:",
  });
  const finish = pEvent(stream, "finish");
  stream.end();
  await finish;

  expect(messages.at(-1)).toBe("unicorn: 0 items");
});

test("output plural item count", async () => {
  const stream = debug({
    logger,
    title: "unicorn:",
  });
  const finish = pEvent(stream, "finish");

  stream.write(file);
  stream.end(file);
  await finish;

  expect(messages.at(-1)).toBe("unicorn: 2 items");
});

test("do not output file names when `showFiles` is false", async () => {
  const stream = debug({
    logger,
    title: "unicorn:",
    showFiles: false,
  });
  const finish = pEvent(stream, "finish");

  stream.end(file);
  await finish;
  expect(messages.length).toBe(1);
  expect(messages[0]).toBe("unicorn: 1 item");
});

test("using the default logger", async () => {
  let lastMessage = "";
  vi.spyOn(console, "log").mockImplementation((m: string) => {
    lastMessage = stripAnsi(m);
  });

  const stream = debug();
  const finish = pEvent(stream, "finish");
  stream.end(file);
  await finish;

  expect(lastMessage).toBe("gulp-debug: 1 item");
});

test("do not output count when `showCount` is false", async () => {
  const stream = debug({
    logger,
    title: "unicorn:",
    showCount: false,
  });
  const finish = pEvent(stream, "finish");

  stream.write(file);
  stream.end(file);
  await finish;

  expect(messages).toEqual(["unicorn: tests/foo.js", "unicorn: tests/foo.js"]);
});

test("mutex sync output", async () => {
  const mutex = new Mutex();

  // stream #1
  const stream1 = debug({
    logger,
    title: "unicorn1:",
    mutex,
  });
  const stream2 = debug({
    logger,
    title: "unicorn2:",
    mutex,
  });

  const finish1 = pEvent(stream1, "finish");
  const finish2 = pEvent(stream2, "finish");
  stream1.end(file);
  stream2.end(file);
  await finish1;
  await finish2;

  // Output should come in order (unicon1, unicon2, ...)
  expect(messages[0]).toBe("unicorn1: tests/foo.js");
  expect(messages[1]).toBe("unicorn1: 1 item");
  expect(messages[2]).toBe("unicorn2: tests/foo.js");
  expect(messages[3]).toBe("unicorn2: 1 item");
});

test("does not unlock mutex for an empty stream", async () => {
  const mutex = new Mutex();
  const emptyStream = debug({ logger, mutex });
  const finishEmptyStream = pEvent(emptyStream, "finish");

  emptyStream.end();
  await finishEmptyStream;

  const stream = debug({ logger, title: "unicorn:", mutex });
  const finish = pEvent(stream, "finish");
  stream.end(file);
  await finish;

  expect(messages).toEqual(["gulp-debug: 0 items", "unicorn: tests/foo.js", "unicorn: 1 item"]);
});

test("unlocks mutex when stream is destroyed", async () => {
  const mutex = new Mutex();
  const unlock = vi.spyOn(mutex, "unlock");
  const stream = debug({ logger, mutex });
  const close = new Promise<void>((resolve) => stream.once("close", resolve));
  const transformed = pEvent(stream, "data");

  stream.on("error", () => {});
  stream.write(file);
  await transformed;
  stream.destroy(new Error("test error"));
  await close;

  expect(unlock).toHaveBeenCalledTimes(1);
});

test("accept string in place of options", async () => {
  const stream = debug("unicorn-1:", { logger });
  const finish = pEvent(stream, "finish");
  stream.end(file);
  await finish;

  expect(messages[0]).toBe("unicorn-1: tests/foo.js");
});

test("output with verbose option enabled", async () => {
  process.argv.push("--verbose");
  const stream = debug("unicorn-1:", { logger });
  const finish = pEvent(stream, "finish");
  stream.end(file);
  await finish;

  expect(messages[0]?.includes("stat: ")).toBeTruthy();
});

test("output file without a path with verbose message", async () => {
  process.argv.push("--verbose");
  const stream = debug("unicorn:", { logger });
  const finish = pEvent(stream, "finish");
  stream.end(new Vinyl({}));
  await finish;

  expect(messages[0]?.includes("path: ")).toBeFalsy();
});

test("output file without a path in minimal mode", async () => {
  const stream = debug({ logger, title: "unicorn:" });
  const finish = pEvent(stream, "finish");
  stream.end(new Vinyl({}));
  await finish;

  expect(messages[0]).toBe("unicorn: ");
});

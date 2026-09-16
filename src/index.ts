import path from "node:path";
import process from "node:process";
import { Transform, type TransformCallback } from "node:stream";
import type { Mutex } from "@wicle/mutex";
import chalk from "chalk";
import stringify from "stringify-object";
import tildify from "tildify";
import type Vinyl from "vinyl";

const { blue } = chalk;

export type LoggerFunction = (message?: string, ...optionalParameters: unknown[]) => void;

export type DebugOptions = {
  logger?: LoggerFunction;
  title?: string;
  minimal?: boolean;
  showFiles?: boolean;
  showCount?: boolean;
  verbose?: boolean;
  mutex?: Mutex;
};

export default function gulpDebug(title?: string, options?: DebugOptions): Transform;

export default function gulpDebug(options?: DebugOptions): Transform;

export default function gulpDebug(
  titleOrOptions: string | DebugOptions = {},
  otherOptions: DebugOptions = {},
): Transform {
  if (typeof titleOrOptions === "string") {
    titleOrOptions = { title: titleOrOptions, ...otherOptions };
  }

  const options: DebugOptions = {
    logger: console.log,
    title: "gulp-debug:",
    minimal: true,
    showFiles: true,
    showCount: true,
    ...titleOrOptions,
  };

  if (process.argv.includes("--verbose")) {
    options.verbose = true;
    options.minimal = false;
    options.showFiles = true;
    options.showCount = true;
  }

  let count = 0;
  let mutexLocked = false;
  let mutexUnlocked = false;

  function unlockMutex() {
    if (mutexLocked && !mutexUnlocked) {
      mutexUnlocked = true;
      options.mutex?.unlock();
    }
  }

  async function transform(file: Vinyl, _enc: BufferEncoding, callback: TransformCallback) {
    if (count === 0 && options.mutex) {
      await options.mutex.lock();
      mutexLocked = true;
    }

    if (options.showFiles) {
      const full =
        "\n" +
        ("cwd:   " + blue(tildify(file.cwd))) +
        ("\nbase:  " + blue(tildify(file.base))) +
        (file.path ? `\npath:  ${blue(tildify(file.path))}` : "") +
        (file.stat && options.verbose
          ? "\nstat:  " +
            blue(stringify(file.stat, { indent: "       " }).replaceAll(/[{}]/g, "").trim())
          : "") +
        "\n";

      const output = options.minimal
        ? file.path
          ? blue(path.relative(process.cwd(), file.path))
          : ""
        : full;

      if (options.logger) options.logger(`${options.title} ${output}`);
    }

    count++;
    callback(null, file);
  }

  async function flush(callback: () => void) {
    if (options.showCount && options.logger) {
      options.logger(`${options.title} ${chalk.green(`${count} item${count === 1 ? "" : "s"}`)}`);
    }

    unlockMutex();
    callback();
  }

  const stream = new Transform({ objectMode: true, highWaterMark: 16, transform, flush });
  stream.on("close", unlockMutex);
  return stream;
}

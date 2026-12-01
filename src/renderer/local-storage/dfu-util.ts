import JSZip from 'jszip';
import path from 'path';
import fs from 'fs';
import mkdirp from 'mkdirp';
import _ from 'lodash';
import log from 'loglevel';
import { paths } from '../env';
import { directoryExists, rmrfSync } from '../../common/utils/fs-ext';
import commandExists from 'command-exists';
import Bluebird from 'bluebird';

const access = Bluebird.promisify(fs.access);
const writeFile = Bluebird.promisify(fs.writeFile);
const chmod = Bluebird.promisify(fs.chmod);

type Info = {
  version: string;
  uris: Partial<Record<NodeJS.Platform, string>>;
};

const info: Info = {
  version: '0.9',
  uris: {
    win32: 'http://dfu-util.sourceforge.net/releases/dfu-util-0.9-win64.zip',
    // macOS: no auto-download (the old prebuilt binary is x86-only and unverified). Install dfu-util via Homebrew.
  },
};

export async function findDfuPath(): Promise<string> {
  const win32 = process.platform === 'win32';
  const name = win32 ? 'dfu-util.exe' : 'dfu-util';

  // Prefer the configurator downloaded version (they can always override)
  const localpath = path.join(paths.utils, `dfu-util_v${info.version}`, win32 ? 'dfu-util.exe' : 'dfu-util');
  try {
    await access(localpath);
    return localpath;
  } catch {
    // Just swallow
  }

  // GUI apps on macOS don't inherit the shell PATH, so check the usual Homebrew/MacPorts locations
  for (const dir of ['/opt/homebrew/bin', '/usr/local/bin', '/opt/local/bin']) {
    const candidate = path.join(dir, name);
    try {
      await fs.promises.access(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      // Just swallow
    }
  }

  try {
    const onPath = await commandExists(name);
    if (onPath) {
      return 'dfu-util';
    }
  } catch {
    // Just swallow
  }

  return '';
}

export async function checkVersion(): Promise<Optional<string>> {
  const dir = path.join(paths.utils, `dfu-util_v${info.version}`);
  const exists = await directoryExists(dir);
  const uri = info.uris[process.platform];
  if (exists || !uri) {
    return;
  }

  const win32 = process.platform === 'win32';

  try {
    const data = await fetch(uri, {
      headers: {
        'User-Agent': 'Kiibohd Configurator',
      },
    }).then((r) => r.arrayBuffer());

    const zip = new JSZip();
    const contents = await zip.loadAsync(data);

    await mkdirp(dir);

    _.forOwn(contents.files, async (file, filepath) => {
      if (file.dir) {
        return;
      }
      const data = await contents.file(filepath)!.async('nodebuffer');
      const filename = path.parse(filepath).base;
      const outpath = path.join(dir, filename);
      await writeFile(outpath, data);
      if (!win32 && filename === 'dfu-util') {
        await chmod(outpath, '755');
      }
    });

    return path.join(dir, win32 ? 'dfu-util.exe' : 'dfu-util');
  } catch (e) {
    log.error('Error updating dfu-util - ', e);
    rmrfSync(dir);
  }

  return;
}

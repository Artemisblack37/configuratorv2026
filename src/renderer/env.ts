import path from 'path';
import * as remote from '@electron/remote';

const dataDir = remote.app.getPath('userData');
const firmwareCacheDir = path.join(dataDir, 'firmware-cache');
const utilsDir = path.join(dataDir, 'utils');

export const paths = {
  data: dataDir,
  firmwareCache: firmwareCacheDir,
  utils: utilsDir,
};

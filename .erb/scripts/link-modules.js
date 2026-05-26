import fs from 'fs';
import {
  appNodeModulesPath,
  srcNodeModulesPath,
} from '../configs/webpack.paths';

if (!fs.existsSync(srcNodeModulesPath) && fs.existsSync(appNodeModulesPath)) {
  const symlinkType = process.platform === 'win32' ? 'junction' : 'dir';
  fs.symlinkSync(appNodeModulesPath, srcNodeModulesPath, symlinkType);
}

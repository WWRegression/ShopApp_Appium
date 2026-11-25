import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { getRunConfig } from '../../config/run.config';
import { targetPackage } from './context.helper';

const execFileAsync = promisify(execFile);
const ADB_TIMEOUT_MS = 15000;

/**
 * Browser page snapshot (id, url, title).
 * Sourced via Chrome DevTools /json — no Appium context/window switch.
 */
export interface BrowserPageInfo {
  id: string;
  url: string;
  title: string;
}

/** Capabilities deviceUDID, else runConfig.udid. Undefined → adb picks the only/default device. */
function deviceUdid(): string | undefined {
  let fromCapabilities: string | undefined;
  if (typeof browser !== 'undefined') {
    try {
      fromCapabilities = (browser.capabilities as WebdriverIO.Capabilities & { deviceUDID?: string })
        ?.deviceUDID;
    } catch {
      fromCapabilities = undefined;
    }
  }

  return fromCapabilities || getRunConfig().udid;
}

function adbArgv(args: string[]): string[] {
  const serial = deviceUdid();
  return serial ? ['-s', serial, ...args] : args;
}

function adbSync(args: string[]): string {
  return execFileSync('adb', adbArgv(args), {
    encoding: 'utf8',
    timeout: ADB_TIMEOUT_MS,
  }).trim();
}

async function adbAsync(args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('adb', adbArgv(args), {
    encoding: 'utf8',
    timeout: ADB_TIMEOUT_MS,
  });
  return stdout.trim();
}

/** Runs an adb command against the connected device and returns stdout. */
export async function adb(...args: string[]): Promise<string> {
  return adbAsync(args);
}

/** adb am force-stop. */
export async function forceStopPackage(appPackage: string): Promise<void> {
  await adb('shell', 'am', 'force-stop', appPackage);
}

/** adb pm clear — wipes the app's data. */
export async function clearPackage(appPackage: string): Promise<void> {
  await adb('shell', 'pm', 'clear', appPackage);
}

/** adb am start -a <action>. */
export async function startActivityByAction(action: string): Promise<void> {
  await adb('shell', 'am', 'start', '-a', action);
  await driver.pause(1000);
}

/** Force-stops and relaunches the app. */
export async function restartApp(appPackage = targetPackage()): Promise<void> {
  await forceStopPackage(appPackage);
  await driver.activateApp(appPackage);
}

/** Process id of the given app package (defaults to the current site's target package). */
export async function getAppPid(appPackage = targetPackage()): Promise<string> {
  return adb('shell', 'pidof', appPackage).catch(() => '');
}

/** Forwards an OS-assigned free local port to the given pid's webview devtools socket, returns the port. */
export async function getWebviewDevtoolsPort(pid: string): Promise<string> {
  return adb('forward', 'tcp:0', `localabstract:webview_devtools_remote_${pid}`);
}

/** Removes a port forward set up by getWebviewDevtoolsPort() (or any adb forward on that port). */
export async function removePortForward(port: string): Promise<void> {
  await adb('forward', '--remove', `tcp:${port}`);
}

/** Local port forwarded to the app WebView's devtools; kept open and reused while the app process lives. */
let devtoolsPort = '';

/**
 * List browser pages via Chrome DevTools /json (no Appium context switch).
 * Returns type === 'page' entries with a url.
 */
export async function getBrowserPages(): Promise<BrowserPageInfo[]> {
  if (devtoolsPort) {
    const pages = await fetchBrowserPages(devtoolsPort);
    if (pages) {
      return pages;
    }
    // The app restarted, so the old WebView socket is gone — forward again below
    await removePortForward(devtoolsPort).catch(() => undefined);
    devtoolsPort = '';
  }

  const pid = await getAppPid();
  if (!pid) {
    return [];
  }
  devtoolsPort = await getWebviewDevtoolsPort(pid);
  const pages = await fetchBrowserPages(devtoolsPort);
  if (!pages) {
    // No WebView in the app yet
    await removePortForward(devtoolsPort).catch(() => undefined);
    devtoolsPort = '';
  }
  return pages ?? [];
}

/** Page entries from the devtools /json list; undefined when the port does not answer. */
async function fetchBrowserPages(port: string): Promise<BrowserPageInfo[] | undefined> {
  try {
    const res = await fetch(`http://localhost:${port}/json`, { signal: AbortSignal.timeout(2000) });
    const entries = (await res.json()) as Array<{ id: string; url?: string; title?: string; type?: string }>;
    return entries
      .filter((e) => e.type === 'page' && !!e.url)
      .map((e) => ({ id: e.id, url: e.url!, title: e.title ?? '' }));
  } catch {
    return undefined;
  }
}

/** adb dumpsys package → versionName(versionCode) */
export async function getPackageVersion(appPackage: string): Promise<string> {
  if (!appPackage) {
    return '';
  }

  try {
    const stdout = await adbAsync(['shell', 'dumpsys', 'package', appPackage]);

    const versionName = extractDumpValue(stdout, 'versionName');
    const versionCode = extractDumpValue(stdout, 'versionCode');
    if (versionName === 'Not Found' && versionCode === 'Not Found') {
      return '';
    }
    return `${versionName}(${versionCode})`;
  } catch {
    return '';
  }
}

function extractDumpValue(output: string, key: string): string {
  const re = new RegExp(`${key}=([^\\s]+)`);
  const match = output.match(re);
  return match?.[1] ?? 'Not Found';
}

/** First current device account email matching the filter (dumpsys account); ignores history lines. */
function findDeviceAccountEmail(matches: (email: string, type: string) => boolean): string {
  try {
    const stdout = adbSync(['shell', 'dumpsys', 'account']);
    for (const raw of stdout.split(/\r?\n/)) {
      const m = raw.trim().match(/^Account \{name=([^,}]+), type=([^}]+)\}/);
      if (m && matches(m[1].trim(), m[2].trim())) {
        return m[1].trim();
      }
    }
  } catch {
    console.log(`[findDeviceAccountEmail] adb dumpsys account failed`);
  }
  return '';
}

/** Google account email starting with wwautokr and ending with @gmail.com. */
export function getGoogleAccountEmail(): string {
  return findDeviceAccountEmail(
    (email, type) => type === 'com.google' && (email.startsWith('wwautokr') || email.startsWith('wwshopappkatalon')) && email.endsWith('@gmail.com')
  );
}

/** Device account email for non-Gmail login/logout (proton.me or outlook.com). */
export function getAccountEmail(): string {
  return findDeviceAccountEmail(
    (email) => email.includes('proton.me') || email.includes('outlook.com')
  );
}

/**
 * If Chrome / Samsung Internet is in the foreground (e.g. DE SC+ terms link),
 * dismiss it and bring the Shop app back.
 */
export async function closeExternalBrowserIfOpen(): Promise<boolean> {
  await driver.pause(1000);
  const pkg = String((await driver.getCurrentPackage().catch(() => '')) ?? '');
  console.warn('[closeExternalBrowserIfOpen] pkg:', pkg);
  if (pkg !== targetPackage()) {
    await driver.terminateApp(pkg);
    await driver.activateApp(targetPackage());
    return true;
  }
  return false;
}

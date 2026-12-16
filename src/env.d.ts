declare const __APP_VERSION__: string;

interface LaunchParams {
  files: FileSystemFileHandle[];
}
interface Window {
  launchQueue?: { setConsumer(fn: (p: LaunchParams) => void): void };
}

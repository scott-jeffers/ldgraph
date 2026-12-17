declare const __APP_VERSION__: string;

interface LaunchParams {
  files: FileSystemFileHandle[];
}
interface Window {
  launchQueue?: { setConsumer(fn: (p: LaunchParams) => void): void };
}

declare module 'us-atlas/*.json' {
  const topology: unknown;
  export default topology;
}
declare module 'world-atlas/*.json' {
  const topology: unknown;
  export default topology;
}

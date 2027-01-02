export const VERSION_PATTERN: RegExp;
export const MAX_INSTALLER_BYTES: number;

export interface EngineSourceItem {
  path: string;
  filename: string;
  url: string;
  sha256: string;
  kind: "zip" | "file";
}

export interface PublishedAsset {
  name: string;
  state?: string;
  size: number;
  digest?: string;
}

export interface PublishedRelease {
  tag_name?: string;
  tagName?: string;
  draft?: boolean;
  isDraft?: boolean;
  prerelease?: boolean;
  isPrerelease?: boolean;
  assets?: PublishedAsset[];
}

export interface Installer {
  name: string;
  size: number;
  sha256: string;
}

export type ReleasePlatform = "win32" | "darwin";
export const PLATFORMS: Record<
  ReleasePlatform,
  {
    label: string;
    dir: string;
    installerName: (version: string) => string;
    script: string;
    app?: string;
    exe: string;
    licenses: string;
    engines: string;
    warning: string;
  }
>;

export const BUMP_LEVELS: string[];
export function bumpVersion(version: string, level: string): string;
export function releaseChangelog(
  markdown: string,
  version: string,
  published: boolean,
): string;
export function replaceVersion(text: string, from: string, to: string): string;
export function installerNameFor(
  version: string,
  platform?: ReleasePlatform,
): string;
export function validateVersionAndTag(
  version: string,
  tag?: string,
): { version: string; tag: string };
export function parseMacEngineSources(
  markdown: string,
): Record<string, { url: string; sha256: string }>;
export function parseEngineSources(markdown: string): EngineSourceItem[];
export function extractChangelogSection(
  markdown: string,
  version: string,
): string;
export function sha256File(filePath: string): Promise<string>;
export function formatSha256File(hashHex: string, filename: string): string;
export function buildThirdPartyNotices(rootDir: string): string;
export function buildReleaseNotes(options: {
  version: string;
  changelogSection: string;
  installers: Installer[];
}): string;
export function verifyPublishedRelease(options: {
  release: PublishedRelease;
  version: string;
  installers: Installer[];
  expectDraft?: boolean;
}): void;

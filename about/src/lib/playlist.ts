/**
 * 「あずぱら」プレイリスト (YouTube) のスクレイピング。
 *
 * playlist ページの HTML から `ytInitialData` を取り出し、動画 ID とタイトルの
 * 一覧を取得する。埋め込み拒否の動画が多いため iframe プレイヤーは使わず、
 * サムネイル一覧 + watch ページへのリンクで表示する。
 */

export interface PlaylistVideo {
  videoId: string;
  title: string;
}

// 「あずぱら」プレイリスト (チャンネル: https://www.youtube.com/@azuki774)
export const PARAVI_PLAYLIST_ID = "PLbTE-3Uv4rJLHYjcdQJKseb6oHQHfRMme";

export function getPlaylistPageUrl(playlistId: string = PARAVI_PLAYLIST_ID): string {
  return `https://www.youtube.com/playlist?list=${playlistId}`;
}

/**
 * キャッシュの TTL。毎リクエストで YouTube に fetch しないための制限。
 */
const CACHE_TTL_MS = 60 * 60 * 1000;

const REQUEST_HEADERS = {
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "User-Agent": "Mozilla/5.0",
};

/**
 * オブジェクトのフィールドを型安全に読むヘルパー。
 * YouTube の ytInitialData は構造変更が多いので、経路ごとに存在を確認しながら辿る。
 */
function getField(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }

  return Reflect.get(value, key);
}

function toRequiredString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * playlist ページの HTML から `ytInitialData` を取り出す。
 * 見つからない・JSON として不正な場合は例外を投げる。
 */
export function extractInitialData(html: string): unknown {
  const marker = "var ytInitialData = ";
  const start = html.indexOf(marker);
  if (start < 0) {
    throw new Error("ytInitialData not found in playlist page HTML.");
  }

  const jsonStart = start + marker.length;
  const jsonEnd = html.indexOf(";</script>", jsonStart);
  if (jsonEnd < 0) {
    throw new Error("ytInitialData is not terminated in playlist page HTML.");
  }

  return JSON.parse(html.slice(jsonStart, jsonEnd));
}

function collectFieldsNamed(value: unknown, name: string, items: unknown[]): void {
  if (Array.isArray(value)) {
    for (const entry of value) {
      collectFieldsNamed(entry, name, items);
    }
    return;
  }

  if (typeof value !== "object" || value === null) {
    return;
  }

  if (name in value) {
    items.push(Reflect.get(value, name));
  }

  for (const entry of Reflect.ownKeys(value)) {
    collectFieldsNamed(Reflect.get(value, entry), name, items);
  }
}

/**
 * lockupViewModel (現在の playlist ページ形式) からタイトルを取り出す。
 */
function extractLockupTitle(lockup: unknown): string {
  const metadata = getField(lockup, "metadata");
  const viewModel = getField(metadata, "lockupMetadataViewModel");
  const title = getField(viewModel, "title");
  return toRequiredString(getField(title, "content")) ?? "";
}

/**
 * lockupViewModel に再生 (watch) へのタップ先があるか。
 * ytInitialData から isPlayable 相当のフィールドがなくなったため、
 * 削除・非公開動画 (タップ先が無い) を除外するための代用チェック。
 */
function hasWatchCommand(lockup: unknown): boolean {
  const rendererContext = getField(lockup, "rendererContext");
  const commandContext = getField(rendererContext, "commandContext");
  const onTap = getField(commandContext, "onTap");
  const command = getField(onTap, "innertubeCommand");
  return getField(command, "watchEndpoint") !== undefined;
}

function toVideoFromLockup(lockup: unknown): PlaylistVideo | null {
  const videoId = toRequiredString(getField(lockup, "contentId"));
  const title = extractLockupTitle(lockup);
  if (!videoId || title.length === 0 || !hasWatchCommand(lockup)) {
    return null;
  }

  return { videoId, title };
}

/**
 * 旧形式 playlistVideoRenderer 用。isPlayable: false は除外する。
 */
function toVideoFromLegacyRenderer(renderer: unknown): PlaylistVideo | null {
  if (getField(renderer, "isPlayable") === false) {
    return null;
  }

  const videoId = toRequiredString(getField(renderer, "videoId"));
  const title = toRequiredString(getField(getField(renderer, "title"), "simpleText"));
  if (!videoId || !title) {
    return null;
  }

  return { videoId, title };
}

/**
 * playlist ページの HTML をパースして動画一覧を返す。
 *
 * - 現在の形式 (lockupViewModel) と旧形式 (playlistVideoRenderer) の両方に対応する。
 * - videoId と title が取れない要素、watch ページへ遷移できない要素は除外する。
 * - 同じ videoId は最初の 1 件だけ残す。
 *
 * HTML から ytInitialData を取り出せない場合は例外を投げる。
 */
export function parsePlaylistVideos(html: string): PlaylistVideo[] {
  const initialData = extractInitialData(html);

  const lockups: unknown[] = [];
  collectFieldsNamed(initialData, "lockupViewModel", lockups);

  const legacyRenderers: unknown[] = [];
  collectFieldsNamed(initialData, "playlistVideoRenderer", legacyRenderers);

  const videos: PlaylistVideo[] = [];
  const seenVideoIds = new Set<string>();

  for (const item of [...lockups, ...legacyRenderers]) {
    const video =
      getField(item, "contentId") !== undefined
        ? toVideoFromLockup(item)
        : toVideoFromLegacyRenderer(item);

    if (!video || seenVideoIds.has(video.videoId)) {
      continue;
    }

    seenVideoIds.add(video.videoId);
    videos.push(video);
  }

  return videos;
}

interface PlaylistCache {
  videos: PlaylistVideo[];
  fetchedAt: number;
}

// 単一プロセス前提の in-memory キャッシュ。
let cache: PlaylistCache | null = null;

async function fetchPlaylistPage(playlistId: string): Promise<string> {
  const response = await fetch(getPlaylistPageUrl(playlistId), {
    headers: REQUEST_HEADERS,
  });

  if (!response.ok) {
    throw new Error(`YouTube playlist page request failed: ${response.status} ${response.statusText}`);
  }

  return response.text();
}

/**
 * 「あずぱら」プレイリストの動画一覧を返す。
 *
 * - TTL (1 時間) 内はキャッシュを返し、YouTube への fetch を行わない。
 * - 取得・パースに失敗した場合は、TTL が切れていても前回成功したキャッシュを返す。
 * - キャッシュが無い場合は null を返す (呼び出し元はプレイリストへのリンクカードにフォールバックする)。
 *
 * 取得できた動画が 0 件の場合も壊れたスクレイプとして扱い、キャッシュしない。
 */
export async function fetchPlaylistVideos(): Promise<PlaylistVideo[] | null> {
  if (cache && Date.now() - cache.fetchedAt < CACHE_TTL_MS) {
    return cache.videos;
  }

  try {
    const html = await fetchPlaylistPage(PARAVI_PLAYLIST_ID);
    const videos = parsePlaylistVideos(html);
    if (videos.length === 0) {
      throw new Error("Parsed playlist page has no playable videos.");
    }

    cache = { videos, fetchedAt: Date.now() };
    return videos;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[playlist] failed to fetch playlist videos, using fallback: ${message}`);
    return cache ? cache.videos : null;
  }
}

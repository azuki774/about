import { describe, expect, test } from "bun:test";
import { extractInitialData, parsePlaylistVideos } from "./playlist";

function playlistHtml(initialData: string): string {
  return `<!DOCTYPE html><html><head><title>test</title></head><body><script>var ytInitialData = ${initialData};</script></body></html>`;
}

function lockup(videoId: string, title: string, playable: boolean = true): string {
  const viewModel: Record<string, unknown> = {
    contentType: "LOCKUP_CONTENT_TYPE_VIDEO",
    contentId: videoId,
    metadata: { lockupMetadataViewModel: { title: { content: title } } },
  };

  if (playable) {
    viewModel.rendererContext = {
      commandContext: { onTap: { innertubeCommand: { watchEndpoint: { videoId } } } },
    };
  }

  return JSON.stringify(viewModel);
}

const FIXTURE_LOCKUPS = playlistHtml(`{
  "contents": [
    { "lockupViewModel": ${lockup("abc12345678", "テスト動画 1")} },
    { "nested": { "lockupViewModel": ${lockup("def45678901", "テスト動画 2")} } }
  ]
}`);

const FIXTURE_LEGACY = playlistHtml(`{
  "contents": [
    { "playlistVideoRenderer": { "videoId": "skip00000001", "title": { "simpleText": "再生不可" }, "isPlayable": false } },
    { "playlistVideoRenderer": { "videoId": "keep00000001", "title": { "simpleText": "再生可能" }, "isPlayable": true } }
  ]
}`);

describe("extractInitialData", () => {
  test("extracts ytInitialData from playlist page HTML", () => {
    const data = extractInitialData(FIXTURE_LOCKUPS);
    expect(data).not.toBeNull();
    expect(typeof data).toBe("object");
  });

  test("throws when ytInitialData is missing", () => {
    expect(() => extractInitialData("<html><body>oops</body></html>")).toThrow();
  });

  test("throws when ytInitialData is not valid JSON", () => {
    expect(() => extractInitialData("<script>var ytInitialData = {broken;</script>")).toThrow();
  });
});

describe("parsePlaylistVideos", () => {
  test("parses lockupViewModel entries in playlist order", () => {
    expect(parsePlaylistVideos(FIXTURE_LOCKUPS)).toEqual([
      { videoId: "abc12345678", title: "テスト動画 1" },
      { videoId: "def45678901", title: "テスト動画 2" },
    ]);
  });

  test("excludes legacy entries with isPlayable: false", () => {
    expect(parsePlaylistVideos(FIXTURE_LEGACY)).toEqual([
      { videoId: "keep00000001", title: "再生可能" },
    ]);
  });

  test("excludes lockups without a watch command and malformed entries", () => {
    const html = playlistHtml(`{
      "contents": [
        { "lockupViewModel": ${lockup("noWatch00001", "タップ先が無い", false)} },
        { "lockupViewModel": ${lockup("keep00000002", "再生可能")} },
        { "lockupViewModel": ${lockup("", "ID が空")} },
        { "lockupViewModel": { "contentId": "notitle00001" } }
      ]
    }`);

    expect(parsePlaylistVideos(html)).toEqual([{ videoId: "keep00000002", title: "再生可能" }]);
  });

  test("keeps only the first entry for duplicated videoIds", () => {
    const html = playlistHtml(`{
      "contents": [
        { "lockupViewModel": ${lockup("dup00000001", "1 回目")} },
        { "lockupViewModel": ${lockup("dup00000001", "2 回目")} }
      ]
    }`);

    expect(parsePlaylistVideos(html)).toEqual([{ videoId: "dup00000001", title: "1 回目" }]);
  });

  test("throws when the HTML has no ytInitialData", () => {
    expect(() => parsePlaylistVideos("<html><body>oops</body></html>")).toThrow();
  });
});

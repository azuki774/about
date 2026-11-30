# about

To install dependencies:

```bash
bun install
```

## 開発

開発サーバー（ホットリロード）:

```bash
bun run dev
```

ブラウザで http://localhost:4321 を開く。

### パラパラ動画ページの開発

`/paravi/` は YouTube の「あずぱら」プレイリストをスクレイピングして、サムネイル一覧カードを表示します。

- 取り込み元は `https://www.youtube.com/playlist?list=<プレイリスト ID>` の HTML に含まれる `ytInitialData` です。プレイリスト ID は `src/lib/playlist.ts` の `PARAVI_PLAYLIST_ID` で定義しています。
- YouTube が初期 HTML に含める範囲しか取得しないため、表示は**プレイリスト先頭の最大約 100 件**です。それ以降は取得しません。
- YouTube ページの内部構造 (`ytInitialData`) に依存するため、HTML の変更で取得できなくなる可能性があります。
- 取得結果はモジュールレベルの in-memory キャッシュに保持し、TTL (1 時間) 内のリクエストでは YouTube にアクセスしません。
- 取得・パースに失敗した場合は、キャッシュがあれば (TTL が切れていても) 前回成功した一覧を表示します。キャッシュも無い場合は、プレイリストへの単一リンクカードのみを表示し、ページ全体は落としません。
- 埋め込みを拒否する動画が多いため iframe プレイヤーは使わず、各カードは YouTube の watch ページへのリンクになっています。

### フォトページのファイル配置

`/photos/` では、R2 バケットに次の構造で画像を配置します。

```text
2026/
  09/
    photo-1.jpg
    photo-2.webp
```

年は 4 桁、月は `01`〜`12` の 2 桁にします。ファイル名は任意で、`png`、`jpg`、`jpeg`、`webp` に対応しています。

## ビルド（SSR）

サーバー出力をビルドするには:

```bash
bun run build
```

- 出力先: `dist/`
- プレビュー: `bun run preview` でビルド結果をローカル配信

## ページの追加

Astro はファイルベースルーティングです。`src/pages/` に `.astro` や `.md` を置くとそのパスで公開されます。

- `src/pages/index.astro` → `/`
- `src/pages/about.astro` → `/about/`
- `src/pages/blog/post.md` → `/blog/post/`

共通レイアウトは `src/layouts/BaseLayout.astro` を各ページで import して使用します。

## 追加した主なファイル

- `src/pages/paravi/index.astro`: パラパラ動画のサムネイル一覧ページ
- `src/lib/playlist.ts`: 「あずぱら」プレイリストのスクレイプと in-memory キャッシュ

---

[Bun](https://bun.com) + [Astro](https://astro.build)

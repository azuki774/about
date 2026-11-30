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

`/paravi/` は YouTube の「あずぱら」プレイリストを単一の埋め込みプレイヤーで表示します。
プレイリスト ID は `src/pages/paravi/index.astro` の `PARAVI_PLAYLIST_ID` で定義しているので、差し替えれば別のプレイリストを表示できます。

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

- `src/pages/paravi/index.astro`: パラパラ動画のプレイリスト埋め込みページ

---

[Bun](https://bun.com) + [Astro](https://astro.build)

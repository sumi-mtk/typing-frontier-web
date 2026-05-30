# Typing Frontier

Typing Frontier は、ローマ字タイピング練習と街づくりを組み合わせた、完全オリジナルの軽量ブラウザゲームです。問題を正確に速く入力すると資源を獲得し、その資源で建物を建設・アップグレードして街を発展させます。

## 遊び方

1. 画面中央の日本語をローマ字で入力します。
2. 正確さ、速度、コンボ、建物効果に応じて `coin` / `wood` / `stone` / `knowledge` を獲得します。
3. 資源を使って Camp、Lumber Yard、Quarry、Library、Workshop を強化します。
4. セーブデータは `localStorage` に自動保存されます。初期化は Reset から実行できます。

## Screenshot

スクリーンショットは公開後に追加します。

## ローカル起動

推奨 Runtime:

- Node.js `22.12.0` 以上
- pnpm `10.15.1` 以上

```bash
pnpm install --frozen-lockfile
pnpm dev
```

## コマンド

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm preview
pnpm format
pnpm format:check
```

## 2026年時点の技術選定メモ

- Runtime: Node.js `22.12.0+`
- Package manager: pnpm
- Frontend: Vite + React + TypeScript
- Test: Vitest
- Lint/format: ESLint flat config + typescript-eslint + React Hooks plugin + Prettier
- CI: GitHub Actions で install / lint / typecheck / test / build を実行
- Deploy: GitHub Pages へ `dist` のみ公開
- Folder structure: 小規模 MVP のため `src/domain`、`src/data`、`src/components`、`src/styles` を中心に分離
- Reasoning: UI とゲームロジックを分離し、報酬計算、建物更新、ローマ字判定、セーブ検証を pure function としてテスト可能にする
- Risks / notes: GitHub Actions は公式 action の明示 major version を使っています。組織の supply-chain ポリシーが厳しい場合は SHA pinning に切り替えてください。

## 採用しなかった選択肢

- Next.js: 静的な 1 ページゲームにはルーティング、SSR、サーバー機能が過剰なため不採用
- バックエンド / DB: MVP では不要。セーブは `localStorage` で十分
- UI フレームワーク: 画面規模が小さく、独自のゲーム表現を CSS で作れるため不採用
- 外部ゲーム素材: 権利リスクを避けるため不採用

## フォルダ構成

```text
src/
  App.tsx
  components/
  data/
  domain/
  styles/
tests/
.github/workflows/
```

`src/domain` には UI に依存しないロジックを配置しています。

- `typing.ts`: ローマ字候補生成と入力判定
- `game.ts`: 報酬計算とタイピング結果の反映
- `city.ts`: 建物定義、コスト計算、アップグレード
- `save.ts`: localStorage セーブデータの検証とフォールバック

## GitHub Pages へのデプロイ

1. GitHub repository の Settings -> Pages を開きます。
2. Build and deployment の Source を GitHub Actions にします。
3. `main` branch に push すると `.github/workflows/deploy-pages.yml` が実行されます。
4. Vite の `base` は production build で `/typing-frontier-web/` になります。

## GitHub repository 作成

Codex 環境で GitHub CLI が利用できる場合は、以下で public repository を作成して push できます。

```bash
gh repo create typing-frontier-web --public --source=. --remote=origin --push
```

既に `origin` がある場合は、remote を確認してから push してください。

## 権利に関する注意

本作は既存ゲームの素材、プログラム、文章、データ、音楽、効果音、画像、画面構成、スクリーンショット等を使用していない完全オリジナル作品です。既存作品の公式・公認・提携作品ではありません。

外部ゲーム素材は使用していません。詳細は [NOTICE.md](./NOTICE.md) を参照してください。

## License

MIT License。詳細は [LICENSE](./LICENSE) を参照してください。

## TODO

- 問題文の追加
- 建物と実績の追加
- 難易度選択
- PWA 対応
- サウンドとアニメーション
- i18n 対応

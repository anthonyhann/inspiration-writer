# macOS 打包、发布、签名与更新

## 1. 产物

每次 Release 生成：

- `InspirationWriter-<version>-arm64.dmg`
- `InspirationWriter-<version>-x64.dmg`
- `InspirationWriter-<version>-arm64.zip`
- `InspirationWriter-<version>-x64.zip`
- `latest-mac.yml`（electron-updater 元数据）
- `SHA256SUMS.txt`

DMG 用于手动安装；ZIP 与 `latest-mac.yml` 用于自动更新。

## 2. 一键发布（推荐）

### 2.1 准备版本

```bash
# 把 root、apps/desktop 与各 workspace package 的 version 改为同一个版本
pnpm release:check v0.1.1
```

版本必须与 tag 一致，否则 Release workflow 会在打包前失败。

### 2.2 提交并打 tag

```bash
git add -A
git commit -m "release: v0.1.1"
git tag -a v0.1.1 -m "v0.1.1"
git push origin main
git push origin v0.1.1
```

`main` 开启保护时，先通过 PR 合并；tag 推送后会自动触发 `.github/workflows/release.yml`。

### 2.3 GitHub Actions 自动执行

1. checkout tag；
2. `pnpm install --frozen-lockfile`；
3. `pnpm test`、`pnpm typecheck`、`pnpm build`；
4. `electron-builder --mac` 生成 arm64 / x64 的 DMG + ZIP；
5. 生成 `SHA256SUMS.txt`；
6. 创建或更新 GitHub Release，上传全部资产；
7. 同时保留 Actions artifact，便于排查。

也可以在 Actions 页面手动运行 `Release`，输入已有 tag；`publish` 关闭时只产出 artifact，不更新 Release。

## 3. 本地打包

```bash
# 未签名，内部测试
pnpm release:mac

# 已配置 Apple Developer 证书时
pnpm release:mac:signed
```

本地产物在 `apps/desktop/release/`。

## 4. 未签名构建

- 当前 Release 默认未签名：`CSC_IDENTITY_AUTO_DISCOVERY=false`。
- 首次打开可能被 Gatekeeper 拦截：右键 App →「打开」。
- 未签名包不应作为长期自动更新源；先完成签名/公证再放量。

## 5. 签名 + 公证

前置：

- Apple Developer Program
- `Developer ID Application` 证书
- App Store Connect App-specific password
- Team ID

本地构建：

```bash
export CSC_LINK="/path/to/developer-id-application.p12"
export CSC_KEY_PASSWORD="<p12 password>"
export APPLE_ID="<apple id>"
export APPLE_APP_SPECIFIC_PASSWORD="<app-specific password>"
export APPLE_TEAM_ID="<team id>"

pnpm release:mac:signed
```

确认：

```bash
codesign --verify --deep --strict --verbose=2 "apps/desktop/release/mac-arm64/灵感写手.app"
spctl --assess --type execute --verbose=2 "apps/desktop/release/mac-arm64/灵感写手.app"
```

接入 GitHub Actions 时，把证书与 Apple 凭据放入 Repository secrets，并在 workflow 中去掉 `CSC_IDENTITY_AUTO_DISCOVERY=false`，再开启 electron-builder 的 notarize 配置。

## 6. 自动更新

- `apps/desktop/package.json` 的 `build.publish` 指向：
  `https://github.com/anthonyhann/inspiration-writer/releases/latest/download`
- Release 必须同时上传 `latest-mac.yml` 和对应 `.zip`，否则 electron-updater 找不到更新。
- 更新包必须与已安装版本使用同一 Developer ID 签名；否则 macOS 会拒绝。
- 仓库转移或改名后，需要同步更新 `build.publish` URL。

## 7. 版本与回滚

- 不要在已有 tag 上覆盖版本；发新 patch 版本。
- tag 受 `v*` 保护规则约束，禁止更新/删除。
- 回滚时发布新的 patch 版本，或在 GitHub Release 中保留旧版本资产，不要把旧 tag 强推。
- 每次发布记录版本、构建时间、签名状态和 `SHA256SUMS.txt`。

## 8. 常见问题

| 现象 | 处理 |
|---|---|
| Release workflow 版本校验失败 | 同步 root / desktop / workspace package 版本与 tag |
| 没有 DMG 资产 | 检查 `electron-builder` 是否在 macOS runner 执行，且 `mac.target` 包含 dmg |
| Release workflow 启动即取消、runner 未分配 | macOS runner 容量或计费限制；先本地 `pnpm release:mac`，再 `gh release upload <tag> apps/desktop/release/*.dmg apps/desktop/release/*.zip apps/desktop/release/latest-mac.yml apps/desktop/release/SHA256SUMS.txt --clobber` |
| 自动更新 404 | 确认 Release 有 `latest-mac.yml` 与 zip，且 `build.publish` URL 正确 |
| macOS 提示已损坏 | 未签名/公证；先右键打开，正式发布前接 Apple Developer |
| 打包体积异常 | 检查 `apps/desktop/web` 是否为最新 Web 构建，避免带入旧资源 |

# macOS 打包、签名、公证与更新

## 1. 产物

- `apps/desktop/release/*.dmg`
- `apps/desktop/release/mac-*/灵感写手.app`
- `latest-mac.yml`（electron-builder 自动生成，供 electron-updater 使用）

## 2. 前置

- Apple Developer Program（个人或公司）
- `Developer ID Application` 证书（钥匙串）
- App Store Connect 的 App-specific password
- Team ID
- 正式域名下的 `dl.<domain>/mac` 静态目录（存放 dmg + latest-mac.yml）

## 3. 未签名构建（内部测试）

```bash
pnpm build
pnpm --filter @iw/desktop dist:mac:unsigned
```

未签名包只给白名单测试者；Gatekeeper 可能要求右键打开。不要拿它做公测主下载。

## 4. 签名 + 公证构建

```bash
export CSC_LINK="/path/to/developer-id-application.p12"
export CSC_KEY_PASSWORD="<p12 password>"
export APPLE_ID="<apple id>"
export APPLE_APP_SPECIFIC_PASSWORD="<app-specific password>"
export APPLE_TEAM_ID="<team id>"

pnpm build
pnpm --filter @iw/desktop exec electron-builder --mac --publish never
```

确认：

```bash
codesign --verify --deep --strict --verbose=2 "apps/desktop/release/mac-arm64/灵感写手.app"
spctl --assess --type execute --verbose=2 "apps/desktop/release/mac-arm64/灵感写手.app"
```

公证使用 electron-builder 的 mac notarize 能力；首次跑通后把 `mac.notarize` 设为 `true` 或团队配置对象，并保存命令到 CI secret。

## 5. 自动更新

- `apps/desktop/package.json` 的 `build.publish` 指向 `https://dl.inspirationwriter.app/mac`，上线前替换成真实域名。
- 上传 `.dmg` 与 `latest-mac.yml` 到该目录。
- App 设置 → 数据 → 关于 → 检查更新；发现新版本后出现「安装更新」。
- 更新包必须使用同一 Developer ID 签名；否则 macOS 会拒绝。

## 6. 版本与回滚

- 版本号只在 `apps/desktop/package.json` bump；不要把未公证的包传给用户。
- 保留最近 3 个 dmg 与对应 `latest-mac.yml`；回滚时把旧 yml 覆盖回去并重新上传。
- 每次发布在时间线/manifest 中记录版本、构建时间、签名状态。

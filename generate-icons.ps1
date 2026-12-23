# ================================================================
# generate-icons.ps1 —— 已废弃（2026-12-23）
#
# 本脚本基于 ImageMagick 渲染 SVG。ImageMagick 在 Windows 上会给 SVG
# 画布空白处填白底，导致应用图标圆角外出现不透明白色（已发生过的事故）；
# 且其 ICNS 输出在 Windows 上不可用。
#
# 图标二进制一律由 scripts/gen-brand-icons.ts（sharp 渲染，透明底）生成：
#   npm run icons:gen    # 生成 + 自检
#   npm run icons:check  # 只校验（CI 用）
# ================================================================

Write-Error "generate-icons.ps1 已废弃：请改用 npm run icons:gen（sharp 渲染，透明底）。详见 scripts/gen-brand-icons.ts 文件头说明。"
exit 1

/**
 * 图标字体构建脚本
 *
 * 更新流程：
 * 1. 在阿里 iconfont 项目里新增图标，下载新的 iconfont.ttf 和 iconfont.css
 * 2. 覆盖 miniprogram/assets/fonts/iconfont.ttf 和 scripts/iconfont-source/iconfont.css
 * 3. 如需新增语义名，在 scripts/icon-config.json 的 icons 里追加（旧名称不要删改）
 * 4. 执行 node scripts/build-iconfont.js
 *
 * 关键规则：脚本会优先保留 styles/iconfont.scss 里已有的语义类 unicode，
 * 因此字体升级不会改变旧图标的字形映射，只会追加新图标。
 */
const fs = require('fs')
const path = require('path')

const root = path.resolve(__dirname, '..')
const config = JSON.parse(fs.readFileSync(path.join(root, 'scripts/icon-config.json'), 'utf8'))
const fontPath = path.join(root, config.font)
const outputPath = path.join(root, config.output)
const sourceCssPath = path.join(root, config.sourceCss)

function parseMap(text, prefix) {
  const map = {}
  const re = new RegExp('\\.' + prefix + '-([a-z0-9-]+):before\\s*\\{\\s*content:\\s*"\\\\([0-9a-fA-F]+)"', 'g')
  let match
  while ((match = re.exec(text)) !== null) {
    map[match[1]] = match[2]
  }
  return map
}

const sourceCss = fs.existsSync(sourceCssPath) ? fs.readFileSync(sourceCssPath, 'utf8') : ''
const sourceMap = parseMap(sourceCss, 'uicon')
const oldScss = fs.existsSync(outputPath) ? fs.readFileSync(outputPath, 'utf8') : ''
const oldMap = parseMap(oldScss, 'icon')

const ttf = fs.readFileSync(fontPath)
const base64 = ttf.toString('base64')

const lines = []
const missing = []
Object.keys(config.icons).forEach((name) => {
  const code = oldMap[name] || sourceMap[config.icons[name]]
  if (!code) {
    missing.push(name + ' -> ' + config.icons[name])
    return
  }
  lines.push('.icon-' + name + ':before { content: "\\' + code + '"; }')
})

if (missing.length) {
  console.warn('[iconfont] 以下图标在源 css 中找不到，已跳过：\n  ' + missing.join('\n  '))
}

const scss = `/* 本地图标字体：阿里 iconfont（uview 线性图标集）
 * 由 scripts/build-iconfont.js 生成，请勿手工修改。
 * 更新字体时保留旧语义类的 unicode，只追加新图标。
 */
@font-face {
  font-family: 'swim-icon';
  src: url('data:font/ttf;base64,${base64}') format('truetype');
  font-weight: normal;
  font-style: normal;
  font-display: swap;
}

.iconfont {
  font-family: 'swim-icon' !important;
  font-style: normal;
  font-weight: normal;
  line-height: 1;
  display: inline-block;
  vertical-align: middle;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

${lines.join('\n')}
`

fs.writeFileSync(outputPath, scss)
console.log('[iconfont] 已生成 ' + config.output + '，共 ' + lines.length + ' 个图标')

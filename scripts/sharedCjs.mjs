// Dev serves a .cjs raw, so wrap each shared CommonJS file as an ES module with its `module.exports` names.
const SHARED_CJS = ['/electron/cacheTypes.cjs', '/electron/engineDevice.cjs', '/electron/uiLanguage.cjs', '/electron/generatedLanguage.cjs', '/electron/formatLocaleRule.cjs', '/electron/backupName.cjs', '/electron/playerStores.cjs']

export const sharedCjs = {
  name: 'shared-cjs',
  apply: 'serve',
  enforce: 'pre',
  transform(code, id) {
    const file = SHARED_CJS.find((f) => id.split('?')[0].endsWith(f))
    if (!file) return null
    const names = /module\.exports\s*=\s*\{([^}]*)\}/.exec(code)?.[1].split(',').map((n) => n.trim()).filter(Boolean) ?? []
    if (names.length === 0) this.error(`${file} must end in \`module.exports = { a, b }\``)
    const exports = names.map((n) => `export const ${n} = shared.${n};`).join('\n')
    return { moduleType: 'js', code: `const shared = (() => {\nconst module = { exports: {} };\n${code}\nreturn module.exports;\n})();\nexport default shared;\n${exports}\n` }
  },
}

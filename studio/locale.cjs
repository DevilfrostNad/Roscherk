const english = require('./en.json')
let language = 'ru'
function resolveLanguage(choice, system) {
  return ['en', 'ru'].includes(choice) ? choice : /^ru(?:$|[-_])/i.test(system) ? 'ru' : 'en'
}
function setLocale(lang) {
  language = lang === 'ru' ? 'ru' : 'en'
}
function tr(source) {
  return language === 'en' && Object.hasOwn(english, source) ? english[source] : source
}
module.exports = { tr, setLocale, resolveLanguage, current: () => language }

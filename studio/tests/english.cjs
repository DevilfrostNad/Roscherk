const assert = require('node:assert/strict')
const path = require('node:path')
const run = require('./view.cjs')
run(async (w, snap, size, app) => {
  const btn = (name) => w.getByRole('button', { name, exact: true }).filter({ visible: true }).first()
  const click = async (n) => btn(n).click()
  const setLanguage = async (v) => {
    await click('Language / Язык')
    await w.locator('.prefLang select').selectOption(v)
    await w.waitForFunction((lang) => document.documentElement.lang === lang, v)
  }
  await setLanguage('en')
  await w.locator('.prefs input').click()
  await w.waitForFunction(async () => !(await window.studio.settings()).auto)
  await snap('prefs-en')
  await click('Close')
  await size(1390, 878)
  await w.waitForFunction(() => document.querySelector('#fio')?.value === 'Alex Morgan')
  await w.locator('.variant img').last().waitFor()
  const clean = async () => {
    const text = await w.locator('body').innerText()
    assert.ok(!/[а-яё]/i.test(text), text)
    assert.ok(await w.locator('header').evaluate((el) => el.scrollWidth <= el.clientWidth))
  }
  await clean()
  await snap('create-en')
  await size(1000, 680)
  await clean()
  await snap('small-en')
  await size(1390, 878)
  for (const name of [
    'Chloé O’Neill',
    "François D'Angelo",
    'Łukasz Żółć',
    'Björk Guðmundsdóttir',
    'Žan Šimůnek',
    'José García-López',
    'İpek Çelik',
    'Šimon Dvořák',
    'Zoë Maëlle Müller',
  ]) {
    await w.locator('#fio').fill(name)
    await w.waitForTimeout(425)
    assert.equal(await w.locator('.variant img').count(), 12, name)
    await clean()
  }
  await w.locator('#fio').fill('Alex Morgan')
  await w.waitForTimeout(550)
  await click('Design 3')
  await click('Save to library')
  await w.locator('.wait').waitFor({ state: 'hidden' })
  await click('Library')
  await w.locator('.cards section').first().waitFor()
  await clean()
  const input = w.locator('header input[type=file]')
  await input.setInputFiles(path.resolve('../fixtures/word.pdf'))
  await w.locator('.paper canvas').waitFor()
  await click('Insert signature')
  await w.locator('.mark').first().waitFor()
  await click('Today’s date')
  await clean()
  await click('Export')
  await clean()
  await w.locator('.dialog .icon').first().click()
  await setLanguage('ru')
  await click('Закрыть')
  assert.equal(await w.locator('.mark').count(), 2)
  await setLanguage('en')
  await click('Close')
  await click('Create')
  assert.equal(await w.locator('#fio').inputValue(), 'Alex Morgan')
  await click('Help')
  await clean()
  await click('Got it')
  await click('Draw')
  await clean()
  await click('Photo')
  await clean()
  await click('Library security')
  await clean()
  await click('Close')
  await w.reload()
  await w.locator('#fio').waitFor()
  assert.equal(await w.locator('html').getAttribute('lang'), 'en')
  assert.equal((await w.evaluate(() => window.studio.settings())).auto, false)
  await setLanguage('en')
  if (process.env.CHECK_LIVE) {
    await click('Check for updates')
    await w.getByText('Roscherk is up to date', { exact: true }).waitFor({ timeout: 38000 })
  }
  console.log('English UI, international names, language switching, open documents and saved preferences OK')
}, 'test-en-' + Date.now()).catch((e) => {
  console.error(e)
  process.exitCode = 1
})

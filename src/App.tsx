import { useLayoutEffect, useState } from 'react'
import { LanguageContext, languageKey, preferredLanguage, type Language } from './lib/language'
import Globe from './pages/Globe'

export default function App() {
  const [language, setCurrent] = useState(preferredLanguage)
  const ar = language === 'ar'
  useLayoutEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = ar ? 'rtl' : 'ltr'
    document.title = ar
      ? 'عالم الأذان · مواقيت الصلاة حول العالم'
      : 'Prayer Globe · The call to prayer around the world'
  }, [ar, language])

  function setLanguage(next: Language) {
    setCurrent(next)
    try {
      localStorage.setItem(languageKey, next)
    } catch {
      // The switch remains usable when storage is disabled.
    }
  }

  return (
    <LanguageContext.Provider value={{ ar, setLanguage }}>
      <Globe />
    </LanguageContext.Provider>
  )
}

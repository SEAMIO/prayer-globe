import { createContext, useContext } from 'react'

export const languageKey = 'prayer-globe-language'
export type Language = 'ar' | 'en'

export function preferredLanguage(): Language {
  try {
    return localStorage.getItem(languageKey) === 'en' ? 'en' : 'ar'
  } catch {
    return 'ar'
  }
}

export const LanguageContext = createContext<{
  ar: boolean
  setLanguage: (language: Language) => void
} | null>(null)

export function useLanguage() {
  const language = useContext(LanguageContext)
  if (!language) throw new Error('Missing language provider')
  return language
}

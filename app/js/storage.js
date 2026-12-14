import { emptyData, validateState } from "./model.js"

export const STORAGE_KEY = "dotrip.v1"

export const LOAD_ERROR =
  "저장된 기록을 읽지 못했어요. 덮어쓰지 않도록 저장을 멈췄습니다."

export function load(storage) {
  const raw = storage.getItem(STORAGE_KEY)
  if (raw == null || raw === "") {
    return { data: emptyData(), error: null }
  }
  try {
    const data = JSON.parse(raw)
    validateState(data)
    return { data, error: null }
  } catch {
    return { data: emptyData(), error: LOAD_ERROR }
  }
}

export function save(storage, data) {
  validateState(data)
  storage.setItem(STORAGE_KEY, JSON.stringify(data))
}

export function memoryStorage(initial = null) {
  const values = new Map()
  if (initial != null) {
    values.set(STORAGE_KEY, initial)
  }
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null
    },
    setItem(key, value) {
      values.set(key, String(value))
    },
  }
}

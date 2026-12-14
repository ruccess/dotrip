import { currencyByCode, formatRate, nextAmountText, rateFromParts } from "./money.js"
import {
  ME,
  activeTrip,
  addCompanion,
  addExpense,
  createTrip,
  dayKey,
  deleteExpense,
  emptyData,
  renameTrip,
  setActiveTrip,
  shiftDay,
  updateExpense,
  updateTripRate,
} from "./model.js"
import { load, save } from "./storage.js"

export const CHEER_MS = 900

function defaultTripDraft() {
  const currency = currencyByCode("JPY")
  return {
    name: "",
    currency: currency.code,
    rateText: currency.exampleRate,
    rateTouched: false,
  }
}

export function initialSession(data, now) {
  let activeTripId = data.activeTripId
  if (
    data.trips.length > 0 &&
    !data.trips.some((trip) => trip.id === activeTripId)
  ) {
    activeTripId = data.trips[0].id
  }
  return {
    data: { ...data, activeTripId },
    loadLocked: false,
    screen: data.trips.length > 0 ? "home" : "welcome",
    day: dayKey(now),
    cheerUntil: 0,
    notice: null,
    amountText: "",
    kind: "personal",
    selectedCompanionIds: [],
    draftPlace: "",
    draftMemo: "",
    showExtra: false,
    error: null,
    detail: null,
    companionName: "",
    selectedPlace: null,
    mapIntro: false,
    tripDraft: defaultTripDraft(),
    renameText: "",
    rateText: "",
  }
}

export function boot(storage, now) {
  const loaded = load(storage)
  const session = initialSession(loaded.data, now)
  if (loaded.error) {
    session.loadLocked = true
    session.error = loaded.error
    session.screen = "welcome"
  }
  return session
}

export function persist(storage, session) {
  if (session.loadLocked) {
    return false
  }
  save(storage, session.data)
  return true
}

function fail(session, error) {
  return { ...session, error }
}

function settle(session, patch) {
  return { ...session, notice: null, error: null, ...patch }
}

function requireTrip(session) {
  const trip = activeTrip(session.data)
  if (!trip) {
    return { trip: null, session: fail(session, "먼저 여행을 만들어주세요.") }
  }
  return { trip, session }
}

export function actionForKey(key, session) {
  if (session.loadLocked || session.screen !== "entry") {
    return null
  }
  if (/^[0-9]$/.test(key)) {
    return { type: "digit", digit: key }
  }
  if (key === "Backspace") {
    return { type: "digit", digit: "⌫" }
  }
  if (key === "." || key === "Decimal") {
    return { type: "digit", digit: "." }
  }
  if (key === "Enter") {
    return { type: "save-expense" }
  }
  return null
}

export function dispatch(session, action, now) {
  if (session.loadLocked && action.type !== "reset-storage") {
    return session
  }
  switch (action.type) {
    case "reset-storage":
      return initialSession(emptyData(), now)
    case "set-field":
      return setField(session, action)
    case "set-currency":
      return setCurrency(session, action.currency)
    case "create-trip":
      return createTripAction(session, now)
    case "open-create":
      return settle(session, { screen: "create", tripDraft: defaultTripDraft() })
    case "open-trip":
      return openTrip(session)
    case "save-name":
      return saveName(session)
    case "save-rate":
      return saveRate(session)
    case "add-companion":
      return addCompanionAction(session)
    case "select-trip":
      return selectTrip(session, action.id, now)
    case "open-entry":
      return openEntry(session)
    case "back-home":
      return backHome(session)
    case "digit":
      return typeDigit(session, action.digit)
    case "set-kind":
      return setKind(session, action.kind)
    case "toggle-companion":
      return toggleCompanion(session, action.id)
    case "toggle-extra":
      return { ...session, showExtra: !session.showExtra }
    case "save-expense":
      return saveExpense(session, now)
    case "open-detail":
      return openDetail(session, action.id)
    case "save-detail":
      return saveDetail(session)
    case "ask-delete":
      return session.detail
        ? { ...session, detail: { ...session.detail, confirmDelete: true } }
        : session
    case "cancel-delete":
      return session.detail
        ? { ...session, detail: { ...session.detail, confirmDelete: false } }
        : session
    case "delete-expense":
      return removeExpense(session)
    case "open-map":
      return settle(session, { screen: "map", selectedPlace: null, mapIntro: true })
    case "select-pin":
      return { ...session, selectedPlace: action.place, mapIntro: false, error: null }
    case "shift-day":
      return moveDay(session, action.delta, now)
    case "otter-settled":
      return { ...session, cheerUntil: 0 }
    default:
      return session
  }
}

function setField(session, action) {
  const value = String(action.value ?? "")
  if (action.field === "tripName") {
    return {
      ...session,
      tripDraft: { ...session.tripDraft, name: value.slice(0, 40) },
    }
  }
  if (action.field === "tripRate") {
    return {
      ...session,
      tripDraft: {
        ...session.tripDraft,
        rateText: value.slice(0, 16),
        rateTouched: true,
      },
    }
  }
  if (action.field === "savedRate") {
    return { ...session, rateText: value.slice(0, 16) }
  }
  if (action.field === "rename") {
    return { ...session, renameText: value.slice(0, 40) }
  }
  if (action.field === "place") {
    return { ...session, draftPlace: value.slice(0, 80) }
  }
  if (action.field === "memo") {
    return { ...session, draftMemo: value.slice(0, 140) }
  }
  if (action.field === "companionName") {
    return { ...session, companionName: value.slice(0, 20) }
  }
  if (action.field === "detailPlace" && session.detail) {
    return {
      ...session,
      detail: { ...session.detail, place: value.slice(0, 80) },
    }
  }
  if (action.field === "detailMemo" && session.detail) {
    return {
      ...session,
      detail: { ...session.detail, memo: value.slice(0, 140) },
    }
  }
  return session
}

function setCurrency(session, code) {
  const currency = currencyByCode(code)
  if (!currency) {
    return session
  }
  if (session.screen !== "welcome" && session.screen !== "create") {
    return session
  }
  return {
    ...session,
    error: null,
    tripDraft: {
      ...session.tripDraft,
      currency: currency.code,
      rateText: currency.exampleRate,
      rateTouched: false,
    },
  }
}

function createTripAction(session, now) {
  const result = createTrip(session.data, {
    name: session.tripDraft.name,
    currency: session.tripDraft.currency,
    rateText: session.tripDraft.rateText,
    rateIsExample: !session.tripDraft.rateTouched,
  })
  if (!result.ok) {
    return fail(session, result.error)
  }
  return {
    ...initialSession(result.data, now),
    screen: "home",
  }
}

function openTrip(session) {
  const { trip, session: missed } = requireTrip(session)
  if (!trip) {
    return missed
  }
  return settle(session, {
    screen: "trip",
    renameText: trip.name,
    rateText: formatRate(rateFromParts(trip.rate)),
    companionName: "",
  })
}

function saveName(session) {
  const { trip, session: missed } = requireTrip(session)
  if (!trip) {
    return missed
  }
  const result = renameTrip(session.data, { tripId: trip.id, name: session.renameText })
  if (!result.ok) {
    return fail(session, result.error)
  }
  return settle(session, { data: result.data, screen: "home" })
}

function saveRate(session) {
  const { trip, session: missed } = requireTrip(session)
  if (!trip) {
    return missed
  }
  const result = updateTripRate(session.data, {
    tripId: trip.id,
    rateText: session.rateText,
  })
  if (!result.ok) {
    return fail(session, result.error)
  }
  return settle(session, { data: result.data, screen: "home" })
}

function addCompanionAction(session) {
  const { trip, session: missed } = requireTrip(session)
  if (!trip) {
    return missed
  }
  const result = addCompanion(session.data, {
    tripId: trip.id,
    name: session.companionName,
  })
  if (!result.ok) {
    return fail(session, result.error)
  }
  const added = activeTrip(result.data).companions.at(-1)
  const patch = { data: result.data, companionName: "" }
  if (session.screen === "entry") {
    patch.selectedCompanionIds = [...session.selectedCompanionIds, added.id]
  }
  if (session.screen === "detail" && session.detail) {
    patch.detail = {
      ...session.detail,
      companionIds: [...session.detail.companionIds, added.id],
    }
  }
  return settle(session, patch)
}

function selectTrip(session, tripId, now) {
  const result = setActiveTrip(session.data, tripId)
  if (!result.ok) {
    return fail(session, result.error)
  }
  return { ...initialSession(result.data, now), screen: "home" }
}

function openEntry(session) {
  const { trip, session: missed } = requireTrip(session)
  if (!trip) {
    return missed
  }
  return settle(session, {
    screen: "entry",
    amountText: "",
    kind: "personal",
    selectedCompanionIds: [],
    draftPlace: "",
    draftMemo: "",
    showExtra: false,
    companionName: "",
    cheerUntil: session.cheerUntil,
  })
}

function backHome(session) {
  const trip = activeTrip(session.data)
  return settle(session, {
    screen: trip ? "home" : "welcome",
    detail: null,
  })
}

function typeDigit(session, digit) {
  if (session.screen !== "entry") {
    return session
  }
  const trip = activeTrip(session.data)
  const currency = currencyByCode(trip.currency)
  return {
    ...session,
    error: null,
    amountText: nextAmountText(session.amountText, digit, currency.scale),
  }
}

function setKind(session, kind) {
  if (kind !== "personal" && kind !== "shared") {
    return session
  }
  if (session.screen === "detail" && session.detail) {
    return settle(session, { detail: { ...session.detail, kind } })
  }
  if (session.screen !== "entry") {
    return session
  }
  return settle(session, { kind })
}

function toggleCompanion(session, id) {
  const trip = activeTrip(session.data)
  if (!trip?.companions.some((companion) => companion.id === id)) {
    return session
  }
  const toggle = (ids) =>
    ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]
  if (session.screen === "detail" && session.detail) {
    return settle(session, {
      detail: { ...session.detail, companionIds: toggle(session.detail.companionIds) },
    })
  }
  if (session.screen !== "entry") {
    return session
  }
  return settle(session, {
    selectedCompanionIds: toggle(session.selectedCompanionIds),
  })
}

function saveExpense(session, now) {
  const { trip, session: missed } = requireTrip(session)
  if (!trip) {
    return missed
  }
  const result = addExpense(session.data, {
    tripId: trip.id,
    amountText: session.amountText,
    kind: session.kind,
    companionIds: session.selectedCompanionIds,
    place: session.draftPlace,
    memo: session.draftMemo,
    now,
  })
  if (!result.ok) {
    return fail(session, result.error)
  }
  return {
    ...session,
    data: result.data,
    screen: "home",
    day: dayKey(now),
    amountText: "",
    kind: "personal",
    selectedCompanionIds: [],
    draftPlace: "",
    draftMemo: "",
    showExtra: false,
    detail: null,
    error: null,
    notice: "오늘 기록에 넣었어요.",
    cheerUntil: now.getTime() + CHEER_MS,
  }
}

function openDetail(session, expenseId) {
  const { trip, session: missed } = requireTrip(session)
  if (!trip) {
    return missed
  }
  const expense = trip.expenses.find((item) => item.id === expenseId)
  if (!expense) {
    return fail(session, "기록을 찾지 못했어요.")
  }
  return settle(session, {
    screen: "detail",
    detail: {
      expenseId: expense.id,
      place: expense.place ?? "",
      memo: expense.memo ?? "",
      kind: expense.kind,
      companionIds: expense.shares
        .map((share) => share.id)
        .filter((id) => id !== ME),
      confirmDelete: false,
    },
  })
}

function saveDetail(session) {
  const { trip, session: missed } = requireTrip(session)
  if (!trip || !session.detail) {
    return missed
  }
  const before = trip.expenses.find((item) => item.id === session.detail.expenseId)
  const result = updateExpense(session.data, {
    tripId: trip.id,
    expenseId: session.detail.expenseId,
    place: session.detail.place,
    memo: session.detail.memo,
    kind: session.detail.kind,
    companionIds: session.detail.companionIds,
  })
  if (!result.ok) {
    return fail(session, result.error)
  }
  const after = activeTrip(result.data).expenses.find(
    (item) => item.id === session.detail.expenseId,
  )
  const placed = !before?.place && after?.place
  return settle(session, {
    data: result.data,
    screen: "home",
    detail: null,
    notice: placed ? "장소를 붙였어요. 지도에서 조약돌을 볼 수 있어요." : null,
  })
}

function removeExpense(session) {
  const { trip, session: missed } = requireTrip(session)
  if (!trip || !session.detail) {
    return missed
  }
  const result = deleteExpense(session.data, {
    tripId: trip.id,
    expenseId: session.detail.expenseId,
  })
  if (!result.ok) {
    return fail(session, result.error)
  }
  return settle(session, { data: result.data, screen: "home", detail: null })
}

function moveDay(session, delta, now) {
  const today = dayKey(now)
  let next = shiftDay(session.day, Number(delta) || 0)
  if (next > today) {
    next = today
  }
  return settle(session, { day: next, selectedPlace: null })
}

import { present } from "./present.js"
import { actionForKey, boot, dispatch, persist } from "./session.js"
import { otterArt, renderApp } from "./view.js"

const root = document.querySelector("#app")
const storage = window.localStorage
let session = boot(storage, new Date())
let cheerTimer = 0

function draw(now = new Date()) {
  const view = present(session, now)
  root.innerHTML = renderApp(view)
  document.title = view.title
  armCheer(now)
  const log = root.querySelector("[data-log]")
  if (log && now.getTime() < session.cheerUntil) {
    log.scrollTop = log.scrollHeight
  }
}

function armCheer(now) {
  window.clearTimeout(cheerTimer)
  if (session.cheerUntil <= now.getTime()) {
    return
  }
  cheerTimer = window.setTimeout(() => {
    session = dispatch(session, { type: "otter-settled" }, new Date())
    draw()
  }, session.cheerUntil - now.getTime() + 30)
}

function apply(action) {
  const now = new Date()
  const previous = session
  session = dispatch(session, action, now)
  try {
    persist(storage, session)
  } catch {
    session = { ...previous, error: "기록을 저장하지 못했어요." }
  }
  draw(now)
}

function syncOtter(now) {
  const view = present(session, now)
  const image = root.querySelector("[data-otter]")
  if (!image) {
    return
  }
  const [src, alt] = otterArt(view.otter.pose)
  if (image.getAttribute("src") !== src) {
    image.src = src
  }
  image.alt = alt
  const badge = root.querySelector("[data-example-badge]")
  if (badge) {
    badge.hidden = !view.exampleBadge
  }
}

root.addEventListener("click", (event) => {
  const target = event.target.closest("[data-action]")
  if (!target || target.disabled) {
    return
  }
  const type = target.dataset.action
  if (type === "digit") {
    apply({ type: "digit", digit: target.dataset.digit })
    return
  }
  if (type === "set-kind") {
    apply({ type: "set-kind", kind: target.dataset.kind })
    return
  }
  if (type === "toggle-companion" || type === "open-detail" || type === "select-trip") {
    apply({ type, id: target.dataset.id })
    return
  }
  if (type === "shift-day") {
    apply({ type, delta: Number(target.dataset.delta) })
    return
  }
  if (type === "select-pin") {
    apply({ type, place: target.dataset.place })
    return
  }
  apply({ type })
})

root.addEventListener("input", (event) => {
  const field = event.target.dataset?.field
  if (!field) {
    return
  }
  session = dispatch(
    session,
    { type: "set-field", field, value: event.target.value },
    new Date(),
  )
  syncOtter(new Date())
})

root.addEventListener("change", (event) => {
  if (event.target.dataset?.action === "set-currency") {
    apply({ type: "set-currency", currency: event.target.value })
  }
})

root.addEventListener("keydown", (event) => {
  if (event.target.closest("input, textarea, select")) {
    if (event.key === "Enter" && event.target.dataset.enter) {
      event.preventDefault()
      apply({ type: event.target.dataset.enter })
    }
    return
  }
  const action = actionForKey(event.key, session)
  if (!action) {
    return
  }
  event.preventDefault()
  apply(action)
})

draw()

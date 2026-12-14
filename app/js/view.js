import { currencyByCode } from "./money.js"

const POSES = {
  coffee: ["../assets/otter/poses/coffee.png", "커피잔을 든 수달"],
  write: ["../assets/otter/poses/write-expense.png", "수첩에 지출을 적는 수달"],
  stamp: ["../assets/otter/poses/stamp-receipt.png", "영수증에 도장을 찍는 수달"],
  map: ["../assets/otter/poses/read-map.png", "지도를 보는 수달"],
  walk: ["../assets/otter/poses/walk.png", "걷는 수달"],
  float: ["../assets/otter/poses/float.png", "물에 뜬 수달"],
}

const EXCHANGE_ICON = "../assets/otter/icons/exchange.png"
const PIN_ICON = "../assets/otter/icons/place-pin.png"
const SAVED_ICON = "../assets/otter/icons/saved.png"

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

export function otterArt(pose) {
  return POSES[pose] ?? POSES.walk
}

function otterStage(vm) {
  const [src, alt] = otterArt(vm.otter.pose)
  const compact = vm.otter.compact ? " is-compact" : ""
  const cheer = vm.otter.mood === "cheer" ? " is-cheer" : ""
  return `<div class="otter-stage${compact}${cheer}" data-otter-stage>
    <span class="otter-shadow"></span>
    <img class="otter-sprite" data-otter src="${src}" alt="${escapeHtml(alt)}">
  </div>`
}

function streakChip(camp) {
  if (!camp) {
    return ""
  }
  const label =
    camp.streak === 0 ? "불씨 꺼짐" : camp.ember ? `불씨 ${camp.streak}일` : `불꽃 ${camp.streak}일`
  const state = camp.flame ? "is-flame" : camp.ember ? "is-ember" : "is-out"
  return `<span class="camp-chip streak ${state}"><i class="flame" aria-hidden="true"></i>${escapeHtml(label)}</span>`
}

function campStrip(camp) {
  if (!camp) {
    return ""
  }
  const quest = camp.questDone ? "오늘 기록 3개 달성" : `오늘 기록 ${camp.todayCount}/3`
  const decor = camp.items.length ? camp.items.join(" · ") : "캠프 꾸미기"
  const wood =
    camp.sharedCount > 0
      ? `<span class="camp-chip is-wood">장작 ${camp.sharedCount}</span>`
      : ""
  return `<div class="camp-strip">
    ${streakChip(camp)}
    <span class="camp-chip${camp.questDone ? " is-done" : ""}">${escapeHtml(quest)}</span>
    <span class="camp-chip">조약돌 ${camp.pebbles}</span>
    <span class="camp-chip">${escapeHtml(decor)}</span>
    ${wood}
  </div>`
}

function campCard(vm) {
  const camp = vm.camp
  if (!camp) {
    return otterStage(vm)
  }
  const bubble = vm.notice
    ? vm.notice
    : camp.questDone
      ? "오늘 벌써 3개나 적었네!"
      : camp.todayCount > 0
        ? "장작 하나 더 넣었어!"
        : "모닥불 곁에서 첫 기록을 기다려요."
  const width = Math.round((camp.xpIn / camp.xpGoal) * 100)
  return `<section class="camp-card">
    ${otterStage(vm)}
    <div class="camp-copy">
      <p class="bubble">${escapeHtml(bubble)}</p>
      <p class="level">Lv.${camp.level} ${escapeHtml(camp.levelTitle)}</p>
      <div class="xp" role="meter" aria-valuemin="0" aria-valuemax="${camp.xpGoal}" aria-valuenow="${camp.xpIn}" aria-label="캠프 경험치"><span style="width:${width}%"></span></div>
      <p class="xp-label">${camp.xpIn} / ${camp.xpGoal} XP</p>
    </div>
  </section>`
}

function banner(vm) {
  if (!vm.error) {
    return ""
  }
  return `<p class="banner is-error" role="alert">${escapeHtml(vm.error)}</p>`
}

function notice(vm) {
  if (!vm.notice) {
    return ""
  }
  return `<p class="banner" role="status"><img src="${SAVED_ICON}" alt="" width="28" height="28">${escapeHtml(vm.notice)}</p>`
}

function kindSwitch(kind) {
  return `<div class="segmented" role="group" aria-label="지출 구분">
    <button type="button" data-action="set-kind" data-kind="personal" aria-pressed="${kind === "personal"}">개인</button>
    <button type="button" data-action="set-kind" data-kind="shared" aria-pressed="${kind === "shared"}">나누기</button>
  </div>`
}

function companionEditor(companions, companionName) {
  const chips = companions
    .map(
      (companion) =>
        `<button type="button" class="chip" data-action="toggle-companion" data-id="${escapeHtml(companion.id)}" aria-pressed="${companion.selected}">${escapeHtml(companion.name)}</button>`,
    )
    .join("")
  return `<div class="companions">
    <div class="chip-row">${chips}</div>
    <div class="inline-add">
      <input data-field="companionName" value="${escapeHtml(companionName)}" maxlength="20" placeholder="동행 이름" aria-label="동행 이름" data-enter="add-companion" autocomplete="off">
      <button type="button" data-action="add-companion">추가</button>
    </div>
  </div>`
}

function daySwitch(label, canGoNext) {
  return `<div class="daybar">
    <button type="button" class="ghost" data-action="shift-day" data-delta="-1" aria-label="이전 날">이전</button>
    <p>${escapeHtml(label)}</p>
    <button type="button" class="ghost" data-action="shift-day" data-delta="1" aria-label="다음 날"${canGoNext ? "" : " disabled"}>다음</button>
  </div>`
}

function renderHome(vm) {
  const home = vm.home
  const rows = home.empty
    ? `<p class="empty">아직 기록이 없어요.</p>`
    : home.log
        .map(
          (line) => `<button type="button" class="log-item" data-action="open-detail" data-id="${escapeHtml(line.id)}">
            <span>
              <span class="log-title">${escapeHtml(line.title)}</span>
              <span class="log-meta">${escapeHtml(line.localText)} · ${escapeHtml(line.kindLabel)}${line.memo ? ` · ${escapeHtml(line.memo)}` : ""}</span>
            </span>
            <span class="log-krw">${line.shareNote ? `<span class="log-note">${escapeHtml(line.shareNote)}</span>` : ""}${escapeHtml(line.krwText)}</span>
          </button>`,
        )
        .join("")
  return `<section class="screen">
    <header class="topbar spread">
      <button type="button" class="ghost trip-name" data-action="open-trip">${escapeHtml(home.tripName)}</button>
      <button type="button" class="ghost" data-action="open-map">지도</button>
    </header>
    ${campStrip(vm.camp)}
    ${banner(vm)}
    ${daySwitch(home.dayLabel, home.canGoNext)}
    ${campCard(vm)}
    <section class="total-card">
      <p class="eyebrow">${home.isToday ? "오늘 내가 쓴 돈" : "이 날 내가 쓴 돈"}</p>
      <p class="today-krw">${escapeHtml(home.todayMineText)}</p>
      ${home.todayLocalText ? `<p class="today-local">${escapeHtml(home.todayLocalText)}</p>` : ""}
      ${home.showGross ? `<p class="today-gross">함께 기록한 총액 ${escapeHtml(home.todayGrossText)}</p>` : ""}
      <p class="rate-line"><img src="${EXCHANGE_ICON}" alt="" width="28" height="28"><span>${escapeHtml(home.rateLabel)}</span>${home.rateIsExample ? '<span class="badge">예시</span>' : ""}</p>
    </section>
    <div class="log" data-log>${rows}</div>
    ${home.isToday ? "" : '<p class="hint">새 지출은 오늘 기록에 들어가요.</p>'}
    <div class="dock">
      <button type="button" class="primary big" data-action="open-entry">지출 추가</button>
    </div>
  </section>`
}

function renderEntry(vm) {
  const entry = vm.entry
  const amount = entry.amountText || "0"
  const keys = entry.keypad
    .map((digit) => {
      const label = digit === "⌫" ? "←" : digit
      const aria =
        digit === "⌫"
          ? ' aria-label="마지막 자리 지우기"'
          : digit === "00"
            ? ' aria-label="영 둘"'
            : ""
      return `<button type="button" data-action="digit" data-digit="${escapeHtml(digit)}"${aria}>${escapeHtml(label)}</button>`
    })
    .join("")
  return `<section class="screen screen-entry">
    <header class="topbar">
      <button type="button" class="ghost" data-action="back-home">닫기</button>
      <h1>지출 추가</h1>
      ${streakChip(vm.camp)}
    </header>
    ${banner(vm)}
    <div class="entry-scroll">
      ${otterStage(vm)}
      ${kindSwitch(entry.kind)}
      ${entry.kind === "shared" ? '<p class="hint">같이 쓰면 장작이 모여요.</p>' : ""}
      ${entry.kind === "shared" ? companionEditor(entry.companions, entry.companionName) : ""}
      ${
        entry.showExtra
          ? `<div class="extra">
              <label class="field"><span>장소</span><input data-field="place" value="${escapeHtml(entry.place)}" maxlength="80" placeholder="예: 시부야 카페" autocomplete="off"></label>
              <label class="field"><span>메모</span><input data-field="memo" value="${escapeHtml(entry.memo)}" maxlength="140" placeholder="예: 커피" autocomplete="off"></label>
            </div>`
          : ""
      }
    </div>
    <div class="entry-dock">
      <button type="button" class="textish" data-action="toggle-extra">${entry.showExtra ? "장소·메모 접기" : "장소·메모는 나중에"}</button>
      <p class="amount-row"><output class="amount${entry.amountText ? "" : " is-empty"}">${escapeHtml(amount)}</output><span class="unit">${escapeHtml(entry.unit)}</span></p>
      <p class="krw-preview">${escapeHtml(entry.krwText)}</p>
      ${entry.shareText ? `<p class="share-preview">${escapeHtml(entry.shareText)}</p>` : ""}
      <p class="rate-line"><img src="${EXCHANGE_ICON}" alt="" width="22" height="22"><span>${escapeHtml(entry.rateLabel)}</span></p>
      <div class="keypad">${keys}</div>
      <button type="button" class="primary big" data-action="save-expense"${entry.canSave ? "" : " disabled"}>저장</button>
    </div>
  </section>`
}

function renderDetail(vm) {
  const detail = vm.detail
  if (!detail) {
    return renderHome(vm)
  }
  const shares = detail.shares
    .map(
      (share) =>
        `<li><span>${escapeHtml(share.name)}</span><span>${escapeHtml(share.krwText)}</span></li>`,
    )
    .join("")
  return `<section class="screen">
    <header class="topbar">
      <button type="button" class="ghost" data-action="back-home">오늘</button>
      <h1>기록</h1>
      ${streakChip(vm.camp)}
    </header>
    ${banner(vm)}
    <section class="total-card">
      <p class="today-krw">${escapeHtml(detail.krwText)}</p>
      <p class="today-local">${escapeHtml(detail.localText)}</p>
      <p class="rate-line">${escapeHtml(detail.savedRateLabel)} · 저장 당시 환율</p>
    </section>
    ${otterStage(vm)}
    <div class="entry-scroll">
      ${kindSwitch(detail.kind)}
      ${detail.kind === "shared" ? companionEditor(detail.companions, detail.companionName) : ""}
      ${detail.shareHint ? `<p class="share-preview">${escapeHtml(detail.shareHint)}</p>` : ""}
      ${shares ? `<ul class="share-list">${shares}</ul>` : ""}
      <label class="field"><span>장소</span><input data-field="detailPlace" value="${escapeHtml(detail.place)}" maxlength="80" placeholder="나중에 붙여도 돼요" autocomplete="off"></label>
      <label class="field"><span>메모</span><input data-field="detailMemo" value="${escapeHtml(detail.memo)}" maxlength="140" autocomplete="off"></label>
      <button type="button" class="primary big" data-action="save-detail"${detail.canSave ? "" : " disabled"}>저장</button>
      ${
        detail.confirmDelete
          ? `<p class="confirm">이 기록을 지울까요?</p>
             <div class="inline-add">
               <button type="button" data-action="cancel-delete">취소</button>
               <button type="button" class="danger" data-action="delete-expense">지우기</button>
             </div>`
          : `<button type="button" class="textish danger-text" data-action="ask-delete">삭제</button>`
      }
    </div>
  </section>`
}

function renderMap(vm) {
  const map = vm.map
  const points = map.pins.map((pin) => `${pin.x},${pin.y}`).join(" ")
  const pins = map.pins
    .map((pin) => {
      const stones = Array.from({ length: Math.min(pin.pebbleCount, 5) }, (_, index) => {
        const delay = map.intro ? ` style="animation-delay:${index * 45}ms"` : ""
        const drop = map.intro ? " drop" : ""
        return `<i class="pebble${drop}"${delay}></i>`
      }).join("")
      return `<button type="button" class="pin${pin.selected ? " is-selected" : ""}" style="left:${pin.x}%;top:${pin.y}%" data-action="select-pin" data-place="${escapeHtml(pin.place)}" aria-label="${escapeHtml(pin.place)}, 조약돌 ${pin.pebbleCount}개">
        <img src="${PIN_ICON}" alt="">
        <span class="pebbles">${stones}</span>
        <span class="pebble-count">${pin.pebbleCount}</span>
      </button>`
    })
    .join("")
  const list = map.pins
    .map(
      (pin) => `<li>
        <button type="button" class="log-item${pin.selected ? " is-selected" : ""}" data-action="select-pin" data-place="${escapeHtml(pin.place)}">
          <span><span class="log-title">${escapeHtml(pin.place)}</span><span class="log-meta">${escapeHtml(pin.localText)} · 조약돌 ${pin.pebbleCount}</span></span>
          <span class="log-krw">${escapeHtml(pin.krwText)}</span>
        </button>
      </li>`,
    )
    .join("")
  return `<section class="screen screen-map">
    <header class="topbar">
      <button type="button" class="ghost" data-action="back-home">오늘</button>
      <h1>지도</h1>
      <span></span>
    </header>
    ${campStrip(vm.camp)}
    ${daySwitch(map.dayLabel, map.canGoNext)}
    ${otterStage(vm)}
    <div class="map-board" data-map>
      <div class="river"></div>
      ${
        map.pins.length > 1
          ? `<svg class="route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${points}"></polyline></svg>`
          : ""
      }
      ${pins}
    </div>
    ${map.empty ? `<p class="empty">장소를 붙이면 수달이 그 자리에 조약돌을 놓아요.</p>` : `<ul class="pin-list">${list}</ul>`}
    <div class="dock">
      <button type="button" class="primary big" data-action="open-entry">지출 추가</button>
    </div>
  </section>`
}

function renderTrip(vm) {
  const trip = vm.trip
  const companions = trip.companions.length
    ? `<ul class="share-list">${trip.companions.map((name) => `<li><span>${escapeHtml(name)}</span></li>`).join("")}</ul>`
    : `<p class="empty">아직 동행이 없어요.</p>`
  const trips = trip.trips
    .map(
      (item) =>
        `<button type="button" class="log-item${item.active ? " is-selected" : ""}" data-action="select-trip" data-id="${escapeHtml(item.id)}"><span class="log-title">${escapeHtml(item.name)}</span>${item.active ? "<span>보는 중</span>" : ""}</button>`,
    )
    .join("")
  return `<section class="screen">
    <header class="topbar">
      <button type="button" class="ghost" data-action="back-home">오늘</button>
      <h1>여행</h1>
      ${streakChip(vm.camp)}
    </header>
    ${campStrip(vm.camp)}
    ${banner(vm)}
    <div class="entry-scroll">
      <label class="field"><span>여행 이름</span><input data-field="rename" value="${escapeHtml(trip.name)}" maxlength="40" data-enter="save-name" autocomplete="off"></label>
      <button type="button" data-action="save-name">이름 저장</button>
      <p class="rate-line">${escapeHtml(trip.currencyName)}</p>
      <label class="field"><span>다음 지출에 쓸 환율 · ${escapeHtml(trip.rateLabel)}</span><input data-field="savedRate" value="${escapeHtml(trip.rateText)}" inputmode="decimal" maxlength="16" data-enter="save-rate" aria-label="환율"></label>
      ${trip.rateIsExample ? '<p class="badge">예시 환율</p>' : ""}
      <p class="hint">이미 기록한 지출은 저장할 때의 환율을 유지해요.</p>
      <button type="button" data-action="save-rate">환율 저장</button>
      <h2>동행</h2>
      ${companions}
      <div class="inline-add">
        <input data-field="companionName" value="${escapeHtml(trip.companionName)}" maxlength="20" placeholder="동행 이름" aria-label="동행 이름" data-enter="add-companion" autocomplete="off">
        <button type="button" data-action="add-companion">추가</button>
      </div>
      <p class="eyebrow">이번 여행에서 내가 쓴 돈</p>
      <p class="today-krw">${escapeHtml(trip.totalText)}</p>
      <h2>다른 여행</h2>
      <div class="trip-list">${trips}</div>
      <button type="button" class="primary big" data-action="open-create">새 여행</button>
    </div>
  </section>`
}

function renderWelcome(vm) {
  if (vm.loadLocked) {
    return `<section class="screen screen-welcome">
      <h1 class="brand">도트립</h1>
      ${otterStage(vm)}
      ${banner(vm)}
      <button type="button" class="primary big" data-action="reset-storage">새 기록으로 시작</button>
    </section>`
  }
  const draft = vm.tripDraft
  const options = vm.currencies
    .map(
      (item) =>
        `<option value="${escapeHtml(item.code)}"${item.selected ? " selected" : ""}>${escapeHtml(item.name)}</option>`,
    )
    .join("")
  return `<section class="screen screen-welcome">
    ${vm.hasTrips ? '<button type="button" class="ghost" data-action="back-home">돌아가기</button>' : ""}
    <h1 class="brand">도트립</h1>
    ${otterStage(vm)}
    <p class="lede">현지에서 쓴 돈을 바로 적고, 원화로 확인해요.</p>
    ${banner(vm)}
    <label class="field"><span>여행 이름</span><input data-field="tripName" value="${escapeHtml(draft.name)}" maxlength="40" placeholder="예: 도쿄" data-enter="create-trip" autocomplete="off"></label>
    <label class="field"><span>현지 통화</span><select data-action="set-currency">${options}</select></label>
    <label class="field"><span>환율 · 1${escapeHtml(currencyByCode(draft.currency)?.unit ?? "")} =</span>
      <input data-field="tripRate" value="${escapeHtml(draft.rateText)}" inputmode="decimal" maxlength="16" aria-label="환율" data-enter="create-trip">
    </label>
    <p class="rate-line"><span data-example-badge class="badge"${vm.exampleBadge ? "" : " hidden"}>예시</span><span>직접 확인한 환율로 바꿔도 돼요.</span></p>
    <button type="button" class="primary big" data-action="create-trip">여행 시작</button>
  </section>`
}

function renderScreen(vm) {
  switch (vm.screen) {
    case "entry":
      return renderEntry(vm)
    case "detail":
      return renderDetail(vm)
    case "map":
      return renderMap(vm)
    case "trip":
      return renderTrip(vm)
    case "welcome":
    case "create":
      return renderWelcome(vm)
    default:
      return renderHome(vm)
  }
}

export function renderApp(vm) {
  return `<div class="app-shell">
    <div class="forest" aria-hidden="true">
      <span class="moon"></span>
      <span class="glow"></span>
      <span class="pine p1"></span>
      <span class="pine p2"></span>
      <span class="pine p3"></span>
      <span class="pine p4"></span>
      <span class="firefly a"></span>
      <span class="firefly b"></span>
      <span class="firefly c"></span>
    </div>
    ${renderScreen(vm)}
  </div>`
}

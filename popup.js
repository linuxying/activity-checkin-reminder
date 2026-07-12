const state = {
  currentTab: null,
  activities: [],
  settings: {}
};

const els = {
  todayDate: document.querySelector("#todayDate"),
  todayTime: document.querySelector("#todayTime"),
  currentTitle: document.querySelector("#currentTitle"),
  currentUrl: document.querySelector("#currentUrl"),
  activityTitle: document.querySelector("#activityTitle"),
  remindTime: document.querySelector("#remindTime"),
  nagIntervalMinutes: document.querySelector("#nagIntervalMinutes"),
  dayInputs: Array.from(document.querySelectorAll(".day-picker input[type='checkbox']")),
  captureForm: document.querySelector("#captureForm"),
  refreshTab: document.querySelector("#refreshTab"),
  promptNow: document.querySelector("#promptNow"),
  exportBackup: document.querySelector("#exportBackup"),
  importBackup: document.querySelector("#importBackup"),
  backupFileInput: document.querySelector("#backupFileInput"),
  formStatus: document.querySelector("#formStatus"),
  activityList: document.querySelector("#activityList"),
  activityCount: document.querySelector("#activityCount"),
  cardTemplate: document.querySelector("#activityCardTemplate")
};

document.addEventListener("DOMContentLoaded", async () => {
  bindEvents();
  await refreshAll();
});

function bindEvents() {
  els.captureForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    await createActivityFromCurrentTab();
  });

  els.refreshTab.addEventListener("click", async () => {
    await refreshAll();
    setStatus("已刷新当前标签页。");
  });

  els.promptNow.addEventListener("click", async () => {
    await sendMessage("SHOW_IN_PAGE_PROMPT");
    setStatus("已请求在当前页面显示测试提醒。");
  });

  els.exportBackup.addEventListener("click", async () => {
    await exportBackupFile();
  });

  els.importBackup.addEventListener("click", () => {
    els.backupFileInput.click();
  });

  els.backupFileInput.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    await importBackupFile(file);
    event.target.value = "";
  });
}

async function refreshAll() {
  await Promise.all([loadCurrentTab(), loadState()]);
}

async function loadCurrentTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  state.currentTab = tab || null;

  const title = tab?.title || "当前没有可用网页";
  const url = tab?.url || "请先切到普通网页后再收藏活动。";

  els.currentTitle.textContent = title;
  els.currentUrl.textContent = url;
  els.activityTitle.value = title;
}

async function loadState() {
  const response = await sendMessage("GET_STATE");
  state.activities = response.activities || [];
  state.settings = response.settings || {};

  renderClock(response.now);
  renderActivityList();
}

function renderClock(now) {
  els.todayDate.textContent = now?.date || "--";
  els.todayTime.textContent = formatNow();
}

function formatNow() {
  const current = new Date();
  return current.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
}

async function createActivityFromCurrentTab() {
  if (!state.currentTab?.url || !/^https?:/i.test(state.currentTab.url)) {
    setStatus("当前标签页不是可收藏的普通网页。");
    return;
  }

  const payload = {
    title: els.activityTitle.value.trim(),
    url: state.currentTab.url,
    remindTime: els.remindTime.value,
    nagIntervalMinutes: Number(els.nagIntervalMinutes.value),
    daysOfWeek: getSelectedDays(els.dayInputs)
  };

  await sendMessage("SAVE_ACTIVITY", payload);
  setStatus("活动已加入提醒。");
  await loadState();
}

function renderActivityList() {
  els.activityCount.textContent = String(state.activities.length);
  els.activityList.innerHTML = "";

  if (state.activities.length === 0) {
    els.activityList.innerHTML = `<p class="empty-state">还没有活动，先把当前页面加入提醒。</p>`;
    return;
  }

  for (const activity of state.activities) {
    const fragment = els.cardTemplate.content.cloneNode(true);
    const card = fragment.querySelector(".activity-card");
    const rowTitle = fragment.querySelector(".row-title");
    const rowUrl = fragment.querySelector(".row-url");
    const statePill = fragment.querySelector(".state-pill");
    const doneButton = fragment.querySelector(".card-done");

    card.dataset.state = activity.todayState;
    rowTitle.textContent = activity.title;
    rowTitle.title = activity.title;
    rowUrl.textContent = `${activity.remindTime} · ${buildRepeatSummary(activity.daysOfWeek)}`;
    rowUrl.title = activity.url;
    statePill.textContent = buildStateBadge(activity.todayState);
    doneButton.textContent = activity.todayState === "done" ? "完成" : "打卡";
    doneButton.disabled = activity.todayState === "done";

    fragment.querySelector(".card-open").addEventListener("click", async () => {
      await sendMessage("OPEN_ACTIVITY_URL", { id: activity.id });
    });
    doneButton.addEventListener("click", async () => {
      await sendMessage("MARK_DONE_TODAY", { id: activity.id });
      await loadState();
    });
    fragment.querySelector(".card-skip").addEventListener("click", async () => {
      await sendMessage("SKIP_TODAY", { id: activity.id });
      await loadState();
    });
    fragment.querySelector(".card-delete").addEventListener("click", async () => {
      await sendMessage("DELETE_ACTIVITY", { id: activity.id });
      setStatus("活动已删除。");
      await loadState();
    });

    els.activityList.appendChild(fragment);
  }
}

function buildStateBadge(todayState) {
  if (todayState === "done") {
    return "已打卡";
  }

  if (todayState === "skipped") {
    return "已跳过";
  }

  return "待打卡";
}

function buildRepeatSummary(daysOfWeek) {
  if (!daysOfWeek || daysOfWeek.length === 0) {
    return "每天";
  }

  return daysOfWeek.map(formatDayShort).join(" / ");
}

function formatDayShort(day) {
  return ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][day] || "?";
}

function getSelectedDays(inputs) {
  return inputs.filter((input) => input.checked).map((input) => Number(input.value));
}

function setStatus(text) {
  els.formStatus.textContent = text;
}

async function exportBackupFile() {
  const payload = await sendMessage("EXPORT_STATE");
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  const link = document.createElement("a");
  link.href = url;
  link.download = `打卡提醒备份-${stamp}.json`;
  link.click();
  URL.revokeObjectURL(url);
  setStatus("备份已导出。");
}

async function importBackupFile(file) {
  try {
    const text = await file.text();
    const payload = JSON.parse(text);
    await sendMessage("IMPORT_STATE", payload);
    await loadState();
    setStatus("备份已导入。");
  } catch (_error) {
    setStatus("导入失败，请确认这是有效的备份 JSON 文件。");
  }
}

async function sendMessage(type, payload) {
  const response = await chrome.runtime.sendMessage({ type, payload });
  if (!response?.ok) {
    throw new Error(response?.error || "Unknown extension error");
  }

  return response.result;
}

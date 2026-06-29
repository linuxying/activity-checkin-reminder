const STORAGE_KEY = "activity-checkin-reminder-state";
const TICK_ALARM = "activity-reminder-tick";
const DEFAULT_SETTINGS = {
  enableBrowserNotification: true,
  enableInPagePrompt: true,
  defaultNagIntervalMinutes: 30
};

chrome.runtime.onInstalled.addListener(async () => {
  await ensureState();
  scheduleTick();
});

chrome.runtime.onStartup.addListener(async () => {
  await ensureState();
  scheduleTick();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== TICK_ALARM) {
    return;
  }

  await processReminders();
});

chrome.tabs.onActivated.addListener(async () => {
  await maybePromptActiveTab();
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
  if (changeInfo.status === "complete") {
    await maybePromptTab(tabId);
  }
});

chrome.notifications.onClicked.addListener(async (notificationId) => {
  await openNotificationActivity(notificationId);
});

chrome.notifications.onButtonClicked.addListener(async (notificationId, buttonIndex) => {
  const activityId = parseNotificationId(notificationId);
  if (!activityId) {
    return;
  }

  if (buttonIndex === 0) {
    await markActivityForToday(activityId, "done");
  }

  if (buttonIndex === 1) {
    await markActivityForToday(activityId, "skip");
  }

  await chrome.notifications.clear(notificationId);
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  handleMessage(message)
    .then((result) => sendResponse({ ok: true, result }))
    .catch((error) => sendResponse({ ok: false, error: error.message }));

  return true;
});

async function handleMessage(message) {
  switch (message?.type) {
    case "GET_STATE":
      return await buildPopupState();
    case "EXPORT_STATE":
      return await exportState();
    case "IMPORT_STATE":
      return await importState(message.payload);
    case "SAVE_ACTIVITY":
      return await saveActivity(message.payload);
    case "UPDATE_ACTIVITY":
      return await updateActivity(message.payload);
    case "DELETE_ACTIVITY":
      return await deleteActivity(message.payload?.id);
    case "MARK_DONE_TODAY":
      return await markActivityForToday(message.payload?.id, "done");
    case "SKIP_TODAY":
      return await markActivityForToday(message.payload?.id, "skip");
    case "OPEN_ACTIVITY_URL":
      return await openActivityById(message.payload?.id);
    case "SHOW_IN_PAGE_PROMPT":
      return await maybePromptActiveTab();
    default:
      throw new Error(`Unsupported message type: ${message?.type ?? "unknown"}`);
  }
}

async function buildPopupState() {
  const state = await ensureState();
  return {
    activities: sortActivities(state.activities).map((activity) => ({
      ...activity,
      todayState: getTodayState(activity)
    })),
    settings: state.settings,
    now: {
      date: getTodayKey(),
      time: getCurrentMinutes()
    }
  };
}

async function exportState() {
  const state = await ensureState();
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    data: state
  };
}

async function importState(payload) {
  const imported = normalizeState(payload?.data ?? payload);
  await saveState(imported);
  await processReminders();
  return await buildPopupState();
}

async function ensureState() {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const state = normalizeState(stored[STORAGE_KEY]);

  if (!stored[STORAGE_KEY]) {
    await chrome.storage.local.set({ [STORAGE_KEY]: state });
  }

  return state;
}

function normalizeState(rawState) {
  const activities = Array.isArray(rawState?.activities)
    ? rawState.activities.map(normalizeActivity).filter(Boolean)
    : [];
  const settings = {
    ...DEFAULT_SETTINGS,
    ...(rawState?.settings ?? {})
  };

  return { activities, settings };
}

function normalizeActivity(rawActivity) {
  if (!rawActivity?.id || !rawActivity?.url) {
    return null;
  }

  return {
    id: String(rawActivity.id),
    title: String(rawActivity.title || rawActivity.url),
    url: String(rawActivity.url),
    origin: String(rawActivity.origin || safeOrigin(rawActivity.url) || ""),
    enabled: rawActivity.enabled !== false,
    daysOfWeek: normalizeDays(rawActivity.daysOfWeek),
    remindTime: normalizeTime(rawActivity.remindTime),
    nagIntervalMinutes: normalizeInterval(rawActivity.nagIntervalMinutes),
    lastCompletedDate: rawActivity.lastCompletedDate || "",
    lastSkippedDate: rawActivity.lastSkippedDate || "",
    lastNotifiedAt: Number(rawActivity.lastNotifiedAt || 0),
    createdAt: Number(rawActivity.createdAt || Date.now()),
    updatedAt: Number(rawActivity.updatedAt || Date.now())
  };
}

function normalizeDays(days) {
  if (!Array.isArray(days) || days.length === 0) {
    return [];
  }

  return Array.from(
    new Set(
      days
        .map((value) => Number(value))
        .filter((value) => Number.isInteger(value) && value >= 0 && value <= 6)
    )
  ).sort((a, b) => a - b);
}

function normalizeTime(remindTime) {
  const candidate = typeof remindTime === "string" ? remindTime : "09:00";
  return /^\d{2}:\d{2}$/.test(candidate) ? candidate : "09:00";
}

function normalizeInterval(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_SETTINGS.defaultNagIntervalMinutes;
  }

  return Math.max(5, Math.min(240, Math.round(parsed)));
}

async function saveState(state) {
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
}

async function saveActivity(payload) {
  const state = await ensureState();
  const now = Date.now();
  const activity = normalizeActivity({
    id: `activity-${now}`,
    title: payload?.title?.trim() || payload?.url || "Untitled activity",
    url: payload?.url,
    origin: safeOrigin(payload?.url),
    enabled: true,
    daysOfWeek: payload?.daysOfWeek,
    remindTime: payload?.remindTime,
    nagIntervalMinutes: payload?.nagIntervalMinutes ?? state.settings.defaultNagIntervalMinutes,
    createdAt: now,
    updatedAt: now
  });

  if (!activity) {
    throw new Error("Activity URL is required.");
  }

  const existingIndex = state.activities.findIndex((item) => item.url === activity.url);
  if (existingIndex >= 0) {
    const existing = state.activities[existingIndex];
    state.activities[existingIndex] = {
      ...existing,
      ...activity,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: now
    };
  } else {
    state.activities.push(activity);
  }

  await saveState(state);
  await processReminders();
  return await buildPopupState();
}

async function updateActivity(payload) {
  const state = await ensureState();
  const targetIndex = state.activities.findIndex((item) => item.id === payload?.id);
  if (targetIndex < 0) {
    throw new Error("Activity not found.");
  }

  const existing = state.activities[targetIndex];
  const updated = normalizeActivity({
    ...existing,
    ...payload,
    id: existing.id,
    url: payload?.url || existing.url,
    origin: safeOrigin(payload?.url || existing.url) || existing.origin,
    updatedAt: Date.now()
  });

  state.activities[targetIndex] = updated;
  await saveState(state);
  await processReminders();
  return await buildPopupState();
}

async function deleteActivity(id) {
  const state = await ensureState();
  state.activities = state.activities.filter((activity) => activity.id !== id);
  await saveState(state);
  return await buildPopupState();
}

async function markActivityForToday(id, action) {
  const state = await ensureState();
  const target = state.activities.find((activity) => activity.id === id);
  if (!target) {
    return await buildPopupState();
  }

  const todayKey = getTodayKey();
  if (action === "done") {
    target.lastCompletedDate = todayKey;
    target.lastSkippedDate = "";
  } else if (action === "skip") {
    target.lastSkippedDate = todayKey;
    target.lastCompletedDate = "";
  }

  target.updatedAt = Date.now();
  await saveState(state);
  return await buildPopupState();
}

async function openActivityById(id) {
  const state = await ensureState();
  const target = state.activities.find((activity) => activity.id === id);
  if (!target?.url) {
    return await buildPopupState();
  }

  await chrome.tabs.create({ url: target.url });
  return await buildPopupState();
}

async function openNotificationActivity(notificationId) {
  const activityId = parseNotificationId(notificationId);
  if (!activityId) {
    return;
  }

  await openActivityById(activityId);
  await chrome.notifications.clear(notificationId);
}

function parseNotificationId(notificationId) {
  const [, activityId] = String(notificationId || "").split("|");
  return activityId || "";
}

async function processReminders() {
  const state = await ensureState();
  const dueActivities = [];
  const now = Date.now();

  for (const activity of state.activities) {
    if (!shouldNotify(activity, now)) {
      continue;
    }

    dueActivities.push(activity);
    activity.lastNotifiedAt = now;
    activity.updatedAt = now;
  }

  if (dueActivities.length > 0) {
    await saveState(state);
  }

  if (state.settings.enableBrowserNotification) {
    for (const activity of dueActivities) {
      await createNotification(activity);
    }
  }

  if (state.settings.enableInPagePrompt && dueActivities.length > 0) {
    await promptActivitiesOnActiveTab(dueActivities);
  }
}

async function maybePromptActiveTab() {
  const state = await ensureState();
  if (!state.settings.enableInPagePrompt) {
    return;
  }

  const dueActivities = state.activities.filter((activity) => shouldPrompt(activity));
  if (dueActivities.length === 0) {
    return;
  }

  await promptActivitiesOnActiveTab(dueActivities);
}

async function maybePromptTab(tabId) {
  const state = await ensureState();
  if (!state.settings.enableInPagePrompt) {
    return;
  }

  const dueActivities = state.activities.filter((activity) => shouldPrompt(activity));
  if (dueActivities.length === 0) {
    return;
  }

  const tab = await chrome.tabs.get(tabId);
  if (!isPromptableUrl(tab?.url)) {
    return;
  }

  await sendPromptToTab(tabId, dueActivities);
}

async function promptActivitiesOnActiveTab(dueActivities) {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.id || !isPromptableUrl(tab.url)) {
    return;
  }

  await sendPromptToTab(tab.id, dueActivities);
}

async function sendPromptToTab(tabId, dueActivities) {
  try {
    await chrome.tabs.sendMessage(tabId, {
      type: "SHOW_IN_PAGE_PROMPT",
      payload: {
        activities: sortActivities(dueActivities).map((activity) => ({
          id: activity.id,
          title: activity.title,
          url: activity.url,
          remindTime: activity.remindTime,
          todayState: getTodayState(activity)
        }))
      }
    });
  } catch (_error) {
    // Ignore tabs where the content script is unavailable.
  }
}

async function createNotification(activity) {
  const notificationId = `activity|${activity.id}|${Date.now()}`;
  await chrome.notifications.create(notificationId, {
    type: "basic",
    iconUrl: chrome.runtime.getURL("icons/bell.svg"),
    title: activity.title,
    message: `Check in now. Scheduled for ${activity.remindTime} and still pending today.`,
    priority: 2,
    requireInteraction: true,
    buttons: [
      { title: "Done today" },
      { title: "Skip today" }
    ]
  });
}

function shouldNotify(activity, now) {
  if (!activity.enabled || !matchesToday(activity) || isResolvedToday(activity)) {
    return false;
  }

  if (getCurrentMinutes(now) < timeToMinutes(activity.remindTime)) {
    return false;
  }

  if (!activity.lastNotifiedAt) {
    return true;
  }

  return now - activity.lastNotifiedAt >= activity.nagIntervalMinutes * 60 * 1000;
}

function shouldPrompt(activity) {
  if (!activity.enabled || !matchesToday(activity) || isResolvedToday(activity)) {
    return false;
  }

  return getCurrentMinutes() >= timeToMinutes(activity.remindTime);
}

function matchesToday(activity, timestamp = Date.now()) {
  if (!activity.daysOfWeek || activity.daysOfWeek.length === 0) {
    return true;
  }

  return activity.daysOfWeek.includes(new Date(timestamp).getDay());
}

function isResolvedToday(activity) {
  const todayKey = getTodayKey();
  return activity.lastCompletedDate === todayKey || activity.lastSkippedDate === todayKey;
}

function getTodayState(activity) {
  const todayKey = getTodayKey();
  if (activity.lastCompletedDate === todayKey) {
    return "done";
  }

  if (activity.lastSkippedDate === todayKey) {
    return "skipped";
  }

  return "pending";
}

function getTodayKey(timestamp = Date.now()) {
  const current = new Date(timestamp);
  const year = current.getFullYear();
  const month = String(current.getMonth() + 1).padStart(2, "0");
  const day = String(current.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getCurrentMinutes(timestamp = Date.now()) {
  const current = new Date(timestamp);
  return current.getHours() * 60 + current.getMinutes();
}

function timeToMinutes(remindTime) {
  const [hours, minutes] = normalizeTime(remindTime).split(":").map(Number);
  return hours * 60 + minutes;
}

function sortActivities(activities) {
  return [...activities].sort((left, right) => {
    if (left.enabled !== right.enabled) {
      return left.enabled ? -1 : 1;
    }

    return timeToMinutes(left.remindTime) - timeToMinutes(right.remindTime);
  });
}

function scheduleTick() {
  chrome.alarms.create(TICK_ALARM, {
    periodInMinutes: 1
  });
}

function safeOrigin(url) {
  try {
    return new URL(url).origin;
  } catch (_error) {
    return "";
  }
}

function isPromptableUrl(url) {
  return /^https?:/i.test(String(url || ""));
}

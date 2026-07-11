let shell;
let cardList;

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type !== "SHOW_IN_PAGE_PROMPT") {
    return;
  }

  renderPrompt(message.payload?.activities || []);
});

function ensureShell() {
  if (shell) {
    return shell;
  }

  shell = document.createElement("aside");
  shell.id = "activity-checkin-reminder-shell";
  shell.innerHTML = `
    <style>
      #activity-checkin-reminder-shell {
        position: fixed;
        right: 16px;
        bottom: 16px;
        z-index: 2147483647;
        width: min(360px, calc(100vw - 24px));
        color: #1d2220;
        font-family: "Microsoft YaHei UI", "PingFang SC", "Hiragino Sans GB", sans-serif;
        pointer-events: none;
      }

      #activity-checkin-reminder-shell * {
        box-sizing: border-box;
      }

      #activity-checkin-reminder-shell .acr-card {
        max-height: min(430px, calc(100vh - 32px));
        display: grid;
        grid-template-rows: auto minmax(0, 1fr) auto;
        border: 1px solid #d7d0bf;
        border-radius: 8px;
        background:
          linear-gradient(90deg, rgba(104, 200, 216, 0.13), transparent 42%),
          #f3efe3;
        box-shadow: 0 18px 48px rgba(5, 8, 7, 0.24);
        overflow: hidden;
        pointer-events: auto;
        animation: acr-rise 160ms ease-out;
      }

      #activity-checkin-reminder-shell .acr-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        min-height: 52px;
        padding: 10px 12px;
        border-bottom: 1px solid rgba(36, 41, 39, 0.14);
        background: #242927;
        color: #fffaf0;
      }

      #activity-checkin-reminder-shell .acr-title-wrap {
        min-width: 0;
      }

      #activity-checkin-reminder-shell .acr-kicker {
        display: block;
        margin: 0 0 3px;
        color: rgba(255, 250, 240, 0.66);
        font-size: 11px;
        line-height: 1;
      }

      #activity-checkin-reminder-shell .acr-title {
        margin: 0;
        font-size: 15px;
        line-height: 1.2;
        font-weight: 800;
      }

      #activity-checkin-reminder-shell .acr-close {
        width: 28px;
        height: 28px;
        display: inline-grid;
        place-items: center;
        border: 1px solid rgba(255, 250, 240, 0.18);
        border-radius: 6px;
        background: rgba(255, 250, 240, 0.08);
        color: #fffaf0;
        cursor: pointer;
        font: inherit;
        font-size: 18px;
        line-height: 1;
      }

      #activity-checkin-reminder-shell .acr-list {
        display: grid;
        gap: 8px;
        padding: 10px;
        overflow-y: auto;
      }

      #activity-checkin-reminder-shell .acr-item {
        display: grid;
        gap: 8px;
        padding: 9px;
        border: 1px solid rgba(36, 41, 39, 0.14);
        border-left: 5px solid #d9a441;
        border-radius: 8px;
        background: #fffaf0;
      }

      #activity-checkin-reminder-shell .acr-item-head {
        min-width: 0;
        display: grid;
        grid-template-columns: 9px minmax(0, 1fr) auto;
        gap: 8px;
        align-items: center;
      }

      #activity-checkin-reminder-shell .acr-dot {
        width: 9px;
        height: 9px;
        border-radius: 99px;
        background: #d9a441;
      }

      #activity-checkin-reminder-shell .acr-item-title {
        margin: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 13px;
        line-height: 1.25;
        font-weight: 800;
      }

      #activity-checkin-reminder-shell .acr-meta {
        min-width: 54px;
        height: 24px;
        display: inline-grid;
        place-items: center;
        border-radius: 6px;
        background: rgba(104, 200, 216, 0.22);
        color: #1d2220;
        font-size: 11px;
        line-height: 1;
      }

      #activity-checkin-reminder-shell .acr-actions {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 5px;
      }

      #activity-checkin-reminder-shell .acr-button {
        height: 30px;
        min-width: 0;
        border: 0;
        border-radius: 6px;
        padding: 0 4px;
        cursor: pointer;
        color: #1d2220;
        font: inherit;
        font-size: 12px;
        line-height: 1;
      }

      #activity-checkin-reminder-shell .acr-button-primary {
        background: #b8f06a;
        color: #17230e;
        font-weight: 800;
      }

      #activity-checkin-reminder-shell .acr-button-muted {
        background: #ece5d5;
      }

      #activity-checkin-reminder-shell .acr-button-danger {
        background: rgba(239, 113, 95, 0.2);
        color: #8a2d21;
      }

      #activity-checkin-reminder-shell .acr-footer {
        padding: 9px 12px;
        border-top: 1px solid rgba(36, 41, 39, 0.14);
        color: #65706c;
        font-size: 12px;
        line-height: 1.3;
        background: rgba(255, 250, 240, 0.68);
      }

      @keyframes acr-rise {
        from {
          opacity: 0;
          transform: translateY(8px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }
    </style>
    <div class="acr-card">
      <div class="acr-header">
        <div class="acr-title-wrap">
          <span class="acr-kicker">Check-in Desk</span>
          <h2 class="acr-title">待打卡提醒</h2>
        </div>
        <button class="acr-close" type="button" aria-label="关闭提醒">×</button>
      </div>
      <div class="acr-list"></div>
      <div class="acr-footer"></div>
    </div>
  `;

  cardList = shell.querySelector(".acr-list");
  shell.querySelector(".acr-close").addEventListener("click", closePrompt);

  document.documentElement.appendChild(shell);
  return shell;
}

function renderPrompt(activities) {
  if (!Array.isArray(activities) || activities.length === 0) {
    return;
  }

  ensureShell();
  cardList.innerHTML = "";

  for (const activity of activities) {
    const item = document.createElement("section");
    item.className = "acr-item";
    item.innerHTML = `
      <div class="acr-item-head">
        <span class="acr-dot"></span>
        <h3 class="acr-item-title"></h3>
        <span class="acr-meta"></span>
      </div>
      <div class="acr-actions">
        <button class="acr-button acr-button-primary" data-action="open">打开</button>
        <button class="acr-button acr-button-muted" data-action="done">完成</button>
        <button class="acr-button acr-button-muted" data-action="skip">跳过</button>
        <button class="acr-button acr-button-danger" data-action="delete">删除</button>
      </div>
    `;

    item.querySelector(".acr-item-title").textContent = activity.title;
    item.querySelector(".acr-meta").textContent = activity.remindTime;
    item.querySelector('[data-action="open"]').addEventListener("click", () => {
      sendRuntimeMessage("OPEN_ACTIVITY_URL", { id: activity.id });
    });
    item.querySelector('[data-action="done"]').addEventListener("click", async () => {
      await sendRuntimeMessage("MARK_DONE_TODAY", { id: activity.id });
      removeItem(item);
    });
    item.querySelector('[data-action="skip"]').addEventListener("click", async () => {
      await sendRuntimeMessage("SKIP_TODAY", { id: activity.id });
      removeItem(item);
    });
    item.querySelector('[data-action="delete"]').addEventListener("click", async () => {
      await sendRuntimeMessage("DELETE_ACTIVITY", { id: activity.id });
      removeItem(item);
    });

    cardList.appendChild(item);
  }

  refreshFooter();
}

function removeItem(item) {
  item.remove();
  refreshFooter();
  if (cardList?.children.length === 0) {
    closePrompt();
  }
}

function refreshFooter() {
  const footer = shell?.querySelector(".acr-footer");
  if (!footer || !cardList) {
    return;
  }

  const count = cardList.children.length;
  footer.textContent = count > 0 ? `还有 ${count} 个提醒待处理` : "今天的提醒已处理完";
}

function closePrompt() {
  shell?.remove();
  shell = null;
  cardList = null;
}

async function sendRuntimeMessage(type, payload) {
  try {
    await chrome.runtime.sendMessage({ type, payload });
  } catch (_error) {
    // Ignore disconnected extension states.
  }
}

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
        right: 14px;
        bottom: 14px;
        z-index: 2147483647;
        width: min(340px, calc(100vw - 24px));
        color: #f8f3e7;
        font-family: "Microsoft YaHei", "PingFang SC", sans-serif;
        pointer-events: none;
      }

      #activity-checkin-reminder-shell * {
        box-sizing: border-box;
      }

      #activity-checkin-reminder-shell .acr-card {
        max-height: min(420px, calc(100vh - 32px));
        display: grid;
        grid-template-rows: auto minmax(0, 1fr) auto;
        background: rgba(17, 22, 30, 0.96);
        border: 1px solid rgba(255, 226, 175, 0.2);
        border-radius: 12px;
        box-shadow: 0 18px 46px rgba(0, 0, 0, 0.28);
        backdrop-filter: blur(12px);
        pointer-events: auto;
        overflow: hidden;
        animation: acr-rise 160ms ease-out;
      }

      #activity-checkin-reminder-shell .acr-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 10px 12px;
        border-bottom: 1px solid rgba(255, 226, 175, 0.1);
      }

      #activity-checkin-reminder-shell .acr-title {
        margin: 0;
        font-size: 14px;
        line-height: 1.2;
      }

      #activity-checkin-reminder-shell .acr-close {
        width: 24px;
        height: 24px;
        border: 0;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.08);
        color: #f8f3e7;
        cursor: pointer;
        font-size: 16px;
        line-height: 1;
      }

      #activity-checkin-reminder-shell .acr-list {
        display: grid;
        gap: 6px;
        padding: 8px;
        overflow-y: auto;
      }

      #activity-checkin-reminder-shell .acr-item {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 6px;
        align-items: center;
        min-height: 44px;
        padding: 7px;
        border: 1px solid rgba(255, 226, 175, 0.12);
        background: rgba(255, 255, 255, 0.045);
        border-radius: 10px;
      }

      #activity-checkin-reminder-shell .acr-item-title {
        margin: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 13px;
        line-height: 1.25;
      }

      #activity-checkin-reminder-shell .acr-meta {
        margin: 3px 0 0;
        font-size: 11px;
        color: rgba(248, 243, 231, 0.68);
      }

      #activity-checkin-reminder-shell .acr-actions {
        display: flex;
        flex-wrap: nowrap;
        justify-content: flex-end;
        gap: 4px;
      }

      #activity-checkin-reminder-shell .acr-button {
        min-width: 34px;
        border: 0;
        border-radius: 999px;
        padding: 5px 6px;
        cursor: pointer;
        font: inherit;
        font-size: 11px;
        line-height: 1;
      }

      #activity-checkin-reminder-shell .acr-button-primary {
        background: linear-gradient(135deg, #ffd38b, #ff9b71);
        color: #24180f;
      }

      #activity-checkin-reminder-shell .acr-button-muted {
        background: rgba(255, 255, 255, 0.1);
        color: #f8f3e7;
      }

      #activity-checkin-reminder-shell .acr-button-danger {
        background: rgba(255, 109, 109, 0.14);
        color: #ffb0a4;
      }

      #activity-checkin-reminder-shell .acr-footer {
        padding: 8px 12px;
        border-top: 1px solid rgba(255, 226, 175, 0.1);
        font-size: 11px;
        color: rgba(248, 243, 231, 0.66);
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
        <h2 class="acr-title">待打卡提醒</h2>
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
      <div>
        <h3 class="acr-item-title"></h3>
        <p class="acr-meta"></p>
      </div>
      <div class="acr-actions">
        <button class="acr-button acr-button-primary" data-action="open">打开</button>
        <button class="acr-button acr-button-muted" data-action="done">完成</button>
        <button class="acr-button acr-button-muted" data-action="skip">跳过</button>
        <button class="acr-button acr-button-danger" data-action="delete">删除</button>
      </div>
    `;

    item.querySelector(".acr-item-title").textContent = activity.title;
    item.querySelector(".acr-meta").textContent = `${activity.remindTime} 提醒`;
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
  footer.textContent = count > 0 ? `待处理 ${count} 项` : "今天的提醒已处理完";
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

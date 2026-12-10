const DASHBOARD_PATH = 'index.html';

async function openOrFocusQuickLaunch() {
  const dashboardUrl = chrome.runtime.getURL(DASHBOARD_PATH);

  try {
    const currentWindowTabs = await chrome.tabs.query({
      url: `${dashboardUrl}*`,
      currentWindow: true
    });

    if (currentWindowTabs.length > 0) {
      await chrome.tabs.update(currentWindowTabs[0].id, { active: true });
      return;
    }

    const anyWindowTabs = await chrome.tabs.query({
      url: `${dashboardUrl}*`
    });

    if (anyWindowTabs.length > 0) {
      const existingTab = anyWindowTabs[0];
      await chrome.tabs.update(existingTab.id, { active: true });
      if (typeof existingTab.windowId === 'number') {
        await chrome.windows.update(existingTab.windowId, { focused: true });
      }
      return;
    }

    await chrome.tabs.create({ url: dashboardUrl });
  } catch {
    await chrome.tabs.create({ url: dashboardUrl });
  }
}

chrome.action.onClicked.addListener(() => {
  openOrFocusQuickLaunch();
});

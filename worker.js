importScripts('audit.js');
chrome.action.onClicked.addListener(async tab => {
  const key = crypto.randomUUID();
  try {
    if (!/^https?:/.test(tab.url)) throw Error();
    const [scan] = await chrome.scripting.executeScript({target:{tabId:tab.id},func:collect});
    if (!scan.result) throw Error();
    await chrome.storage.session.set({[key]:scan.result});
    await chrome.tabs.create({url:chrome.runtime.getURL('index.html#'+key)});
  } catch {
    await chrome.storage.session.remove(key);
    await chrome.tabs.create({url:chrome.runtime.getURL('index.html#error')});
  }
});

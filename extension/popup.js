const $ = id => document.getElementById(id);
fetch('config.local.js').then(r => r.ok ? ($('manual').style.display = 'none', $('prefilled').style.display = 'block') : 0).catch(() => 0);
chrome.storage.local.get(['workerUrl', 'token', 'status']).then(v => { $('u').value = v.workerUrl || ''; $('t').value = v.token || ''; if (v.status) $('s').textContent = v.status.text; });
$('go').onclick = async () => { await chrome.storage.local.set({ workerUrl: $('u').value.trim(), token: $('t').value.trim() }); $('s').textContent = 'Connecting…'; await chrome.runtime.sendMessage('sync'); const { status } = await chrome.storage.local.get('status'); $('s').textContent = status ? status.text : ''; };

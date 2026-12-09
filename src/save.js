function inWeChat() {
  return /MicroMessenger/i.test(navigator.userAgent || '');
}

function narrowScreen() {
  return window.matchMedia('(max-width: 480px)').matches;
}

function triggerDownload(href, filename) {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
}

function closeSheet() {
  document.getElementById('save-sheet')?.remove();
}

function openSheet(...nodes) {
  closeSheet();
  const mask = document.createElement('div');
  mask.id = 'save-sheet';
  mask.className = 'save-sheet';
  const card = document.createElement('div');
  card.className = 'save-card';
  nodes.forEach((node) => card.append(node));
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = '关闭';
  close.addEventListener('click', () => mask.remove());
  card.append(close);
  mask.append(card);
  mask.addEventListener('click', (event) => {
    if (event.target === mask) mask.remove();
  });
  document.body.append(mask);
}

function textNode(value) {
  const paragraph = document.createElement('p');
  paragraph.textContent = value;
  return paragraph;
}

export function deliverPng(dataUrl, filename) {
  let downloaded = false;
  if (!inWeChat()) {
    try {
      triggerDownload(dataUrl, filename);
      downloaded = true;
    } catch {
      downloaded = false;
    }
  }
  if (!downloaded || inWeChat() || narrowScreen()) {
    const image = document.createElement('img');
    image.src = dataUrl;
    image.alt = filename;
    image.className = 'save-preview';
    openSheet(textNode('若未开始下载，请长按图片保存到相册。'), image);
  }
}

export function deliverPdf(blob, filename) {
  const url = URL.createObjectURL(blob);
  let downloaded = false;
  if (!inWeChat()) {
    try {
      triggerDownload(url, filename);
      downloaded = true;
    } catch {
      downloaded = false;
    }
  }
  if (!downloaded || inWeChat() || narrowScreen()) {
    openSheet(textNode('若未开始下载，请点击右上角，选择在系统浏览器中打开，然后再导出PDF。微信内置浏览器经常会拦截PDF。'));
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function showNotice(message) {
  openSheet(textNode(message));
}
